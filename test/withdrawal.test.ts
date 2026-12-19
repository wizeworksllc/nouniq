import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';

test('a reviewed withdrawal closes open branches and preserves finished work and the requester decision',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Administrator','Withdrawal review');
  const who=(actor:string)=>({tenant,actor}),a=who('admin'),r=who('starter'),manager=who('supervisor'),worker=who('local-worker');
  for(const [actor,role] of [['starter','initiator'],['colleague','initiator'],['supervisor','manager'],['it','provider']] as const)
    await k.join(actor,actor,(await k.invite(a,role)).code);
  await k.installOnboarding(a,randomUUID(),{name:'New hire',owners:Array(3).fill('provider/it'),manager:'supervisor'});
  const run=await k.start(r,'New hire',1,'hire',{newHire:'Sam',firstDay:'2027-02-01'});
  const drain=async()=>{while(await k.advance(worker)){}};
  await drain();
  const tasks=await k.assigned(who('it'));assert.equal(tasks.length,3);
  const id=randomUUID(),reason='Start date cancelled';
  await assert.rejects(k.requestWithdrawal(who('colleague'),run,id,reason),/unavailable/);
  await assert.rejects(k.requestWithdrawal(r,tasks[0].run,id,reason),/unavailable/);
  await k.requestWithdrawal(r,run,id,reason);
  await k.requestWithdrawal(r,run,id,reason);
  await assert.rejects(k.requestWithdrawal(r,run,randomUUID(),reason),/already under review/);
  await assert.rejects(k.withdrawalReview(r,id),/denied/);
  const prior=await k.withdrawalReview(manager,id);
  assert.equal(prior.runs.length,4);assert.equal(prior.effects.length,3);
  await k.complete(who('it'),tasks[0].run,tasks[0].node);await drain();
  await assert.rejects(k.resolveWithdrawal(manager,id,true,prior.token,'Reviewed'),/Work changed/);
  assert.equal((await k.pendingWithdrawals(manager)).length,1);
  const review=await k.withdrawalReview(manager,id);
  await k.resolveWithdrawal(manager,id,true,review.token,'Equipment accounted for');
  await k.resolveWithdrawal(manager,id,true,review.token,'Equipment accounted for');
  assert.equal((await k.pendingWithdrawals(manager)).length,0);
  assert.equal((await k.inspect(a,run)).state,'cancelled');
  assert.equal((await k.inspect(a,tasks[0].run)).state,'completed');
  assert.equal((await k.inspect(a,tasks[1].run)).state,'cancelled');
  assert.equal((await k.assigned(who('it'))).length,0);
  await assert.rejects(k.complete(who('it'),tasks[1].run,tasks[1].node));
  await drain();
  assert.equal((await k.serviceReport(manager)).find(x=>x.definition==='New hire')?.withdrawn,1);
  assert.deepEqual((await k.inbox(r,'initiator')).filter(x=>x.run===run).map(x=>x.event),['run.cancelled']);
  assert.ok(!(await k.inbox(who('it'),'provider')).some(x=>x.run===tasks[1].run));
  assert.equal((await k.requestDetail(r,run)).withdrawal.resolution,'Equipment accounted for');
});

test('external delivery must settle before withdrawal, and a declined review can be reopened or overtaken by completion',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'manager','manager')",[f.tenant]);
  const admin=f.as('designer'),r=f.as('requester'),worker=f.as('local-worker'),manager=f.as('manager');
  await k.saveDraft(admin,'Receipt',{nodes:[{id:'s',type:'start'},{id:'receipt',type:'issueReceipt',scenario:'normal'},{id:'e',type:'end',outcome:'Delivered'}],edges:[{from:'s',to:'receipt'},{from:'receipt',to:'e'}]});
  await k.publish(admin,'Receipt',1);
  for(const close of [false,true]){
    const run=await k.start(r,'Receipt',1,randomUUID());while(await k.advance(worker)){}
    const original=randomUUID();await k.requestWithdrawal(r,run,original,'Review delivery');
    await k.resolveWithdrawal(manager,original,false,'','Confirm dispatch first');
    const id=randomUUID();await k.requestWithdrawal(r,run,id,'Confirm disposition');
    const claim=await k.claimDelivery(worker);assert.ok(claim);
    const pending=await k.withdrawalReview(manager,id);assert.ok(pending.sending);
    await assert.rejects(k.resolveWithdrawal(manager,id,true,pending.token,'Checked'),/in flight/);
    await k.settleDelivery(worker,claim,{receipt:randomUUID()});
    if(close){
      const settled=await k.withdrawalReview(manager,id);
      assert.equal(settled.effects[0].state,'confirmed');
      await k.resolveWithdrawal(manager,id,true,settled.token,'Receipt acknowledged');
    }else{
      while(await k.advance(worker)){}
      assert.equal((await k.requestDetail(r,run)).withdrawal.state,'superseded');
    }
    assert.equal((await k.pendingWithdrawals(manager)).length,0);
  }
});

