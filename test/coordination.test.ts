import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';
import {Kernel} from '../src/kernel.ts';
import type {Step} from '../src/definition.ts';
const graph=(middle:Step[])=>{
  const nodes:Step[]=[{id:'start',type:'start'},...middle,{id:'done',type:'end',outcome:'Fulfilled'}];
  return {nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
};
test('persistent timer, authorized signal, atomic fanout, joined completion and requester update',async t=>{
  const f=await fixture();t.after(f.close);let k=f.kernel;
  const a=f.as('designer'),w=f.as('local-worker'),r=f.as('requester');
  async function drain(){for(let i=0;i<40;i++){if(!await k.advance(w))return;}assert.fail('Worker did not become idle');}
  for(const assignee of ['technician','peer']){
    await k.saveDraft(a,assignee,graph([{id:'work',type:'humanTask',instructions:'Check work',assignee}]));
    await k.publish(a,assignee,1);
  }
  await k.saveDraft(a,'Parent',graph([{id:'timer',type:'delay',minutes:1},{id:'sign',type:'signal',name:'Received'},
    {id:'both',type:'children',workflows:['technician','peer'].map(definition=>({definition,version:1}))},
    {id:'inform',type:'notify',message:'Both reviews finished.'}]));
  await k.publish(a,'Parent',1);
  const run=await k.start(r,'Parent',1,'start');await drain();
  assert.equal((await k.inspect(a,run)).node,'timer');
  k=new Kernel(f.app);
  assert.equal(await k.advance(w),false);
  await f.owner.query("UPDATE kernel.runs SET wake_at=now()-interval '1 second' WHERE tenant=$1 AND run=$2",[f.tenant,run]);
  await drain();
  await assert.rejects(k.resumeWorkflow(r,run,'sign','Received'),/denied/);
  await assert.rejects(k.resumeWorkflow(a,run,'sign','Wrong'),/waiting/);
  await k.resumeWorkflow(a,run,'sign','Received');
  await Promise.all([k.advance(w),k.advance(w)]);await drain();
  const children=(await k.requestDetail(r,run)).children;
  assert.equal(children.length,2);
  for(const [i,child] of children.entries()){
    assert.equal((await k.inspect(a,run)).state,'waiting');
    await k.complete(f.as(child.definition),child.run,'work');await drain();
    if(i===0) assert.equal((await k.inspect(a,run)).node,'both');
  }
  const final=await k.inspect(a,run);assert.equal(final.state,'completed');
  assert.equal(final.history.filter(e=>e.event==='requester.update').length,1);
});
test('leased provisioning retries, verified outcome, role enforcement and fallback assignment',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,a=f.as('designer'),r=f.as('requester'),w=f.as('local-worker'),p=f.as('technician');
  const group=randomUUID(),object=randomUUID();
  await f.owner.query("INSERT INTO kernel.people(tenant,actor,name) VALUES($1,'requester','Employee')",[f.tenant]);
  await assert.rejects(k.mapEntra(r,r.actor,object),/denied/);await k.mapEntra(a,r.actor,object);
  await k.saveDraft(a,'Access',graph([{id:'grant',type:'entraGroup',group,fallback:p.actor}]));await k.publish(a,'Access',1);
  async function dispatch(){const run=await k.start(r,'Access',1,randomUUID());while(await k.advance(w)){}return run;}
  await assert.rejects(k.directoryPreflight(r),/denied/);
  const preflight=await k.directoryPreflight(w);
  assert.equal(preflight.coverage.mapped,1);assert.equal(preflight.routes[0].staffed,true);
  assert.equal(preflight.routes[0].group_id,group);
  const settings=await k.directoryDispatch(a);assert.equal(settings.paused,false);
  const pause={paused:true,revision:settings.revision,reason:'Rotating the directory credential.'};
  await assert.rejects(k.directoryDispatch(r,pause),/denied/);
  const off=await k.directoryDispatch(a,pause);assert.equal(off.paused,true);
  await assert.rejects(k.directoryDispatch(a,pause),/changed/);
  const run=await dispatch();assert.equal(await k.claimProvision(w),undefined);
  assert.equal((await k.directoryDispatch(a)).queued,1);assert.equal((await k.requests(r)).runs[0].directory_waiting,true);
  await k.directoryDispatch(a,{paused:false,reason:'Change verified.',revision:off.revision});
  const [job]= (await Promise.all([k.claimProvision(w),k.claimProvision(w)])).filter(Boolean);
  assert.equal(job.object_id,object);assert.equal(job.group_id,group);
  const stopped=await k.directoryDispatch(a,{paused:true,reason:'Pause additional attempts.',revision:off.revision+1});assert.equal(stopped.sending,1);
  await k.settleProvision(w,job,{verified:false,retryable:true,reason:'Busy'});
  assert.equal(await k.settleProvision(w,job,{verified:true,retryable:false,reason:'stale'}),false);
  await f.owner.query('UPDATE kernel.provisioning SET due_at=now() WHERE tenant=$1 AND run=$2',[f.tenant,run]);
  assert.equal(await k.claimProvision(w),undefined);
  await k.directoryDispatch(a,{paused:false,reason:'Resume reconciliation.',revision:stopped.revision});
  const retry=await k.claimProvision(w);assert.equal(retry.attempts,2);
  await k.settleProvision(w,retry,{verified:true,retryable:false,reason:'Membership verified.'});while(await k.advance(w)){}
  assert.equal((await k.inspect(a,run)).state,'completed');
  await k.mapEntra(a,r.actor,null);
  const manual=await dispatch(),unmapped=await k.claimProvision(w);assert.equal(unmapped.object_id,null);
  await k.settleProvision(w,unmapped,{verified:false,retryable:false,reason:'Missing mapping'});
  assert.equal((await k.assigned(p))[0].run,manual);await k.complete(p,manual,'grant');while(await k.advance(w)){}
  assert.equal((await k.inspect(a,manual)).state,'completed');
  assert.equal((await k.directoryDispatch(a)).confirmed,1);assert.equal((await k.directoryDispatch(a)).manual,1);
  const unavailable=await dispatch(),jobUnavailable=await k.claimProvision(w);
  await k.settleProvision(w,jobUnavailable,{verified:false,retryable:false,reason:'Directory unavailable'});
  const task=(await k.assigned(p)).find(row=>row.run===unavailable);
  assert.equal(task.manual_access,true);
  await assert.rejects(k.declineAccess(r,unavailable,'grant',1,'budget'),/denied/);
  await assert.rejects(k.declineAccess(f.as('peer'),unavailable,'grant',1,'license'),/unavailable/);
  await assert.rejects(k.declineAccess(p,unavailable,'grant',2,'license'),/unavailable/);
  const results=await Promise.all([k.declineAccess(p,unavailable,'grant',1,'license'),k.declineAccess(p,unavailable,'grant',1,'license')]);
  assert.equal(results.filter(item=>item.recorded).length,1);
  await assert.rejects(k.declineAccess(p,unavailable,'grant',1,'budget'),/already recorded/);
  await assert.rejects(k.complete(p,unavailable,'grant'),/without granting/);
  const failed=await k.inspect(a,unavailable);assert.equal(failed.state,'rejected');assert.match(failed.outcome!,/no free license/);
  assert.equal(failed.history.filter(e=>e.event==='provisioning.unavailable').length,1);
  assert.ok(!(await k.assigned(p)).some(row=>row.run===unavailable));
});

