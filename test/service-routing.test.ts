import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';
import {templates,templateSteps} from '../src/ui/templates.ts';

test('service publication, portal binding and live queue fallback respect team eligibility',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Designer','Support delivery');
  const a={tenant,actor},w={tenant,actor:'local-worker'},customer=randomUUID();
  const team=await k.createUnit(a,'team','Field support');
  const config={slug:randomUUID(),enabled:true,title:'Support',intro:'Submit a request',accent:'teal',revision:0};
  const form={topic:'Repair',prompt:'Where?',provider:'',team:team.id};
  const nodes=templateSteps(templates.find(v=>v.name==='Report an issue')!,actor);
  const task=nodes.find(n=>n.type==='humanTask')!;
  task.assignment='team';task.assignee=team.id;
  const graph={nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
  await k.saveDraft(a,'Facilities',graph);
  await assert.rejects(k.publish(a,'Facilities',1),/active provider/);
  await assert.rejects(k.portalSettings(a,{...config,forms:[form]}),/active provider/);
  await k.setTeamMember(a,team.id,actor,true);
  await k.publish(a,'Facilities',1);
  const [service]=await k.portalServices(a);
  const [policy]=await k.catalogSettings(a);
  assert.equal(policy.owner,'Designer');assert.deepEqual(policy.issues,[]);
  await k.portalSettings(a,{...config,forms:[form,{topic:'Service',prompt:'Description',provider:'',service:service.key}]});
  const publicConfig=await k.findPortal(config.slug);
  assert.ok(!JSON.stringify(publicConfig.forms).includes(team.id));
  assert.ok(!JSON.stringify(publicConfig.forms).includes(service.key));
  const submit=(topic:string)=>k.support(tenant,customer,'submit',{topic,subject:'Printer',details:'Repair',revision:1,id:randomUUID()}) as Promise<{run:string}>;
  const x=await submit('Repair'),y=await submit('Service');
  while(await k.advance(w)){}
  assert.equal((await k.inspect(a,y.run)).definition,'Facilities');
  assert.equal((await k.teamQueue(a)).length,2);
  await k.setTeamMember(a,team.id,actor,false);
  assert.ok((await k.catalogSettings(a))[0].issues.includes('Staff the work queue'));
  await k.reassignTask(a,x.run,'fulfill',2,actor,'Cover empty team');
  await k.reassignTask(a,y.run,'task1',2,actor,'Cover empty team');
  const ticket=await k.support(tenant,customer,'ticket',y) as {node:string;revision:number};
  assert.equal(ticket.node,'task1');
  await k.support(tenant,customer,'message',{run:y.run,node:ticket.node,revision:ticket.revision,id:randomUUID(),body:'Confirmed'});
  await k.setCatalog(a,policy.id,policy.revision,true,null,'',null);
  await assert.rejects(submit('Service'),/changed/);
  assert.ok(await k.support(tenant,customer,'ticket',y));
});

test('blocked work receives a manager decision and mandatory reconciliation, with private linked follow-up',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Designer','Recovery');
  const a={tenant,actor},w={tenant,actor:'local-worker'},r={tenant,actor:'employee'};
  await k.join(r.actor,'Employee',(await k.invite(a,'initiator')).code);
  await k.saveDraft(a,'Receipt',{nodes:[{id:'s',type:'start'},{id:'receipt',type:'issueReceipt',scenario:'normal'},
    {id:'e',type:'end',outcome:'Delivered'}],edges:[{from:'s',to:'receipt'},{from:'receipt',to:'e'}]});
  await k.publish(a,'Receipt',1);
  const run=await k.start(r,'Receipt',1,randomUUID());while(await k.advance(w)){}
  const claim=(await k.claimDelivery(w))!;
  await k.settleDelivery(w,claim,{problem:'Unknown acknowledgement',retryable:false});
  const id=randomUUID();
  await assert.rejects(k.requestRecovery(r,run,id,'receipt','Check delivery'),/denied/);
  await k.requestRecovery(a,run,id,'receipt','Check delivery');
  const review=await k.withdrawalReview(a,id);
  await assert.rejects(k.resolveWithdrawal(a,id,true,review.token,'Check receipt'),/verification/);
  await k.resolveWithdrawal(a,id,true,review.token,'Check receipt',[{run,node:'receipt',kind:'receipt',provider:actor,instructions:'Verify the original reference'}]);
  assert.equal((await k.inspect(a,run)).state,'cancelled');
  assert.equal((await k.requestDetail(r,run)).followups.length,1);
  const report=(await k.serviceReport(a)).find(s=>s.definition==='Receipt');
  assert.equal(report.failed,1);assert.equal(report.withdrawn,0);
  const search=(status:string)=>k.requestPage(r,{status,page:0,term:'',anchor:''});
  assert.equal((await search('failed')).runs[0].run,run);
  assert.equal((await search('withdrawn')).matched,0);
  assert.equal((await k.executionPage(a,'failed',0)).rows[0].closure_kind,'failed');
  const key=randomUUID();
  await assert.rejects(k.followClosed(a,run,key,'Check'),/own closed/);
  const next=await k.followClosed(r,run,key,'Check again');
  assert.deepEqual(await k.followClosed(r,run,key,'Check again'),next);
  assert.equal((await k.requestDetail(r,run)).links[0].run,next.run);
  assert.equal((await k.requestDetail(r,next.run)).links[0].run,run);
});

