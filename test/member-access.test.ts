import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';

test('suspension revokes existing workspace access, precludes rejoining, releases work and preserves other workspaces',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('owner','Owner','Access review');
  const as=(actor:string)=>({tenant,actor}),admin=as('owner'),p=as(randomUUID()),r=as('employee'),manager=as('supervisor'),worker=as('local-worker');
  const code=(await k.invite(admin,'provider')).code;await k.join(p.actor,'Provider',code);
  for(const [actor,role] of [[r.actor,'initiator'],[manager.actor,'manager']] as const)await k.join(actor,actor,(await k.invite(admin,role)).code);
  const other=await k.createWorkspace(p.actor,'Provider','Other workspace');
  const team=await k.createUnit(admin,'team','Dispatch');await k.setTeamMember(admin,team.id,p.actor,true);
  await k.saveDraft(admin,'Permit',{nodes:[
    {id:'s',type:'start'},{id:'review',type:'approval',assignee:manager.actor,instructions:'Review request',onReject:'Declined'},
    {id:'work',type:'humanTask',assignee:p.actor,instructions:'Make the change'},{id:'done',type:'end',outcome:'Complete'}],
    edges:[{from:'s',to:'review'},{from:'review',to:'work'},{from:'work',to:'done'}]});
  await k.publish(admin,'Permit',1);
  const drain=async()=>{while(await k.advance(worker)){}};
  const start=async()=>{const id=await k.start(r,'Permit',1,randomUUID());await drain();return id;};
  const active=await start();await k.complete(manager,active,'review','approved');await drain();
  const pending=await start();
  await assert.rejects(k.changeMemberAccess(p,manager.actor,true,0,'Not allowed'),/denied/);
  await assert.rejects(k.changeMemberAccess(admin,admin.actor,true,0,'Self'),/protected/);
  await k.changeMemberAccess(admin,p.actor,true,0,'Assignment ended');
  assert.deepEqual((await k.workspaces(p.actor)).map(w=>w.tenant),[other.tenant]);
  await assert.rejects(k.assigned(p),/denied/);
  await assert.rejects(k.join(p.actor,'Provider',code),/unavailable/);
  const newCode=(await k.invite(admin,'provider')).code;
  await assert.rejects(k.join(p.actor,'Provider',newCode),/unavailable/);
  assert.equal((await k.organization(admin)).teams[0].members.length,0);
  await k.changeMemberAccess(admin,manager.actor,true,0,'Extended leave');
  await assert.rejects(k.complete(manager,pending,'review','approved'),/denied/);
  await k.join(r.actor,'Employee',(await k.invite(admin,'manager')).code);
  const missing=(await k.memberAccess(admin)).approvals.find(x=>x.run===pending);
  assert.ok(missing);
  await assert.rejects(k.routeMissingApproval(admin,pending,'review',missing.assignment_revision,r.actor,'Coverage'),/eligible/);
  await k.routeMissingApproval(admin,pending,'review',missing.assignment_revision,admin.actor,'Coverage');
  await k.complete(admin,pending,'review','approved');await drain();
  const task=(await k.operations(admin)).find(x=>x.run===pending);
  assert.ok(task && task.unassigned);
  await assert.rejects(k.changeMemberAccess(admin,p.actor,false,0,'Rejoin'),/changed/);
  await k.changeMemberAccess(admin,p.actor,false,1,'Returned');
  assert.equal((await k.assigned(p)).length,0);
  assert.ok((await k.workspaces(p.actor)).some(w=>w.tenant===tenant));
  await k.reassignTask(admin,pending,'work',task.assignment_revision,p.actor,'Resume coverage');
  await k.complete(p,pending,'work');await drain();
  assert.equal((await k.inspect(admin,pending)).outcome,'Complete');
  assert.equal((await k.auditPage(admin,'membership.suspended',null)).rows.length,2);
});

test('role changes take effect on open work and protect concurrent invitation grants and administrator authority',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('owner','Owner','Role management'),admin={tenant,actor:'owner'};
  const actor=randomUUID(),user={tenant,actor};
  await k.join(actor,'Member',(await k.invite(admin,'initiator')).code);
  await k.changeMemberRoles(admin,actor,0,['initiator'],['initiator','provider'],'Provide coverage');
  const team=await k.createUnit(admin,'team','Support');await k.setTeamMember(admin,team.id,actor,true);
  const allocation=(await k.organization(admin)).staffing[0];await k.setTeamCapacity(admin,team.id,actor,3,allocation.allocation_revision);
  await k.saveDraft(admin,'Contact',{nodes:[{id:'s',type:'start'},{id:'t',type:'humanTask',assignee:actor,instructions:'Respond'},{id:'e',type:'end',outcome:'Done'}],
    edges:[{from:'s',to:'t'},{from:'t',to:'e'}]});await k.publish(admin,'Contact',1);
  const run=await k.start(user,'Contact',1,'work');while(await k.advance({tenant,actor:'local-worker'})){}
  assert.equal((await k.assigned(user))[0].run,run);
  await assert.rejects(k.changeMemberRoles(user,actor,1,['initiator','provider'],['manager'],'Self'),/denied/);
  await assert.rejects(k.changeMemberRoles(admin,actor,1,['initiator','provider'],['designer'],'Escalate'),/protected/);
  await k.join(actor,'Member',(await k.invite(admin,'manager')).code);
  await assert.rejects(k.changeMemberRoles(admin,actor,1,['initiator','provider'],['initiator'],'Outdated'),/changed/);
  await k.changeMemberRoles(admin,actor,1,['initiator','manager','provider'],['initiator','manager'],'Coverage ended');
  await assert.rejects(k.assigned(user),/denied/);
  assert.equal((await k.requests(user)).runs[0].run,run);
  assert.ok((await k.operations(admin)).find(r=>r.run===run)?.unassigned);
  const org=await k.organization(admin);assert.equal(org.staffing.length,0);assert.deepEqual(org.teams[0].members,[actor]);
});
