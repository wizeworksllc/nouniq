import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {test,type TestContext} from 'node:test';
import pg from 'pg';
import {forgetOldSignIns,localAuth} from '../src/auth.ts';
import {emailChange,masked} from '../src/email-change.ts';
import {localhostServer} from '../src/http.ts';
import type {Letter} from '../src/email.ts';
import {fixture} from '../scripts/fixture.ts';
import {copyAccount} from '../scripts/personal-data.ts';

const origin='http://localhost:4318';
async function place(t:TestContext){
  const f=await fixture(),secret=randomBytes(32).toString('hex');
  const accounts=new pg.Pool({connectionString:process.env.AUTH_DATABASE_URL,options:'-c search_path=auth'});
  const auth=localAuth(accounts,origin,secret),sent:{to:string;letter:Letter;id?:string}[]=[],mail={down:false};
  const change=emailChange(accounts,auth,secret,origin,async(to,letter,_,id)=>{if(mail.down)throw Error('down');sent.push({to,letter,id});});
  const server=localhostServer(auth,f.kernel,origin,undefined,undefined,'',undefined,change),ready=once(server,'listening');
  server.listen(4318,'127.0.0.1');await ready;
  t.after(async()=>{server.closeAllConnections();await new Promise<void>(done=>server.close(()=>done()));await accounts.end();await f.close();});
  const cookies=(r:Response)=>r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
  const signIn=async(email:string,password:string)=>{const r=await auth.api.signInEmail({body:{email,password},headers:new Headers({'user-agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/1 Edg/1'}),asResponse:true});return r.ok?cookies(r):null;};
  const person=async(domain='old.example')=>{
    const email=randomUUID()+'@'+domain,password=randomUUID();
    const body={name:'Email test',email,password,terms:true};
    const id=(await auth.api.signUpEmail({body})).user.id;
    return {id,email,password,cookie:(await signIn(email,password))!};
  };
  const call=async(path:string,body?:object,cookie='',from=origin)=>{
    const r=await fetch(origin+'/api/account/email'+path,body?{method:'POST',headers:{'Content-Type':'application/json',origin:from,cookie},body:JSON.stringify(body)}:{headers:{cookie}});
    return {status:r.status,...await r.json()} as {status:number;error?:string;field?:string;reset?:string;email?:string;waiting?:string|null};
  };
  const last=async(to:string,subject:RegExp)=>{
    for(let i=0;i<100;i++){const found=sent.findLast(m=>m.to===to&&subject.test(m.letter.subject));if(found)return found.letter;await new Promise(r=>setTimeout(r,20));}
    throw Error('No email '+subject);
  };
  const codeFor=async(to:string)=>(await last(to,/^Your code to change/)).card!.code!;
  const linkFor=async(to:string)=>(await last(to,/email changed$/)).button!.href.split('#undo=')[1];
  const move=async(p:{password:string;cookie:string},to:string)=>{
    assert.equal((await call('/code',{newEmail:to,password:p.password},p.cookie)).status,200);
    return call('/confirm',{code:await codeFor(to)},p.cookie);
  };
  const emailOf=async(id:string)=>(await accounts.query('SELECT email,"emailVerified" FROM "user" WHERE id=$1',[id])).rows[0];
  return {f,accounts,auth,change,sent,mail,signIn,person,call,last,codeFor,linkFor,move,emailOf};
}
const fresh=()=>randomUUID()+'@new.example';