test('service targets are pinned at intake, manager scoped and measured using the original calendar',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Admin','Time');
  const a={tenant,actor},w={tenant,actor:'local-worker'},r={tenant,actor:'employee'};
  await k.join(r.actor,'Employee',(await k.invite(a,'initiator')).code);
  const nodes=templateSteps(templates.find(v=>v.name==='Facilities repair')!,actor);
  await k.saveDraft(a,'Shift',{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))});
  await k.publish(a,'Shift',1);
  const [policy]=await k.catalogSettings(a);
  const clock={minutes:240,calendar:'weekdays',zone:'America/Los_Angeles',opens:'08:00',closes:'12:00',holidays:['2027-03-15']};
  const configure=(rev:number,response:number)=>k.setCatalog(a,policy.id,rev,false,null,'Morning shift','2030-01-01',false,{clock,response});
  await assert.rejects(configure(1,245),/response/);
  await configure(1,30);
  const run=await k.start(r,'Shift',1,randomUUID(),{q1:'Lab',q2:'Door'});
  await configure(2,60);
  while(await k.advance(w)){}
  await k.updates(a,'provider',run,0,{node:'task1',revision:1,id:randomUUID(),body:'Looking into this.'});
  await assert.rejects(k.serviceTargets(r,30),/denied/);
  const [row]=await k.serviceTargets(a,30);
  assert.equal(row.targets.response,30);assert.equal(row.late_response,0);assert.equal(row.total,1);assert.ok(row.median>=0);
  const {rows}=await f.app.query(`SELECT kernel.working_deadline('2027-03-12 19:00Z',interval '2 hours',$1::jsonb) AS due,
    kernel.working_time('2027-03-12 19:00Z','2027-03-16 16:00Z',$1::jsonb) AS active`,[clock]);
  assert.equal(rows[0].due.toISOString(),'2027-03-16T16:00:00.000Z');
  assert.equal(rows[0].active.hours,2);
});

test('attachment controls isolate tenants, protect downloads and keep filenames out of the administration view',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Admin','Files');
  const a={tenant,actor},r={tenant,actor:'employee'};
  await k.join(r.actor,'Employee',(await k.invite(a,'initiator')).code);
  const file={id:randomUUID(),name:'private.pdf',data:Buffer.from('%PDF-1.7\n/OpenAction').toString('base64')};
  const {run}=await k.generalRequest(r,randomUUID(),'Help','Review this','',[file],'general');
  await assert.rejects(k.queueSnapshot(r),/denied/);
  assert.ok(await k.queueSnapshot(a));
  await assert.rejects(k.fileControls(r,run),/denied/);
  assert.equal((await k.fileControls(f.as('designer'),run)).length,0);
  const [info]=await k.fileControls(a,run);
  await assert.rejects(k.restrictedFiles(r,0),/denied/);
  const queue=await k.restrictedFiles(a,0);
  assert.equal(queue.items[0].run,run);assert.equal(queue.items[0].blocked,1);
  assert.deepEqual((await k.restrictedFiles(f.as('designer'),0)).items,[]);
  assert.ok(info.quarantined&&!info.name&&!info.bytes);
  await assert.rejects(k.getFile(r,run,'initiator',file.id),/unavailable/);
  const change={id:file.id,revision:1,action:'hold',reason:'Independent review'};
  assert.equal((await k.fileControls(a,run,change))[0].hold,true);
  await assert.rejects(k.fileControls(a,run,change),/changed/);
  await k.fileControls(a,run,{...change,revision:2,action:'release'});
  assert.equal((await k.getFile(r,run,'initiator',file.id)).name,file.name);
});

