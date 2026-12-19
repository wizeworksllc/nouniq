import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {fixture,checklist} from '../scripts/fixture.ts';
import {validate,type Deadline} from '../src/definition.ts';

test('split shifts, weekends, date exceptions, holidays and daylight changes share the same deadline and pause clock',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,as=f.as;
  const shift=(opens:string,closes:string)=>({opens,closes});
  const policy:Deadline={minutes:120,calendar:'weekdays',zone:'America/Los_Angeles',pauseOnReply:true,
    ...shift('08:00','12:00'),extraShifts:[shift('13:00','16:00')],holidays:['2027-03-15'],
    hours:{'6':[shift('09:00','12:00')],'2027-03-13':[],'2027-03-14':[shift('01:00','04:00')]}};
  const graph=(deadline:Deadline)=>({...checklist,nodes:checklist.nodes.map(n=>n.type==='humanTask'?{...n,deadline}:n)});
  assert.throws(()=>validate(graph({...policy,extraShifts:[shift('11:00','14:00')]})),/overlapping/);
  assert.throws(()=>validate(graph({...policy,hours:{'2027-03-15':[]}})),/holiday/);
  assert.throws(()=>validate(graph({...policy,hours:{'1':[],'2':[],'3':[],'4':[],'5':[]}})),/weekly/);
  for(const [from,minutes,to] of [
    ['2027-03-12T19:30Z',90,'2027-03-12T22:00Z'],
    ['2027-03-12T23:30Z',120,'2027-03-14T10:30Z'],
    ['2027-03-14T09:00Z',180,'2027-03-16T16:00Z'],
    ['2027-03-20T15:00Z',90,'2027-03-20T17:30Z']
  ] as const){
    const result=await f.app.query(`SELECT kernel.working_deadline($1,$2::int*interval '1 minute',$3) due,
      extract(epoch FROM kernel.working_time($1,$4,$3))::int seconds`,[from,minutes,policy,to]);
    assert.equal(result.rows[0].due.toISOString(),new Date(to).toISOString());assert.equal(result.rows[0].seconds,minutes*60);
  }
  await k.saveDraft(as('designer'),'Shifts',graph(policy));await k.publish(as('designer'),'Shifts',1);
  const run=await k.start(as('requester'),'Shifts',1,randomUUID());while(await k.advance(as('local-worker'))){}
  const question=randomUUID();await k.ask(as('technician'),run,'verify',question,'Which location?');
  assert.equal((await k.assigned(as('technician')))[0].deadline_paused,true);
  await k.reply(as('requester'),run,'verify',question,'Main');
  assert.ok((await k.assigned(as('technician')))[0].due_at);
});

test('portal draft expiry is opt-in, tenant scoped, unpublished-safe and skips current drafts',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Lead','Support');
  const a={tenant,actor},worker={tenant,actor:'local-worker'},customer=randomUUID();
  const other=(await k.createWorkspace(actor,'Lead','Other')).tenant;
  const config={slug:randomUUID(),enabled:true,title:'Portal',intro:'Ask',revision:0,accent:'plum',
    forms:[{topic:'Help',prompt:'What happened?',provider:''}]};
  const draft={id:randomUUID(),revision:1,topic:'Help',subject:'Private draft',draftRevision:0};
  await assert.rejects(k.portalSettings(a,{...config,draftDays:2}),/lifetime/);
  await k.portalSettings(a,config);
  await k.support(tenant,customer,'save-draft',draft);
  const [original]=await k.support(tenant,customer,'drafts',{}) as {expires_at:string|null}[];
  assert.equal(original.expires_at,null);
  await k.portalSettings(a,{...config,revision:1,draftDays:7});
  assert.equal((await k.findPortal(config.slug)).draftDays,7);
  const saved={...draft,revision:2,id:randomUUID()},person=randomUUID();
  await k.support(tenant,person,'save-draft',saved);
  await k.portalSettings({tenant:other,actor},{...config,slug:randomUUID(),draftDays:7});
  await k.support(other,person,'save-draft',{...saved,revision:1});
  const [item]=await k.support(tenant,person,'drafts',{}) as {expires_at:Date;updated_at:Date}[];
  assert.equal(+item.expires_at-+item.updated_at,7*86400000);
  await f.owner.query("UPDATE kernel.support_drafts SET expires_at=now()-interval '1 minute' WHERE tenant=ANY($1::uuid[]) AND id=$2",[[tenant,other],saved.id]);
  assert.deepEqual(await k.support(tenant,person,'drafts',{}),[]);
  await assert.rejects(k.support(tenant,person,'submit',{...saved,details:'Details',draftRevision:1}),/draft changed/);
  await assert.rejects(k.support(tenant,person,'save-draft',{...saved,draftRevision:1}),/draft changed/);
  await assert.rejects(k.expireDrafts(a),/Access denied/);
  await k.portalSettings(a,{...config,revision:2,enabled:false});
  assert.ok((await k.workerWorkspaces(worker.actor,'workflow')).includes(tenant));
  assert.equal(await k.expireDrafts(worker),1);assert.equal(await k.expireDrafts(worker),0);
  const seen=await f.owner.query('SELECT tenant,id FROM kernel.support_drafts WHERE tenant=ANY($1::uuid[])',[[tenant,other]]);
  assert.ok(seen.rows.some(r=>r.tenant===other&&r.id===saved.id));
  assert.ok(seen.rows.some(r=>r.tenant===tenant&&r.id===draft.id));
  const audit=await f.owner.query("SELECT cause FROM kernel.events WHERE tenant=$1 AND event='portal.drafts_expired'",[tenant]);
  assert.deepEqual(audit.rows,[{cause:'{"count":1}'}]);
});