test('a manager assigns reconciliations for reviewed effects and only the provider can attest to the disposition',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Administrator','Reconciliation');
  const who=(actor:string)=>({tenant,actor}),admin=who('admin'),manager=who('manager'),requester=who('requester'),worker=who('local-worker');
  for(const [actor,role] of [['manager','manager'],['requester','initiator'],['tech','provider'],['other','provider']] as const)
    await k.join(actor,actor,(await k.invite(admin,role)).code);
  const drain=async()=>{while(await k.advance(worker)){}};
  await k.installOnboarding(admin,randomUUID(),{name:'New hire',owners:Array(3).fill('provider/tech'),manager:'manager'});
  const run=await k.start(requester,'New hire',1,'hire',{newHire:'Lee',firstDay:'2027-01-04'});
  await drain();const [done,open]=await k.assigned(who('tech'));
  await k.complete(who('tech'),done.run,done.node);await drain();
  const id=randomUUID();await k.requestWithdrawal(requester,run,id,'Start revoked');
  const {token}=await k.withdrawalReview(manager,id),assign={run:done.run,node:done.node,kind:'humanTask',provider:'other',instructions:'Verify the device return against receipt 44.'};
  const resolve=(tasks:typeof assign[])=>k.resolveWithdrawal(manager,id,true,token,'Department work stopped.',tasks);
  await assert.rejects(resolve([{...assign,run:open.run}]),/effect/);
  await assert.rejects(resolve([{...assign,provider:'requester'}]),/provider/);
  await assert.rejects(resolve([assign,assign]),/effect/);
  assert.equal((await k.pendingWithdrawals(manager)).length,1);
  await resolve([assign]);await resolve([assign]);
  await assert.rejects(resolve([]),/different follow-up/);await drain();
  const tasks=await k.assigned(who('other'));assert.equal(tasks.length,1);const task=tasks[0];
  assert.equal(task.reconciliation.run,done.run);assert.equal(task.reconciliation.node,done.node);assert.equal(task.reconciliation.kind,'humanTask');assert.equal(task.instructions,assign.instructions);
  await assert.rejects(k.withdrawalFollowups(requester,0),/denied/);
  await assert.rejects(k.complete(who('tech'),task.run,task.node,undefined,{disposition:'reversed',evidence:'Checked'}),/unavailable/);
  await assert.rejects(k.complete(who('other'),task.run,task.node),/Record what happened/);
  const report={disposition:'reversed' as const,evidence:'Receipt 44 reconciled in inventory.'};
  assert.equal(await k.complete(who('other'),task.run,task.node,undefined,report),true);
  assert.equal(await k.complete(who('other'),task.run,task.node,undefined,report),false);
  await assert.rejects(k.complete(who('other'),task.run,task.node,undefined,{...report,evidence:'Changed evidence'}),/different disposition/);
  await drain();const details=await k.requestDetail(requester,run);
  assert.deepEqual(details.followups,[{kind:'humanTask',state:'completed',disposition:'reversed'}]);
  assert.ok(!JSON.stringify(details).includes(report.evidence));assert.ok(!JSON.stringify(details).includes(assign.instructions));
  const history=(await k.withdrawalFollowups(manager,0)).rows;
  assert.equal(history.length,1);assert.equal('evidence' in history[0],false);
  await assert.rejects(k.withdrawalEvidence(requester,task.run),/denied/);
  assert.equal((await k.withdrawalEvidence(manager,task.run)).evidence,report.evidence);
  const viewed=(await k.inspect(admin,task.run)).history.filter(e=>e.event==='withdrawal.evidence_viewed');
  assert.equal(viewed.length,1);assert.equal(viewed[0].actor,'manager');assert.ok(!JSON.stringify(viewed).includes(report.evidence));assert.equal(history[0].reporter,'other');
  assert.equal((await k.inspect(admin,run)).state,'cancelled');
});
