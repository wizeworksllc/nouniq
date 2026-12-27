import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {place as open,type Reply} from '../scripts/account-fixture.ts';
import {nameProblem} from '../src/email-domains.ts';
import {readPeopleFile} from '../src/people-file.ts';

type Row={actor:string;name:string;job:string|null;manager:string|null;teams:string[];roles:string[];account:string;invite:string|null};
const place=async(t:Parameters<typeof open>[0],on=true)=>{
  const p=await open(t,on,4329),boss=await p.person(),w=await p.workspace(boss);
  const at=(who=boss,tenant=w.tenant)=>({post:(path:string,body:object={})=>p.call('/api/tenants/'+tenant+'/'+path,body,who.cookie),get:(path:string)=>p.call('/api/tenants/'+tenant+'/'+path,undefined,who.cookie)});
  const list=async(query='',who=boss,role='designer')=>await at(who).get('lookup/'+role+'/people?'+query) as Reply&{rows:Row[];total:number;matched:number};
  const one=async(id:string)=>at().get('lookup/designer/person?'+new URLSearchParams({id}));
  const add=async(extra:object={})=>{const id='person:'+randomUUID();return {id,...await at().post('people/save',{id,revision:0,name:'Dana Ruiz',job:'Director of claims',email:'',phone:'',team:null,...extra})};};
  const linkFor=(to:string)=>p.sent.findLast(m=>m.to===to&&m.letter.button?.href.includes('/join#'))!.letter.button!.href.split('#')[1];
  const signUp=(email:string,code:string)=>p.auth.api.signUpEmail({body:{name:'Lena Fischer',email,password:randomUUID(),terms:true,ticket:'invite',code} as never,asResponse:true});
  const cookies=(r:Response)=>({cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')});
  return {...p,boss,w,at,list,one,add,linkFor,signUp,cookies};
};
const mailbox=()=>randomUUID()+'@kestrel.example';

test('an invite goes out by email, and the link makes an account and joins',async t=>{
  const {f,call,sent,at,list,linkFor,signUp,cookies,join,w}=await place(t),to=mailbox();
  const made=await at().post('invites/send',{address:' '+to.toUpperCase(),role:'provider',message:'Welcome to the front desk'});
  assert.equal(made.status,200,JSON.stringify(made));
  const code=linkFor(to);
  assert.ok(code.length>=20);assert.ok(!JSON.stringify(made).includes(code),'An administrator never sees the code');
  assert.match(JSON.stringify(sent.at(-1)!.letter),/Welcome to the front desk/);
  const waits=(await list('account=invited')).rows;
  assert.deepEqual(waits.map(r=>[r.name,r.account]),[[to,'invited']]);assert.ok(!JSON.stringify(await at().get('invites?page=0')).includes(code));
  assert.deepEqual(await call('/api/account/invite',{code}),{status:200,title:'Kestrel Foods',from:(await list('term=Person')).rows[0].name,email:to,known:false});
  // The code proves only the address that got it.
  await assert.rejects(signUp(mailbox(),code),/not right/);
  const account=await signUp(to,code);assert.equal(account.status,200);
  assert.equal((await join(cookies(account),code)).tenant,w.tenant);
  assert.equal((await call('/api/account/invite',{code})).status,404,'The link works one time');
  const joined=(await list('term=Lena')).rows[0];
  assert.deepEqual([joined.account,joined.roles],['active',['provider']]);
  assert.equal((await list('account=invited')).matched,0);
  const events=JSON.stringify((await f.owner.query('SELECT cause FROM kernel.events WHERE tenant=$1',[w.tenant])).rows);
  assert.ok(!events.includes(to)&&!events.includes(code)&&!events.includes('front desk'),'The history has no address, no code and no message');
});

test('sending again stops the old link, and a canceled invite does not work',async t=>{
  const {call,at,list,linkFor,mail,sent,person,join}=await place(t),to=mailbox();
  await at().post('invites/send',{address:to,role:'initiator'});
  const first=linkFor(to),id=(await list('account=invited')).rows[0].invite!;
  assert.equal((await at().post('invites/again',{id})).status,200);
  const second=linkFor(to);assert.notEqual(first,second);
  assert.equal((await call('/api/account/invite',{code:first})).status,404);assert.equal((await call('/api/account/invite',{code:second})).status,200);
  assert.ok((await join(await person(),second)).outside,'The link of somebody else does not work');
  assert.equal((await at().post('invites/revoke',{id})).status,200);
  assert.equal((await call('/api/account/invite',{code:second})).status,404);assert.equal((await list('account=invited')).matched,0);
  // A mail server that is down leaves no invite behind.
  mail.down=true;const count=sent.length;
  assert.ok((await at().post('invites/send',{address:mailbox(),role:'initiator'})).status>=400);
  mail.down=false;assert.equal(sent.length,count);assert.equal((await list('account=invited')).matched,0);
  // A code that somebody copied by hand tells nothing about itself.
  const copied=await at().post('invites',{role:'initiator'});
  assert.equal((await call('/api/account/invite',{code:copied.code})).status,404);
});

test('an invite takes no link, no agent and no wrong address',async t=>{
  const {at,sent}=await place(t),send=(extra:object)=>at().post('invites/send',{address:mailbox(),role:'initiator',...extra}),before=sent.length;
  for(const message of ['Go to https://bad.example','See www.bad','Write to a@bad.example','x'.repeat(301)])assert.equal((await send({message})).status,400,message);
  for(const message of ['Look at nouniq.com.evil.example','evil-nouniq.com','nouniq.com/x','a@nouniq.com','nouniq.com@evil.example','https://nouniq.com'])assert.equal((await send({message})).status,400,message);
  for(const role of ['agent','designer','',7])assert.equal((await send({role})).status,400,String(role));
  for(const address of ['','lena','a b@kestrel.example',7])assert.ok((await send({address})).status>=400,String(address));
  assert.equal(sent.length,before);
  for(const message of ['here is your invite to nouniq.com','Welcome to NounIQ.com. See you soon!'])assert.equal((await send({message})).status,200,message);
});

test('people has everybody, with search, filters and pages',async t=>{
  const {f,at,add,list,one,w,boss}=await place(t),admin={tenant:w.tenant,actor:boss.id};
  const team=(await f.kernel.createUnit(admin,'team','Claims')).id,dana=await add({email:'Dana@Kestrel.example',phone:'555-0142',team});
  assert.equal(dana.status,200,JSON.stringify(dana));
  const row=(await list('term=claims')).rows[0];
  assert.deepEqual(row,{actor:dana.id,name:'Dana Ruiz',job:'Director of claims',manager:null,teams:['Claims'],roles:[],account:'none',invite:null});
  assert.deepEqual((await list('account=none')).rows.map(r=>r.actor),[dana.id]);assert.equal((await list('account=active')).matched,1);
  assert.equal((await list('team='+team)).matched,1);assert.equal((await list('as=designer')).matched,1);assert.equal((await list('as=agent')).matched,0);
  const card=await one(dana.id);assert.deepEqual([card.email,card.phone,card.revision,card.requests],['dana@kestrel.example','555-0142',0,0]);
  assert.equal((await add({email:'dana@kestrel.example'})).status,422,'One email is one person');
  const save=(extra:object)=>at().post('people/save',{id:dana.id,revision:0,name:'Dana Ruiz-Lee',job:'',email:'dana@kestrel.example',phone:'',team:null,...extra});
  assert.equal((await save({manager:boss.id})).status,200);assert.equal((await one(dana.id)).manager_id,boss.id);
  assert.equal((await save({})).status,422,'Somebody else changed it first');
  for(const bad of [{name:''},{email:'dana'},{team:'x'},{name:'x'.repeat(101)},{id:'person:x'}])assert.ok((await add(bad)).status>=400,JSON.stringify(bad));
  assert.ok((await add({id:'somebody-new'})).status>=400,'Nobody adds an account by hand');
  const file='\uFEFFName;Job title;Email\nLena Fischer;"Front desk; west";lena@kestrel.example\nDana Again;;dana@kestrel.example\n'+Array.from({length:20},(_,i)=>'Person '+i+';Clerk;').join('\n');
  const done=await at().post('people/import',{file});assert.deepEqual([done.added,done.skipped],[21,1]);
  assert.equal((await list('term=Front')).rows[0].job,'Front desk; west');
  assert.deepEqual([(await at().post('people/import',{file})).added],[0],'The same file adds nobody');
  const two=await list('account=none&page=1');assert.deepEqual([two.rows.length,two.matched],[10,22]);
  assert.throws(()=>readPeopleFile('Job\nClerk'),/Name/);assert.throws(()=>readPeopleFile('Name,Email\nA,a@b.example\nB,a@b.example'),/two times/);
  const about=await at().post('audit/table',{search:'dana ruiz-lee',page:0,kind:'people'});
  assert.ok(about.rows.some((r:{event:string})=>r.event==='person.updated'),'The search finds what happened to a person');
  assert.equal((await at().post('people/delete',{id:dana.id})).deleted,true);assert.equal((await list('term=Dana Ruiz')).matched,0);
  assert.ok((await at().post('people/delete',{id:boss.id})).status>=400,'An account stays');
  const log=await at().post('audit/table',{search:'',page:0,kind:'people'});
  assert.ok(log.events.includes('person.deleted'));assert.equal((await at().post('audit/table',{search:'',page:0,kind:'people',event:'person.imported'})).matched,1);
  assert.doesNotMatch(JSON.stringify((await f.owner.query("SELECT cause FROM kernel.events WHERE tenant=$1 AND event LIKE 'person.%'",[w.tenant])).rows),/Dana|dana@|555/);
});

test('a person who joins stays the same person, but only with a proven address',async t=>{
  const {f,at,add,list,one,linkFor,signUp,cookies,join,person,prove,w,boss}=await place(t),admin={tenant:w.tenant,actor:boss.id};
  const to=mailbox(),lena=await add({name:'L. Fischer',job:'Front desk',email:to,manager:boss.id}),laptop=randomUUID();
  await f.kernel.saveRecord(admin,laptop,0,'asset','LT-1','Laptop',lena.id,false);
  await at().post('invites/send',{address:to,role:'initiator'});
  const row=(await list('term=Fischer')).rows;assert.deepEqual(row.map(r=>[r.actor,r.account]),[[lena.id,'invited']],'One person, not two');
  const account=await signUp(to,linkFor(to));assert.equal((await join(cookies(account),linkFor(to))).tenant,w.tenant);
  const after=(await list('term=Fischer')).rows;assert.equal(after.length,1);
  assert.deepEqual([after[0].job,after[0].account,after[0].name],['Front desk','active','Lena Fischer']);assert.notEqual(after[0].actor,lena.id);
  assert.equal((await one(after[0].actor)).manager_id,boss.id);
  assert.equal((await f.owner.query('SELECT custodian FROM kernel.directory_records WHERE id=$1',[laptop])).rows[0].custodian,after[0].actor);

  // An account that did not prove its address does not get the place of the other person.
  const sam=await person(),known=await add({name:'Sam Older',email:sam.email}),code=(await w.invite()).code;
  assert.equal((await join(sam,code)).tenant,w.tenant);
  assert.equal((await one(known.id)).name,'Sam Older','Not proven, so nothing moves');
  const kim=await person();await prove(kim);const listed=await add({name:'Kim Older',email:kim.email});
  await join(kim,(await w.invite()).code);
  assert.ok((await one(listed.id)).status>=400,'Proven, so the two are one');assert.equal((await one(kim.id)).email,kim.email);
  // Deleting a person stops the link that waits in the inbox.
  const gone=mailbox(),ben=await add({name:'Ben Osei',email:gone});
  await at().post('invites/send',{address:gone,role:'initiator'});await at().post('people/delete',{id:ben.id});
  assert.equal(await f.kernel.lookInvite(linkFor(gone)),null);
});

test('only an administrator of the workspace changes people, sends invites and reads the log',async t=>{
  const {f,call,at,add,list,person,join,w,workspace}=await place(t),dana=await add(),p=await person(),foreign=await person();
  await join(p,(await w.invite(undefined,'provider')).code);const theirs=await workspace(foreign,'Other');
  await at().post('invites/send',{address:mailbox(),role:'initiator'});const id=(await list('account=invited')).rows[0].invite!;
  const calls:[string,object][]=[['people/save',{id:dana.id,revision:0,name:'X',job:'',email:'',phone:'',team:null}],['people/delete',{id:dana.id}],['people/import',{file:'Name\nX'}],['invites/send',{address:mailbox(),role:'manager'}],['invites/again',{id}],['invites/revoke',{id}],['audit/table',{search:'',page:0}]];
  for(const [path,body] of calls){
    assert.equal((await at(p).post(path,body)).status,403,path);assert.equal((await at(foreign).post(path,body)).status,403,path);assert.equal((await call(w.base+path,body)).status,401,path);
    // The id of another workspace does nothing in their own.
    if(path==='invites/again'||path==='people/delete'){const r=await at(foreign,theirs.tenant).post(path,body);assert.ok(r.status>=400||r.deleted===false,path);}
  }
  for(const who of [p,foreign])assert.equal((await at(who).get('person-requests?id='+encodeURIComponent(dana.id)+'&term=&page=0&state=')).status,403);
  const seen=await list('',p,'provider');assert.equal(seen.status,200);
  assert.ok(seen.rows.some(r=>r.actor===dana.id));assert.ok(!JSON.stringify(seen).includes('invited'),'A worker does not see who has an invite');
  // The database says the same without the checks of the kernel.
  const db=await f.app.connect();
  try{
    const refuse=async(sql:string,args:unknown[])=>{await db.query('BEGIN');await db.query("SELECT set_config('nouniq.tenant',$1,true)",[w.tenant]);await assert.rejects(db.query(sql,args),/policy|denied/);await db.query('ROLLBACK');};
    await refuse('INSERT INTO kernel.people(tenant,actor,name) VALUES($1,$2,$3)',[w.tenant,'somebody','X']);
    await refuse('UPDATE kernel.people SET actor=$1',['x']);
    await db.query('BEGIN');await db.query("SELECT set_config('nouniq.tenant',$1,true)",[w.tenant]);
    assert.equal((await db.query('DELETE FROM kernel.people WHERE actor=$1',[p.id])).rowCount,0);await db.query('ROLLBACK');
    await db.query('BEGIN');await db.query("SELECT set_config('nouniq.tenant',$1,true)",[theirs.tenant]);
    assert.equal((await db.query('SELECT FROM kernel.people WHERE actor=$1',[dana.id])).rowCount,0);await db.query('ROLLBACK');
  }finally{db.release();}
});

test('places and requests have search, filters and pages on the server',async t=>{
  const {at,call,person,w}=await place(t);
  for(let i=1;i<=23;i++)assert.equal((await at().post('records/save',{id:randomUUID(),revision:0,kind:'place',reference:'RM-'+i,title:'Room '+String(i).padStart(2,'0'),custodian:null,archived:i>21})).status,200);
  const places=async(query:object)=>await at().get('lookup/designer/places?'+new URLSearchParams({term:'',page:'0',filter:'all',...query})) as Reply&{rows:{title:string;archived:boolean}[];total:number;matched:number;page:number};
  const first=await places({}),last=await places({page:'99'});
  assert.equal(first.matched,23);assert.equal(first.rows[0].title,'Room 01');assert.ok(last.page===1&&last.rows.length===3,'A page after the end is the last page');
  assert.deepEqual(last.rows.slice(-2).map(r=>[r.title,r.archived]),[['Room 22',true],['Room 23',true]],'Places that we do not use come last');
  assert.deepEqual((await places({filter:'unused'})).rows.map(r=>r.title),['Room 22','Room 23']);assert.equal((await places({filter:'used'})).matched,21);
  assert.equal((await places({filter:'jobs'})).matched,0);assert.deepEqual((await places({term:'rm-7'})).rows.map(r=>r.title),['Room 07']);
  assert.ok((await at().get('lookup/designer/places?term=&page=0&filter=other')).status>=400,'An unknown filter is refused');
  const definition='Fix a lamp',graph={nodes:[{type:'start',id:'start'},{type:'end',id:'end',outcome:'Fixed'}],edges:[{from:'start',to:'end'}]};
  assert.equal((await at().post('drafts',{definition,revision:0,graph})).status,200);assert.equal((await at().post('publish',{definition,revision:1})).status,200);
  for(let i=0;i<21;i++)assert.equal((await at().post('start',{definition,version:1,key:randomUUID()})).status,200);
  const runs=async(query:object)=>await at().get('executions?'+new URLSearchParams({filter:'all',page:'0',...query})) as Reply&{rows:{run:string}[];matched:number;page:number};
  const one=await runs({}),two=await runs({page:'7'});
  assert.deepEqual([one.rows.length,one.matched,two.rows.length,two.page],[20,21,1,1]);assert.ok(!one.rows.some(r=>r.run===two.rows[0].run));
  assert.deepEqual((await runs({term:two.rows[0].run.slice(0,8)})).rows.map(r=>r.run),[two.rows[0].run]);
  assert.deepEqual((({rows,matched,page})=>({rows,matched,page}))(await runs({term:'no such request'})),{rows:[],matched:0,page:0});
  const other=await person();assert.ok((await call('/api/tenants/'+w.tenant+'/executions?filter=all&page=0&term=',undefined,other.cookie)).status>=400,'Another person sees nothing');
});

test('a workspace sends a small number of invites a day, and a second workspace gives no more',async t=>{
  const {f,at,boss,w,workspace,sent}=await place(t),send=(who=boss,tenant=w.tenant)=>at(who,tenant).post('invites/send',{address:mailbox(),role:'initiator'});
  // The history already has 24 of the 25 invites of today. An old one, and a code by hand, do not count.
  const past=(n:number,cause:string,when:string)=>f.owner.query(`INSERT INTO kernel.events(tenant,definition,revision,actor,authority,event,cause,occurred_at)
    SELECT $1,'Workspace membership',1,$2,'designer','invitation.created',$3,now()-$4::interval FROM generate_series(1,$5::int)`,[w.tenant,boss.id,cause,when,n]);
  await past(24,'{"sent":true}','1 hour');await past(30,'{"sent":true}','25 hours');await past(30,'{"id":"x"}','1 hour');
  const both=await Promise.all([send(),send()]);
  assert.deepEqual(both.map(r=>r.status).sort(),[200,422],'Two at the same moment do not pass the limit');
  assert.match(both.find(r=>r.status===422)!.error,/25 invites in 24 hours/);
  const second=await workspace(boss,'Second place'),count=sent.length;
  assert.equal((await send(boss,second.tenant)).status,422);assert.equal(sent.length,count);
  const waits=(await at().get('lookup/designer/people?account=invited')).rows[0].invite;
  assert.equal((await at().post('invites/again',{id:waits})).status,422,'Sending again counts too');
  // After a week, there is more room.
  await f.owner.query("UPDATE kernel.workspaces SET created_at=now()-interval '8 days' WHERE tenant=$1",[w.tenant]);
  assert.equal((await send()).status,200);
});

test('a name with money or a web address does not go out in an invite',async t=>{
  const {f,at,call,boss,w,sent}=await place(t);
  for(const title of ['STUDENT REMOTE JOB $700 WEEKLY','ONLINE ASSISTANT NEEDED $ 800 WEEKLY.','Earn 700 USD a week','Get 500€ now','Pay \uff04900','Go to www.spam.example','https://spam.example'])
    assert.equal((await call('/api/workspaces',{title,key:randomUUID()},boss.cookie)).status,400,title);
  for(const title of ['Kestrel Foods','Booking.com','Dollar Tree','3M','Weekly News','Studio 54'])assert.equal(nameProblem(title),'',title);
  // A workspace or a person from before this rule cannot send either.
  const send=()=>at().post('invites/send',{address:mailbox(),role:'initiator'}),count=sent.length;
  await f.owner.query("UPDATE kernel.workspaces SET title='JOB $700 WEEKLY' WHERE tenant=$1",[w.tenant]);assert.equal((await send()).status,422);
  await f.owner.query("UPDATE kernel.workspaces SET title='Kestrel Foods' WHERE tenant=$1",[w.tenant]);
  await f.owner.query("UPDATE kernel.people SET name='Win $900' WHERE tenant=$1 AND actor=$2",[w.tenant,boss.id]);assert.equal((await send()).status,422);
  assert.equal(sent.length,count);
});

test('a locked account cannot sign in, also after a new password',async t=>{
  const {f,auth,person,call}=await place(t),p=await person(),other=await person(),sign=(password:string)=>auth.api.signInEmail({body:{email:p.email,password},asResponse:true});
  assert.equal((await sign(p.password)).status,200);
  await f.owner.query('UPDATE auth."user" SET "lockedAt"=now() WHERE id=$1',[p.id]);
  const no=await sign(p.password);assert.equal(no.status,403);assert.match(JSON.stringify(await no.json()),/locked/);
  // A new password gives the account a right password, but still no session.
  const next=randomUUID(),ctx=await auth.$context;await ctx.internalAdapter.updatePassword(p.id,await ctx.password.hash(next));
  assert.equal((await sign(next)).status,403);
  assert.equal((await call('/api/workspaces',undefined,other.cookie)).status,200,'Other people go on');
  await f.owner.query('UPDATE auth."user" SET "lockedAt"=NULL WHERE id=$1',[p.id]);assert.equal((await sign(next)).status,200);
});

test('a new workspace invites 3 people, and each person who joins gives one more',async t=>{
  const {f,at,boss,w,person,workspace,linkFor,signUp,cookies,join,mail}=await place(t);
  const send=async(tenant=w.tenant,who=boss)=>{const to=mailbox();return {to,...await at(who,tenant).post('invites/send',{address:to,role:'initiator'})} as Reply&{to:string;id:string};};
  const enter=async(to:string)=>{const code=linkFor(to);assert.ok((await join(cookies(await signUp(to,code)),code)).tenant);};
  // An email that did not go out does not use an invite.
  mail.down=true;assert.ok((await send()).status>=400);mail.down=false;
  const first=[await send(),await send()];assert.deepEqual(first.map(r=>r.status),[200,200]);
  const both=await Promise.all([send(),send()]);assert.deepEqual(both.map(r=>r.status).sort(),[200,422],'Two at the same moment do not pass the limit');
  assert.match(both.find(r=>r.status===422)!.error,/invite 3 people first/);
  const third=both.find(r=>r.status===200)!;
  // Canceling gives nothing back, and a second workspace gives no more. The same person can get the email again.
  assert.equal((await at().post('invites/revoke',{id:first[0].id})).status,200);assert.equal((await send()).status,422);
  const second=await workspace(boss,'Second place');assert.equal((await send(second.tenant)).status,422);
  assert.equal((await at().post('invites/again',{id:third.id})).status,200);
  // A code by hand is not in this rule.
  assert.equal((await at().post('invites',{role:'initiator'})).status,200);
  await enter(first[1].to);const fourth=await send();assert.equal(fourth.status,200);assert.equal((await send()).status,422);
  await enter(third.to);await enter(fourth.to);
  for(let i=0;i<4;i++)assert.equal((await send()).status,200,'Three people joined');
  // An operator can take the rule away for one workspace.
  const other=await person(),place3=await workspace(other,'Third place');
  for(let i=0;i<3;i++)assert.equal((await send(place3.tenant,other)).status,200);
  assert.equal((await send(place3.tenant,other)).status,422);
  await f.owner.query('UPDATE kernel.workspaces SET invite_limit=25 WHERE tenant=$1',[place3.tenant]);assert.equal((await send(place3.tenant,other)).status,200);
});