test('a person changes the email with a password and a code, and the administrators see it',async t=>{
  const {f,accounts,sent,person,signIn,call,codeFor,last,emailOf}=await place(t),p=await person(),to=fresh();
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,$2,'provider'),($1,$2,'initiator')",[f.tenant,p.id]);
  const other=(await signIn(p.email,p.password))!;
  assert.equal((await call('')).status,401);
  assert.equal((await call('/code',{newEmail:to,password:p.password},p.cookie,'http://localhost:4312')).status,403);
  assert.deepEqual(await call('/code',{newEmail:to,password:'not the password'},p.cookie),{status:400,error:'This password is not right. Look at it again.',field:'password'});
  for(const bad of ['','x','a@b','a b@new.example',p.email.toUpperCase()])assert.equal((await call('/code',{newEmail:bad,password:p.password},p.cookie)).status,400,bad);
  assert.equal(sent.length,0);
  assert.deepEqual(await call('/code',{newEmail:' '+to.toUpperCase(),password:p.password},p.cookie),{status:200,newEmail:to});
  assert.deepEqual(await call('',undefined,p.cookie),{status:200,email:p.email,waiting:to});
  const code=await codeFor(to);
  assert.match(code,/^\d{8}$/);
  assert.doesNotMatch(JSON.stringify((await accounts.query('SELECT * FROM email_change WHERE "userId"=$1',[p.id])).rows),new RegExp(code));
  assert.equal((await emailOf(p.id)).email,p.email,'Nothing changes before the code');
  assert.equal((await call('/confirm',{code},other)).status,400,'The code works only in the browser that asked for it');
  const wrong=String((Number(code)+1)%100000000).padStart(8,'0');
  assert.equal((await call('/confirm',{code:wrong},p.cookie)).field,'code');
  assert.deepEqual(await call('/confirm',{code:code.slice(0,4)+' '+code.slice(4)},p.cookie),{status:200,email:to});
  assert.equal((await call('/confirm',{code},p.cookie)).status,400,'A code works one time');
  assert.deepEqual(await emailOf(p.id),{email:to,emailVerified:true});
  assert.equal((await call('',undefined,p.cookie)).status,200);
  assert.equal((await call('',undefined,other)).status,401);
  assert.equal(await signIn(p.email,p.password),null);assert.ok(await signIn(to,p.password));
  const note=await last(p.email,/^Your NounIQ email changed$/);
  assert.equal(note.card!.title,masked(to));assert.doesNotMatch(JSON.stringify(note),new RegExp(to));
  assert.equal(note.card!.facts!.find(x=>x.label==='From')!.value,'Windows computer, Edge');
  // One line for each workspace, also with two roles, and never the whole address.
  const rows=(await f.owner.query("SELECT actor,cause FROM kernel.events WHERE tenant=$1 AND event='membership.email_changed'",[f.tenant])).rows;
  assert.equal(rows.length,1);assert.deepEqual(JSON.parse(rows[0].cause),{actor:p.id,from:'old.example',to:'new.example'});
  await assert.rejects(accounts.query('SELECT kernel.tell_email_changed()'),/permission denied/);
  await assert.rejects(f.app.query('SELECT * FROM auth.email_change'),/permission denied/);
});

test('the old address takes the account back one time, and the old password stops',async t=>{
  const {accounts,auth,person,signIn,call,move,linkFor,last,emailOf}=await place(t),p=await person(),to=fresh();
  assert.equal((await move(p,to)).status,200);
  const token=await linkFor(p.email);
  assert.deepEqual({...await call('/look',{token}),at:null},{status:200,old:p.email,now:masked(to),at:null});
  assert.equal((await emailOf(p.id)).email,to,'To look changes nothing');
  for(const bad of ['',undefined,token.slice(0,-1)+(token.endsWith('A')?'B':'A'),randomUUID()+'.'+token.split('.')[1]])
    for(const path of ['/look','/undo'])assert.equal((await call(path,{token:bad})).status,410);
  const [first,second]=await Promise.all([call('/undo',{token}),call('/undo',{token})]);
  assert.deepEqual([first.status,second.status].sort(),[200,410]);
  const reset=(first.reset??second.reset)!;
  assert.equal((await emailOf(p.id)).email,p.email);
  assert.equal((await call('',undefined,p.cookie)).status,401);
  assert.equal(await signIn(p.email,p.password),null,'The old password is closed');
  const password=randomUUID();
  await auth.api.resetPassword({body:{token:reset,newPassword:password}});
  assert.ok(await signIn(p.email,password));
  assert.equal((await last(to,/changed back$/)).card!.title,masked(p.email));
  const unsent=async()=>(await accounts.query('SELECT FROM email_change WHERE "userId"=$1 AND "noticeSentAt" IS NULL',[p.id])).rowCount;
  for(let i=0;i<100&&await unsent();i++)await new Promise(r=>setTimeout(r,20));
  assert.equal(await unsent(),0,'The email goes out one time');
});