test('manager reschedules a waiting branch without rewriting the publication, exposing private reasons or scheduling it twice',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Admin','Workflow timing'),who=(actor:string)=>({tenant,actor}),admin=who('admin'),r=who('requester'),m=who('manager'),worker=who('local-worker');
  await k.join(r.actor,'Requester',(await k.invite(admin,'initiator')).code);await k.join(m.actor,'Manager',(await k.invite(admin,'manager')).code);
  await k.saveDraft(admin,'Dispatch',graph([{id:'wait',type:'delay',minutes:30}]));await k.publish(admin,'Dispatch',1);
  await k.saveDraft(admin,'Prepare',graph([{id:'c',type:'children',workflows:[{definition:'Dispatch',version:1}]}]));await k.publish(admin,'Prepare',1);
  const root=await k.start(r,'Prepare',1,'scheduled');while(await k.advance(worker)){}
  const child=(await k.operations(m)).find(x=>x.parent===root);
  const report=await k.operationsPage(m,{term:'',service:'',state:'',owner:'',approvalPage:0,assignmentPage:0,systemPage:0,systemTerm:child.run});
  assert.equal(report.queues.systems.rows[0].timer_revision,child.timer_revision);
  assert.equal(typeof report.queues.systems.rows[0].timer_revision,'string');
  assert.ok(child.wake_at);assert.equal(child.workflow_node,'wait');
  const id=randomUUID(),resume=new Date(Date.now()+60*60*1000).toISOString(),reason='Move delivery to the staffed shift.';
  const change=(actor:typeof m,key=id,when=resume)=>k.rescheduleTimer(actor,child.run,'wait',child.timer_revision,key,when,reason);
  await assert.rejects(change(r),/denied/);await assert.rejects(change(m,randomUUID(),'2020-01-01T00:00:00.000Z'),/future/);
  const first=await Promise.all([change(m),change(m)]);assert.deepEqual(first.map(x=>x.changed).sort(),[false,true]);
  await assert.rejects(change(m,randomUUID()),/changed/);
  await assert.rejects(change(m,id,new Date(Date.now()+7200000).toISOString()),/different details/);
  assert.equal((await k.operations(m)).find(x=>x.run===child.run).wake_at.toISOString(),resume);
  const details=await k.requestDetail(r,child.run);assert.ok(details.progress.some(x=>x.event==='timer.rescheduled'));assert.ok(!JSON.stringify(details).includes(reason));
  await f.owner.query("UPDATE kernel.runs SET wake_at=now()-interval '1 second' WHERE tenant=$1 AND run=$2",[tenant,child.run]);
  while(await k.advance(worker)){}
  assert.equal((await k.inspect(admin,root)).outcome,'Fulfilled');assert.equal((await change(m)).changed,false);
  assert.equal((await k.inspect(admin,child.run)).history.filter(e=>e.event==='timer.rescheduled').length,1);
});

