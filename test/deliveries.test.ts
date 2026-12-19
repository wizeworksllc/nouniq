import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { fixture } from '../scripts/fixture.ts';
import { receiptService } from '../src/receipt-service.ts';
import { sendReceipt } from '../src/send-receipt.ts';
import type { ReceiptScenario } from '../src/definition.ts';

async function setup(t:TestContext, scenario:ReceiptScenario) {
  const f=await fixture();
  t.after(async()=>{await f.close();});
  const directory=await mkdtemp(join(tmpdir(),'delivery-test-'));
  const file=join(directory,'receipts.db');
  const server=receiptService(file);
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  t.after(async()=>{
    await new Promise<void>(resolve=>server.close(()=>resolve()));
    await rm(directory,{recursive:true,force:true});
  });
  const endpoint='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/receipts';
  const k=f.kernel, admin=f.as('designer'), worker=f.as('local-worker');
  const graph={nodes:[{id:'s',type:'start'},{id:'receipt',type:'issueReceipt',scenario},{id:'e',type:'end',outcome:'Receipt confirmed'}],
    edges:[{from:'s',to:'receipt'},{from:'receipt',to:'e'}]};
  await k.saveDraft(admin,'Receipt',graph);
  await k.publish(admin,'Receipt',1);
  const run=await k.start(f.as('requester'),'Receipt',1,'once');
  while(await k.advance(worker)) {}
  async function due() {await f.owner.query("UPDATE kernel.deliveries SET due_at=now()-interval '1 second' WHERE tenant=$1",[f.tenant]);}
  function count() {
    const db=new DatabaseSync(file,{readOnly:true});
    try {return db.prepare('SELECT count(*) AS n FROM receipts').get()!.n;} finally {db.close();}
  }
  return {f,k,admin,worker,run,endpoint,due,count};
}

test('an expired worker lease replays the same receipt and rejects a stale acknowledgement',async t=>{
  const {k,admin,worker,run,endpoint,due,count}=await setup(t,'normal');
  const attempts=await Promise.all([k.claimDelivery(worker),k.claimDelivery(worker)]);
  const first=attempts.find(Boolean)!;assert.equal(attempts.filter(Boolean).length,1);
  const ack=await sendReceipt(first,endpoint);
  assert.ok('receipt' in ack);
  assert.equal((await k.inspect(admin,run)).state,'waiting');
  await due();
  const second=(await k.claimDelivery(worker))!;
  assert.equal(second.id,first.id);assert.notEqual(second.lease,first.lease);
  assert.equal(await k.settleDelivery(worker,first,ack),false);
  const replay=await sendReceipt(second,endpoint);
  assert.deepEqual(ack,replay);
  assert.equal(await k.settleDelivery(worker,second,replay),true);
  assert.equal(await k.settleDelivery(worker,second,replay),false);
  assert.equal(count(),1);
  await k.advance(worker);
  assert.equal((await k.inspect(admin,run)).outcome,'Receipt confirmed');
});

test('three abandoned leases leave a visible recovery item and invalidate the final worker',async t=>{
  const {k,worker,admin,run,due}=await setup(t,'normal');
  let last=null;
  for(let i=0;i<3;i++) {last=await k.claimDelivery(worker);assert.ok(last);await due();}
  assert.equal(await k.claimDelivery(worker),null);
  assert.equal((await k.deliveries(admin))[0].state,'blocked');
  assert.equal(await k.settleDelivery(worker,last!,{problem:'Late timeout',retryable:true}),false);
  assert.equal((await k.inspect(admin,run)).outcome,null);
});

test('three ambiguous acknowledgements block progress until a scoped, audited retry confirms the original receipt',async t=>{
  const {f,k,admin,worker,run,endpoint,due,count}=await setup(t,'recovery-drill');
  for(let n=0;n<3;n++) {
    const claim=(await k.claimDelivery(worker))!;
    await k.settleDelivery(worker,claim,await sendReceipt(claim,endpoint));
    assert.equal(await k.claimDelivery(worker),null);
    await due();
  }
  const [blocked]=await k.deliveries(admin);
  assert.equal(blocked.state,'blocked');
  assert.equal(blocked.attempts,3);
  assert.equal(count(),1);
  assert.equal(await k.advance(worker),false);
  assert.equal((await k.requests(f.as('requester'))).runs[0].delivery,'blocked');
  await assert.rejects(k.retryDelivery(f.as('requester'),blocked.id,3,'retry'),/Access denied/);
  const other=await fixture();
  t.after(async()=>{await other.close();});
  assert.deepEqual(await other.kernel.deliveries(other.as('designer')),[]);
  assert.equal(await other.kernel.retryDelivery(other.as('designer'),blocked.id,3,'retry'),false);
  assert.equal(await k.retryDelivery(admin,blocked.id,2,'old state'),false);
  assert.equal(await k.retryDelivery(admin,blocked.id,3,'Receiver can confirm'),true);
  assert.equal(await k.retryDelivery(admin,blocked.id,3,'repeat click'),false);
  const fourth=(await k.claimDelivery(worker))!;
  await k.settleDelivery(worker,fourth,await sendReceipt(fourth,endpoint));
  await k.advance(worker);
  const done=await k.inspect(admin,run);
  assert.equal(done.outcome,'Receipt confirmed');
  assert.ok(done.history.some(e=>e.event==='delivery.retry_requested' && e.actor===admin.actor && e.cause==='Receiver can confirm'));
  assert.equal((await k.deliveries(admin))[0].attempts,4);
  assert.equal(count(),1);
});
