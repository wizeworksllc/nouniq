import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';

// One workspace: an administrator, two managers, a person who works, an agent with a manager, and somebody who asks.
async function place(t:{after:(f:()=>unknown)=>void}){
  const f=await fixture();t.after(f.close);const k=f.kernel,mark=randomUUID().slice(0,8),id=(name:string)=>name+'-'+mark;
  const {tenant}=await k.createWorkspace(id('admin'),'Ada','Agents');
  const who=(name:string)=>({tenant,actor:id(name)}),admin=who('admin'),worker={tenant,actor:'local-worker'};
  for(const [name,role] of [['rosa','initiator'],['lee','manager'],['max','manager'],['peer','provider'],['bot','agent'],['bot2','agent']] as const)
    await k.join(id(name),name,(await k.invite(admin,role)).code);
  await k.setManager(admin,id('bot'),id('lee'));
  const settle=async()=>{while(await k.advance(worker)){}};
  const ticket=async(subject='Broken cable')=>{const {run}=await k.generalRequest(who('rosa'),randomUUID(),subject,'Please look at it.','',[],'asset');await settle();return run;};
  const give=async(run:string,name='bot',revision=1)=>k.reassignTask(who('lee'),run,'fulfill',revision,id(name),'Please do this');
  return {...f,k,tenant,who,id,admin,settle,ticket,give};
}
type Place=Awaited<ReturnType<typeof place>>;
const step='2:fulfill';
const pending=async(p:Place)=>(await p.k.agentDrafts(p.who('lee'))).rows;

test('an agent has one role, a manager and only the tickets that somebody gave to it',async t=>{
  const p=await place(t),{k,who,id,admin}=p,bot=who('bot');
  const names=(await p.owner.query('SELECT actor,name FROM kernel.people WHERE tenant=$1',[p.tenant])).rows;
  assert.equal(names.find(n=>n.actor===id('bot')).name,'bot (agent)');
  // No second role, in both directions and on every path.
  assert.deepEqual(await k.join(id('peer'),'peer',(await k.invite(admin,'agent')).code),{title:'Agents',alone:true});
  assert.deepEqual(await k.join(id('bot'),'bot',(await k.invite(admin,'provider')).code),{title:'Agents',alone:true});
  await assert.rejects(p.owner.query("INSERT INTO kernel.memberships VALUES($1,$2,'manager')",[p.tenant,id('bot')]),/no second role/);
  await assert.rejects(p.owner.query("INSERT INTO kernel.memberships VALUES($1,$2,'agent')",[p.tenant,id('peer')]),/no second role/);
  await assert.rejects(k.changeMemberRoles(admin,id('bot'),0,['agent'],['provider'],'Try'));
  const run=await p.ticket(),other=await p.ticket('Other');
  // Without a manager, an agent gets no work.
  const can=(await k.providers(who('lee'))).map((x:{actor:string})=>x.actor);
  assert.ok(can.includes(id('bot'))&&!can.includes(id('bot2')));
  await assert.rejects(p.give(run,'bot2'),/eligible/);
  await p.give(run);
  assert.deepEqual((await k.agentTickets(bot)).map(x=>x.ticket),[run]);
  assert.deepEqual(await k.agentTickets(who('bot2')),[]);
  await assert.rejects(k.agentTicket(bot,other),/unavailable/);
  await assert.rejects(k.agentTicket(who('bot2'),run),/unavailable/);
  await assert.rejects(k.agentTicket({tenant:randomUUID(),actor:id('bot')},run),/denied/);
  for(const name of ['rosa','lee','peer'])await assert.rejects(k.agentTickets(who(name)),/denied/);
  const read=await k.agentTicket(bot,run);
  assert.equal(read.step,step);assert.equal(read.title,'Broken cable');assert.ok(JSON.stringify(read).includes('Please look at it.'));
  // An agent gets no email.
  assert.equal((await p.owner.query('SELECT FROM kernel.mail WHERE tenant=$1 AND recipient=$2',[p.tenant,id('bot')])).rowCount,0);
});

