import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {place as open} from '../scripts/account-fixture.ts';
import type {Definition} from '../src/definition.ts';

// Somebody asks for something for another person (ADR-042).
const kinds:Definition={nodes:[{id:'start',type:'start',questions:[{id:'name',label:'Name',required:true,prefill:'requester'}]},
  {id:'ok',type:'approval',assignee:'',assignment:'requesterManager',instructions:'Decide',onReject:'end'},{id:'work',type:'humanTask',assignee:'',assignment:'triage',instructions:'Bring it',requireConfirmation:true},
  {id:'end',type:'end',outcome:'It is there'}],edges:[{from:'start',to:'ok'},{from:'ok',to:'work'},{from:'work',to:'end'}]};
const place=async(t:Parameters<typeof open>[0])=>{
  const p=await open(t,true,4331),boss=await p.person(),w=await p.workspace(boss),k=p.f.kernel;
  const as=(actor:string)=>({tenant:w.tenant,actor}),worker=as('local-worker');
  const staff=async(role:string)=>{const who=await p.person();await p.join(who,(await w.invite(undefined,role)).code);return who;};
  const at=(who=boss)=>({post:(path:string,body:object={})=>p.call(w.base+path,body,who.cookie),get:(path:string)=>p.call(w.base+path,undefined,who.cookie)});
  const add=async(extra:object={})=>{const id='person:'+randomUUID(),made=await at().post('people/save',{id,revision:0,name:'Dana Ruiz',job:'Director of claims',email:'dana@kestrel.example',phone:'',team:null,...extra});assert.equal(made.status,200,JSON.stringify(made));return id;};
  const drain=async()=>{while(await k.advance(worker)){}};
  // Every email that waits, with the key of its link.
  const mails=async()=>{const all=[];for(let m;(m=await k.claimMail(worker));){all.push(m);await k.finishMail(worker,m,m.recipient_email?'sent':'suppressed');}return all;};
  const link=(action:string,body:object)=>p.call('/api/request/'+action,body);
  const publish=async()=>{await k.saveDraft(as(boss.id),'New laptop',kinds);await k.publish(as(boss.id),'New laptop',1);};
  const tasks=async(run:string)=>(await p.f.owner.query('SELECT node,assignee,assignment_revision FROM kernel.tasks WHERE tenant=$1 AND run=$2',[w.tenant,run])).rows;
  return {...p,boss,w,k,as,staff,at,add,drain,mails,link,publish,tasks};
};

test('a request for another person goes to their manager, and the person answers by email',async t=>{
  const {k,as,at,add,staff,drain,mails,link,publish,tasks,f,w}=await place(t);
  const mina=await staff('initiator'),elena=await staff('manager'),theo=await staff('provider'),dana=await add({manager:elena.id});
  await publish();await mails();
  const id=randomUUID();assert.equal((await at(mina).post('intake/create',{id,definition:'New laptop',version:1,for:dana})).status,200);
  const draft=(await at(mina).get('intake/'+id)).draft;assert.deepEqual([draft.answers.name,draft.for_name],['Dana Ruiz','Dana Ruiz'],'The form knows who needs it');
  const run=(await at(mina).post('intake/submit',{id,revision:1})).run as string;await drain();
  assert.equal((await tasks(run))[0].assignee,elena.id,'The manager of Dana decides');
  const first=await mails(),hello=first.find(m=>m.person)!;
  assert.deepEqual([hello.recipient_email,hello.event,hello.person],['dana@kestrel.example','run.started','Dana Ruiz']);assert.ok(hello.key!.length>=20);
  assert.ok(first.some(m=>m.event==='run.started'&&!m.person&&!m.key),'Mina gets the news too, without a key');
  const page=await link('open',{key:hello.key});
  assert.deepEqual([page.status,page.title,page.workspace,page.state],[200,'New laptop','Kestrel Foods','waiting']);assert.equal(page.path[0].me,false);
  assert.ok(!JSON.stringify(page).includes('@')&&!('answers' in page),'The page shows no address and no answers');

  assert.equal(await k.complete(as(elena.id),run,'ok','approved'),true);await drain();
  await k.reassignTask(as(elena.id),run,'work',1,theo.id,'Bring it');await k.complete(as(theo.id),run,'work').catch(()=>{});await mails();
  const job=(await k.assigned(as(theo.id)))[0] as unknown as Record<string,unknown>;assert.equal(job.requester,'Dana Ruiz');assert.equal(job.requester_id,dana);assert.match(String(job.asked_by),/^Person /);
  const rev=(await tasks(run)).find(x=>x.node==='work')!.assignment_revision,q=randomUUID();
  await k.ask(as(theo.id),run,'work',q,'I put it on your desk.',true,rev);
  const ask=(await mails()).find(m=>m.person)!;assert.equal(ask.confirmation,true);
  assert.equal((await link('open',{key:ask.key})).question.id,q);
  // The first link still opens the same request.
  assert.equal((await link('open',{key:hello.key})).question.id,q);
  const answer={key:ask.key,node:'work',id:q,answer:'It works.',verdict:'confirmed'};
  assert.equal((await link('answer',{...answer,verdict:'maybe'})).status,400);
  assert.equal((await link('answer',answer)).question,null);assert.equal((await link('answer',{...answer,answer:'No',verdict:'needs_work'})).status,409);
  const seen=await at(mina).get('request-detail/'+run);assert.equal(seen.clarifications[0].answered_by,'Dana Ruiz','Mina sees who answered');
  assert.equal((await f.owner.query("SELECT actor FROM kernel.events WHERE tenant=$1 AND run=$2 AND event='resolution.confirmed'",[w.tenant,run])).rows[0].actor,dana);
  await k.complete(as(theo.id),run,'work');await drain();
  assert.ok((await mails()).some(m=>m.person&&m.event==='run.completed'));
  const list=await at().get('person-requests?'+new URLSearchParams({id:dana,term:'',state:'',page:'0'}));
  assert.equal(list.matched,1);assert.match(list.rows[0].by,/^Person /);
});