test('two changes by a thief go back with the first link, and the later link is dead',async t=>{
  const {person,call,move,linkFor,emailOf}=await place(t),p=await person(),second=fresh(),third=fresh();
  await move(p,second);const mine=await linkFor(p.email);
  await move(p,third);const theirs=await linkFor(second);
  assert.equal((await call('/undo',{token:mine})).status,200);
  assert.equal((await call('/undo',{token:theirs})).status,410);
  assert.equal((await emailOf(p.id)).email,p.email);
});

test('an address with an account is never told on the screen, and an old address stays free for its owner',async t=>{
  const {auth,person,call,move,last,sent,emailOf}=await place(t),p=await person(),q=await person(),to=fresh();
  assert.deepEqual(await call('/code',{newEmail:q.email,password:p.password},p.cookie),{status:200,newEmail:q.email});
  await last(q.email,/account already$/);
  assert.equal(sent.some(m=>m.to===q.email&&m.letter.card?.code),false);
  assert.equal((await call('/confirm',{code:'00000000'},p.cookie)).status,400);
  await move(p,to);
  const body={name:'Thief',email:p.email,password:randomUUID(),terms:true};
  await assert.rejects(auth.api.signUpEmail({body}),/already exists/);
  await call('/code',{newEmail:p.email,password:q.password},q.cookie);
  await last(p.email,/account already$/);
  assert.equal((await move(p,p.email)).status,200,'The owner can go back');
  assert.equal((await emailOf(p.id)).email,p.email);
});

test('codes and links end, five tries are enough, and an email that did not go out goes out later',async t=>{
  const {f,accounts,change,sent,mail,person,call,codeFor,linkFor,move}=await place(t),p=await person(),to=fresh();
  await call('/code',{newEmail:to,password:p.password},p.cookie);
  const code=await codeFor(to),wrong=String((Number(code)+1)%100000000).padStart(8,'0');
  for(let i=0;i<5;i++)assert.equal((await call('/confirm',{code:wrong},p.cookie)).status,400);
  assert.equal((await call('/confirm',{code},p.cookie)).status,400,'The right code is too late after five tries');
  const late=fresh();
  await call('/code',{newEmail:late,password:p.password},p.cookie);
  await accounts.query(`UPDATE email_change SET "expiresAt"=now()-interval '1 second' WHERE "userId"=$1`,[p.id]);
  assert.equal((await call('/confirm',{code:await codeFor(late)},p.cookie)).status,400);
  mail.down=true;
  assert.equal((await call('/code',{newEmail:fresh(),password:p.password},p.cookie)).status,503);
  assert.equal((await accounts.query('SELECT FROM email_change WHERE "userId"=$1',[p.id])).rowCount,0);
  mail.down=false;
  const next=fresh();
  await call('/code',{newEmail:next,password:p.password},p.cookie);const good=await codeFor(next);
  mail.down=true;
  assert.equal((await call('/confirm',{code:good},p.cookie)).status,200);
  for(let i=0;i<100&&!(await accounts.query('SELECT FROM email_change WHERE "userId"=$1 AND "noticeAt" IS NOT NULL',[p.id])).rowCount;i++)await new Promise(r=>setTimeout(r,20));
  mail.down=false;
  await change.deliver();assert.equal(sent.some(m=>m.to===p.email),false,'A claim lasts two minutes');
  await accounts.query(`UPDATE email_change SET "noticeAt"=now()-interval '3 minutes' WHERE "userId"=$1`,[p.id]);
  await Promise.all([change.deliver(),change.deliver()]);
  assert.equal(sent.filter(m=>m.to===p.email).length,1);
  const db=new pg.Client({connectionString:process.env.FIXTURE_DATABASE_URL});await db.connect();
  const copy=await copyAccount(db,next);await db.end();
  assert.equal(copy.oldAddresses[0].oldEmail,p.email);
  const token=await linkFor(p.email);
  await accounts.query(`UPDATE email_change SET "expiresAt"=now()-interval '1 second' WHERE "userId"=$1`,[p.id]);
  assert.equal((await call('/undo',{token})).status,410);
  await forgetOldSignIns(accounts);
  assert.equal((await accounts.query('SELECT FROM email_change WHERE "userId"=$1',[p.id])).rowCount,0);
  assert.ok(f.tenant);
});
