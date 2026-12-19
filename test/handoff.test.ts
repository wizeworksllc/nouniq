import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { fixture, startChecklist } from '../scripts/fixture.ts';

test('internal notes survive transfer and completion with current access, private content and an ordered journal',async t=>{
  const f=await fixture(), outside=await fixture(), k=f.kernel, as=f.as;
  t.after(async()=>{await Promise.all([f.close(),outside.close()]);});
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'lead','manager')",[f.tenant]);
  const run=await startChecklist(f);
  while(await k.advance(as('local-worker'))) {}
  const [task]=await k.assigned(as('technician'));
  assert.ok(task.opened_at);
  assert.equal(task.assignment_revision,1);
  const id=randomUUID().toUpperCase(),body='Replacement unit reserved in cabinet 12.';
  const post=()=>k.addHandoffNote(as('technician'),'provider',run,'verify',1,id,body);
  assert.deepEqual((await Promise.all([post(),post()])).sort(),[false,true]);
  await assert.rejects(k.addHandoffNote(as('technician'),'provider',run,'verify',1,id,'Different text'),/Note changed/);
  await assert.rejects(k.addHandoffNote(as('technician'),'provider',run,'verify',1,randomUUID(),'  '),/characters/);
  await assert.rejects(k.handoff(as('requester'),'manager',run),/denied/);
  await assert.rejects(k.handoff(as('peer'),'provider',run),/unavailable/);
  await assert.rejects(outside.kernel.handoff(outside.as('technician'),'provider',run),/unavailable/);
  await k.reassignTask(as('lead'),run,'verify',1,'peer','Evening shift');
  await assert.rejects(post(),/unavailable/);
  await assert.rejects(k.handoff(as('technician'),'provider',run),/unavailable/);
  await assert.rejects(k.addHandoffNote(as('lead'),'manager',run,'verify',1,randomUUID(),'Outdated context'),/Assignment changed/);
  await k.addHandoffNote(as('lead'),'manager',run,'verify',2,randomUUID(),'Collect the signed receipt.');
  const entries=await k.handoff(as('peer'),'provider',run);
  assert.deepEqual(entries.map(e=>e.event),['task.note_added','task.reassigned','task.note_added']);
  assert.deepEqual([entries[1].previous_owner,entries[1].new_owner,entries[1].reason],['technician','peer','Evening shift']);
  assert.equal(entries[0].body,body);
  await Promise.all([k.handoff(as('peer'),'provider',run),k.handoff(as('peer'),'provider',run)]);
  const reads=(await f.owner.query("SELECT actor,cause FROM kernel.events WHERE tenant=$1 AND event='audit.handoff_viewed' AND node=$2",[f.tenant,run])).rows;
  assert.deepEqual(reads.map(r=>r.actor),['peer']);
  assert.equal(JSON.parse(reads[0].cause).count,3);
  assert.doesNotMatch(JSON.stringify(reads),/cabinet 12|Collect the signed|Evening shift/);
  const scoped=await f.app.connect();
  try {
    await scoped.query('BEGIN');
    await scoped.query("SELECT set_config('nouniq.tenant',$1,true)",[outside.tenant]);
    assert.equal((await scoped.query('SELECT * FROM kernel.handoff_notes WHERE run=$1',[run])).rowCount,0);
    assert.equal((await scoped.query("SELECT has_table_privilege(current_user,'kernel.handoff_notes','UPDATE') OR has_table_privilege(current_user,'kernel.handoff_notes','DELETE') AS editable")).rows[0].editable,false);
  } finally {await scoped.query('ROLLBACK');scoped.release();}
  assert.equal((await k.assigned(as('peer')))[0].opened_at.toISOString(),task.opened_at.toISOString());
  assert.doesNotMatch(JSON.stringify(await k.requestDetail(as('requester'),run)),/cabinet 12|task.note_added|Evening shift/);
  assert.doesNotMatch(JSON.stringify(await k.inspect(as('designer'),run)),/cabinet 12|Collect the signed/);
  await k.complete(as('peer'),run,'verify');
  while(await k.advance(as('local-worker'))) {}
  await assert.rejects(k.handoff(as('peer'),'provider',run),/unavailable/);
  await assert.rejects(k.addHandoffNote(as('lead'),'manager',run,'verify',2,randomUUID(),'Late note'),/unavailable/);
  assert.deepEqual(await k.handoff(as('lead'),'manager',run),entries);
});
