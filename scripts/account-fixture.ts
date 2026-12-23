import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import type {TestContext} from 'node:test';
import pg from 'pg';
import {localAuth} from '../src/auth.ts';
import {emailChange} from '../src/email-change.ts';
import type {EmailRules} from '../src/email-domains.ts';
import {emailProof} from '../src/email-proof.ts';
import type {Letter} from '../src/email.ts';
import {localhostServer} from '../src/http.ts';
import {fixture} from './fixture.ts';

// A real server with accounts and a mailbox, for the tests of sign-up, invites and people. Each test file has its own port.
export type Reply={status:number}&Record<string,any>;
export async function place(t:TestContext,on=true,port=4319){
  const origin='http://localhost:'+port;
  const f=await fixture(),secret=randomBytes(32).toString('hex');
  const accounts=new pg.Pool({connectionString:process.env.AUTH_DATABASE_URL,options:'-c search_path=auth'});
  const sent:{to:string;letter:Letter}[]=[],mail={down:false};
  const send=async(to:string,letter:Letter)=>{if(mail.down)throw Error('down');sent.push({to,letter});};
  const proof=emailProof(accounts,secret,origin,on?send:undefined,code=>f.kernel.lookInvite(code));
  const auth=localAuth(accounts,origin,secret,undefined,on?proof.checkSignUp:undefined),before=localAuth(accounts,origin,secret);
  const change=emailChange(accounts,auth,secret,origin,on?send:undefined,user=>f.kernel.emailLimits(user));
  const server=localhostServer(auth,f.kernel,origin,undefined,undefined,'',undefined,change,proof),ready=once(server,'listening');
  server.listen(port,'127.0.0.1');await ready;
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
