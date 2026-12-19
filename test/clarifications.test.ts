import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { checklist,fixture,startChecklist } from '../scripts/fixture.ts';

test('a follow-up waits for its requester, survives a handoff and keeps message bodies out of audit',async t=>{
  const f=await fixture(), k=f.kernel, as=f.as;
  t.after(()=>f.close());
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'manager','manager'),($1,'other','initiator')",[f.tenant]);
  const run=await startChecklist(f), id=randomUUID(), node='verify';
  while(await k.advance(as('local-worker'))) {}
  await assert.rejects(k.ask(as('peer'),run,node,id,'Which room?'),/unavailable/);
  const asks=await Promise.all([0,1].map(()=>k.ask(as('technician'),run,node,id,'Which room?')));
  assert.equal(asks.filter(Boolean).length,1);
  await assert.rejects(k.ask(as('technician'),run,node,randomUUID(),'Other?'),/changed/);
  assert.equal((await k.requests(as('requester'))).runs[0].needs_reply,true);
  await assert.rejects(k.complete(as('technician'),run,node),/Waiting/);
  await assert.rejects(k.reply(as('other'),run,node,id,'Workshop'),/unavailable/);
  await k.reassignTask(as('manager'),run,node,1,'peer','Coverage');
  const [entry]=(await k.assigned(as('peer')))[0].clarifications;
  assert.equal(entry.question,'Which room?');
  const replies=await Promise.all([0,1].map(()=>k.reply(as('requester'),run,node,id,'Workshop')));
  assert.equal(replies.filter(Boolean).length,1);
  await assert.rejects(k.reply(as('requester'),run,node,id,'Other room'),/already recorded/);
  assert.equal((await k.assigned(as('peer')))[0].clarifications[0].answer,'Workshop');
  await k.complete(as('peer'),run,node);
  await assert.rejects(k.ask(as('peer'),run,node,randomUUID(),'More?'),/unavailable/);
  while(await k.advance(as('local-worker'))) {}
  assert.equal((await k.requestDetail(as('requester'),run)).clarifications[0].answer,'Workshop');
  const history=JSON.stringify((await k.inspect(as('designer'),run)).history);
  assert.ok(!history.includes('Which room?') && !history.includes('Workshop'));
});

test('assigned providers can remind once or withdraw a question and resume the clock without inventing a response',async t=>{
  const f=await fixture(),k=f.kernel,as=f.as;
  t.after(f.close);
  const provider=as('technician'),requester=as('requester'),designer=as('designer'),worker=as('local-worker');
  const graph={...checklist,nodes:checklist.nodes.map(n=>n.type==='humanTask'?
    {...n,deadline:{minutes:60,calendar:'elapsed' as const,zone:'UTC',pauseOnReply:true}}:n)};
  await k.saveDraft(designer,'Equipment receipt',graph);await k.publish(designer,'Equipment receipt',1);
  const run=await k.start(requester,'Equipment receipt',1,'clarify'),node='verify',id=randomUUID();
  while(await k.advance(worker)){}
  await k.ask(provider,run,node,id,'What is the model?');
  const follow=(action:'remind'|'withdraw')=>k.followQuestion(provider,run,node,id,1,action);
  await assert.rejects(k.followQuestion(as('peer'),run,node,id,1,'remind'),/unavailable/);
  await assert.rejects(k.followQuestion(provider,run,node,id,2,'withdraw'),/unavailable/);
  assert.equal((await Promise.all([follow('remind'),follow('remind')])).filter(Boolean).length,1);
  assert.equal((await k.inbox(requester,'initiator')).filter(n=>n.event==='information.reminded').length,1);
  assert.ok((await k.assigned(provider))[0].deadline_paused);
  assert.equal((await Promise.all([follow('withdraw'),follow('withdraw')])).filter(Boolean).length,1);
  await assert.rejects(follow('remind'),/withdrawn/);
  await assert.rejects(k.reply(requester,run,node,id,'Old response'),/withdrew/);
  const task=(await k.assigned(provider))[0];
  assert.ok(task.due_at&&!task.deadline_paused);
  assert.ok(task.clarifications[0].withdrawn_at&&task.clarifications[0].reminded_at);
  assert.equal(task.clarifications[0].answer,null);
  assert.equal((await k.requests(requester)).runs[0].needs_reply,false);
  const confirmation=randomUUID();
  await k.ask(provider,run,node,confirmation,'Did this resolve it?',true);
  await assert.rejects(k.followQuestion(provider,run,node,confirmation,1,'withdraw'),/ordinary question/);
  await k.followQuestion(provider,run,node,confirmation,1,'remind');
  const review=await k.noResponseReview(provider,run,node,confirmation,1,randomUUID());
  await assert.rejects(k.replyReport(provider,30),/Access denied/);
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'manager','manager')",[f.tenant]);
  const [pending]=await k.replyReport(as('manager'),30);
  assert.equal(pending.asked,2);assert.equal(pending.other,1);assert.equal(pending.waiting,1);assert.equal(pending.closed,0);
  assert.equal(pending.pending[0].run,run);assert.ok(pending.pending[0].reminded);
  assert.ok(!JSON.stringify(pending).includes('Did this resolve it?'));
  assert.equal((await k.requestDetail(requester,run)).withdrawal.id,review.id);
  await assert.rejects(k.complete(provider,run,node),/Waiting/);
  await k.reply(requester,run,node,confirmation,'Yes','confirmed');
  const [replied]=await k.replyReport(as('manager'),30);
  assert.equal(replied.answered,1);assert.equal(replied.after_reminder,1);assert.equal(replied.closed,0);assert.equal(replied.waiting,0);
  assert.equal((await k.requestDetail(requester,run)).withdrawal.state,'superseded');
  await assert.rejects(k.followQuestion(provider,run,node,confirmation,1,'remind'),/latest conversation/);
  await k.complete(provider,run,node);
  while(await k.advance(worker)){}
  const history=(await k.inspect(designer,run)).history;
  assert.equal(history.filter(e=>e.event==='information.received').length,1);
  assert.equal(history.filter(e=>e.event==='deadline.resumed').length,2);
  assert.ok(!JSON.stringify(history).includes('What is the model?'));
});
