import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {fixture} from '../scripts/fixture.ts';
import {addressSetup} from '../src/address-config.ts';
import {dnsHost,pointsAt,type Lookup} from '../src/address-dns.ts';
import {cloudflareEdge,EdgeError,fakeEdge,type Edge} from '../src/edge.ts';
import {ownHostname,workAddress} from '../src/own-address.ts';
import {addCloudflareRecord,keyPage} from '../src/their-cloudflare.ts';

const token='t0ken-that-must-never-show-up-anywhere';
type Call={url:string;method:string;body:unknown;auth:string|null};
// A fake Cloudflare: each answer is [status, body] for one call, in order.
function fakeFetch(answers:[number,unknown][]){
  const calls:Call[]=[];
  const send=(async(url:string,init:RequestInit={})=>{
    calls.push({url,method:init.method??'GET',body:init.body?JSON.parse(String(init.body)):null,auth:new Headers(init.headers).get('Authorization')});
    const next=answers.shift();
    if(!next)throw new Error('no answer');
    return new Response(JSON.stringify(next[1]),{status:next[0],headers:{'Content-Type':'application/json'}});
  }) as unknown as typeof fetch;
  return {send,calls};
}
const ok=(result:unknown)=>({success:true,result,errors:[]});
const no=(code:number)=>({success:false,result:null,errors:[{code,message:'Bearer '+token}]});

test('an own address is a name under a company domain',()=>{
  assert.equal(ownHostname(' https://Help.Example.com/ ',false),'help.example.com');
  for(const bad of ['example.com','help','help.example','help..example.com','-a.example.com','a.nouniq.support','x.custom.nouniq.support','www.nouniq.com','a.localhost'])
    assert.throws(()=>ownHostname(bad,false),/whole address|of your company/,bad);
  assert.equal(ownHostname('kestrel.localhost',true),'kestrel.localhost');
  assert.throws(()=>ownHostname('kestrel.localhost',false));
});

test('the DNS provider comes from the name servers above the address',async()=>{
  const lookup:Lookup={ns:async name=>name==='example.com'?['ada.ns.cloudflare.com.','bob.ns.cloudflare.com']:name==='other.org'?['ns1.unknown.net']:[],
    cname:async name=>name==='help.example.com'?['abc.custom.nouniq.support.']:Promise.reject(new Error('ENODATA'))};
  assert.deepEqual(await dnsHost('help.example.com',lookup),{zone:'example.com',provider:'Cloudflare'});
  assert.deepEqual(await dnsHost('a.b.other.org',lookup),{zone:'other.org',provider:''});
  assert.deepEqual(await dnsHost('help.nothing.test',lookup),{zone:'',provider:''});
  assert.deepEqual(await pointsAt('help.example.com',lookup),['abc.custom.nouniq.support']);
  assert.deepEqual(await pointsAt('none.example.com',lookup),[]);
});

test('the Cloudflare edge repeats safely and never shows the token',async()=>{
  const live={id:'h1',hostname:'help.example.com',status:'active',ssl:{status:'active'}};
  let f=fakeFetch([[200,ok({...live,status:'pending',ssl:{status:'pending_validation'}})]]);
  assert.deepEqual(await cloudflareEdge(token,'zone1',f.send).add('help.example.com'),{id:'h1',active:false});
  assert.equal(f.calls[0].auth,'Bearer '+token);
  assert.deepEqual(f.calls[0].body,{hostname:'help.example.com',ssl:{method:'http',type:'dv'}});
  // A second add after a lost answer finds the first one.
  f=fakeFetch([[409,no(1406)],[200,ok([live])]]);
  assert.deepEqual(await cloudflareEdge(token,'zone1',f.send).add('help.example.com'),{id:'h1',active:true});
  assert.match(f.calls[1].url,/\?hostname=help\.example\.com$/);
  f=fakeFetch([[503,no(1000)]]);
  await assert.rejects(cloudflareEdge(token,'zone1',f.send).add('help.example.com'),(e:EdgeError)=>e.retry&&!e.message.includes(token));
  f=fakeFetch([[400,no(1411)],[200,ok([])]]);
  await assert.rejects(cloudflareEdge(token,'zone1',f.send).add('help.example.com'),(e:EdgeError)=>!e.retry&&/1411/.test(e.message));
  f=fakeFetch([[200,ok({...live,status:'blocked'})]]);
  await assert.rejects(cloudflareEdge(token,'zone1',f.send).check('h1'),(e:EdgeError)=>!e.retry);
  f=fakeFetch([[404,no(1436)]]);
  await cloudflareEdge(token,'zone1',f.send).remove('h1');
  assert.equal(f.calls[0].method,'DELETE');
  const dead=(async()=>{throw new Error('Bearer '+token);}) as unknown as typeof fetch;
  await assert.rejects(cloudflareEdge(token,'zone1',dead).check('h1'),(e:EdgeError)=>e.retry&&!e.message.includes(token));
});

