import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {fixture,startChecklist} from '../scripts/fixture.ts';

test('providers page and search assigned work across the whole queue with stable selection',async t=>{
  const f=await fixture();
  t.after(()=>f.close());
  await startChecklist(f);
  while(await f.kernel.advance(f.as('local-worker'))) {}
  await f.owner.query(`WITH seeded AS(
    INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state)
    SELECT $1,gen_random_uuid(),'handoff',1,'requester','paged-'||i,'verify','waiting' FROM generate_series(1,1000) i
    RETURNING tenant,run,node)
    INSERT INTO kernel.tasks(tenant,run,node,assignee,instructions)
    SELECT tenant,run,node,'technician','Verify receipt' FROM seeded`,[f.tenant]);
  await f.app.query("SET statement_timeout='8s'");
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'supervisor','manager')",[f.tenant]);
  const who=f.as('technician'),options={page:0,term:'',zone:'UTC',filter:'All work',order:'Service name',selected:null,service:''};
  const read=(overrides:Partial<Omit<typeof options,'selected'> & {selected:string|null}>={})=>f.kernel.taskPage(who,{...options,...overrides});
  const durations:number[]=[];
  let bytes=0;
  for(let page=1;page<=20;page++){
    const start=performance.now();
    const report=await read({page});
    durations.push(performance.now()-start);
    bytes=Math.max(bytes,Buffer.byteLength(JSON.stringify(report)));
    assert.equal(report.rows.length,10);
    assert.equal(report.total,1001);
  }
  durations.sort((a,b)=>a-b);
  t.diagnostic(`1,001 assigned tasks, 20 sequential pages: p50 ${durations[9].toFixed(1)} ms, p95 ${durations[18].toFixed(1)} ms, max response ${bytes} bytes`);
  const first=await read(),last=await read({page:500});
  assert.equal(last.page,100);
  assert.equal(last.rows.length,1);
  assert.deepEqual(first.services,['handoff']);
  const target=last.rows[0].run;
  assert.equal((await read({selected:target})).page,100);
  const supervisor=f.as('supervisor');
  await assert.rejects(f.kernel.setPriority(who,target,3,1),/denied/);
  const other=await fixture();t.after(other.close);
  await other.owner.query("INSERT INTO kernel.memberships VALUES($1,'supervisor','manager')",[other.tenant]);
  await assert.rejects(other.kernel.setPriority(other.as('supervisor'),target,3,1),/unavailable/);
  const attempts=await Promise.allSettled([2,3].map(n=>f.kernel.setPriority(supervisor,target,n,1)));
  assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
  const urgent=await read({order:'Highest priority',filter:'High or urgent'});
  assert.deepEqual(urgent.rows.map((r:{run:string})=>r.run),[target]);
  assert.equal((await read({order:'Highest priority'})).rows[0].run,target);
  assert.deepEqual(await f.kernel.setPriority(supervisor,target,urgent.rows[0].priority,1),{revision:2});
  assert.equal((await f.kernel.inspect(f.as('designer'),target)).history.filter(e=>e.event==='priority.changed').length,1);
  assert.equal((await read({term:target.toUpperCase()})).rows[0].run,target);
  assert.equal((await read({service:'unassigned service'})).matched,0);
  await f.kernel.ask(who,target,'verify',randomUUID(),'Which location?');
  const waiting=await read({filter:'Awaiting reply'});
  assert.equal(waiting.waiting,1);
  assert.equal(waiting.rows[0].run,target);
  const peer=await f.kernel.taskPage(f.as('peer'),{...options,selected:target});
  assert.deepEqual(peer.rows,[]);
  assert.equal(peer.total,0);
  await assert.rejects(f.kernel.taskPage(f.as('requester'),options),/denied/);
});