for(const shouldRetry of [false,true])test(shouldRetry?'manager retries the exact failed receipt without replaying a completed sibling':'branch recovery keeps successful sibling work and rejects a decision after a retry',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('lead','Lead','Operations'),a={tenant,actor:'lead'},w={tenant,actor:'local-worker'};
  const publish=async(title:string,step:object)=>{
    await k.saveDraft(a,title,{nodes:[{id:'s',type:'start'},{id:'step',...step},{id:'end',type:'end',outcome:'Delivered'}],
      edges:[{from:'s',to:'step'},{from:'step',to:'end'}]});await k.publish(a,title,1);
  };
  await publish('Receipt',{type:'issueReceipt',scenario:'normal'});
  await publish('Manual',{type:'humanTask',assignee:a.actor,instructions:'Review'});
  await publish('Parent',{type:'children',workflows:[{definition:'Receipt',version:1},{definition:'Manual',version:1}]});
  const run=await k.start(a,'Parent',1,randomUUID());while(await k.advance(w)){}
  const task=(await k.assigned(a))[0];await k.complete(a,task.run,'step');while(await k.advance(w)){}
  const claim=(await k.claimDelivery(w))!;
  const child=(await f.owner.query('SELECT run FROM kernel.deliveries WHERE tenant=$1 AND id=$2',[tenant,claim.id])).rows[0].run;
  await k.settleDelivery(w,claim,{problem:'Pending confirmation',retryable:false});
  const id=randomUUID();
  await k.requestRecovery(a,child,id,'step','Check child receipt');
  const review=await k.withdrawalReview(a,id);
  assert.equal(review.failure?.run,child);assert.equal(review.runs.length,3);
  assert.equal((await k.pendingWithdrawals(a))[0].run,run);
  if(shouldRetry){
    const other={tenant,actor:randomUUID()};
    await k.join(other.actor,'Provider',(await k.invite(a,'provider')).code);
    const retry=(who=a,token=review.token)=>k.resolveWithdrawal(who,id,false,token,'Retry',[],true);
    await assert.rejects(retry(other),/Access denied/);
    await assert.rejects(retry(a,'stale'),/Work changed/);
    assert.equal(await k.claimDelivery(w),null);
    await retry();await retry();
    await assert.rejects(k.resolveWithdrawal(a,id,false,review.token,'Retry'),/different recovery/);
    const same=(await k.claimDelivery(w))!;assert.equal(same.id,claim.id);
    await k.settleDelivery(w,same,{receipt:randomUUID()});while(await k.advance(w)){}
    assert.equal((await k.inspect(a,run)).state,'completed');
    assert.equal((await k.assigned(a)).length,0);
    assert.equal((await k.pendingWithdrawals(a)).length,0);
    assert.equal(await k.claimDelivery(w),null);
    return;
  }
  await assert.rejects(k.resolveWithdrawal(a,id,true,review.token,'Close'),/verification/);
  assert.ok(await k.retryDelivery(a,claim.id,1,'Check original reference'));
  await assert.rejects(k.resolveWithdrawal(a,id,true,review.token,'Close'),/no longer blocked/);
  const retry=(await k.claimDelivery(w))!;assert.equal(retry.id,claim.id);
  await k.settleDelivery(w,retry,{problem:'Still unknown',retryable:false});
  const fresh=await k.withdrawalReview(a,id);
  assert.notEqual(fresh.token,review.token);
  const followups=[{run:task.run,node:'step',kind:'humanTask',provider:a.actor,instructions:'Check work'},
    {run:child,node:'step',kind:'receipt',provider:a.actor,instructions:'Check receipt'}];
  await assert.rejects(k.resolveWithdrawal(a,id,true,review.token,'Close',followups),/Work changed/);
  await k.resolveWithdrawal(a,id,true,fresh.token,'Close',followups);
  assert.equal((await k.inspect(a,task.run)).state,'completed');
  assert.equal((await k.inspect(a,child)).state,'cancelled');
  assert.equal((await k.inspect(a,run)).state,'cancelled');
  assert.equal(await k.claimDelivery(w),null);
});

