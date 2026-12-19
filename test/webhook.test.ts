import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHmac} from 'node:crypto';
import {createServer} from 'node:http';
import {fixture,checklist} from '../scripts/fixture.ts';
import {sendWebhook} from '../src/webhook.ts';
test('signed event delivery, independent receiver deduplication, subscription pause and operator recovery',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel,a=f.as('designer'),w=f.as('local-worker');
  const secret=randomBytes(32),seen=new Set<string>();let drop=true;
  const server=createServer(async(req,res)=>{
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const body=Buffer.concat(chunks).toString(),payload=JSON.parse(body);
    assert.equal(payload.event,'run.started');assert.equal(payload.workspace,f.tenant);
    assert.equal(req.headers['idempotency-key'],payload.id);
    assert.equal(req.headers['x-nouniq-signature'],createHmac('sha256',secret).update(req.headers['x-nouniq-timestamp']+'\n'+payload.id+'\n'+body).digest('hex'));
    seen.add(payload.id);if(drop){drop=false;req.socket.destroy();}else{res.writeHead(204);res.end();}
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
  const address=server.address();assert.ok(address && typeof address==='object');const port=address.port;
  const transport:typeof fetch=(_url,init)=>fetch('http://127.0.0.1:'+port,init),endpoint={url:'https://receiver.example/events',secret:secret.toString('hex')};
  await k.saveDraft(a,'Handoff',checklist);await k.publish(a,'Handoff',1);
  await assert.rejects(k.subscribe(f.as('requester'),'receiver','Handoff',['run.started']),/denied/);
  const {id}=await k.subscribe(a,'receiver','Handoff',['run.started']);await k.start(f.as('requester'),'Handoff',1,'1');
  await k.setWebhook(a,id,1,false);assert.equal(await k.claimWebhook(w),undefined);await k.setWebhook(a,id,2,true);
  const first=(await k.claimWebhook(w))!;const lost=await sendWebhook(first,endpoint,transport);assert.ok(lost.retryable);await k.finishWebhook(w,first,lost);
  assert.equal(await k.finishWebhook(w,first,lost),false);
  await f.owner.query('UPDATE kernel.webhook_deliveries SET due_at=now() WHERE tenant=$1 AND id=$2',[f.tenant,first.id]);
  const retry=(await k.claimWebhook(w))!;assert.equal(retry.id,first.id);
  await k.finishWebhook(w,retry,await sendWebhook(retry,undefined,transport));assert.equal((await k.webhooks(a)).deliveries[0].state,'blocked');
  await k.retryWebhook(a,first.id,2);const recovery=(await k.claimWebhook(w))!;
  await k.finishWebhook(w,recovery,await sendWebhook(recovery,endpoint,transport));assert.equal((await k.webhooks(a)).deliveries[0].state,'sent');
  assert.equal(seen.size,1);
});

test('delivery retries keep their ID across overlapping key windows and block invalid configuration',async()=>{
  const older={id:'old',secret:randomBytes(32).toString('hex'),from:'2026-01-01T00:00:00Z',until:'2026-02-03T00:00:00Z'};
  const newer={id:'new',secret:randomBytes(32).toString('hex'),from:'2026-02-01T00:00:00Z',until:'2026-03-01T00:00:00Z'};
  const endpoint={url:'https://receiver.example/events',keys:[newer,older],secret:older.secret};
  const job={id:'delivery-1',connection:'receiver',lease:'lease',cycle:1,payload:{event:'run.started'}};
  const observed:string[]=[],trusted=new Map([older,newer].map(k=>[k.id,k.secret]));
  const receive:typeof fetch=async(_url,init)=>{
    const headers=new Headers(init?.headers),id=headers.get('x-nouniq-key-id')!;
    const body=String(init?.body),delivery=JSON.parse(body).id;
    assert.equal(headers.get('idempotency-key'),delivery);
    assert.equal(delivery,job.id);
    const signed=[id,headers.get('x-nouniq-timestamp'),delivery,body].join('\n');
    assert.equal(headers.get('x-nouniq-signature'),createHmac('sha256',Buffer.from(trusted.get(id)!,'hex')).update(signed).digest('hex'));
    observed.push(id);
    return new Response(null,{status:observed.length===1?503:204});
  };
  const first=await sendWebhook(job,endpoint,receive,Date.parse('2026-01-31T23:59:59Z'));
  assert.equal(first.retryable,true);
  const boundary=Date.parse(newer.from);
  assert.equal((await sendWebhook({...job,cycle:2},endpoint,receive,boundary)).ok,true);
  for(const keys of [[],[older,older],[{...older,secret:'invalid'}],[{...newer,until:newer.from}],[older]]){
    const blocked=await sendWebhook(job,{...endpoint,keys},receive,Date.parse(older.until));
    assert.equal(blocked.ok,false);assert.equal(blocked.retryable,false);
  }
  assert.deepEqual(observed,['old','new']);
});
