import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';
import {groupAlike,plainWords,type AlikeItem} from '../src/look-alike.ts';
import {bestMove,loadOf,type LoadPerson} from '../src/team-load.ts';

const wide={term:'',state:'' as const,order:'due' as const,owner:'',service:'',page:0};
async function shop(t:{after:(fn:()=>Promise<unknown>)=>void}){
  const f=await fixture();t.after(()=>f.close());
  const k=f.kernel,{tenant}=await k.createWorkspace('admin','Nadia Karim','Managers '+randomUUID().slice(0,8));
  const as=(actor:string)=>({tenant,actor}),admin=as('admin');
  for(const [actor,name,role] of [['theo','Theo Lindqvist','provider'],['priya','Priya Raman','provider'],['maya','Maya Okafor','initiator'],['omar','Omar Haddad','initiator'],['ana','Ana Silva','initiator'],['elena','Elena Brandt','manager']] as const)
    await k.join(actor,name,(await k.invite(admin,role)).code);
  for(const actor of ['maya','omar','ana'])await k.setManager(admin,actor,'elena');
  const desk=(await k.createUnit(admin,'team','Service desk')).id;
  for(const actor of ['theo','priya'])await k.setTeamMember(admin,desk,actor,true);
  const publish=async(definition:string,nodes:object[])=>{
    const steps=nodes as {id:string}[],edges=steps.slice(1).map((n,i)=>({from:steps[i].id,to:n.id}));
    return k.publish(admin,definition,await k.saveDraft(admin,definition,{nodes,edges}));};
  const settle=async()=>{while(await k.advance({tenant,actor:'local-worker'})){}};
  const start=async(actor:string,definition:string,version:number,answers:Record<string,string>={})=>{const run=await k.start(as(actor),definition,version,randomUUID(),answers);await settle();return run;};
  const ask=async(actor:string,subject:string)=>{const {run}=await k.generalRequest(as(actor),randomUUID(),subject,'Private details','',[],null);await settle();return run;};
  return {f,k,as,admin,tenant,desk,publish,settle,start,ask,elena:as('elena')};
}

test('words and groups point at requests that ask for the same fix',()=>{
  assert.deepEqual(plainWords('The Wi-Fi stops, and the WI-FI is slow at Ana\'s desks'),['wi-fi','stop','slow','ana','desk']);
  const item=(run:string,person:string,text:string,definition='Problem',records=['boise'],primary=false):AlikeItem=>({run,person,definition,records,primary,words:plainWords(text)});
  const a=item('a','omar','Wi-Fi is slow in the warehouse'),b=item('b','ben','The Wi-Fi stops every ten minutes'),c=item('c','ana','Slow Wi-Fi, pages do not load');
  assert.deepEqual(groupAlike([a,b,c,item('d','omar','The door is open')]).map(g=>[g.runs,g.people,g.words]),[[['a','b','c'],3,['wi-fi']]]);
  assert.deepEqual(groupAlike([a,{...b,definition:'Other'},{...c,records:['denver'],words:['wi-fi','page']}]),[]);
  assert.deepEqual(groupAlike([a,{...b,person:'omar'}]),[],'one person who asks twice is not a pattern');
  assert.deepEqual(groupAlike([a,b,{...c,primary:true}])[0].runs,['c','a','b'],'a request that others joined stays the first');
  assert.deepEqual(groupAlike([a,b,c],[['a','b','c']]),[]);
  assert.deepEqual(groupAlike([a,b,c],[['a','b']])[0].runs,['a','c']);
});

