import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';

const all={term:'',page:0,filter:'all' as const};
async function shop(t:{after:(fn:()=>Promise<unknown>)=>void}){
  const f=await fixture();t.after(()=>f.close());
  const k=f.kernel,{tenant}=await k.createWorkspace('admin','Nadia Karim','Look up '+randomUUID().slice(0,8));
  const as=(actor:string)=>({tenant,actor}),admin=as('admin');
  for(const [actor,name,role] of [['theo','Theo Lindqvist','provider'],['priya','Priya Raman','provider'],['maya','Maya Okafor','initiator'],['omar','Omar Haddad','initiator'],['elena','Elena Brandt','manager']] as const)
    await k.join(actor,name,(await k.invite(admin,role)).code);
  await k.setManager(admin,'maya','elena');
  const desk=(await k.createUnit(admin,'team','Service desk')).id;
  for(const actor of ['theo','priya'])await k.setTeamMember(admin,desk,actor,true);
  const record=async(kind:'asset'|'place',reference:string,title:string,custodian:string|null=null,archived=false)=>{
    const id=randomUUID();await k.saveRecord(admin,id,0,kind,reference,title,custodian,archived);return id;};
  const settle=async()=>{while(await k.advance({tenant,actor:'local-worker'})){}};
  const ask=async(actor:string,subject:string,context:string,kind:string|null)=>{
    const {run}=await k.generalRequest(as(actor),randomUUID(),subject,'Private details','' +context,[],kind);await settle();return run;};
  return {f,k,as,admin,tenant,desk,record,ask,settle};
}

test('a worker can look up open records and people, and sees only requests that are theirs',async t=>{
  const {k,as,admin,record,ask}=await shop(t),theo=as('theo'),priya=as('priya');
  const room=await record('place','DEN-3','Denver, floor 3'),secret=await record('place','VAULT','Safe room','omar');
  await record('asset','OLD-1','Old camera',null,true);const laptop=await record('asset','K3-1','Power laptop');
  const run=await ask('maya','My lamp is broken',room,'place');
  await k.reassignTask(as('elena'),run,'fulfill',1,'theo','Please look');

  const people=await k.lookup(theo,'provider','people',{...all,term:'maya'}) as {rows:{actor:string;manager:string|null;teams:string[]}[];total:number};
  assert.deepEqual(people.rows,[{actor:'maya',name:'Maya Okafor',job:null,manager:'Elena Brandt',teams:[],roles:['initiator'],account:'active',invite:null}]);assert.equal(people.total,6);
  const card=async(who:typeof theo)=>await k.lookupOne(who,'provider','person','maya') as {jobs:{run:string;title:string}[]};
  assert.deepEqual((await card(theo)).jobs.map(j=>j.run),[run]);
  assert.deepEqual((await card(priya)).jobs,[]);

  const places=await k.lookup(theo,'provider','places',all) as {rows:{id:string;jobs:number}[]};
  assert.deepEqual(places.rows.map(p=>[p.id,p.jobs]),[[room,1]]);
  assert.equal((await k.lookup(priya,'provider','places',all) as {rows:{jobs:number}[]}).rows[0].jobs,0);
  assert.ok(!JSON.stringify(await k.lookupOne(priya,'provider','place',room)).includes('lamp'));
  await assert.rejects(k.lookupOne(theo,'provider','place',secret),/unavailable/);
  assert.equal((await k.lookupOne(admin,'designer','place',secret) as {title:string}).title,'Safe room');
  assert.deepEqual((await k.lookup(theo,'provider','things',all) as {rows:{id:string}[]}).rows.map(r=>r.id),[laptop]);

  const hits=await k.searchWork(theo,'provider','e') as {kind:string;title:string;code:string|null}[];
  assert.ok(hits.some(h=>h.kind==='Person'));assert.ok(hits.some(h=>h.kind==='Equipment'&&h.code==='K3-1'));
  assert.ok(!JSON.stringify(hits).includes('Safe room')&&!JSON.stringify(hits).includes('Old camera'));
  for(const who of ['maya','elena'])await assert.rejects(k.lookup(as(who),'provider','people',all),/denied/);
  const other=await k.createWorkspace('theo','Theo Lindqvist','Other '+randomUUID().slice(0,8));
  await assert.rejects(k.lookupOne({tenant:other.tenant,actor:'theo'},'provider','place',room),/denied|unavailable/);
});