test('directory identity edits compare the viewed value and private reads are attributable',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,{tenant}=await k.createWorkspace('owner','Owner','Mapping review');
  const admin={tenant,actor:'owner'},member='requester',r={tenant,actor:member};
  await k.join(member,'Requester',(await k.invite(admin,'initiator')).code);
  const first=randomUUID(),second=randomUUID(),third=randomUUID();
  await k.mapEntra(admin,member,first,null);
  await k.mapEntra(admin,admin.actor,second,null);
  await assert.rejects(k.entraMappings(r,member),/denied/);
  const reads=await Promise.all([k.entraMappings(admin,member),k.entraMappings(admin,member)]);
  assert.deepEqual(reads[0],[{actor:member,object_id:first}]);assert.deepEqual(reads[0],reads[1]);
  const history=async()=>(await f.owner.query("SELECT actor,node,cause FROM kernel.events WHERE tenant=$1 AND event='audit.identity_mappings_viewed' ORDER BY seq",[tenant])).rows;
  assert.equal((await history()).length,1);
  const edits=await Promise.allSettled([third,null].map(value=>k.mapEntra(admin,member,value,first)));
  assert.equal(edits.filter(x=>x.status==='fulfilled').length,1);assert.equal(edits.filter(x=>x.status==='rejected').length,1);
  await k.mapEntra(admin,member,third);
  assert.deepEqual(await k.mapEntra(admin,member,third,first),{saved:true});
  await assert.rejects(k.mapEntra(admin,member,null,first),/Identity mapping changed/);
  assert.equal((await k.entraMappings(admin,member))[0].object_id,third);
  assert.equal((await k.entraMappings(admin)).length,2);
  const audit=await history();assert.equal(audit.length,3);assert.equal(audit[0].node,member);assert.equal(audit[2].node,null);
  assert.ok(audit.every(e=>e.actor===admin.actor&&!e.cause.includes(first)&&!e.cause.includes(third)));
});
