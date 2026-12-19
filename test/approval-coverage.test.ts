import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {validate,type Definition} from '../src/definition.ts';
import {simulate} from '../src/simulation.ts';
import {fixture} from '../scripts/fixture.ts';

async function setup(){
  const f=await fixture(),k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Taylor','Approval coverage');
  const as=(actor:string)=>({tenant,actor}),admin=as('admin'),owner=as('manager'),cover=as('cover'),requester=as('requester'),worker=as('local-worker');
  for(const [person,role] of [[owner,'manager'],[cover,'manager'],[cover,'initiator'],[requester,'initiator']] as const)
    await k.join(person.actor,person.actor,(await k.invite(admin,role)).code);
  await k.saveDraft(admin,'Permit',{nodes:[{id:'start',type:'start'},
    {id:'review',type:'approval',assignee:owner.actor,instructions:'Review the permit',onReject:'Permit declined'},
    {id:'end',type:'end',outcome:'Permit granted'}],edges:[{from:'start',to:'review'},{from:'review',to:'end'}]});
  await k.publish(admin,'Permit',1);
  const start=async(person=requester)=>{
    const run=await k.start(person,'Permit',1,randomUUID(),{},[{id:randomUUID(),name:'case.txt',data:Buffer.from('case').toString('base64')}]);
    while(await k.advance(worker)){}
    return run;
  };
  const input={id:randomUUID(),delegate:cover.actor,startsAt:new Date(Date.now()-60000).toISOString(),
    endsAt:new Date(Date.now()+3600000).toISOString(),reason:'Private coverage reason'};
  const task=async(run:string)=>(await k.operations(admin)).find(r=>r.run===run);
  return {f,k,tenant,admin,owner,cover,requester,worker,start,input,task};
}

test('scheduled coverage handles old and incoming approvals once, skips self-approval and keeps the public explanation separate',async t=>{
  const {f,k,owner,cover,requester,worker,admin,start,input,task}=await setup();t.after(f.close);
  const first=await start(),self=await start(cover);
  await assert.rejects(k.scheduleCoverage(requester,input),/denied/);
  await assert.rejects(k.scheduleCoverage(owner,{...input,delegate:requester.actor}),/manager access/);
  await Promise.all([k.scheduleCoverage(owner,input),k.scheduleCoverage(owner,input)]);
  assert.equal((await k.coverage(owner)).periods.length,1);
  assert.equal((await k.coverage(cover)).periods[0].reason,null);
  assert.equal((await task(self)).assignee_id,owner.actor);
  await assert.rejects(k.scheduleCoverage(owner,{...input,reason:'Other'}),/already used/);
  await assert.rejects(k.scheduleCoverage(cover,{...input,id:randomUUID(),delegate:admin.actor}),/overlapping/);
  await assert.rejects(k.endCoverage(admin,input.id),/unavailable/);
  const second=await start();assert.equal((await task(second)).assignee_id,cover.actor);
  await Promise.all([k.reconcileCoverage(worker),k.reconcileCoverage(worker)]);
  assert.equal((await task(second)).assignee_id,cover.actor);
  assert.equal((await task(second)).assignment_revision,2);
  assert.ok((await k.inbox(cover,'manager')).some(n=>n.run===second));
  await assert.rejects(k.delegateApproval(cover,first,'review',2,admin.actor,'Forward'),/ineligible/);
  await assert.rejects(k.complete(owner,first,'review','approved'),/unavailable/);
  const note={message:'All licenses have been allocated this month.',revision:2};
  await assert.rejects(k.complete(cover,first,'review','rejected',undefined,{...note,revision:1}),/reload/);
  assert.equal(await k.complete(cover,first,'review','rejected',undefined,note),true);
  assert.equal(await k.complete(cover,first,'review','rejected',undefined,note),false);
  await assert.rejects(k.complete(cover,first,'review','rejected',undefined,{...note,message:'Different'}),/different explanation/);
  const detail=await k.requestDetail(requester,first);
  assert.ok(JSON.stringify(detail).includes(note.message));assert.ok(!JSON.stringify(detail).includes(input.reason));
  await k.endCoverage(cover,input.id);await k.endCoverage(cover,input.id);
  assert.equal((await task(second)).assignee_id,owner.actor);
  assert.equal((await task(first)).state,'rejected');
  assert.equal((await k.inspect(admin,first)).history.filter(e=>e.event==='approval.delegated').length,1);
  await assert.rejects(k.complete(cover,second,'review','approved'),/unavailable/);
  await k.complete(owner,second,'review','approved');
});