test('nobody says yes to what they asked for, also when it is for their own team',async t=>{
  const {k,as,at,add,staff,drain,publish,tasks,boss}=await place(t),elena=await staff('manager'),other=await staff('manager');
  await k.changeMemberRoles(as(boss.id),elena.id,0,['manager'],['initiator','manager'],'Asks for the team');
  await publish();const dana=await add({manager:elena.id});
  const mine=await at(elena).post('start',{definition:'New laptop',version:1,key:randomUUID(),answers:{name:'Dana'},for:dana});
  assert.equal(mine.status,200,JSON.stringify(mine));await drain();
  const [task]=await tasks(mine.run);assert.equal(task.assignee,null,'Elena asked, so somebody else decides');
  await assert.rejects(k.routeMissingApproval(as(boss.id),mine.run,'ok',task.assignment_revision,elena.id,'x'),/eligible/);
  await k.routeMissingApproval(as(boss.id),mine.run,'ok',task.assignment_revision,other.id,'Elena asked');
  await assert.rejects(k.delegateApproval(as(other.id),mine.run,'ok',task.assignment_revision+1,elena.id,'x'),/ineligible/);
});

test('a laptop goes to the person who needs it, and stays theirs when they join',async t=>{
  const {k,as,at,add,staff,drain,mails,link,call,person,prove,join,w,f,boss}=await place(t),mina=await staff('initiator'),theo=await staff('provider');
  const kim=await person(),listed=await add({name:'Kim Older',email:kim.email}),asset=randomUUID();
  await k.saveRecord(as(boss.id),asset,0,'asset','LT-1','Laptop',null,false);
  const {run}=await at(mina).post('general-request',{key:randomUUID(),subject:'A laptop',details:'For Kim',context:'',category:'asset',files:[],for:listed});assert.ok(run);await drain();
  const key=(await mails()).find(m=>m.person)!.key!;
  await k.reassignTask(as(boss.id),run,'fulfill',1,theo.id,'Give it');
  await k.equipmentWork(as(theo.id),run,'fulfill',{action:'issue',loan:randomUUID(),asset});
  assert.equal((await at().get('lookup/designer/person?id='+encodeURIComponent(listed))).things[0].asset,asset);
  assert.equal((await at().post('people/delete',{id:listed})).status,422,'Open work keeps the person');
  assert.equal((await link('open',{key})).status,200);
  await prove(kim);await join(kim,(await w.invite(undefined,'initiator')).code);
  assert.equal((await f.owner.query('SELECT borrower FROM kernel.equipment_loans WHERE tenant=$1',[w.tenant])).rows[0].borrower,kim.id);
  assert.equal((await link('open',{key})).status,404,'Kim signs in now, so the link stops');
  // Kim sees the request in the app, and Mina still does. Nobody else does.
  const page=async(who:typeof kim)=>(await at(who).get('request-page?'+new URLSearchParams({page:'0',term:'',status:'all',anchor:''}))).runs as {run:string;for_name:string|null;asked_by:string|null}[];
  assert.deepEqual((await page(kim)).map(r=>[r.run,r.for_name===null,r.asked_by!==null]),[[run,true,true]]);
  assert.deepEqual((await page(mina)).map(r=>[r.run,r.for_name!==null,r.asked_by]),[[run,true,null]]);
  assert.equal((await at(kim).get('request-detail/'+run)).status,200);
  const stranger=await staff('initiator');assert.equal((await page(stranger)).length,0);assert.equal((await at(stranger).get('request-detail/'+run)).status,404);
  assert.equal((await call(w.base+'request-detail/'+run,undefined,(await person()).cookie)).status,403);
});

