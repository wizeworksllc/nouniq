import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { checklist,fixture } from '../scripts/fixture.ts';
import { validate } from '../src/definition.ts';
import { parseFiles } from '../src/attachments.ts';

const file=(name='note.txt',text='Local test evidence')=>({id:randomUUID(),name,data:Buffer.from(text).toString('base64')});

test('attachments commit with intake, enforce limits and follow current ownership through reassignment',async t=>{
  const f=await fixture(),other=await fixture(), k=f.kernel,as=f.as;
  t.after(async()=>{await Promise.all([f.close(),other.close()]);});
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'manager','manager'),($1,'second','initiator')",[f.tenant]);
  await k.saveDraft(as('designer'),'Handoff',checklist);await k.publish(as('designer'),'Handoff',1);
  const item=file();
  assert.throws(()=>parseFiles([file('invalid.png')]));
  assert.throws(()=>parseFiles([file('../note.txt')]));
  assert.throws(()=>parseFiles([file('large.txt','x'.repeat(10*1024*1024+1))]));
  assert.throws(()=>parseFiles([item,item]));
  await assert.rejects(k.start(as('requester'),'Handoff',1,'first',{},[file('bad.pdf')]),/matching extension/);
  assert.equal((await k.requests(as('requester'))).runs.length,0);
  const start=()=>k.start(as('requester'),'Handoff',1,'first',{},[item]);
  const [run,duplicate]=await Promise.all([start(),start()]);assert.equal(duplicate,run);
  await assert.rejects(k.start(as('requester'),'Handoff',1,'first',{},[]),/conflicts/);
  await assert.rejects(k.getFile(as('second'),run,'initiator',item.id),/unavailable/);
  await assert.rejects(other.kernel.getFile(other.as('requester'),run,'initiator',item.id),/unavailable/);
  while(await k.advance(as('local-worker'))) {}
  const attached=file('handoff.txt');
  assert.equal(await k.addFile(as('technician'),run,'provider',attached),true);
  assert.equal(await k.addFile(as('technician'),run,'provider',attached),false);
  await k.reassignTask(as('manager'),run,'verify',1,'peer','Transfer');
  await assert.rejects(k.getFile(as('technician'),run,'provider',item.id),/unavailable/);
  const read=await k.getFile(as('peer'),run,'provider',attached.id);
  assert.equal(read.bytes.toString(),'Local test evidence');
  const additions=await Promise.allSettled(Array.from({length:10},()=>k.addFile(as('requester'),run,'initiator',file())));
  assert.equal(additions.filter(a=>a.status==='fulfilled').length,8);
  assert.equal((await k.listFiles(as('requester'),run,'initiator')).length,10);
  await k.complete(as('peer'),run,'verify');while(await k.advance(as('local-worker'))) {}
  await assert.rejects(k.addFile(as('requester'),run,'initiator',file()),/closed/);
  assert.equal((await k.getFile(as('requester'),run,'initiator',item.id)).name,item.name);
  const authorized=(await k.inspect(as('designer'),run)).history.filter(e=>e.event==='attachment.download_authorized');
  assert.ok(authorized.some(e=>e.actor==='peer'&&e.cause===attached.id));
  assert.ok(authorized.some(e=>e.actor==='requester'&&e.cause===item.id));
  assert.ok(!authorized.some(e=>e.actor==='technician'));
});

test('business deadlines cross weekends and daylight-saving boundaries in the chosen zone',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const due=async(opened:string,minutes:number,calendar:string)=>(await f.app.query(
    "SELECT kernel.deadline($1,$2,$3,'America/Los_Angeles') AS due",[opened,minutes,calendar])).rows[0].due.toISOString();
  assert.equal(await due('2026-03-07T00:30:00Z',90,'weekdays'),'2026-03-09T17:00:00.000Z');
  assert.equal(await due('2026-10-30T23:30:00Z',90,'weekdays'),'2026-11-02T18:00:00.000Z');
  assert.equal(await due('2026-03-07T00:30:00Z',90,'elapsed'),'2026-03-07T02:00:00.000Z');
});

