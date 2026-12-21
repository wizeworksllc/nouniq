import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import test, { type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fixture, startChecklist, checklist } from '../scripts/fixture.ts';

async function setup(t: TestContext) {
  const f = await fixture();
  t.after(async () => { await f.close(); });
  return f;
}

test('a pinned version survives edits, worker concurrency and duplicate human completions', async t => {
  const f = await setup(t);
  const { kernel: k, as } = f;
  const run = await startChecklist(f);
  assert.equal(await k.saveDraft(as('designer'), 'handoff', {nodes:[{id:'s',type:'start'},{id:'e',type:'end',outcome:'New outcome'}], edges:[{from:'s',to:'e'}]}, 1), 2);
  await k.publish(as('designer'), 'handoff', 2);
  await assert.rejects(k.start(as('requester'), 'handoff', 2, 'first-handoff'), /conflicts/);
  const other = await k.start(as('requester'), 'handoff', 2, 'automated-only');
  await Promise.all(Array.from({length:4}, async () => { while (await k.advance(as('local-worker'))) {} }));
  assert.equal((await k.inspect(as('designer'), other)).outcome, 'New outcome');
  const paused = await k.inspect(as('designer'), run);
  assert.equal(paused.state, 'waiting');
  assert.equal(paused.version, 1);
  assert.deepEqual(paused.facts, {checklist:'equipment-handoff'});
  assert.deepEqual((await k.assigned(as('technician'))).map(t => t.node), ['verify']);
  assert.deepEqual(await k.assigned(as('peer')), []);
  await assert.rejects(k.complete(as('peer'), run, 'verify'), /unavailable/);
  await f.owner.query("DELETE FROM kernel.memberships WHERE tenant=$1 AND actor='technician'", [f.tenant]);
  await assert.rejects(k.complete(as('technician'), run, 'verify'), /denied/);
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'technician','provider')", [f.tenant]);
  const completed = await Promise.all([k.complete(as('technician'), run, 'verify'), k.complete(as('technician'), run, 'verify')]);
  assert.deepEqual(completed.sort(), [false,true]);
  assert.equal(await k.advance(as('local-worker')), true);
  assert.equal(await k.advance(as('local-worker')), false);
  const done = await k.inspect(as('designer'), run);
  assert.equal(done.state, 'completed');
  assert.equal(done.outcome, 'Receipt verified');
  assert.deepEqual(done.history.map(e => e.event), ['run.started','step.started','value.set','task.opened','task.completed','run.completed']);
  assert.equal(done.history[4].actor, 'technician');
  assert.ok(done.history.every(e => e.authority && e.cause && e.occurred_at));
});

test('publication validates graph, membership and revision, and concurrent starts deduplicate', async t => {
  const { kernel: k, as } = await setup(t);
  await assert.rejects(k.saveDraft(as('requester'), 'draft', checklist), /denied/);
  await k.saveDraft(as('designer'), 'draft', {});
  await assert.rejects(k.publish(as('designer'), 'draft', 1), /requires/);
  await assert.rejects(k.start(as('requester'), 'draft', 1, 'once'), /unavailable/);
  const bad = { ...checklist, nodes:checklist.nodes.map(n => n.type === 'humanTask' ? {...n, assignee:'absent'} : n) };
  await k.saveDraft(as('designer'), 'draft', bad, 1);
  await assert.rejects(k.publish(as('designer'), 'draft', 2), /eligible/);
  await assert.rejects(k.saveDraft(as('designer'), 'draft', checklist, 1), /Stale/);
  await k.saveDraft(as('designer'), 'draft', checklist, 2);
  await assert.rejects(k.publish(as('designer'), 'draft', 2), /Stale/);
  await Promise.all([k.publish(as('designer'), 'draft', 3), k.publish(as('designer'), 'draft', 3)]);
  const starts = await Promise.all(Array.from({length:8}, () => k.start(as('requester'), 'draft', 3, 'same')));
  assert.equal(new Set(starts).size, 1);
});

test('people see version numbers 1, 2, 3, also when the draft was saved many times', async t => {
  const { kernel: k, as } = await setup(t), designer = as('designer');
  let revision = 0;
  for (let i = 0; i < 3; i++) revision = await k.saveDraft(designer, 'numbers', checklist, revision);
  assert.equal(await k.publish(designer, 'numbers', revision), 3);
  await Promise.all([k.publish(designer, 'numbers', revision), k.publish(designer, 'numbers', revision)]);
  for (let i = 0; i < 2; i++) revision = await k.saveDraft(designer, 'numbers', checklist, revision);
  await k.publish(designer, 'numbers', revision);
  const versions = await k.versions(designer, 'numbers') as {version:number;number:number}[];
  assert.deepEqual(versions.map(v => [v.version, v.number]), [[5, 2], [3, 1]]);
  assert.equal(await k.versionNumber(designer, 'numbers', 5), 2);
  const studio = await k.studio(designer) as {drafts:{definition:string;numbers:Record<string,number>}[]};
  assert.deepEqual(studio.drafts.find(d => d.definition === 'numbers')?.numbers, {3:1, 5:2});
});