test('a move goes from a full person to a person with room and the right skills',()=>{
  assert.equal(loadOf({on:true,open:1,slots:null,day:360,booked:400}),'full');assert.equal(loadOf({on:true,open:9,slots:null,day:360,booked:100}),'room');
  assert.equal(loadOf({on:true,open:3,slots:3,day:null,booked:null}),'full');assert.equal(loadOf({on:false,open:0,slots:3,day:null,booked:null}),'off');
  const person=(actor:string,load:LoadPerson['load'],open:number,skills:string[],spare:number|null=null)=>({actor,name:actor,on:true,planned:false,teams:['desk'],skills,open,late:0,slots:null,day:null,booked:null,next:null,days:[],load,spare,known:{desk:skills}});
  const job=(run:string,priority:number,due:string|null,required_skills:string[]=[],asking=false)=>({run,node:'do',definition:'Job',title:run,team:'desk',assignee:'theo',assignment_revision:2,required_skills,priority,due_at:due,asking,soon:false});
  const people=[person('theo','full',7,[]),person('priya','room',1,['net']),person('sam','room',0,[],0)];
  const jobs=[job('soon',1,'2026-01-01'),job('later',1,'2026-02-01'),job('asks',0,null,[],true),job('special',0,null,['power'])];
  assert.deepEqual(bestMove(people,jobs),{from:'theo',to:'priya',run:'later',node:'do',revision:2,title:'later'});
  assert.equal(bestMove(people,[job('special',0,null,['power'])]),null);
  assert.equal(bestMove([people[0]],jobs),null);
});

test('open work, what is stuck and one request tell the same story',async t=>{
  const {k,as,admin,elena,publish,start,ask,settle,f,tenant,desk}=await shop(t);
  const app=await publish('App access',[{id:'start',type:'start',questions:[{id:'q1',label:'Which app?',required:true}]},{id:'yes',type:'approval',assignee:'elena',instructions:'Say yes or no.',onReject:'No.'},
    {id:'give',type:'humanTask',assignment:'team',assignee:desk,instructions:'Give access.'},{id:'end',type:'end',outcome:'Done.'}]);
  const decide=await start('maya','App access',app,{q1:'Figma'}),lost=await ask('omar','Private lamp');
  let stuck=await k.stuck(elena);
  assert.deepEqual(stuck.rows.map(r=>[r.run,r.reason]).sort(),[[decide,'decide'],[lost,'nobody']].sort());
  assert.deepEqual([stuck.open,stuck.total,stuck.stops],[2,2,0]);
  assert.deepEqual(await k.navCounts(elena,'manager'),{open:2,stuck:2});
  assert.equal((await k.stuck(admin)).rows.some(r=>r.reason==='decide'),false,'only the person who decides sees it as their own');

  const page=async(q:object)=>await k.openWork(elena,{...wide,...q});
  assert.deepEqual((await page({})).counts,{all:2,stuck:2,nobody:1});
  assert.deepEqual((await page({state:'nobody'})).rows.map(r=>r.run),[lost]);assert.deepEqual((await page({term:'omar'})).rows.map(r=>r.run),[lost]);
  assert.deepEqual((await page({owner:'elena'})).rows.map(r=>r.run),[decide]);assert.deepEqual((await page({service:'App access'})).rows.map(r=>r.run),[decide]);
  assert.deepEqual((await page({page:9})).page,0);assert.ok(!JSON.stringify(await page({})).includes('Figma'));
  await k.setPriority(elena,lost,3,1);assert.equal((await page({order:'priority'})).rows[0].run,lost);

  let one=await k.openRequest(elena,decide);
  assert.equal(one.reason,'decide');assert.equal(one.requester,'Maya Okafor');assert.equal(one.answers[0].value,'Figma');assert.deepEqual(one.path.map((s:{type:string;state:string})=>[s.type,s.state]),[['start','done'],['approval','now'],['task','next']]);
  assert.equal((await k.openRequest(admin,decide)).answers,null,'answers stay with the person who decides');
  await k.complete(elena,decide,'yes','approved',undefined,{message:'',revision:1});await settle();
  one=await k.openRequest(elena,decide);assert.equal(one.answers,null);assert.equal(one.reason,null);
  assert.equal((await page({})).counts.stuck,1);
  // A day without an owner makes team work stuck, and so does a wish to stop.
  await f.owner.query("UPDATE kernel.events SET occurred_at=occurred_at-interval '2 days' WHERE tenant=$1 AND run=$2",[tenant,decide]);
  assert.equal((await k.stuck(elena)).rows.find(r=>r.run===decide)?.reason,'unclaimed');
  await k.takeTeamTask(as('theo'),decide,'give',(await k.openRequest(elena,decide)).assignment_revision,true);
  assert.equal((await k.stuck(elena)).rows.some(r=>r.run===decide),false);
  await k.requestWithdrawal(as('maya'),decide,randomUUID(),'Not needed');
  stuck=await k.stuck(elena);assert.deepEqual([stuck.stops,stuck.total],[1,2]);
  await k.complete(as('priya'),decide,'give').catch(()=>{});
  await assert.rejects(k.openRequest(elena,randomUUID()),/Run unavailable/);
  for(const actor of ['maya','theo'])await assert.rejects(k.openWork(as(actor),wide),/denied/);
  const other=await k.createWorkspace('elena','Elena Brandt','Other '+randomUUID().slice(0,8));
  await assert.rejects(k.openRequest({tenant:other.tenant,actor:'elena'},decide),/unavailable/);assert.equal((await k.openWork({tenant:other.tenant,actor:'elena'},wide)).counts.all,0);
});

