import assert from 'node:assert/strict';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {Readable} from 'node:stream';
import {test,type TestContext} from 'node:test';
import pg from 'pg';
import {forgetOldSignIns,localAuth} from '../src/auth.ts';
import {emailChange} from '../src/email-change.ts';
import {atList,domainOf,forEverybody,listWords,type EmailRules} from '../src/email-domains.ts';
import {emailProof} from '../src/email-proof.ts';
import type {Letter} from '../src/email.ts';
import {localhostServer} from '../src/http.ts';
import {fixture} from '../scripts/fixture.ts';

const origin='http://localhost:4319';
type Reply={status:number}&Record<string,any>;
async function place(t:TestContext,on=true){
  const f=await fixture(),secret=randomBytes(32).toString('hex');
  const accounts=new pg.Pool({connectionString:process.env.AUTH_DATABASE_URL,options:'-c search_path=auth'});
  const sent:{to:string;letter:Letter}[]=[],mail={down:false};
  const send=async(to:string,letter:Letter)=>{if(mail.down)throw Error('down');sent.push({to,letter});};
  const proof=emailProof(accounts,secret,origin,on?send:undefined);
  const auth=localAuth(accounts,origin,secret,undefined,on?proof.checkSignUp:undefined),before=localAuth(accounts,origin,secret);
  const change=emailChange(accounts,auth,secret,origin,on?send:undefined,user=>f.kernel.emailLimits(user));
  const server=localhostServer(auth,f.kernel,origin,undefined,undefined,'',undefined,change,proof),ready=once(server,'listening');
  server.listen(4319,'127.0.0.1');await ready;
  t.after(async()=>{server.closeAllConnections();await new Promise<void>(done=>server.close(()=>done()));await accounts.end();await f.close();});
  const call=async(path:string,body?:object,cookie='',from=origin):Promise<Reply>=>{
    const r=await fetch(origin+path,body?{method:'POST',headers:{'Content-Type':'application/json',origin:from,cookie},body:JSON.stringify(body)}:{headers:{cookie}});
    return {...await r.json().catch(()=>({})),status:r.status};
  };
  const codeFor=(to:string)=>sent.findLast(m=>m.to===to&&m.letter.card?.code)!.letter.card!.code!;
  // An account from before the sign-up code, so nobody proved its address.
  const person=async(domain='kestrel.example')=>{
    const email=randomUUID()+'@'+domain,password=randomUUID(),id=(await before.api.signUpEmail({body:{name:'Person '+email.slice(0,4),email,password,terms:true} as never})).user.id;
    const r=await auth.api.signInEmail({body:{email,password},asResponse:true});
    return {id,email,password,cookie:r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')};
  };
  const prove=async(p:{email:string;cookie:string})=>{
    const {ticket}=await call('/api/account/proof/code',{},p.cookie);
    return call('/api/account/proof/confirm',{ticket,code:codeFor(p.email)},p.cookie);
  };
  const join=(p:{cookie:string},code:string)=>call('/api/workspaces/join',{code},p.cookie);
  const workspace=async(boss:{cookie:string},title='Kestrel Foods')=>{
    const {tenant}=await call('/api/workspaces',{title,key:randomUUID()},boss.cookie),base='/api/tenants/'+tenant+'/';
    const rules=async()=>await call(base+'email-rules',undefined,boss.cookie) as Reply&EmailRules;
    const save=async(on:boolean,domains:unknown[],revision?:number)=>call(base+'email-rules',{on,domains,revision:revision??(await rules()).revision},boss.cookie);
    const invite=(address?:string,role='provider')=>call(base+'invites',{role,...(address===undefined?{}:{address})},boss.cookie);
    return {tenant,base,rules,save,invite};
  };
  return {f,accounts,auth,sent,mail,call,codeFor,person,prove,join,workspace};
}
const other=(code:string)=>String((Number(code)+1)%100000000).padStart(8,'0');

test('the part after the @ is read the same way everywhere',()=>{
  for(const same of ['kestrel.example','@Kestrel.Example',' ana@kestrel.example '])assert.equal(domainOf(same),'kestrel.example');
  for(const bad of ['','@','kestrel','@kestrel','a b.example','-a.example','a-.example','a..example','*.example','.example',null,7,'x'.repeat(190)+'.com'])assert.equal(domainOf(bad),null,String(bad));
  assert.ok(forEverybody('gmail.com'));assert.ok(!forEverybody('kestrel.example'));
  assert.equal(atList(['a.example']),'@a.example');assert.equal(atList(['a.example','b.example','c.example']),'@a.example, @b.example and @c.example');
});

test('a new account needs the code from its inbox',async t=>{
  const {accounts,auth,sent,mail,call,codeFor,person}=await place(t),email=randomUUID()+'@kestrel.example',password=randomUUID();
  const ask=(to=email)=>call('/api/account/sign-up/code',{email:to}),web=(extra:object)=>call('/api/auth/sign-up/email',{name:'Ana',email,password,terms:true,...extra});
  // Without the web address, so that the limit of 3 tries in 10 seconds does not hide an answer.
  const open=async(extra:object):Promise<Reply>=>auth.api.signUpEmail({body:{name:'Ana',email,password,terms:true,...extra} as never}).then(()=>({status:200}),e=>({...e.body,status:e.statusCode}));
  const exists=async()=>(await accounts.query<{emailVerified:boolean}>('SELECT "emailVerified" FROM "user" WHERE email=$1',[email])).rows[0];
  assert.equal((await call('/api/account-capabilities')).signUpCode,true);
  assert.equal((await call('/api/account/sign-up/code',{email},'','http://localhost:4312')).status,403);
  for(const bad of ['','x','a@b','a b@kestrel.example'])assert.equal((await ask(bad)).status,400,bad);
  mail.down=true;assert.equal((await ask()).status,503);mail.down=false;
  assert.equal((await accounts.query('SELECT FROM email_proof WHERE email=$1',[email])).rowCount,0);
  const first=await ask(' '+email.toUpperCase()+' '),{ticket}=first,code=codeFor(email);
  assert.deepEqual(first,{ticket,email,status:200});assert.match(code,/^\d{8}$/);
  assert.equal(sent.at(-1)!.letter.subject,'Your code for NounIQ');
  assert.doesNotMatch(JSON.stringify((await accounts.query('SELECT * FROM email_proof WHERE email=$1',[email])).rows),new RegExp(code));
  const no=await web({});
  assert.deepEqual([no.status,no.field],[400,'code']);assert.match(no.message,/^This code is not right/);
  assert.equal((await open({ticket,code:other(code)})).field,'code');
  assert.equal((await open({ticket:randomUUID(),code})).status,400);
  assert.equal((await open({email:'x'+email,ticket,code})).status,400,'The code is for one address');
  // A wrong word does not use up the code.
  assert.equal((await open({ticket,code,password:'short'})).status,400);assert.equal((await open({ticket,code,terms:false})).status,400);
  assert.equal(await exists(),undefined);
  assert.equal((await web({ticket,code})).status,200);assert.deepEqual(await exists(),{emailVerified:true});

  // The screen does not say that an address has an account. Its owner gets an email.
  const p=await person(),again=await ask(p.email);
  assert.deepEqual(Object.keys(again).sort(),Object.keys(first).sort());
  assert.equal(sent.at(-1)!.to,p.email);assert.equal(sent.at(-1)!.letter.subject,'You have a NounIQ account already');assert.equal(sent.at(-1)!.letter.card,undefined);
  await assert.rejects(accounts.query('SELECT * FROM kernel.invites'),/permission denied/);
});

test('five tries end a sign-up code, and an old code goes away',async t=>{
  const {accounts}=await place(t),secret=randomUUID(),email=secret+'@kestrel.example';
  const proof=emailProof(accounts,secret,origin,async(_,letter)=>{seen=letter.card!.code!;});let seen='';
  const ask=async()=>{
    const req=Object.assign(Readable.from([JSON.stringify({email})]),{method:'POST',headers:{'content-type':'application/json'},socket:{remoteAddress:'t'}});
    return ((await proof.serve(req as never,'/api/account/sign-up/code',async()=>undefined)).value as {ticket:string}).ticket;
  };
  const ticket=await ask();
  await Promise.all(Array.from({length:5},()=>proof.checkSignUp(email,ticket,other(seen))));
  assert.equal(await proof.checkSignUp(email,ticket,seen),false,'The right code is too late');
  const late=await ask();
  await accounts.query(`UPDATE email_proof SET "expiresAt"=now()-interval '1 second' WHERE id=$1`,[late]);
  assert.equal(await proof.checkSignUp(email,late,seen),false);
  await forgetOldSignIns(accounts);
  assert.equal((await accounts.query('SELECT FROM email_proof WHERE id=$1',[late])).rowCount,0);
  const good=await ask(),both=await Promise.all([proof.checkSignUp(email,good,seen),proof.checkSignUp(email,good,seen)]);
  assert.deepEqual(both.sort(),[false,true],'A code works one time');
});

test('a list lets in only its own addresses, and only after a proof',async t=>{
  const {f,call,person,prove,join,workspace,codeFor}=await place(t),boss=await person(),w=await workspace(boss);
  const early=await person('gmail.example'),plain=await w.invite();
  assert.equal((await join(early,plain.code)).tenant,w.tenant,'Without a list, nothing changes and nobody needs a proof');
  assert.deepEqual({...await w.rules()},{status:200,on:false,revision:0,mine:'kestrel.example',mail:true,domains:[],outside:{total:2,rows:(await w.rules()).outside.rows}});
  for(const bad of [[],['gmail'],[7]])assert.equal((await w.save(true,bad)).status,422,JSON.stringify(bad));
  assert.equal((await w.save(true,Array.from({length:51},(_,i)=>'d'+i+'.example'))).status,422);
  const saved=await w.save(true,['@Kestrel.example','kestrel.example','kestrel-farms.example'],0) as Reply&EmailRules;
  assert.deepEqual(saved.domains,[{domain:'kestrel.example',people:1},{domain:'kestrel-farms.example',people:0}]);
  assert.deepEqual(saved.outside,{total:1,rows:[{actor:early.id,name:saved.outside.rows[0].name,domain:'gmail.example',invited:false}]});
  assert.doesNotMatch(JSON.stringify(saved),new RegExp(early.email+'|'+boss.email),'Only the part after the @');
  assert.equal((await w.save(true,['kestrel.example'],0)).status,422,'Somebody else changed it first');

  const lena=await person('gmail.example'),code=(await w.invite()).code;
  assert.deepEqual(await join(lena,code),{status:200,title:'Kestrel Foods',outside:['kestrel.example','kestrel-farms.example'],email:lena.email});
  assert.ok((await join(await person('mail.kestrel.example'),code)).outside,'A longer address does not fit');
  assert.ok((await join(await person('notkestrel.example'),code)).outside);
  const sam=await person(),mia=await person('kestrel-farms.example');
  assert.deepEqual(await join(sam,code),{status:200,title:'Kestrel Foods',prove:true,email:sam.email});
  assert.deepEqual(await f.kernel.workspaces(sam.id),[]);
  // The version before this one asks without an address. It cannot go around the list.
  const digest=createHash('sha256').update(code).digest('hex');
  assert.equal((await f.app.query('SELECT kernel.join_workspace($1,$2,$3) AS t',[sam.id,'Sam',digest])).rows[0].t,null);

  const {ticket}=await call('/api/account/proof/code',{},sam.cookie),numbers=codeFor(sam.email);
  assert.equal((await call('/api/account/proof/confirm',{ticket,code:other(numbers)},sam.cookie)).field,'code');
  assert.equal((await call('/api/account/proof/confirm',{ticket,code:numbers},mia.cookie)).status,400,'The code is for one person');
  assert.equal((await call('/api/account/proof/confirm',{ticket,code:numbers})).status,401);
  assert.equal((await call('/api/account/proof/confirm',{ticket,code:numbers},sam.cookie)).status,200);
  assert.equal((await call('/api/account/proof/code',{},sam.cookie)).done,true,'We ask only one time');
  assert.equal((await join(sam,code)).tenant,w.tenant,'The code still works');
  assert.equal((await join(mia,code)).status,404,'It works one time');

  // A person who is in gets one more job without a proof, also when the address does not fit.
  assert.equal((await join(early,(await w.invite(undefined,'manager')).code)).tenant,w.tenant);
  assert.equal((await w.save(false,['kestrel.example','kestrel-farms.example'])).on,false);
  assert.equal((await join(lena,(await w.invite()).code)).tenant,w.tenant);
  assert.deepEqual((await w.rules()).domains.map(d=>d.domain),['kestrel.example','kestrel-farms.example'],'The list stays');
  const seen=(await f.owner.query("SELECT cause FROM kernel.events WHERE tenant=$1 AND event='membership.email_rules_changed' ORDER BY seq",[w.tenant])).rows.map(r=>JSON.parse(r.cause));
  assert.deepEqual(seen,[{on:true,was:false,added:['kestrel.example','kestrel-farms.example'],removed:[]},{on:false,was:true,added:[],removed:[]}]);
  assert.match(listWords(seen[0]),/turned the email list on, with @kestrel.example and @kestrel-farms.example\. Only/);assert.match(listWords(seen[1]),/list off/);
  assert.equal(listWords({on:true,was:true,added:[],removed:['a.example']}),'took @a.example out of the email list.');
});

test('a code for one person works only for that address, and the whole address goes away',async t=>{
  const {f,person,prove,join,workspace}=await place(t),boss=await person(),w=await workspace(boss);
  await w.save(true,['kestrel.example']);
  const lena=await person('gmail.example'),sam=await person();
  for(const bad of ['','lena','@gmail.example',7])assert.ok((await w.invite(bad as string)).status>=400,String(bad));
  const {code,id}=await w.invite(' '+lena.email.toUpperCase());
  const row=async(id:string)=>(await f.owner.query('SELECT address FROM kernel.invites WHERE id=$1',[id])).rows[0].address;
  assert.equal(await row(id),lena.email);
  assert.deepEqual(await join(sam,code),{status:200,title:'Kestrel Foods',outside:[],email:sam.email},'We do not say whose code it is');
  assert.equal((await join(lena,code)).prove,true);
  assert.equal((await prove(lena)).status,200);
  assert.equal((await join(lena,code)).tenant,w.tenant);
  assert.equal(await row(id),'@gmail.example');
  assert.deepEqual((await w.rules()).outside.rows.map(r=>[r.actor,r.domain,r.invited]),[[lena.id,'gmail.example',true]]);
  const stopped=await w.invite('tom@osei.example'),old=await w.invite('ben@osei.example'),waits=await w.invite('kim@osei.example');
  await f.kernel.revokeInvitation({tenant:w.tenant,actor:boss.id},stopped.id);
  assert.equal(await row(stopped.id),'@osei.example');
  await f.owner.query("UPDATE kernel.invites SET expires_at=now()-interval '1 minute' WHERE id=$1",[old.id]);
  await f.kernel.forgetInviteAddresses();
  assert.equal(await row(old.id),'@osei.example');assert.equal(await row(waits.id),'kim@osei.example');
  const events=JSON.stringify((await f.owner.query('SELECT cause FROM kernel.events WHERE tenant=$1',[w.tenant])).rows);
  assert.match(events,/osei\.example/);assert.doesNotMatch(events,/tom@|ben@|kim@|\w@gmail/);
});

test('a new email must fit the list of each workspace, and the way back always works',async t=>{
  const {accounts,sent,call,person,prove,join,workspace,codeFor}=await place(t),boss=await person(),one=await workspace(boss),two=await workspace(boss,'Harbor Lane');
  const p=await person();await prove(p);
  for(const w of [one,two])assert.equal((await join(p,(await w.invite()).code)).tenant,w.tenant);
  await one.save(true,['kestrel.example','new.example']);await two.save(true,['kestrel.example']);
  const change=(to:string)=>call('/api/account/email/code',{newEmail:to,password:p.password},p.cookie),to=randomUUID()+'@new.example';
  const no=await change(to);
  assert.deepEqual([no.status,no.field],[400,'newEmail']);assert.equal(no.error,'Harbor Lane lets in only @kestrel.example. Type an address like that, or ask your administrator.');
  await two.save(true,['kestrel.example','new.example']);
  assert.equal((await change(to)).status,200);
  // The list can change while the code waits.
  await two.save(true,['kestrel.example']);
  const code=codeFor(to);
  assert.equal((await call('/api/account/email/confirm',{code},p.cookie)).field,'newEmail');
  await two.save(false,['kestrel.example']);
  await change(to);
  assert.equal((await call('/api/account/email/confirm',{code:codeFor(to)},p.cookie)).status,200);
  await one.save(true,['new.example']);
  let token='';for(let i=0;i<100&&!token;i++){token=sent.findLast(m=>m.to===p.email&&/changed$/.test(m.letter.subject))?.letter.button!.href.split('#undo=')[1]??'';await new Promise(r=>setTimeout(r,20));}
  assert.equal((await call('/api/account/email/undo',{token})).status,200);
  assert.equal((await accounts.query('SELECT email FROM "user" WHERE id=$1',[p.id])).rows[0].email,p.email);
});

test('only an administrator of the workspace sees and changes the list, and it needs a mail server',async t=>{
  const {f,call,person,join,workspace}=await place(t),boss=await person(),p=await person(),w=await workspace(boss),foreign=await workspace(p,'Other');
  await join(p,(await w.invite(undefined,'manager')).code);
  for(const cookie of [p.cookie]){
    assert.equal((await call(w.base+'email-rules',undefined,cookie)).status,403);
    assert.equal((await call(w.base+'email-rules',{on:true,domains:['kestrel.example'],revision:0},cookie)).status,403);
  }
  assert.equal((await call(foreign.base+'email-rules',undefined,boss.cookie)).status,403);
  assert.equal((await call(w.base+'email-rules')).status,401);
  await w.save(true,['kestrel.example']);
  // The database keeps the workspaces apart, also without the checks of the kernel.
  const db=await f.app.connect();
  try{
    await db.query('BEGIN');await db.query("SELECT set_config('nouniq.tenant',$1,true)",[foreign.tenant]);
    assert.equal((await db.query('SELECT FROM kernel.email_rules')).rowCount,0);
    assert.equal((await db.query('UPDATE kernel.email_rules SET enabled=false')).rowCount,0);
    await db.query('ROLLBACK');assert.equal((await db.query('SELECT FROM kernel.email_rules')).rowCount,0);
  }finally{db.release();}
});

test('without a mail server there is no code and no list, and a person can still make an account',async t=>{
  const {call,person,workspace}=await place(t,false),boss=await person(),w=await workspace(boss);
  assert.equal((await call('/api/account-capabilities')).signUpCode,false);
  assert.equal((await call('/api/account/sign-up/code',{email:'a@kestrel.example'})).status,503);
  assert.equal((await w.rules()).mail,false);
  assert.equal((await w.save(true,['kestrel.example'])).status,400);
  assert.equal((await w.invite('lena@gmail.example')).status,400);
});
