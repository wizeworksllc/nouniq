import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {test,type TestContext} from 'node:test';
import {place as open} from '../scripts/account-fixture.ts';
import {operatorServer} from '../src/operator-api.ts';

const token=randomBytes(32).toString('base64url'),mailbox=()=>randomUUID()+'@kestrel.example';
async function place(t:TestContext){
  const p=await open(t,true,4333),server=operatorServer(token,p.accounts,p.f.app),ready=once(server,'listening');server.listen(0,'127.0.0.1');await ready;
  t.after(()=>{server.closeAllConnections();server.close();});
  const ask=async(path:string,input?:object,headers:Record<string,string>={}):Promise<Record<string,any>>=>{
    const r=await fetch('http://127.0.0.1:'+(server.address() as AddressInfo).port+'/internal/operator/'+path,{method:input?'POST':'GET',body:input&&JSON.stringify(input),
      headers:{'x-nouniq-operator-token':token,'x-nouniq-operator-email':'ops@wize.works',...(input?{'Content-Type':'application/json'}:{}),...headers}});
    return {...await r.json(),status:r.status};
  };
  const boss=await p.person(),w=await p.workspace(boss),send=()=>p.call(w.base+'invites/send',{address:mailbox(),role:'initiator'},boss.cookie);
  return {...p,ask,boss,w,send};
}

test('only the console with the right token gets an answer, and nouniq.com has no such page',async t=>{
  const {ask,call,boss}=await place(t);
  assert.equal((await ask('workspaces',undefined,{'x-nouniq-operator-token':token.slice(1)+'x'})).status,401);
  assert.equal((await ask('workspaces',undefined,{'x-nouniq-operator-token':''})).status,401);
  assert.equal((await ask('workspaces',undefined,{'x-nouniq-operator-email':''})).status,400);
  assert.equal((await call('/internal/operator/workspaces',undefined,boss.cookie)).status,404);
  for(const path of ['','x','workspaces/x','workspaces/'+randomUUID(),'accounts/nobody','log/1','workspaces/%'])assert.ok([400,404].includes((await ask(path)).status),path);
  assert.throws(()=>operatorServer('short',null as never,null as never));
});

test('an operator finds a workspace, stops its invites and allows them again',async t=>{
  const {f,ask,boss,w,send,call,sent}=await place(t);
  assert.equal((await send()).status,200);assert.equal((await send()).status,200);
  const code=sent.at(-1)!.letter.button!.href.split('#')[1];
  for(const q of [w.tenant,encodeURIComponent(boss.email)]){
    const found=await ask('workspaces?show=sending&q='+q);assert.deepEqual([found.total,found.items[0].id,found.items[0].owner.email],[1,w.tenant,boss.email]);
    assert.deepEqual(found.items[0].invites,{today:2,total:2,open:2,limit:25,ownLimit:null,firstLeft:1,stoppedAt:null});
  }
  assert.equal((await ask('workspaces?q='+w.tenant+'&show=stopped')).total,0);
  const at='workspaces/'+w.tenant;
  assert.deepEqual(await ask(at+'/invites',{stopped:true,limit:null,note:'Spam'}),{status:200,canceled:2});
  assert.equal((await call('/api/account/invite',{code})).status,404,'The link in the email stopped');
  const no=await send();assert.equal(no.status,422);assert.match(no.error,/stopped/);
  const one=await ask(at);assert.ok(one.invites.stoppedAt);assert.equal(one.invites.open,0);
  assert.deepEqual(one.members.map((m:{email:string})=>m.email),[boss.email]);
  assert.deepEqual([one.history[0].action,one.history[0].operator,one.history[0].note,one.history[0].detail.canceled],['invites.stopped','ops@wize.works','Spam',2]);
  // Its own number replaces the normal rule.
  assert.equal((await ask(at+'/invites',{stopped:false,limit:3,note:''})).status,200);
  assert.equal((await send()).status,200);assert.match((await send()).error,/3 invites in 24 hours/);
  const own=(await ask(at)).invites;assert.deepEqual([own.limit,own.firstLeft],[3,null]);
  for(const limit of [0,5001,1.5,'9',undefined])assert.equal((await ask(at+'/invites',{stopped:false,limit})).status,400);
  assert.equal((await ask('workspaces/'+randomUUID()+'/invites',{stopped:true,limit:null})).status,404);
  assert.deepEqual((await ask(at)).history.map((h:{action:string})=>h.action),['invites.limit','invites.allowed','invites.stopped']);
  // The app itself cannot read or change what operators did, or set the limit.
  await assert.rejects(f.app.query('SELECT FROM staff.operator_log'),/permission denied/);
  await assert.rejects(f.app.query('UPDATE kernel.workspaces SET invite_limit=5000'),/permission denied/);
});

test('an operator locks an account, and unlocking gives it back',async t=>{
  const {f,ask,auth,person,call,w,boss}=await place(t),p=await person(),at='accounts/'+p.id;
  const sign=async()=>(await auth.api.signInEmail({body:{email:p.email,password:p.password},asResponse:true})).status;
  assert.equal((await ask('accounts?q='+p.email)).items[0].id,p.id);
  assert.deepEqual(await ask(at+'/lock',{locked:true,note:'Job scam'}),{status:200,changed:true});
  assert.equal((await call('/api/workspaces',undefined,p.cookie)).status,401,'The open sign-in ended');assert.equal(await sign(),403);
  assert.deepEqual(await ask(at+'/lock',{locked:true}),{status:200,changed:false});
  assert.ok((await ask('accounts?show=locked&q='+p.email)).items[0].lockedAt);
  // An account that somebody locked by hand gets its old password back too.
  await f.owner.query(`UPDATE auth.account SET password='locked:'||password WHERE "userId"=$1`,[p.id]);
  assert.equal((await ask(at+'/lock',{locked:false})).changed,true);assert.equal(await sign(),200);
  assert.deepEqual((await ask(at)).history.map((h:{action:string})=>h.action),['account.unlocked','account.locked']);
  assert.equal((await ask('log')).items[0].title,p.email);
  assert.deepEqual((await ask('accounts/'+boss.id)).workspaces.map((x:{id:string})=>x.id),[w.tenant]);
  const kept=JSON.stringify((await f.owner.query('SELECT * FROM staff.operator_log WHERE target=$1',[p.id])).rows);assert.ok(!kept.includes(p.email),'The log has no email of a customer');
  assert.equal((await ask(at+'/lock',{locked:'yes'})).status,400);assert.equal((await ask(at+'/lock',{locked:true,note:'x'.repeat(301)})).status,400);
});