test('NounIQ adds the record in the company Cloudflare once, as DNS only',async()=>{
  const key='k'.repeat(40),target='abc.custom.nouniq.support';
  assert.match(keyPage(),/^https:\/\/dash\.cloudflare\.com\/profile\/api-tokens\?permissionGroupKeys=/);
  await assert.rejects(addCloudflareRecord('short','help.example.com',target),/does not look like/);
  let f=fakeFetch([[200,ok([])],[200,ok([{id:'z1',name:'example.com'}])],[200,ok([])],[200,ok({id:'r1'})]]);
  assert.deepEqual(await addCloudflareRecord(key,'help.eu.example.com',target,f.send),{zone:'example.com',added:true});
  assert.deepEqual(f.calls[3].body,{type:'CNAME',name:'help.eu.example.com',content:target,proxied:false,ttl:1,comment:'NounIQ support page'});
  f=fakeFetch([[200,ok([{id:'z1',name:'example.com'}])],[200,ok([{type:'CNAME',content:target,proxied:false}])]]);
  assert.deepEqual(await addCloudflareRecord(key,'help.example.com',target,f.send),{zone:'example.com',added:false});
  f=fakeFetch([[200,ok([{id:'z1',name:'example.com'}])],[200,ok([{type:'A',content:'192.0.2.1'}])]]);
  await assert.rejects(addCloudflareRecord(key,'help.example.com',target,f.send),/has a record/);
  assert.equal(f.calls.length,2);
  f=fakeFetch([[403,no(9109)]]);
  await assert.rejects(addCloudflareRecord(key,'help.example.com',target,f.send),(e:Error)=>/did not accept/.test(e.message)&&!e.message.includes(key));
});

test('own addresses are open on this computer and closed in a release without an edge',()=>{
  assert.equal(addressSetup({}).on,true);
  assert.equal(addressSetup({NOUNIQ_RELEASE:'1'}).on,false);
  const real=addressSetup({NOUNIQ_RELEASE:'1',NOUNIQ_SUPPORT_DOMAIN:'nouniq.support',NOUNIQ_CLOUDFLARE_TOKEN:token,NOUNIQ_CLOUDFLARE_ZONE:'a'.repeat(32)});
  assert.equal(real.on,true);assert.equal(real.base,'custom.nouniq.support');assert.equal(real.local,false);
});