test('an agent cannot go around the manager on any other path',async t=>{
  const p=await place(t),{k,who,id}=p,bot=who('bot'),run=await p.ticket();await p.give(run);
  const tries:[string,()=>Promise<unknown>][]=[
    ['ask',()=>k.ask(bot,run,'fulfill',randomUUID(),'What?')],
    ['message',()=>k.updates(bot,'provider',run,0,{node:'fulfill',revision:2,id:randomUUID(),body:'Hello'})],
    ['message as customer',()=>k.updates(bot,'initiator',run,0,{node:'fulfill',revision:2,id:randomUUID(),body:'Hello'})],
    ['message as manager',()=>k.updates(bot,'manager',run,0,{node:'fulfill',revision:2,id:randomUUID(),body:'Hello'})],
    ['complete',()=>k.complete(bot,run,'fulfill')],
    ['reassign',()=>k.reassignTask(bot,run,'fulfill',2,id('peer'),'You')],
    ['drafts',()=>k.agentDrafts(bot)],
    ['approve its own draft',()=>k.reviewDraft(bot,run,randomUUID(),'send','')],
    ['connections',()=>k.agentsOf(bot)],['invite',()=>k.invite(bot,'agent')],
    ['ask for a thing',()=>k.generalRequest(bot,randomUUID(),'A','B','',[],'asset')]
  ];
  for(const [name,go] of tries)await assert.rejects(go(),/denied/,name);
  assert.equal((await p.owner.query("SELECT FROM kernel.request_updates WHERE tenant=$1",[p.tenant])).rowCount,0);
  assert.equal((await k.updates(who('rosa'),'initiator',run,0)).rows.length,0);
});

test('a manager sends, changes, answers or refuses a draft, and only then somebody else sees it',async t=>{
  const p=await place(t),{k,who,id}=p,bot=who('bot'),lee=who('lee'),rosa=who('rosa'),run=await p.ticket();await p.give(run);
  const draft=(kind:'question'|'confirmation'|'message'|'finish',text:string)=>k.submitDraft(bot,run,step,kind,text);
  const news=async(name:string)=>(await k.inbox(who(name),'manager')).filter(n=>n.event==='agent.draft_submitted').length;
  assert.deepEqual(await draft('question','Which cable?'),{waiting:true,repeated:false});
  assert.deepEqual(await draft('question','Which cable?'),{waiting:true,repeated:true});
  await assert.rejects(draft('message','Something else'),/still waits/);
  assert.equal((await k.requestDetail(rosa,run)).clarifications.length,0);
  // The manager of the agent gets the news, the other one not. Both can decide.
  assert.equal(await news('lee'),1);assert.equal(await news('max'),0);
  assert.equal((await k.navCounts(lee,'manager')).stuck,1);
  let [d]=await pending(p);
  assert.deepEqual([d.kind,d.body,d.agent_name,d.requester,d.mine],['question','Which cable?','bot (agent)','rosa',true]);
  for(const name of ['rosa','peer','bot'])await assert.rejects(k.reviewDraft(who(name),run,d.id,'send',''),/denied/);
  // Answer: the agent knows it now, and the person hears nothing.
  await assert.rejects(k.reviewDraft(lee,run,d.id,'answer','  '),/Write the answer/);
  await k.reviewDraft(lee,run,d.id,'answer','The blue one.');
  assert.deepEqual(await k.reviewDraft(lee,run,d.id,'answer','The blue one.'),{changed:false});
  await assert.rejects(k.reviewDraft(who('max'),run,d.id,'send',''),/already/);
  assert.equal(await news('lee'),0);
  assert.equal((await k.requestDetail(rosa,run)).clarifications.length,0);
  assert.deepEqual((await k.agentTicket(bot,run)).drafts.map(x=>[x.state,x.reply]),[['answered','The blue one.']]);
  // A no needs a reason. Only a question can have an answer.
  await draft('message','You broke it.');[d]=await pending(p);
  await assert.rejects(k.reviewDraft(lee,run,d.id,'answer','x'),/Only a question/);
  await assert.rejects(k.reviewDraft(lee,run,d.id,'reject',''),/Say why/);
  await k.reviewDraft(lee,run,d.id,'reject','Be kind.');
  // Changed words go out in the name of the agent. The history has the manager too.
  await draft('message','We look at it.');[d]=await pending(p);
  await k.reviewDraft(lee,run,d.id,'send','We look at it today.');
  const sent=(await k.updates(rosa,'initiator',run,0)).rows;
  assert.deepEqual(sent.map((u:{body:string;name:string})=>[u.body,u.name]),[['We look at it today.','bot (agent)']]);
  const event=(await p.owner.query("SELECT actor,authority FROM kernel.events WHERE tenant=$1 AND event='provider.message'",[p.tenant])).rows;
  assert.deepEqual(event,[{actor:id('lee'),authority:'manager'}]);
  // A question goes to the person, and the answer comes back to the agent.
  await draft('question','Where is it?');[d]=await pending(p);
  await k.reviewDraft(who('max'),run,d.id,'send','');
  const asked=(await k.requestDetail(rosa,run)).clarifications;
  assert.equal(asked[0].question,'Where is it?');
  await assert.rejects(draft('finish','Done.'),/did not answer/);
  await k.reply(rosa,run,'fulfill',d.id,'In the hall');
  assert.equal((await k.agentTicket(bot,run)).questions[0].answer,'In the hall');
  // The words never go into the history.
  const history=JSON.stringify((await p.owner.query('SELECT * FROM kernel.events WHERE tenant=$1',[p.tenant])).rows);
  for(const words of ['Which cable?','The blue one.','Be kind.','We look at it'])assert.ok(!history.includes(words),words);
});

