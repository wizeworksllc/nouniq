import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {fixture} from '../scripts/fixture.ts';
import {inboundRequest,type InboundSource} from '../src/inbound.ts';
test('signed mail intake routes attachments, rejects unverified senders, deduplicates and binds replies to the exact outbound question',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel,{tenant}=await k.createWorkspace('admin','Admin','Email');
  const a={tenant,actor:'admin'},r={tenant,actor:'requester'},other={tenant,actor:'other'};
  await k.join(r.actor,'Requester',(await k.invite(a,'initiator')).code);await k.join(other.actor,'Other',(await k.invite(a,'initiator')).code);
  const secret=randomBytes(32),source:InboundSource={kind:'mail',secret:secret.toString('hex'),tenant,mailbox:'help@example.test',
    senders:{'person@example.test':r.actor,'other@example.test':other.actor}};
  const path='/api/v1/sources/gateway/mail';
  const server=createServer(async(req,res)=>{
    try{const result=await inboundRequest(req,path,k,async()=>source);res.writeHead(result.status);res.end(JSON.stringify(result.value));}
    catch(e){res.writeHead(400);res.end(JSON.stringify({error:(e as Error).message}));}
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
  const addr=server.address();assert.ok(addr && typeof addr==='object');const url='http://127.0.0.1:'+addr.port+path;
  const message={messageId:'email-1',from:'person@example.test',to:source.mailbox,authenticated:true,automatic:false,subject:'Desk repair',body:'A fixture is loose.'};
  async function send(data:Record<string,unknown>){const raw=JSON.stringify(data),stamp=String(Math.floor(Date.now()/1000));
    const sig=createHmac('sha256',secret).update(stamp+'\nPOST\n'+path+'\n'+raw).digest('hex');
    const reply=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-nouniq-timestamp':stamp,'x-nouniq-signature':sig},body:raw});
    return {code:reply.status,value:await reply.json()};}
  assert.equal((await send({...message,authenticated:false})).code,401);
  assert.equal((await send({...message,from:'unknown@example.test'})).code,401);
  assert.equal((await send({...message,automatic:true})).value.ignored,true);
  source.reviewActor=a.actor;
  const pending={...message,messageId:'gateway-review-1'};
  const held=await send({...pending,authenticated:false});
  assert.equal(held.code,202);assert.equal(held.value.state,'held');
  assert.equal((await send(pending)).value.review,held.value.review);
  const initial=(await k.mailReviews(a)).rows[0];assert.equal(initial.id,held.value.review);
  assert.equal(JSON.stringify(initial).includes(pending.body),false);
  const change={id:initial.id,revision:initial.revision,action:'retry' as const,note:'Gateway revalidated the sender.'};
  await assert.rejects(k.mailReviews(other,change),/denied/);
  await k.mailReviews(a,change);
  await assert.rejects(k.mailReviews(a,change),/changed/);
  const accepted=await send(pending);assert.equal(accepted.code,200);assert.ok(accepted.value.run);
  assert.equal((await send(pending)).value.run,accepted.value.run);
  const received=(await k.mailReviews(a,undefined,'received')).rows[0];assert.equal(received.id,initial.id);
  const invalid={...message,messageId:'gateway-review-2',files:[{id:randomUUID(),name:'invalid.txt',data:'AAAA'}]};
  const bad=await send(invalid);assert.equal(bad.code,202);
  const unsafe=(await k.mailReviews(a)).rows[0];assert.equal(unsafe.reason,'Attachment failed intake checks');
  await k.mailReviews(a,{...change,id:unsafe.id,revision:unsafe.revision,action:'dismissed'});
  assert.equal((await send({...invalid,files:[]})).value.state,'dismissed');
  delete source.reviewActor;
  const first=await send(message);assert.equal(first.code,200);const run=first.value.run;
  assert.equal((await send(message)).value.run,run);assert.equal((await send({...message,body:'Changed'})).code,400);
  while(await k.advance({tenant,actor:'local-worker'})){}
  await k.reassignTask(a,run,'fulfill',1,a.actor,'Facilities coverage');
  const question=randomUUID();
  await k.ask(a,run,'fulfill',question,'Which room?');
  await k.followQuestion(a,run,'fulfill',question,2,'remind');
  const reminder=(await k.inbox(r,'initiator')).find(m=>m.event==='information.reminded');
  const notification=(await k.inbox(r,'initiator')).find(m=>m.event==='information.requested');
  const reply={...message,messageId:'email-2',subject:'Re: Desk repair',inReplyTo:'<'+notification.id+'@nouniq.test>',body:'Room B',
    files:[{id:randomUUID(),name:'directions.txt',data:Buffer.from('Room B').toString('base64')}]};
  assert.equal((await send({...reply,from:'other@example.test'})).code,400);
  assert.equal((await send({...reply,messageId:'reply-to-reminder',inReplyTo:'<'+reminder.id+'@nouniq.test>',files:[]})).code,200);
  const results=await Promise.all([send(reply),send(reply)]);assert.ok(results.every(x=>x.code===200 && x.value.run===run));
  const detail=await k.requestDetail(r,run);assert.equal(detail.clarifications[0].answer,'Room B');
  assert.equal((await k.listFiles(r,run,'initiator')).length,1);
  await k.updates(a,'provider',run,0,{id:randomUUID(),node:'fulfill',revision:2,body:'Technician arriving at noon.'});
  const mail=(await k.inbox(r,'initiator')).find(m=>m.event==='provider.message');
  const comment={...message,messageId:'shared-reply',body:'Please use the back entrance.',inReplyTo:'<'+mail.id+'@nouniq.test>'};
  assert.equal((await send({...comment,from:'other@example.test',messageId:'forwarded'})).code,400);
  assert.ok((await Promise.all([send(comment),send(comment)])).every(v=>v.value.run===run));
  assert.equal((await k.updates(a,'provider',run,0)).rows.filter(v=>v.body===comment.body).length,1);
  await k.complete(a,run,'fulfill');while(await k.advance({tenant,actor:'local-worker'})){}
  assert.equal((await send({...comment,messageId:'late-reply'})).code,400);
  assert.equal((await k.inspect(a,run)).state,'completed');assert.equal((await send(reply)).value.run,run);
});