test('an own address goes live through the worker, stays in its workspace and can be stopped',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),stranger=randomUUID();
  const a={actor,...await k.createWorkspace(actor,'Owner','Address A')},b={actor,...await k.createWorkspace(actor,'Owner','Address B')};
  const worker={tenant:a.tenant,actor:'local-worker'};
  const slug='a'+randomUUID().slice(0,8),page={slug,title:'Help',intro:'Hi',enabled:true,revision:0,accent:'teal',forms:[{topic:'Help',prompt:'What?',provider:''}]};
  const hostname='help.'+randomUUID().slice(0,8)+'.example.test',found={zone:hostname.slice(5),provider:'GoDaddy'};
  await assert.rejects(k.startAddress(a,hostname,found,'custom.nouniq.support'),/Save the support page/);
  await k.portalSettings(a,page);
  await k.portalSettings(b,{...page,slug:'b'+slug.slice(1)});
  await assert.rejects(k.startAddress({...a,actor:stranger},hostname,found,'custom.nouniq.support'),/Access denied/);
  await assert.rejects(k.claimAddress({...a,actor}),/Access denied/);
  const started=await k.startAddress(a,hostname,found,'custom.nouniq.support');
  assert.equal(started?.state,'waiting');assert.equal(started?.dnsHost,'GoDaddy');
  assert.match(started!.target,/^[a-f0-9]{12}\.custom\.nouniq\.support$/);
  await assert.rejects(k.startAddress(a,'other.'+found.zone,found,'custom.nouniq.support'),/Stop using the old address/);
  await assert.rejects(k.startAddress(b,hostname,found,'custom.nouniq.support'),/Another workspace/);
  assert.equal(await k.address(b),null);
  assert.ok((await k.workerWorkspaces('local-worker','address')).includes(a.tenant));
  assert.ok(!(await k.workerWorkspaces('local-worker','address')).includes(b.tenant));

  const edge=fakeEdge(),points=(value:string[]):Lookup=>({ns:async()=>[],cname:async()=>value});
  const due=()=>f.owner.query('UPDATE kernel.portal_addresses SET due_at=now() WHERE tenant=$1',[a.tenant]);
  // A record that points somewhere else does not prove the address.
  let job=(await k.claimAddress(worker))!;
  assert.equal(job.state,'waiting');assert.equal(await k.claimAddress(worker),undefined);
  assert.deepEqual(await workAddress(job,edge,points(['someone-else.example']),false),{state:'waiting',seen:'someone-else.example'});
  assert.equal(await k.settleAddress(worker,job,{state:'waiting',seen:'someone-else.example'}),true);
  assert.equal(await k.settleAddress(worker,job,{state:'active'}),false,'a lease is used once');
  assert.equal((await k.address(a))?.seen,'someone-else.example');
  await due();
  job=(await k.claimAddress(worker))!;
  const live=await workAddress(job,edge,points([started!.target]),false);
  assert.equal(live.state,'active');
  assert.equal(await k.settleAddress(worker,job,live),true);
  assert.equal((await k.address(a))?.state,'active');
  assert.equal(await k.portalHost(hostname),slug);
  assert.equal((await k.findPortal(slug)).domain,hostname);
  assert.equal(await k.claimAddress(worker),undefined,'a live address needs no work');

  // Stopping takes the address off the edge first. The page answers there until then.
  assert.equal((await k.stopAddress(a))?.state,'removing');
  assert.equal(await k.portalHost(hostname),slug);
  job=(await k.claimAddress(worker))!;
  assert.equal(job.state,'removing');
  let removed=0;
  const counting:Edge={...edge,remove:async()=>{removed++;}};
  assert.deepEqual(await workAddress(job,counting,points([]),false),{state:'removed'});
  await k.settleAddress(worker,job,{state:'removed'});
  assert.equal(removed,1);
  assert.equal(await k.address(a),null);assert.equal(await k.portalHost(hostname),null);

  // After 3 days without the record, the address is stuck. Try again gives it 3 more days.
  await k.startAddress(a,hostname,found,'custom.nouniq.support');
  await f.owner.query("UPDATE kernel.portal_addresses SET created_at=now()-interval '4 days' WHERE tenant=$1",[a.tenant]);
  job=(await k.claimAddress(worker))!;
  await k.settleAddress(worker,job,await workAddress(job,edge,points([]),false));
  const stuck=await k.address(a);
  assert.equal(stuck?.state,'stuck');assert.match(stuck!.problem!,/3 days/);
  assert.equal(await k.claimAddress(worker),undefined);
  assert.equal((await k.retryAddress(a))?.state,'waiting');
  // A refused edge call stops at once. A busy edge is tried again later.
  job=(await k.claimAddress(worker))!;
  const refuse:Edge={...edge,add:async()=>{throw new EdgeError('Cloudflare said no (1411).',false);}};
  const busy:Edge={...edge,add:async()=>{throw new EdgeError('Cloudflare did not answer.',true);}};
  assert.deepEqual(await workAddress(job,busy,points([job.target]),false),{state:'retry',problem:'Cloudflare did not answer.'});
  assert.deepEqual(await workAddress(job,refuse,points([job.target]),false),{state:'stuck',problem:'Cloudflare said no (1411).'});
  await k.settleAddress(worker,job,{state:'retry',problem:'Cloudflare did not answer.'});
  assert.equal((await k.address(a))?.state,'waiting');
  assert.equal(await k.claimAddress(worker),undefined,'a retry waits');
  await k.stopAddress(a);
  assert.equal(await k.address(a),null,'an address without an edge id goes at once');

  const events=(await f.owner.query("SELECT event,cause,authority FROM kernel.events WHERE tenant=$1 AND event LIKE 'portal.address%' ORDER BY seq",[a.tenant])).rows;
  assert.deepEqual(events.map(e=>e.event),['portal.address_added','portal.address_live','portal.address_stopping','portal.address_removed',
    'portal.address_added','portal.address_stuck','portal.address_retried','portal.address_removed']);
  assert.ok(events.every(e=>e.cause===JSON.stringify({address:hostname})));
  assert.equal((await f.owner.query("SELECT count(*)::int AS n FROM kernel.events WHERE tenant=$1 AND event LIKE 'portal.address%'",[b.tenant])).rows[0].n,0);
});

