import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';

test('shared updates are replay-safe, private to the request and cannot answer questions or satisfy sign-off',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Owner','Conversation');
  const who=(actor:string)=>({tenant,actor}),admin=who('admin'),w=who('local-worker');
  const first=who('one'),second=who('two'),r=who('employee');
  for(const [actor,role] of [['employee','initiator'],['one','provider'],['two','provider']] as const)
    await k.join(actor,actor,(await k.invite(admin,role)).code);
  const {run}=await k.generalRequest(r,randomUUID(),'Repair','Check the cable','',[],'asset');
  while(await k.advance(w)){}
  const node='fulfill',p={node,id:randomUUID(),revision:2,body:'The display flickers in the morning.'};
  assert.equal((await k.updates(r,'initiator',run,0)).target,null);
  await assert.rejects(k.updates(r,'initiator',run,0,p),/assignment changed/);
  await k.reassignTask(admin,run,node,1,first.actor,'Check the display');
  await assert.rejects(k.updates(admin,'initiator',run,0),/unavailable/);
  await assert.rejects(k.updates(second,'provider',run,0),/unavailable/);
  await assert.rejects(k.updates(r,'provider',run,0,p),/denied/);
  const other=await k.createWorkspace('employee','Other','Elsewhere');
  await assert.rejects(k.updates({...r,tenant:other.tenant},'initiator',run,0),/unavailable/);
  const question=randomUUID();
  await k.ask(first,run,node,question,'Does it work?',true);
  const send=()=>k.updates(r,'initiator',run,0,p);
  const [a,b]=await Promise.all([send(),send()]);
  assert.deepEqual(a,b);assert.equal(a.rows.length,1);
  await assert.rejects(k.updates(r,'initiator',run,0,{...p,body:'Edited'}),/different/);
  await assert.rejects(k.updates(first,'provider',run,0,{...p,id:randomUUID(),body:'  '}),/message/);
  assert.equal((await k.inbox(first,'provider')).filter(n=>n.event==='requester.message').length,1);
  assert.equal((await k.requestDetail(r,run)).clarifications[0].answer,null);
  await assert.rejects(k.complete(first,run,node));
  await k.reassignTask(admin,run,node,2,second.actor,'Cover for the afternoon');
  assert.equal((await k.inbox(first,'provider')).filter(n=>n.event==='requester.message').length,0);
  await assert.rejects(k.updates(first,'provider',run,0),/unavailable/);
  await assert.rejects(k.updates(r,'initiator',run,0,{...p,id:randomUUID()}),/assignment changed/);
  assert.equal((await k.updates(second,'provider',run,0)).rows[0].body,p.body);
  for(let i=0;i<10;i++)await k.updates(second,'provider',run,0,{node,revision:3,id:randomUUID(),body:'Progress '+i});
  assert.ok((await k.updates(r,'initiator',run,0)).more);
  assert.equal((await k.updates(r,'initiator',run,1)).rows[0].body,p.body);
  const notices=await k.inbox(r,'initiator',undefined,true);
  const ids=notices.filter(n=>n.event==='provider.message').map(n=>n.id);
  assert.equal(ids.length,10);
  await k.inbox(second,'provider',ids);
  assert.equal((await k.inboxCount(r,'initiator')).unread,notices.length);
  await k.inbox(r,'initiator',ids);
  assert.equal((await k.inboxCount(r,'initiator')).unread,notices.length-10);
  assert.ok(!(await k.inbox(r,'initiator',undefined,true)).some(n=>n.event==='provider.message'));
  assert.equal((await k.searchWork(admin,'designer',run))[0].kind,'Execution');
  assert.equal((await k.searchWork(admin,'designer','employee'))[0].target,'employee');
  await k.reply(r,run,node,question,'Fixed','confirmed');await k.complete(second,run,node);while(await k.advance(w)){}
  const closed=await k.updates(r,'initiator',run,0);
  assert.equal(closed.target,null);assert.equal(closed.rows.at(-1).body,'Progress 9');
  await assert.rejects(k.updates(second,'provider',run,0),/unavailable/);
  await assert.rejects(k.updates(r,'initiator',run,0,{...p,revision:3,id:randomUUID()}),/assignment changed/);
  const events=(await f.owner.query("SELECT * FROM kernel.events WHERE tenant=$1 AND event LIKE '%.message'",[tenant])).rows;
  assert.equal(events.length,11);assert.ok(!JSON.stringify(events).includes(p.body));
});

test('an answer from a team lead reaches the customer, before somebody has the job and while somebody else has it',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Owner','Lead answers');
  const admin={tenant,actor:'admin'},one={tenant,actor:'one'},customer=randomUUID();
  await k.join('one','one',(await k.invite(admin,'provider')).code);
  await k.portalSettings(admin,{slug:randomUUID(),enabled:true,title:'Help',intro:'Questions',accent:'teal',revision:0,forms:[{topic:'Orders',prompt:'What is wrong?',provider:''}]});
  const {run}=await k.support(tenant,customer,'submit',{id:randomUUID(),topic:'Orders',subject:'Late box',details:'It is late.',revision:1}) as {run:string};
  while(await k.advance({tenant,actor:'local-worker'})){}
  const mail=async()=>(await f.owner.query("SELECT count(*)::int AS n FROM kernel.mail WHERE tenant=$1 AND run=$2 AND recipient=$3 AND event='provider.message'",[tenant,run,'portal:'+customer])).rows[0].n;
  const answer=async(body:string)=>{const {target}=await k.updates(admin,'manager',run,0);assert.ok(target);await k.updates(admin,'manager',run,0,{...target,id:randomUUID(),body});};
  await answer('We look for your box.');
  assert.equal(await mail(),1);
  await k.reassignTask(admin,run,'fulfill',1,one.actor,'Find the box');
  await answer('We found it.');
  assert.equal(await mail(),2);
  const seen=await k.updates(one,'provider',run,0);
  assert.deepEqual(seen.rows.map(m=>[m.body,m.mine]),[['We look for your box.',false],['We found it.',false]]);
  // The worker answers too. A manager role alone does not open the conversation as a worker.
  await k.updates(one,'provider',run,0,{...seen.target!,id:randomUUID(),body:'It comes tomorrow.'});
  assert.equal(await mail(),3);
  await assert.rejects(k.updates(admin,'provider',run,0),/unavailable/);
  await assert.rejects(k.updates(one,'manager',run,0),/denied/);
});
