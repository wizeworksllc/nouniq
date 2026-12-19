import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,startChecklist} from '../scripts/fixture.ts';
import {queueHealth} from '../scripts/queue-health.ts';

test('worker snapshot separates due, leased, paused and failed work and omits sensitive fields',async t=>{
  const f=await fixture(),other=await fixture();
  t.after(async()=>{await f.close();await other.close();});
  const run=await startChecklist(f);await startChecklist(other);
  const client=await f.app.connect();
  try{
    const read=(tenant:string=f.tenant,actor='local-worker')=>queueHealth(client,tenant,actor);
    await assert.rejects(read(f.tenant,'technician'),/denied/);
    await assert.rejects(read(''),/one workspace/);
    const ready=await read();
    assert.equal(ready.queues.find(q=>q.queue==='workflow')!.due,1);
    assert.equal(ready.queues.find(q=>q.queue==='mail')!.outstanding,1);
    const k=f.kernel,worker=f.as('local-worker');
    while(await k.advance(worker)){}
    const mail=await k.claimMail(worker);assert.ok(mail);
    assert.equal((await read()).queues.find(q=>q.queue==='mail')!.leased,1);
    await f.owner.query("UPDATE kernel.mail SET due_at=now()-interval '5 seconds' WHERE tenant=$1 AND id=$2",[f.tenant,mail.id]);
    await f.owner.query("UPDATE kernel.mail SET state='blocked',problem='Private delivery details' WHERE tenant=$1 AND state='queued'",[f.tenant]);
    await f.owner.query("UPDATE kernel.tasks SET paused_remaining=interval '1 hour' WHERE tenant=$1 AND run=$2",[f.tenant,run]);
    const snapshot=await read(),queue=snapshot.queues.find(q=>q.queue==='mail');
    assert.ok(queue&&queue.oldest_due_seconds!==null);
    assert.equal(queue.expired_leases,1);assert.equal(queue.blocked,1);assert.equal(queue.due,1);
    assert.ok(queue.oldest_due_seconds>=5);
    assert.equal(snapshot.queues.find(q=>q.queue==='deadline')!.paused,1);
    assert.equal(snapshot.human_work,1);
    for(const value of [run,f.tenant,'technician','handoff','Private delivery details',mail.id])
      assert.ok(!JSON.stringify(snapshot).includes(value));
    assert.equal((await read(other.tenant)).human_work,0);
    assert.equal((await client.query('SELECT count(*)::int AS rows FROM kernel.runs')).rows[0].rows,0);
  }finally{client.release();}
});