test('a ticket of an agent closes only after a manager says yes',async t=>{
  const p=await place(t),{k,who,id}=p,bot=who('bot'),lee=who('lee'),run=await p.ticket();await p.give(run);
  await k.submitDraft(bot,run,step,'finish','I changed the cable.');
  let [d]=await pending(p);
  await k.reviewDraft(lee,run,d.id,'reject','Test it first.');
  assert.equal((await k.agentTickets(bot)).length,1);
  await k.submitDraft(bot,run,step,'finish','I changed the cable and tested it.');[d]=await pending(p);
  const both=await Promise.allSettled([k.reviewDraft(lee,run,d.id,'send',''),k.reviewDraft(who('max'),run,d.id,'send','')]);
  assert.deepEqual(both.map(x=>x.status).sort(),['fulfilled','rejected']);
  await p.settle();
  assert.deepEqual(await k.agentTickets(bot),[]);
  assert.equal((await p.owner.query("SELECT completed_by FROM kernel.tasks WHERE tenant=$1 AND run=$2 AND node='fulfill'",[p.tenant,run])).rows[0].completed_by,id('bot'));
  assert.equal((await p.owner.query('SELECT state FROM kernel.runs WHERE tenant=$1 AND run=$2',[p.tenant,run])).rows[0].state,'completed');
});

test('an old step, an old owner and bad words do nothing',async t=>{
  const p=await place(t),{k,who,id,admin}=p,bot=who('bot'),lee=who('lee'),run=await p.ticket();await p.give(run);
  await k.submitDraft(bot,run,step,'message','From before');
  const [old]=await pending(p);
  // The ticket goes to a person and comes back. The old draft does not count anymore.
  await k.reassignTask(lee,run,'fulfill',2,id('peer'),'You do it');
  assert.deepEqual(await pending(p),[]);
  await assert.rejects(k.reviewDraft(lee,run,old.id,'send',''),/does not count/);
  await assert.rejects(k.submitDraft(bot,run,step,'message','Still here'),/unavailable/);
  await assert.rejects(k.agentTicket(bot,run),/unavailable/);
  await p.give(run,'bot',3);
  await assert.rejects(k.submitDraft(bot,run,step,'message','Old step'),/changed/);
  await assert.rejects(k.agentNote(bot,run,step,'Old step'),/changed/i);
  await k.submitDraft(bot,run,'4:fulfill','message','New');
  assert.equal((await pending(p)).length,1);
  for(const bad of ['nonsense','0:fulfill','4:','4:other'])await assert.rejects(k.submitDraft(bot,run,bad,'message','x'),Error,bad);
  for(const bad of ['  ','x'.repeat(4001),'nul\0'])await assert.rejects(k.submitDraft(bot,run,'4:fulfill','message',bad),/characters/);
  await assert.rejects(k.submitDraft(bot,run,'4:fulfill','question','x'.repeat(501)),/characters/);
  await assert.rejects(k.submitDraft(bot,run,'4:fulfill','message','See\n\n![a](file:'+randomUUID()+')'),/pictures/);
  // The same note twice is one note. The person who asked does not see it.
  assert.equal(await k.agentNote(bot,run,'4:fulfill','I looked.'),true);
  assert.equal(await k.agentNote(bot,run,'4:fulfill','I looked.'),false);
  assert.ok((await k.agentTicket(bot,run)).private_notes.some(n=>n.note==='I looked.'));
  assert.ok(!JSON.stringify(await k.requestDetail(who('rosa'),run)).includes('I looked.'));
  // Without access, everything stops, and the ticket goes back.
  const revision=(await p.owner.query('SELECT revision FROM kernel.member_access WHERE tenant=$1 AND actor=$2',[p.tenant,id('bot')])).rows[0]?.revision??0;
  await k.changeMemberAccess(admin,id('bot'),true,revision,'Stop it');
  await assert.rejects(k.agentTickets(bot),/denied/);
  assert.deepEqual(await pending(p),[]);
});

test('the rows of drafts stay in their own workspace',async t=>{
  const p=await place(t),q=await place(t),run=await p.ticket();await p.give(run);
  await p.k.submitDraft(p.who('bot'),run,step,'message','Private');
  const [d]=await pending(p);
  await assert.rejects(q.k.reviewDraft(q.who('lee'),run,d.id,'send',''),/unavailable/);
  assert.deepEqual((await q.k.agentDrafts(q.who('lee'))).rows,[]);
  assert.equal((await p.app.query('SELECT * FROM kernel.agent_drafts')).rowCount,0);
});