test('catalog defaults use the original publisher, reject stale previews and leave configured fields alone',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('designer','Designer','Repair'),a={tenant,actor:'designer'},w={tenant,actor:'local-worker'};
  const nodes=templateSteps(templates.find(v=>v.name==='Facilities repair')!,a.actor);
  await k.saveDraft(a,'Repair',{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))});
  await k.publish(a,'Repair',1);
  await f.owner.query("UPDATE kernel.service_directory SET responsible=NULL,review_on=NULL,hours='' WHERE tenant=$1",[tenant]);
  const preview=await k.fillCatalogDefaults(w,'worker');
  assert.equal(preview.changes.length,1);assert.equal(preview.changes[0].owner,true);
  await assert.rejects(k.fillCatalogDefaults(w,'designer'),/denied/);
  const [p]=await k.catalogSettings(a);
  await k.setCatalog(a,p.id,p.revision,false,null,'Existing hours',null);
  await assert.rejects(k.fillCatalogDefaults(w,'worker',preview.token),/Preview/);
  const plan=await k.fillCatalogDefaults(a,'designer');
  await k.fillCatalogDefaults(a,'designer',plan.token);
  assert.deepEqual((await k.fillCatalogDefaults(a,'designer')).changes,[]);
  const [result]=await k.catalogSettings(a);
  assert.equal(result.hours,'Existing hours');assert.ok(result.review_on);assert.equal(result.owner,'Designer');
});

test('service priority deadlines retain the first response priority after reassignment of urgency',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('designer','Designer','Time'),a={tenant,actor:'designer'},w={tenant,actor:'local-worker'};
  const nodes=templateSteps(templates.find(v=>v.name==='Facilities repair')!,a.actor);
  await k.saveDraft(a,'Facilities',{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))});
  await k.publish(a,'Facilities',1);
  const [p]=await k.catalogSettings(a);
  const config=(response:number)=>k.setCatalog(a,p.id,p.revision,false,null,'Always','2030-01-01',false,
    {clock:{calendar:'elapsed',zone:'UTC',minutes:120},response:60,byPriority:{3:{response,resolution:20}}});
  await assert.rejects(config(25),/priority targets/);await config(5);
  const run=await k.start(a,'Facilities',1,randomUUID(),{q1:'Main',q2:'Door'});while(await k.advance(w)){}
  await k.setPriority(a,run,3,1);
  await k.updates(a,'provider',run,0,{node:'task1',revision:1,id:randomUUID(),body:'Under review'});
  await k.setPriority(a,run,1,2);
  await f.owner.query("UPDATE kernel.events SET occurred_at=now()-interval '40 minutes' WHERE tenant=$1 AND run=$2 AND event='run.started'",[tenant,run]);
  const [report]=await k.serviceTargets(a,7);
  assert.equal(report.late_response,1);assert.equal(report.late_resolution,0);
  assert.equal(report.waiting,1);assert.equal(report.upcoming[0].run,run);
  assert.equal(report.upcoming[0].responded,true);assert.equal(report.upcoming[0].due,report.misses[0].resolve_by);
  assert.equal(report.misses[0].response_priority,3);assert.equal(report.misses[0].priority,1);
});

test('a parent cannot be republished with a deactivated named provider on a pinned child version',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('lead','Lead','Routing'),a={tenant,actor:'lead'};
  const provider=randomUUID();await k.join(provider,'Technician',(await k.invite(a,'provider')).code);
  const graph=(step:object)=>({nodes:[{id:'s',type:'start'},{id:'work',...step},{id:'end',type:'end',outcome:'Done'}],
    edges:[{from:'s',to:'work'},{from:'work',to:'end'}]});
  await k.saveDraft(a,'Repair',graph({type:'humanTask',assignee:provider,instructions:'Repair'}));await k.publish(a,'Repair',1);
  const parent=graph({type:'children',workflows:[{definition:'Repair',version:1}]});
  await k.saveDraft(a,'Parent',parent);await k.publish(a,'Parent',1);
  await f.owner.query("DELETE FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='provider'",[tenant,provider]);
  const policies=await k.catalogSettings(a);
  assert.ok(policies.find(p=>p.definition==='Parent').issues.includes('Update an inactive assignee or manual fallback'));
  await k.saveDraft(a,'Parent',parent,1);
  await assert.rejects(k.publish(a,'Parent',2),/fallback in Repair/);
});