test('the story of a thing says who had it, and reading it leaves one trace',async t=>{
  const {f,k,as,tenant,record,ask}=await shop(t),theo=as('theo');
  const camera=await record('asset','CAM-04','Camera'),run=await ask('maya','Lend me the camera',camera,'asset');
  await k.reassignTask(as('elena'),run,'fulfill',1,'theo','Please help');
  const loan=randomUUID(),day=new Date(Date.now()+3*864e5).toISOString().slice(0,10);
  await k.equipmentWork(theo,run,'fulfill',{action:'issue',asset:camera,loan,due:day});
  const read=async()=>await k.lookupOne(theo,'provider','thing',camera) as {holder:string;due:string;added_by:string;jobs_open:unknown[];turns:{borrower:string;issued_by:string;returned_at:string|null}[]};
  const thing=await read();await read();
  assert.equal(thing.holder,'Maya Okafor');assert.equal(thing.due,day);assert.equal(thing.added_by,'Nadia Karim');assert.equal(thing.jobs_open.length,1);
  assert.deepEqual(thing.turns.map(x=>[x.borrower,x.issued_by,x.returned_at]),[['Maya Okafor','Theo Lindqvist',null]]);
  const traces=await f.owner.query("SELECT cause FROM kernel.events WHERE tenant=$1 AND actor='theo' AND event='audit.custody_viewed' AND node=$2",[tenant,camera]);
  assert.equal(traces.rowCount,1);assert.doesNotMatch(traces.rows[0].cause,/Maya|Camera/);
  const list=async(filter:'loan'|'late'|'shelf')=>(await k.lookup(theo,'provider','things',{...all,filter}) as unknown as {rows:unknown[];counts:object});
  assert.equal((await list('loan')).rows.length,1);assert.equal((await list('shelf')).rows.length,0);
  assert.deepEqual((await list('late')).counts,{loan:1,late:0,shelf:0});
  assert.deepEqual((await k.lookupOne(theo,'provider','person','maya') as {things:{title:string}[]}).things.map(x=>x.title),['Camera']);
});

test('a thing that a person keeps is not on the shelf',async t=>{
  const {k,as,admin,record}=await shop(t);
  const kept=await record('asset','LT-7','Theo’s laptop','theo'),free=await record('asset','LT-8','Spare laptop');
  const list=async(who:ReturnType<typeof as>,role:'provider'|'designer',filter:'all'|'shelf')=>(await k.lookup(who,role,'things',{...all,filter}) as unknown as {rows:{id:string;keeper:string|null}[];counts:{shelf:number}});
  const everything=await list(admin,'designer','all');
  assert.deepEqual(everything.rows.map(r=>[r.id,r.keeper]),[[free,null],[kept,'Theo Lindqvist']]);
  assert.equal(everything.counts.shelf,1);
  assert.deepEqual((await list(admin,'designer','shelf')).rows.map(r=>r.id),[free]);
  assert.equal((await k.lookupOne(as('theo'),'provider','thing',kept) as {keeper:string}).keeper,'Theo Lindqvist');
});

test('the queue says what fits only when shifts and past times are known',async t=>{
  const {f,k,as,admin,tenant,desk,ask}=await shop(t),theo=as('theo');
  const runs:string[]=[];for(let i=0;i<6;i++){const run=await ask('maya','Private subject '+i,'',null);await k.routeTeam(as('admin'),run,'fulfill',1,desk,randomUUID(),'Please');runs.push(run);}
  const plain=await k.teamPage(theo,'',false,0,null);
  assert.equal(plain.free,null);assert.equal(plain.fitting,0);assert.deepEqual(plain.teams,['Service desk']);
  for(const run of runs.slice(0,3)){
    const {revision}=await k.takeTeamTask(theo,run,'fulfill',(await k.teamPage(theo,'',false,0,run)).rows[0].assignment_revision,true);
    await k.recordEffort(theo,{run,node:'fulfill',assignment:revision,revision:0,minutes:30});await k.complete(theo,run,'fulfill',undefined,undefined,undefined,revision);
  }
  assert.equal((await k.teamPage(theo,'',false,0,null)).free,null);
  const hour=new Date().getUTCHours(),two=(n:number)=>String(n).padStart(2,'0');
  // One shift that ends at the end of this day and leaves room for one job of 30 minutes, or for all of them.
  await f.owner.query("UPDATE kernel.team_members SET staffing=$3 WHERE tenant=$1 AND actor=$2",[tenant,'theo',JSON.stringify({zone:'UTC',expires:{},off:[],shifts:[{days:[1,2,3,4,5,6,7],opens:two(hour)+':00',closes:hour===23?'00:00':'23:59'}]})]);
  await k.setProviderLimits(admin,{actor:'theo',revision:0,daily:45,concurrent:null});
  const sized=await k.teamPage(theo,'',false,0,null);
  if(sized.free>=30){assert.equal(sized.fitting,1);assert.deepEqual(sized.rows.map((r:{fits:boolean;minutes:number})=>[r.fits,r.minutes]),[[true,30],[false,30],[false,30]]);}
  assert.ok(sized.free<=45);assert.ok(!JSON.stringify(sized).includes('Private subject'));
  assert.equal((await k.teamPage(theo,'',false,0,null,'Other team')).matched,0);
});

test('a worker reads guides and cannot publish them',async t=>{
  const {k,as,admin}=await shop(t),theo=as('theo');
  assert.deepEqual(await k.guides(theo),[]);
  await assert.rejects(k.guides(as('maya')),/denied/);
  const post={id:randomUUID(),revision:0,definition:'General request',kind:'guide' as const,state:'published' as const,title:'Print',body:'Tap print.',starts_at:null,ends_at:null};
  await assert.rejects(k.publishNotice(theo,post),/denied/);
  assert.ok(admin);
});