test('a link opens one request, can stop emails, and a wrong key opens nothing',async t=>{
  const {f,at,add,staff,drain,mails,link,call,w}=await place(t),mina=await staff('initiator'),dana=await add(),nomail=await add({name:'No Mail',email:''});
  const ask=async(who:string,words:string)=>{const r=await at(mina).post('general-request',{key:randomUUID(),subject:words,details:words,context:'',category:'general',files:[],for:who});assert.equal(r.status,200,JSON.stringify(r));await drain();return r.run as string;};
  await ask(dana,'First');const key=(await mails()).find(m=>m.person)!.key!;
  const second=await ask(dana,'Second'),two=(await mails()).find(m=>m.person)!.key!;
  assert.deepEqual([(await link('open',{key})).title,(await link('open',{key:two})).title],['First','Second']);
  for(const bad of ['',key.slice(1),'x'.repeat(32),7,null])assert.equal((await link('open',{key:bad})).status,404,String(bad));
  assert.equal((await call('/api/request/open',{key},'','https://evil.example')).status,403);assert.equal((await link('delete',{key})).status,404);
  assert.equal((await link('mail',{key,mail:false})).mail,false);await ask(dana,'Third');assert.ok((await mails()).filter(m=>m.person).every(m=>!m.recipient_email&&!m.key));
  assert.equal((await link('mail',{key,mail:true})).mail,true);
  await ask(nomail,'Quiet');assert.ok(!(await mails()).some(m=>m.person),'No address, no email');
  const stored=JSON.stringify((await f.owner.query('SELECT * FROM kernel.request_links WHERE tenant=$1',[w.tenant])).rows)+JSON.stringify((await f.owner.query('SELECT * FROM kernel.events WHERE tenant=$1',[w.tenant])).rows);
  assert.ok(!stored.includes(key)&&!stored.includes(two)&&!stored.includes('dana@'),'The database has no key, and the history has no address');
  await f.owner.query("UPDATE kernel.request_links SET expires_at=now() WHERE tenant=$1 AND run=$2",[w.tenant,second]);
  assert.equal((await link('open',{key:two})).status,404,'Too old');
});

test('everybody can find a person to ask for, but sees only a name and a job',async t=>{
  const {at,add,staff,person,call,w,boss}=await place(t),mina=await staff('initiator'),agent=await staff('agent'),dana=await add();
  const find=(q:string,who=mina)=>at(who).get('people-to-ask-for?'+q),rows=async(q:string)=>Object.values(await find(q)).filter(x=>typeof x==='object');
  assert.deepEqual(await rows('term=claims'),[{id:dana,name:'Dana Ruiz',job:'Director of claims'}]);
  assert.deepEqual(await rows('term=d'),[],'Two letters at least');assert.deepEqual(await rows('id='+encodeURIComponent(dana)),[{id:dana,name:'Dana Ruiz',job:'Director of claims'}]);
  assert.ok(!(await rows('term=person')).some(p=>[mina.id,agent.id].includes((p as {id:string}).id)),'Not yourself and not an agent');
  assert.equal((await call(w.base+'people-to-ask-for?term=dana',undefined,(await person()).cookie)).status,403);
  const send=(who:unknown)=>at(mina).post('general-request',{key:randomUUID(),subject:'x',details:'x',context:'',category:'general',files:[],for:who});
  assert.equal((await send(agent.id)).status,422);assert.equal((await send('person:'+randomUUID())).status,422);assert.equal((await send(7)).status,400);
  const own=await send(mina.id);assert.equal(own.status,200);assert.equal((await at(mina).get('request-page?'+new URLSearchParams({page:'0',term:'',status:'all',anchor:''}))).runs[0].for_name,null);
  assert.ok(boss.id);
});
