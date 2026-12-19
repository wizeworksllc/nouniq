import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/fixture.ts';
import type {Kernel} from '../src/kernel.ts';

test('worker discovery matches only authorized and due queues, including joins, retries and paused dispatch',async t=>{
  const f=await fixture();t.after(f.close);
  const {kernel:k,owner}=f,worker='local-worker';
  const {tenant}=await k.createWorkspace('lead','Owner','Queue discovery');
  const admin={tenant,actor:'lead'},w={tenant,actor:worker};
  const due=async(queue:Parameters<Kernel['workerWorkspaces']>[1]='workflow')=>(await k.workerWorkspaces(worker,queue)).includes(tenant);
  assert.equal(await due(),false);
  const {run}=await k.generalRequest(admin,'discovery','Test request','Internal note','',[],'asset');
  assert.equal(await due(),true);
  assert.deepEqual(await k.workerWorkspaces('lead','workflow'),[]);
  assert.equal((await k.workerWorkspaces(worker,'workflow')).filter(id=>id===tenant).length,1);
  while(await k.advance(w)){}
  assert.equal(await due(),false);
  assert.equal(await due('mail'),true);
  const q=async(sql:string)=>owner.query(sql,[tenant,run]);
  await q("UPDATE kernel.tasks SET due_at=now()-interval '1 minute' WHERE tenant=$1 AND run=$2");
  assert.equal(await due(),true);
  await k.escalate(w);
  assert.equal(await due(),false);
  await q("INSERT INTO kernel.deliveries(tenant,run,node,scenario,state,due_at) VALUES($1,$2,'test','normal','retrying',now()+interval '1 hour')");
  assert.equal(await due('receipt'),false);
  await q("UPDATE kernel.deliveries SET due_at=now() WHERE tenant=$1 AND run=$2");
  assert.equal(await due('receipt'),true);
  await q("UPDATE kernel.deliveries SET state='sending',lease=gen_random_uuid(),due_at=now()+interval '1 minute' WHERE tenant=$1 AND run=$2");
  assert.equal(await due('receipt'),false);
  await q("UPDATE kernel.deliveries SET due_at=now() WHERE tenant=$1 AND run=$2");
  assert.equal(await due('receipt'),true);
  await q("INSERT INTO kernel.provisioning(tenant,run,node,group_id,fallback,state) VALUES($1,$2,'grant',gen_random_uuid(),'lead','queued')");
  assert.equal(await due('directory'),true);
  await k.directoryDispatch(admin,{paused:true,revision:0,reason:'Paused for worker discovery verification'});
  assert.equal(await due('directory'),false);
  await q(`INSERT INTO kernel.schedules(tenant,id,definition,version,requester,minutes,answers,start_at,next_at,state)
    SELECT tenant,gen_random_uuid(),definition,version,started_by,30,'{}',now(),now(),'active'
    FROM kernel.runs WHERE tenant=$1 AND run=$2`);
  assert.equal(await due(),true);
  await owner.query("UPDATE kernel.schedules SET state='paused' WHERE tenant=$1",[tenant]);
  assert.equal(await due(),false);
  await q(`INSERT INTO kernel.pending_source_signals(tenant,actor,source,event_key,definition,version,node,signal,expires_at)
    SELECT tenant,started_by,'source','one',definition,version,node,'Cleared',now() FROM kernel.runs WHERE tenant=$1 AND run=$2`);
  assert.equal(await due(),true);
  await k.expireSourceSignals(w);
  assert.equal(await due(),false);
  await q(`WITH s AS (INSERT INTO kernel.webhook_subscriptions(tenant,id,connection,definition,events)
    SELECT tenant,gen_random_uuid(),'test',definition,ARRAY['run.started'] FROM kernel.runs WHERE tenant=$1 AND run=$2 RETURNING id,tenant)
    INSERT INTO kernel.webhook_deliveries(tenant,subscription,seq,payload)
    SELECT s.tenant,s.id,e.seq,'{}' FROM s JOIN kernel.events e USING(tenant) WHERE e.run=$2 LIMIT 1`);
  assert.equal(await due('webhook'),true);
  await owner.query('UPDATE kernel.webhook_subscriptions SET enabled=false WHERE tenant=$1',[tenant]);
  assert.equal(await due('webhook'),false);
  await q("UPDATE kernel.runs SET wake_at=now() WHERE tenant=$1 AND run=$2");
  assert.equal(await due(),true);
  await q("UPDATE kernel.runs SET wake_at=NULL WHERE tenant=$1 AND run=$2");
  await q(`INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state,parent,parent_node)
    SELECT tenant,gen_random_uuid(),definition,version,started_by,'child-'||i,node,'waiting',run,node
    FROM kernel.runs CROSS JOIN generate_series(1,2) i WHERE tenant=$1 AND run=$2`);
  await q("UPDATE kernel.runs SET state='completed',outcome='Done' WHERE tenant=$1 AND parent=$2 AND command='child-1'");
  assert.equal(await due(),false);
  await q("UPDATE kernel.runs SET state='completed',outcome='Done' WHERE tenant=$1 AND parent=$2 AND command='child-2'");
  assert.equal(await due(),true);
  await owner.query("DELETE FROM kernel.memberships WHERE tenant=$1 AND role='worker'",[tenant]);
  assert.equal(await due(),false);
  await assert.rejects(k.advance(w),/denied/);
});
