import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';

test('manager triage transfers a claimed task, invalidates old grants and keeps private instructions out of audit and requests',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,{tenant}=await k.createWorkspace('owner','Owner','Triage workspace');
  const as=(actor:string)=>({tenant,actor}),admin=as('owner'),worker=as('local-worker');
  for(const [actor,role] of [['employee','initiator'],['first','provider'],['second','provider'],['lead','manager']] as const)
    await k.join(actor,actor,(await k.invite(admin,role)).code);
  const manager=as('lead'),first=as('first'),second=as('second'),requester=as('employee');
  const {id:a}=await k.createUnit(admin,'team','Desktop'),{id:b}=await k.createUnit(admin,'team','Facilities');
  const elsewhere={...admin,...await k.createWorkspace('owner','Owner','Other workspace')};
  const {id:foreign}=await k.createUnit(elsewhere,'team','Other');
  await k.setTeamMember(elsewhere,foreign,admin.actor,true);
  await k.setTeamMember(admin,a,first.actor,true);
  const {run}=await k.generalRequest(requester,randomUUID(),'Power issue','No power','',[],'asset');
  while(await k.advance(worker)){}
  const node='fulfill',reason='Internal routing instructions',id=randomUUID();
  const route=(team:string,revision:number,command:string=randomUUID())=>k.routeTeam(manager,run,node,revision,team,command,reason);
  await assert.rejects(k.routeTeam(first,run,node,1,a,id,reason),/denied/);
  await assert.rejects(route(foreign,1),/active provider/);
  await assert.rejects(route(b,1),/active provider/);
  await k.setTeamMember(admin,b,second.actor,true);
  assert.deepEqual(await route(a,1,id),{revision:2});
  assert.deepEqual(await route(a,1,id),{revision:2});
  await assert.rejects(route(b,1,id),/changed/);
  assert.ok(!(await k.inbox(manager,'manager')).some(n=>n.run===run));
  const notices=async(p:typeof admin)=>(await k.inbox(p,'provider')).filter(n=>n.run===run&&n.event==='task.queued');
  assert.equal((await notices(first)).length,1);
  assert.equal((await notices(second)).length,0);
  await assert.rejects(k.handoff(first,'provider',run),/unavailable/);
  await k.takeTeamTask(first,run,node,2,true);
  await assert.rejects(route(b,2),/changed/);
  await route(b,3);
  await assert.rejects(k.handoff(first,'provider',run),/unavailable/);
  await assert.rejects(k.takeTeamTask(first,run,node,4,true),/unavailable/);
  await assert.rejects(k.complete(first,run,node));
  await assert.rejects(k.equipmentWork(first,run,node),/unavailable/);
  assert.equal((await notices(first)).length,0);
  assert.equal((await notices(second)).length,1);
  await route(a,4);
  assert.equal((await notices(first)).length,1);
  assert.equal((await notices(second)).length,0);
  await route(b,5);
  await k.takeTeamTask(second,run,node,6,true);
  const journal=(await k.handoff(second,'provider',run)).filter(e=>e.event==='task.team_changed');
  assert.equal(journal.length,4);assert.equal(journal[1].body,reason);
  assert.equal(journal[1].previous_owner,'Desktop');assert.equal(journal[1].new_owner,'Facilities');
  await k.complete(second,run,node);while(await k.advance(worker)){}
  await assert.rejects(route(a,7),/triage/);
  const {teams}=await k.flowReport(manager,7);
  const totals=teams.map(({name,claims,transfers,completed})=>[name,claims,transfers,completed]).sort();
  assert.deepEqual(totals,[['Desktop',1,2,0],['Facilities',1,1,1]]);
  assert.ok(!JSON.stringify(await k.requests(requester)).includes(reason));
  const audit=await f.owner.query('SELECT * FROM kernel.events WHERE tenant=$1 AND run=$2',[tenant,run]);
  assert.ok(!JSON.stringify(audit.rows).includes(reason));
});

test('team search covers the full queue, isolates unclaimed metadata and bounds deep links and pages',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,{tenant}=await k.createWorkspace('admin','Owner','Shared queue');
  const admin={tenant,actor:'admin'},other={tenant,actor:'member'};
  await k.join(other.actor,'Other',(await k.invite(admin,'provider')).code);
  const {id}=await k.createUnit(admin,'team','Field support');
  await k.setTeamMember(admin,id,admin.actor,true);
  const {run}=await k.generalRequest(admin,randomUUID(),'Private subject','Internal text','',[],'asset');
  while(await k.advance({tenant,actor:'local-worker'})){}
  await k.routeTeam(admin,run,'fulfill',1,id,randomUUID(),'Confidential note');
  await f.owner.query(`WITH seeded AS (
    INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state,priority)
    SELECT $1,gen_random_uuid(),'General request',1,'admin','paged-'||i,'fulfill','waiting',CASE WHEN i=1 THEN 3 ELSE 1 END
    FROM generate_series(1,1000) i RETURNING tenant,run,node)
    INSERT INTO kernel.tasks(tenant,run,node,team,instructions)
    SELECT tenant,run,node,$2,'Confidential note' FROM seeded`,[tenant,id]);
  const page=await k.teamPage(admin,'FIELD',false,1000,null);
  assert.equal(page.total,1001);assert.equal(page.matched,1001);assert.equal(page.page,100);assert.equal(page.rows.length,1);
  const last=page.rows[0].run;
  assert.equal((await k.teamPage(admin,last,false,0,null)).rows[0].run,last);
  assert.equal((await k.teamPage(admin,'',false,0,last)).rows[0].run,last);
  assert.equal((await k.teamPage(other,'',false,0,last)).total,0);
  assert.equal((await k.teamPage(admin,'',true,0,null)).matched,1);
  const first=await k.teamPage(admin,'',false,0,null);
  assert.equal(first.rows[0].priority,3);assert.equal(first.rows.length,10);
  assert.doesNotMatch(JSON.stringify(first),/Confidential|Private subject|Internal text/);
  assert.equal((await k.teamPage(admin,'Confidential',false,0,null)).matched,0);
});