test('overdue work escalates once, preserves the assigned person and queues manager mail in the same transaction',async t=>{
  const f=await fixture(),k=f.kernel,as=f.as;t.after(()=>f.close());
  const graph={...checklist,nodes:checklist.nodes.map(n=>n.type==='humanTask'?{...n,deadline:{minutes:1,calendar:'elapsed',zone:'UTC'}}:n)};
  assert.throws(()=>validate({...graph,nodes:graph.nodes.map(n=>n.type==='humanTask'?{...n,deadline:{minutes:-1}}:n)}));
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'m','manager')",[f.tenant]);
  await k.saveDraft(as('designer'),'Handoff',graph);await k.publish(as('designer'),'Handoff',1);
  const run=await k.start(as('requester'),'Handoff',1,'due');while(await k.advance(as('local-worker'))) {}
  const [task]=await k.assigned(as('technician'));assert.ok(task.due_at);assert.equal(task.escalated_at,null);
  assert.equal(await k.escalate(as('local-worker')),false);
  await f.owner.query("UPDATE kernel.tasks SET due_at=now()-interval '1 minute' WHERE tenant=$1",[f.tenant]);
  await assert.rejects(k.escalate(as('m')),/denied/);
  const results=await Promise.all([k.escalate(as('local-worker')),k.escalate(as('local-worker'))]);
  assert.equal(results.filter(Boolean).length,1);
  assert.ok((await k.operations(as('m')))[0].escalated_at);
  assert.equal((await k.inspect(as('designer'),run)).history.filter(e=>e.event==='task.escalated').length,1);
  assert.equal(((await k.mailHistory(as('designer'))).rows).filter(e=>e.event==='task.escalated').length,1);
  await k.complete(as('technician'),run,'verify');assert.equal(await k.escalate(as('local-worker')),false);
});

test('mail leases fence stale acknowledgements and exhaustion supports an audited retry with a stable ID',async t=>{
  const f=await fixture(), k=f.kernel, as=f.as;t.after(()=>f.close());
  await k.saveDraft(as('designer'),'Handoff',checklist);await k.publish(as('designer'),'Handoff',1);
  const run=await k.start(as('requester'),'Handoff',1,'mail');
  const worker=as('local-worker');
  const first=await k.claimMail(worker);assert.ok(first);assert.equal(first.recipient_email,null);
  assert.equal(await k.claimMail(worker),null);
  for(let i=0;i<2;i++) {
    await f.owner.query("UPDATE kernel.mail SET due_at=now()-interval '1 second' WHERE tenant=$1",[f.tenant]);
    const next=await k.claimMail(worker);assert.ok(next);assert.equal(next.id,first.id);
    assert.equal(await k.finishMail(worker,first,'sent'),false);
    assert.equal(await k.finishMail(worker,next,'failed'),true);
  }
  const [blocked]=(await k.mailHistory(as('designer'))).rows;assert.equal(blocked.state,'blocked');assert.equal(blocked.attempts,3);
  await assert.rejects(k.retryMail(as('requester'),blocked.id,3),/denied/);
  assert.equal(await k.retryMail(as('designer'),blocked.id,2),false);
  assert.equal(await k.retryMail(as('designer'),blocked.id,3),true);
  const retry=await k.claimMail(worker);assert.ok(retry);assert.equal(retry.id,first.id);
  await k.finishMail(worker,retry,'suppressed');
  assert.equal(((await k.mailHistory(as('designer'))).rows)[0].state,'suppressed');
  assert.equal((await k.inspect(as('designer'),run)).history.at(-1)?.event,'mail.retry_requested');
});