test('manager dispatch respects team allocations, queue priority, role checks and stale previews',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Alex','Distribution');
  const a={tenant,actor},w={tenant,actor:'local-worker'},second=randomUUID();
  await k.join(second,'Sam',(await k.invite(a,'provider')).code);
  const {id:team}=await k.createUnit(a,'team','Repairs');
  for(const id of [actor,second])await k.setTeamMember(a,team,id,true);
  const slots=async(id:string,n:number)=>{
    const row=(await k.organization(a)).staffing.find(s=>s.actor===id);
    await k.setTeamCapacity(a,team,id,n,row.allocation_revision);
  };
  const nodes=[{id:'start',type:'start'},{id:'work',type:'humanTask',instructions:'Repair',assignee:team,assignment:'team'},{id:'end',type:'end',outcome:'Done'}];
  await k.saveDraft(a,'Repair',{nodes,edges:[{from:'start',to:'work'},{from:'work',to:'end'}]});
  await k.publish(a,'Repair',1);
  const runs=[];
  for(let i=0;i<5;i++)runs.push(await k.start(a,'Repair',1,randomUUID()));
  while(await k.advance(w)){}
  await k.setPriority(a,runs[4],3,1);
  await slots(actor,0);
  assert.equal((await k.dispatchTeam(a,team)).changes.length,0);
  await slots(actor,1);await slots(second,2);
  const plan=await k.dispatchTeam(a,team);
  assert.deepEqual(plan.changes.map(t=>t.provider),[actor,second,second]);
  assert.equal(plan.changes[0].run,runs[4]);
  await assert.rejects(k.dispatchTeam({tenant,actor:second},team,plan.token),/Access denied/);
  await slots(actor,2);
  await assert.rejects(k.dispatchTeam(a,team,plan.token),/changed/);
  assert.equal((await k.teamQueue(a)).length,5);
  const next=await k.dispatchTeam(a,team);
  await k.dispatchTeam(a,team,next.token);
  await assert.rejects(k.dispatchTeam(a,team,next.token),/changed/);
  assert.equal((await k.teamQueue(a)).length,1);
  assert.equal((await k.assigned(a)).length,2);
  assert.equal((await k.dispatchTeam(a,team)).changes.length,0);
});

test('service resolution pauses only before breach, resumes with unused time and keeps response misses',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('designer','Designer','Response'),a={tenant,actor:'designer'},w={tenant,actor:'local-worker'};
  const nodes=templateSteps(templates.find(v=>v.name==='Facilities repair')!,a.actor);
  await k.saveDraft(a,'Facilities',{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))});
  await k.publish(a,'Facilities',1);
  const [p]=await k.catalogSettings(a);
  await k.setCatalog(a,p.id,p.revision,false,null,'Always','2030-01-01',false,
    {clock:{calendar:'elapsed',zone:'UTC',minutes:60,pauseOnReply:true},response:5});
  const run=await k.start(a,'Facilities',1,randomUUID(),{q1:'Main',q2:'Door'});while(await k.advance(w)){}
  const question=randomUUID();
  await k.ask(a,run,'task1',question,'Which building?');
  const age=async(minutes:number)=>{
    await f.owner.query("UPDATE kernel.events SET occurred_at=now()-$3::int*interval '1 minute' WHERE tenant=$1 AND run=$2 AND event='run.started'",[tenant,run,minutes]);
    return (await k.serviceTargets(a,7))[0];
  };
  await f.owner.query("UPDATE kernel.clarifications SET asked_at=now()-interval '80 minutes' WHERE tenant=$1 AND run=$2",[tenant,run]);
  const late=await age(150);
  assert.equal(late.late_resolution,1);assert.ok(late.upcoming[0].due);
  const paused=await age(100);
  assert.equal(paused.late_response,1);assert.equal(paused.late_resolution,0);
  assert.equal(paused.upcoming[0].due,null);
  await k.reply(a,run,'task1',question,'Main');
  const [resumed]=await k.serviceTargets(a,7);
  assert.equal(resumed.late_resolution,0);
  assert.ok(Math.abs(Date.parse(resumed.upcoming[0].due)-Date.now()-40*60000)<10000);
  await k.ask(a,run,'task1',randomUUID(),'Which floor?');
  assert.equal((await k.serviceTargets(a,7))[0].upcoming[0].due,null);
});