test('the admins get one email when the own address is live or stuck, and none after it changed',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),email='owner-'+actor.slice(0,8)+'@example.test';
  const a={actor,...await k.createWorkspace(actor,'Owner','Address mail')},worker={tenant:a.tenant,actor:'local-worker'};
  await f.owner.query(`INSERT INTO auth."user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,'Owner',$2,true,now(),now())`,[actor,email]);
  await k.portalSettings(a,{slug:'m'+randomUUID().slice(0,8),title:'Help',intro:'Hi',enabled:true,revision:0,accent:'teal',forms:[{topic:'Help',prompt:'What?',provider:''}]});
  const hostname='help.'+randomUUID().slice(0,8)+'.example.test',found={zone:hostname.slice(5),provider:''};
  const started=(await k.startAddress(a,hostname,found,'custom.nouniq.support'))!;
  const edge=fakeEdge(),points=(value:string[]):Lookup=>({ns:async()=>[],cname:async()=>value});
  const mail=()=>f.owner.query("SELECT run,recipient,required_role,event,state FROM kernel.mail WHERE tenant=$1 ORDER BY seq",[a.tenant]).then(r=>r.rows);

  let job=(await k.claimAddress(worker))!;
  await k.settleAddress(worker,job,await workAddress(job,edge,points([started.target]),false));
  assert.deepEqual(await mail(),[{run:null,recipient:actor,required_role:'designer',event:'portal.address_live',state:'queued'}]);
  const live=(await k.claimMail(worker))!;
  assert.equal(live.recipient_email,email);assert.equal(live.hostname,hostname);assert.equal(live.run,null);
  assert.equal(await k.finishMail(worker,live,'sent'),true);
  assert.equal(((await k.mailHistory(a)).rows).find(m=>m.event==='portal.address_live')?.definition,'Support page');

  // Stuck: the email says why. A second worker answer for the same lease adds no second email.
  await k.stopAddress(a);job=(await k.claimAddress(worker))!;await k.settleAddress(worker,job,{state:'removed'});
  await k.startAddress(a,hostname,found,'custom.nouniq.support');
  job=(await k.claimAddress(worker))!;
  await k.settleAddress(worker,job,{state:'stuck',problem:'Cloudflare said no (1411).'});
  assert.equal(await k.settleAddress(worker,job,{state:'stuck',problem:'Cloudflare said no (1411).'}),false);
  assert.equal((await mail()).filter(m=>m.event==='portal.address_stuck').length,1);
  const stuck=(await k.claimMail(worker))!;
  assert.equal(stuck.event,'portal.address_stuck');assert.equal(stuck.problem,'Cloudflare said no (1411).');assert.equal(stuck.recipient_email,email);
  await k.finishMail(worker,stuck,'failed');

  // Try again moves the address on. The stuck email that waits is not sent anymore.
  await k.retryAddress(a);
  await f.owner.query("UPDATE kernel.mail SET due_at=now() WHERE tenant=$1",[a.tenant]);
  const old=(await k.claimMail(worker))!;
  assert.equal(old.event,'portal.address_stuck');assert.equal(old.recipient_email,null);
  await assert.rejects(f.owner.query("INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event) VALUES($1,NULL,1,$2,'designer','task.opened')",[a.tenant,actor]),/mail_run_or_address/);
});