test('gateway delivery evidence fences a stale lease and preserves later or conflicting terminal reports',async t=>{
  const f=await fixture(),other=await fixture(),k=f.kernel,as=f.as;
  t.after(async()=>{await Promise.all([f.close(),other.close()]);});
  await k.saveDraft(as('designer'),'Handoff',checklist);await k.publish(as('designer'),'Handoff',1);
  const run=await k.start(as('requester'),'Handoff',1,'notify');
  const [m]=(await k.mailHistory(as('designer'))).rows;
  const found=await k.mailHistory(as('designer'),'all',9,m.run);assert.ok(found.matched>0&&found.page===0&&found.rows.every(r=>r.run===m.run),'A search finds the emails of one request');
  assert.deepEqual(await k.mailHistory(as('designer'),'all',0,'no such person'),{matched:0,page:0,rows:[]});
  const report=(e:string,state:'bounced'|'delayed'|'delivered',code:string)=>k.mailReport(as('designer'),'gateway',e,m.id,state,code);
  await assert.rejects(report('early','delayed','4.0.0'),/unavailable/);
  const claim=await k.claimMail(as('local-worker'));assert.ok(claim);
  await assert.rejects(other.kernel.mailReport(other.as('designer'),'gateway','1',m.id,'bounced','5.1.1'),/unavailable/);
  await assert.rejects(k.mailReport(as('requester'),'gateway','1',m.id,'bounced','5.1.1'),/denied/);
  const both=await Promise.all([report('1','delayed','4.2.1'),report('1','delayed','4.2.1')]);
  assert.deepEqual(both.map(r=>r.recorded).sort(),[false,true]);
  assert.equal(await k.finishMail(as('local-worker'),claim,'failed'),false);
  assert.equal(await k.claimMail(as('local-worker')),null);
  await assert.rejects(report('1','bounced','5.1.1'),/different details/);
  await report('2','bounced','5.1.1');await report('3','delayed','4.2.0');
  const [bounced]=(await k.mailHistory(as('designer'),'bounced')).rows;
  assert.equal(bounced.id,claim.id);assert.equal(bounced.state,'sent');assert.equal(bounced.reports.length,3);
  assert.deepEqual((await k.mailHistory(as('designer'),'delayed')).rows,[]);
  await report('4','delivered','2.0.0');
  assert.equal(((await k.mailHistory(as('designer'),'conflicting')).rows)[0].id,m.id);
  const h=(await k.inspect(as('designer'),run)).history.filter(e=>e.event.startsWith('mail.'));
  assert.equal(h.length,4);
});

test('published holidays and requester pauses preserve the remaining working allowance',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const policy={minutes:90,calendar:'weekdays',zone:'America/Los_Angeles',holidays:['2026-03-09'],pauseOnReply:true};
  const range=(await f.app.query(`SELECT kernel.working_deadline('2026-03-07T00:30:00Z',interval '90 minutes',$1) AS due,
    extract(epoch FROM kernel.working_time('2026-03-07T00:30:00Z','2026-03-10T17:00:00Z',$1))::int AS seconds`,[policy])).rows[0];
  assert.equal(range.due.toISOString(),'2026-03-10T17:00:00.000Z');assert.equal(range.seconds,5400);
  const graph={...checklist,nodes:checklist.nodes.map(n=>n.type==='humanTask'?{...n,deadline:policy}:n)};
  const a=f.as('designer'),p=f.as('technician'),r=f.as('requester'),w=f.as('local-worker');
  await k.saveDraft(a,'Scheduled hours',graph);await k.publish(a,'Scheduled hours',1);const run=await k.start(r,'Scheduled hours',1,'calendar');
  while(await k.advance(w)){}const question=randomUUID();
  await k.ask(p,run,'verify',question,'Ready?');const [paused]=await k.assigned(p);
  assert.equal(paused.deadline_paused,true);assert.equal(paused.due_at,null);assert.equal(await k.escalate(w),false);
  await k.reply(r,run,'verify',question,'Yes');assert.ok((await k.assigned(p))[0].due_at);
  await k.reply(r,run,'verify',question,'Yes');const history=(await k.inspect(a,run)).history;
  assert.equal(history.filter(e=>e.event==='deadline.resumed').length,1);
});