test('scheduled coverage starts and expires across worker downtime, suppresses expired access and handles suspension',async t=>{
  const {f,k,tenant,owner,cover,worker,admin,start,input,task}=await setup();t.after(f.close);
  const run=await start();
  await k.scheduleCoverage(owner,{...input,startsAt:new Date(Date.now()+60000).toISOString()});
  assert.equal((await task(run)).assignee_id,owner.actor);
  await f.owner.query("UPDATE kernel.approval_coverage SET starts_at=now()-interval '10 minutes' WHERE tenant=$1",[tenant]);
  assert.ok((await k.workerWorkspaces(worker.actor,'workflow')).includes(tenant));
  await k.reconcileCoverage(worker);
  assert.ok(!(await k.workerWorkspaces(worker.actor,'workflow')).includes(tenant));
  assert.equal((await task(run)).assignee_id,cover.actor);
  const files=await k.listFiles(cover,run,'manager');assert.equal(files.length,1);
  await f.owner.query("UPDATE kernel.approval_coverage SET ends_at=now()-interval '1 second' WHERE tenant=$1",[tenant]);
  await assert.rejects(k.complete(cover,run,'review','approved'),/unavailable/);
  await assert.rejects(k.getFile(cover,run,'manager',files[0].id),/unavailable/);
  assert.ok(!(await k.inbox(cover,'manager')).some(n=>n.run===run));
  assert.equal((await k.operations(cover)).find(r=>r.run===run).answers,null);
  assert.ok((await k.workerWorkspaces(worker.actor,'workflow')).includes(tenant));
  await k.reconcileCoverage(worker);assert.equal((await task(run)).assignee_id,owner.actor);
  await k.scheduleCoverage(owner,{...input,id:randomUUID()});
  await k.changeMemberAccess(admin,cover.actor,true,0,'End access');
  assert.equal((await task(run)).assignee_id,owner.actor);
  assert.equal((await k.coverage(owner)).periods.length,0);
});

test('explicit approval timeout is version-pinned, terminal, auditable and distinct from a person declining',async t=>{
  const {f,k,tenant,owner,requester,worker,admin,start}=await setup();t.after(f.close);
  const original=await start(),outcome='The reservation expired.';
  const deadline={calendar:'elapsed' as const,minutes:1,zone:'UTC',onTimeout:outcome};
  const graph:Definition={nodes:[{id:'start',type:'start'},{id:'review',type:'approval',assignee:owner.actor,
    instructions:'Review the permit',onReject:'Denied by manager',deadline},{id:'end',type:'end',outcome:'Permit granted'}],
    edges:[{from:'start',to:'review'},{from:'review',to:'end'}]};
  validate(graph);
  assert.throws(()=>validate({...graph,nodes:[graph.nodes[0],{type:'humanTask',id:'review',assignee:'t',instructions:'Check',deadline},graph.nodes[2]]}),/Only an approval/);
  assert.equal(simulate(graph.nodes,new Map([['review',{deadlinePassed:true}]])).outcome,outcome);
  assert.equal(simulate(graph.nodes,new Map([['review',{action:'decline'}]])).outcome,'Denied by manager');
  await k.saveDraft(admin,'Permit',graph,1);await k.publish(admin,'Permit',2);
  const run=await k.start(requester,'Permit',2,randomUUID());
  while(await k.advance(worker)){}
  assert.equal(await k.escalate(worker),false);
  await f.owner.query("UPDATE kernel.tasks SET due_at=now()-interval '1 second' WHERE tenant=$1 AND run=$2",[tenant,run]);
  await assert.rejects(k.complete(owner,run,'review','approved'),/unavailable/);
  const expired=await Promise.all([k.escalate(worker),k.escalate(worker)]);
  assert.equal(expired.filter(Boolean).length,1);
  const result=await k.inspect(admin,run);
  assert.equal(result.state,'rejected');assert.equal(result.outcome,outcome);
  assert.deepEqual(result.history.filter(e=>e.event==='approval.timed_out').map(e=>e.actor),['local-worker']);
  assert.equal((await k.inbox(requester,'initiator')).filter(m=>m.event==='approval.timed_out').length,1);
  assert.equal((await k.inspect(admin,original)).state,'waiting');
  await k.complete(owner,original,'review','approved');
});
