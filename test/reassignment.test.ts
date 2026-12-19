import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture,startChecklist } from '../scripts/fixture.ts';

test('a manager can move a waiting task once per assignment revision and only its current provider can finish it',async t=>{
  const f=await fixture(), k=f.kernel, as=f.as;
  t.after(()=>f.close());
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'manager','manager')",[f.tenant]);
  const run=await startChecklist(f);
  while (await k.advance(as('local-worker'))) {}
  const move=(actor:string,provider:string,revision=1)=>k.reassignTask(as(actor),run,'verify',revision,provider,'Cover for leave');
  await assert.rejects(move('requester','peer'),/denied/);
  await assert.rejects(move('manager','requester'),/eligible/);
  await assert.rejects(move('manager','technician'),/different/);
  const results=await Promise.allSettled([move('manager','peer'),move('manager','peer')]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.deepEqual(await k.assigned(as('technician')),[]);
  assert.equal((await k.assigned(as('peer')))[0].run,run);
  await assert.rejects(k.complete(as('technician'),run,'verify'),/unavailable/);
  await assert.rejects(move('manager','technician'),/changed/);
  await assert.rejects(k.complete(as('peer'),run,'verify',undefined,undefined,undefined,1),/assignment changed/);
  await assert.rejects(k.ask(as('peer'),run,'verify',crypto.randomUUID(),'Still needed?',false,1),/assignment changed/);
  const trace=await k.inspect(as('designer'),run);
  const events=trace.history.filter(e=>e.event==='task.reassigned');
  assert.equal(events.length,1);
  assert.deepEqual(JSON.parse(events[0].cause),{from:'technician',to:'peer',reason:'Cover for leave'});
  assert.equal(events[0].actor,'manager');
  assert.equal((await k.requestDetail(as('requester'),run)).progress.at(-1)?.event,'task.reassigned');
  await k.complete(as('peer'),run,'verify');
  await assert.rejects(move('manager','technician',2),/unavailable/);
  while (await k.advance(as('local-worker'))) {}
  assert.equal((await k.inspect(as('designer'),run)).state,'completed');
});