test('tenant boundaries hold in the command layer and on raw unfiltered application-role reads', async t => {
  const a = await setup(t), b = await setup(t);
  const run = await startChecklist(a);
  await assert.rejects(b.kernel.inspect(b.as('designer'), run), /unavailable/);
  await assert.rejects(b.kernel.start(b.as('requester'), 'handoff', 1, 'x'), /unavailable/);
  await assert.rejects(a.kernel.inspect(a.as('technician'), run), /denied/);
  while (await a.kernel.advance(a.as('local-worker'))) {}
  assert.deepEqual(await b.kernel.assigned(b.as('technician')), []);
  await assert.rejects(b.kernel.complete(b.as('technician'), run, 'verify'), /unavailable/);
  const client = await a.app.connect();
  try {
    const {rows:[role]} = await client.query('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user');
    assert.deepEqual(role, {rolsuper:false,rolbypassrls:false});
    assert.equal((await client.query('SELECT * FROM kernel.runs')).rowCount, 0);
    await client.query('BEGIN');
    await client.query("SELECT set_config('nouniq.tenant',$1,true)", [b.tenant]);
    assert.equal((await client.query('SELECT * FROM kernel.events')).rowCount, 0);
    await assert.rejects(client.query("INSERT INTO kernel.drafts VALUES($1,'foreign',1,'{}')", [a.tenant]), /row-level security/);
    await client.query('ROLLBACK');
    await assert.rejects(client.query("UPDATE kernel.versions SET graph='{}'"), /permission denied/);
    await assert.rejects(client.query('DELETE FROM kernel.events'), /permission denied/);
  } finally { client.release(); }
});

test('a replacement worker process discovers ready work after an offline human completion', async t => {
  const f = await setup(t);
  const run = await startChecklist(f);
  async function workUntil(state: string) {
    const child = spawn(process.execPath, [fileURLToPath(new URL('../src/worker.ts', import.meta.url))], {
      env: { DATABASE_URL: process.env.DATABASE_URL, WORKER_TENANT: f.tenant, WORKER_ACTOR: 'local-worker' },
      stdio: 'inherit'
    });
    const stopped = once(child, 'exit');
    try {
      for (let i=0; i<100; i++) {
        assert.equal(child.exitCode, null, 'Worker stays online');
        if ((await f.kernel.inspect(f.as('designer'), run)).state === state) return;
        await delay(50);
      }
      assert.fail('Worker did not reach ' + state);
    } finally {
      child.kill('SIGTERM');
      await stopped;
    }
  }
  await workUntil('waiting');
  await f.kernel.complete(f.as('technician'), run, 'verify');
  await workUntil('completed');
  assert.equal((await f.kernel.inspect(f.as('designer'), run)).outcome, 'Receipt verified');
});

test('loss of the database session between task creation and audit rolls back, then a fresh worker recovers', async t => {
  const f = await setup(t);
  const run = await startChecklist(f);
  const worker = f.as('local-worker');
  await f.kernel.advance(worker);
  await f.kernel.advance(worker);
  const blocker = await f.owner.connect();
  try {
    await blocker.query('BEGIN');
    await blocker.query('LOCK TABLE kernel.events IN ACCESS EXCLUSIVE MODE');
    const interrupted = f.kernel.advance(worker).then(() => null, (error: Error) => error);
    let pid: number | undefined;
    for (let i=0; i<100 && !pid; i++) {
      const waiting = await blocker.query(`SELECT pid FROM pg_stat_activity WHERE application_name=$1
        AND wait_event_type='Lock' AND query LIKE 'INSERT INTO kernel.events%'`, [f.tenant]);
      pid = waiting.rows[0]?.pid;
      if (!pid) { await blocker.query('SELECT pg_stat_clear_snapshot()'); await delay(30); }
    }
    assert.ok(pid, 'Worker reached the audit write while its task was uncommitted');
    await blocker.query('SELECT pg_terminate_backend($1)', [pid]);
    assert.ok(await interrupted instanceof Error);
  } finally { await blocker.query('ROLLBACK'); blocker.release(); }
  assert.deepEqual(await f.kernel.assigned(f.as('technician')), []);
  const before = await f.kernel.inspect(f.as('designer'), run);
  assert.equal(before.state, 'ready');
  assert.equal(before.node, 'verify');
  assert.equal(before.history.length, 3);
  assert.equal(await f.kernel.advance(worker), true);
  assert.equal((await f.kernel.assigned(f.as('technician'))).length, 1);
  await f.kernel.complete(f.as('technician'), run, 'verify');
  await f.kernel.advance(worker);
  assert.equal((await f.kernel.inspect(f.as('designer'), run)).outcome, 'Receipt verified');
});