test('a manager sees look-alike requests, leaves a trace, and can say that they differ',async t=>{
  const {k,as,elena,publish,start,f,tenant,desk}=await shop(t);
  const version=await publish('Problem',[{id:'start',type:'start',questions:[{id:'q1',label:'What?',required:true}]},{id:'look',type:'humanTask',assignment:'team',assignee:desk,instructions:'Fix it.'},{id:'end',type:'end',outcome:'Done.'}]);
  const runs=[];for(const [who,text] of [['maya','Slow Wi-Fi in hall'],['omar','Wi-Fi is slow again'],['ana','The tap leaks']])runs.push(await start(who,'Problem',version,{q1:text}));
  const groups=await k.lookAlike(elena);await k.lookAlike(elena);
  assert.equal(groups.length,1);assert.deepEqual(groups[0].requests.map(r=>r.run),runs.slice(0,2));assert.deepEqual([...groups[0].words].sort(),['slow','wi-fi']);assert.ok(!JSON.stringify(groups).includes('hall'));
  assert.equal((await f.owner.query("SELECT FROM kernel.events WHERE tenant=$1 AND event='audit.duplicate_search_viewed'",[tenant])).rowCount,1);
  await k.decideDuplicate(elena,{run:runs[1],primary:runs[0],expected:0,id:randomUUID(),reason:'Same access point'});
  assert.deepEqual(await k.lookAlike(elena),[]);
  const late=await start('ana','Problem',version,{q1:'Wi-Fi very slow'});
  assert.deepEqual((await k.lookAlike(elena))[0].requests.map(r=>r.run),[runs[0],late]);
  const one=await k.openRequest(elena,runs[1]);assert.equal(one.primary_run,runs[0]);assert.equal((await k.openRequest(elena,runs[0])).others,1);
  await k.dismissAlike(elena,[late,runs[0]]);assert.deepEqual(await k.lookAlike(elena),[]);
  await assert.rejects(k.dismissAlike(elena,[late]),/2 to 10/);await assert.rejects(k.dismissAlike(elena,[late,randomUUID()]),/unavailable/);
  for(const actor of ['maya','theo'])await assert.rejects(k.lookAlike(as(actor)),/denied/);
});