test('restricted answers stay out of approval, manager triage, derived questions and unprotected child inputs',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,as=f.as,tenant=f.tenant,manager=as('manager'),admin=as('designer');
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'manager','manager')",[tenant]);
  const questions=[{id:'item',label:'Item',required:true},{id:'private',label:'Location note',required:true,providerOnly:true}];
  const nodes=[{type:'start',id:'start',questions},{type:'approval',id:'approval',assignee:'manager',instructions:'Confirm request',onReject:'Declined'},
    {type:'humanTask',id:'deliver',assignee:'technician',instructions:'Deliver'},{type:'end',id:'end',outcome:'Done'}];
  const graph={nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
  assert.throws(()=>validate({...graph,nodes:[{...nodes[0],questions:[...questions,{id:'derived',label:'Derived',required:false,when:{question:'private',equals:'Side door'}}]},...nodes.slice(1)]}),/Restricted/);
  const {validateChildInputs}=await import('../src/child-inputs.ts');
  assert.throws(()=>validateChildInputs(questions,[{...questions[1],providerOnly:false}]),/restricted/);
  await k.saveDraft(admin,'Dispatch',graph);await k.publish(admin,'Dispatch',1);
  const run=await k.start(as('requester'),'Dispatch',1,randomUUID(),{item:'Monitor',private:'Side door'});
  while(await k.advance(as('local-worker'))){}
  const decision=(await k.operations(manager))[0];
  assert.deepEqual(decision.answers,[{id:'item',label:'Item',value:'Monitor'}]);
  assert.ok(!JSON.stringify(decision).includes('Side door'));
  assert.ok(JSON.stringify(await k.requestDetail(as('requester'),run)).includes('Side door'));
  await k.complete(manager,run,'approval','approved');while(await k.advance(as('local-worker'))){}
  assert.equal((await k.assigned(as('technician')))[0].answers[1].value,'Side door');
  await k.reassignTask(manager,run,'deliver',1,'peer','Coverage');
  assert.equal((await k.assigned(as('technician'))).length,0);
  assert.equal((await k.assigned(as('peer')))[0].answers[1].value,'Side door');
  assert.ok(!JSON.stringify((await k.inspect(admin,run)).history).includes('Side door'));
});

test('attachment removal requires closed work, current fingerprints and no hold, and replay never restores content',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,as=f.as,admin=as('designer'),r=as('requester'),w=as('local-worker');
  await k.saveDraft(admin,'Receipt',checklist);await k.publish(admin,'Receipt',1);
  const file={id:randomUUID(),name:'private.txt',data:Buffer.from('Private contents').toString('base64')};
  const start=(name=file.name)=>k.start(r,'Receipt',1,'intake',{},[{...file,name}]);
  const run=await start();while(await k.advance(w)){}
  const [item]=await k.fileControls(admin,run);
  const dispose=(revision:number,who=admin,digest=item.digest)=>k.disposeAttachment(who,run,file.id,revision,digest,'privacy');
  await assert.rejects(dispose(1),/closed requests/);
  await k.fileControls(admin,run,{id:file.id,revision:1,action:'hold',reason:'Review'});
  await k.complete(as('technician'),run,'verify');while(await k.advance(w)){}
  await assert.rejects(dispose(2),/unheld/);
  await k.fileControls(admin,run,{id:file.id,revision:2,action:'unhold',reason:'Resolved'});
  await assert.rejects(dispose(3,r),/Access denied/);
  await assert.rejects(dispose(2),/Refresh/);
  await assert.rejects(dispose(3,admin,'0'.repeat(64)),/Refresh/);
  await dispose(3);await dispose(3);
  assert.equal(await start(),run);
  await assert.rejects(start('changed.txt'),/conflicts/);
  assert.deepEqual(await k.fileControls(admin,run),[]);
  await assert.rejects(k.getFile(r,run,'initiator',file.id),/unavailable/);
  const events=(await k.inspect(admin,run)).history.filter(e=>e.event==='attachment.disposed');
  assert.equal(events.length,1);assert.ok(!JSON.stringify(events).includes(file.name));
});

test('unassigned external intake hides restricted responses in both manager routes until a provider takes responsibility',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Lead','Dispatch');
  const a={tenant,actor},customer=randomUUID();
  await k.portalSettings(a,{slug:randomUUID(),enabled:true,title:'Portal',intro:'Ask',revision:0,accent:'plum',
    forms:[{topic:'Help',prompt:'What happened?',provider:'',questions:[
      {id:'area',label:'Department',required:true},{id:'loc',label:'Entry code',required:true,providerOnly:true}]}]});
  const {run}=await k.support(tenant,customer,'submit',{id:randomUUID(),revision:1,topic:'Help',subject:'Door',details:'Stuck',
    responses:{area:'Receiving',loc:'Door 8492'}}) as {run:string};
  while(await k.advance({tenant,actor:'local-worker'})){}
  for(const result of [await k.operations(a),await k.operationsPage(a,{term:'',owner:'',service:'',state:'',assignmentPage:0,approvalPage:0,systemPage:0})]){
    assert.match(JSON.stringify(result),/Receiving/);
    assert.doesNotMatch(JSON.stringify(result),/Entry code|Door 8492/);
  }
  await k.reassignTask(a,run,'fulfill',1,actor,'Dispatch');
  assert.match(JSON.stringify(await k.assigned(a)),/Door 8492/);
});