test('the time report splits the days, and ratings need three people',async t=>{
  const {k,as,elena,publish,start,settle,f,tenant,desk}=await shop(t);
  const version=await publish('Laptop',[{id:'start',type:'start'},{id:'yes',type:'approval',assignee:'elena',instructions:'Yes or no.',onReject:'No.'},{id:'set',type:'humanTask',assignment:'team',assignee:desk,instructions:'Set it up.'},{id:'end',type:'end',outcome:'Done.'}]);
  const done:string[]=[];
  for(const actor of ['maya','omar','ana']){
    const run=await start(actor,'Laptop',version);await k.complete(elena,run,'yes','approved',undefined,{message:'',revision:1});await settle();
    await k.takeTeamTask(as('theo'),run,'set',(await k.openRequest(elena,run)).assignment_revision,true);await k.complete(as('theo'),run,'set');await settle();done.push(run);
  }
  // Ask, 2 hours for a yes, 3 hours in the queue, 1 hour of work.
  for(const run of done)for(const [event,hours] of [['run.started',6],['approval.requested',6],['approval.approved',4],['task.queued',4],['task.claimed',1],['task.completed',0],['run.completed',0]] as const)
    await f.owner.query("UPDATE kernel.events SET occurred_at=date_trunc('minute',now())-$4*interval '1 hour' WHERE tenant=$1 AND run=$2 AND event=$3",[tenant,run,event,hours]);
  const {services,decided}=await k.timeReport(elena,7),row=services[0];
  assert.equal(services.length,1);assert.equal(row.done,3);assert.deepEqual([row.total,row.decision,row.unclaimed,row.held,row.answer].map(s=>Math.round(s/3600)),[6,2,3,1,0]);
  assert.deepEqual(decided,[{definition:'Laptop',yes:3,total:3}]);
  assert.deepEqual((await k.timeReport(as('admin'),7)).decided,[]);await assert.rejects(k.timeReport(elena,8),/period/);await assert.rejects(k.timeReport(as('theo'),7),/denied/);

  const rate=(actor:string,run:string,ease:number)=>k.rateRequest(as(actor),run,{revision:0,satisfaction:5,ease});
  await rate('maya',done[0],5);await rate('omar',done[1],3);
  assert.deepEqual(await k.ratingSummary(elena,30),{total:null,services:[]});
  await rate('ana',done[2],1);
  const row3={people:3,ratings:3,easy:1,okay:1,hard:1,satisfied:3};
  assert.deepEqual(await k.ratingSummary(elena,30),{total:row3,services:[{service:'Laptop',...row3}]});
  await assert.rejects(k.ratingSummary(as('maya'),30),/denied/);
});

test('team load shows hours only when shifts and job times are known',async t=>{
  const {k,as,admin,elena,ask,f,tenant,desk}=await shop(t);
  let load=await k.teamLoad(elena);
  assert.deepEqual(load.people.map(p=>[p.name,p.open,p.day,p.booked,p.load,p.days.length]),[['Priya Raman',0,null,null,'room',5],['Theo Lindqvist',0,null,null,'room',5]]);assert.equal(load.move,null);assert.equal(load.week.length,7);
  const version=(await k.organization(admin)).staffing.find(s=>s.actor==='theo'&&s.team===desk);
  await k.setTeamCapacity(admin,desk,'theo',1,version.allocation_revision,[],{zone:'UTC',expires:{},off:[],// The second shift covers the last minute, so the result does not depend on the hour of the run.
    shifts:[{days:[1,2,3,4,5,6,7],opens:'00:00',closes:'23:59'},{days:[1,2,3,4,5,6,7],opens:'23:59',closes:'00:00'}]});
  const run=await ask('maya','Fix the lamp'),row=await k.openRequest(elena,run);
  await k.routeTeam(elena,run,row.node,row.assignment_revision,desk,randomUUID(),'Please look');
  assert.equal((await k.teamLoad(elena)).teams[0].waiting,1);
  await k.reassignTask(elena,run,row.node,row.assignment_revision+1,'theo','Please do this');
  load=await k.teamLoad(elena);const theo=load.people.find(p=>p.actor==='theo')!;
  assert.deepEqual([theo.open,theo.slots,theo.day,theo.booked,theo.load,theo.next,theo.days.length],[1,1,480,null,'full',null,7]);
  assert.deepEqual({...load.move},{from:'theo',to:'priya',run,node:row.node,revision:row.assignment_revision+2,title:'Fix the lamp'});
  await k.reassignTask(elena,load.move!.run,load.move!.node,load.move!.revision,load.move!.to,'Theo has too much');
  assert.equal((await k.teamLoad(elena)).move,null);
  for(const actor of ['maya','theo'])await assert.rejects(k.teamLoad(as(actor)),/denied/);
  assert.ok(tenant&&f);
});
