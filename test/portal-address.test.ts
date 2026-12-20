import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {request} from 'node:http';
import {test} from 'node:test';
import pg from 'pg';
import {localAuth} from '../src/auth.ts';
import {localhostServer} from '../src/http.ts';
import {portalAddress,supportZone,zoneSlug} from '../src/portal-address.ts';
import {fixture} from '../scripts/fixture.ts';

test('a support page has one address: its own checked host, then the zone, then the old path',()=>{
  assert.equal(supportZone(' Nouniq.Support '),'nouniq.support');
  for(const wrong of ['','nouniq','https://nouniq.support','nouniq.support/','*.nouniq.support','-a.support'])assert.equal(supportZone(wrong),'',wrong);
  assert.equal(portalAddress('https://nouniq.com','kestrel'),'https://nouniq.com/support/kestrel');
  assert.equal(portalAddress('https://nouniq.com','kestrel',null,'nouniq.support'),'https://kestrel.nouniq.support/');
  assert.equal(portalAddress('https://nouniq.com','kestrel','help.kestrel.example','nouniq.support'),'https://help.kestrel.example/');
  assert.equal(portalAddress('http://localhost:4321','kestrel',null,'support.localhost'),'http://kestrel.support.localhost:4321/');
  assert.equal(zoneSlug('kestrel.nouniq.support','nouniq.support'),'kestrel');
  // Only one label, never a name the zone keeps, and never a host outside the zone.
  for(const host of ['nouniq.support','www.nouniq.support','a.kestrel.nouniq.support','kestrel.nouniq.supporter','kestrelnouniq.support','-kestrel.nouniq.support','ab.nouniq.support'])
    assert.equal(zoneSlug(host,'nouniq.support'),null,host);
  assert.equal(zoneSlug('kestrel.nouniq.support',''),null);
});

test('the support zone serves each page on its own host and sends the old path there',async t=>{
  const f=await fixture(),port=4314,origin='http://localhost:'+port,zone='support.localhost';
  const accounts=new pg.Pool({connectionString:process.env.AUTH_DATABASE_URL,options:'-c search_path=auth'});
  const server=localhostServer(localAuth(accounts,origin,randomBytes(32).toString('hex')),f.kernel,origin,undefined,undefined,zone);
  const listening=once(server,'listening');server.listen(port,'127.0.0.1');await listening;
  t.after(async()=>{await new Promise<void>(done=>server.close(()=>done()));await accounts.end();await f.close();});
  // fetch cannot choose the Host header, so this asks with node:http.
  const ask=(host:string,path:string)=>new Promise<{status:number;location?:string;body:string}>((done,fail)=>{
    request({host:'127.0.0.1',port,path,headers:{host,accept:'text/html'}},res=>{
      let body='';res.setEncoding('utf8');res.on('data',c=>body+=c);
      res.on('end',()=>done({status:res.statusCode??0,location:res.headers.location,body}));
    }).on('error',fail).end();
  });
  const slug='zone-'+randomUUID().slice(0,8),own=slug+'.'+zone+':'+port;
  await f.kernel.portalSettings(f.as('designer'),{slug,enabled:true,title:'Kestrel help',intro:'Ask us',accent:'teal',revision:0,
    forms:[{topic:'Help',prompt:'What happened?',provider:'technician'}]});
  await assert.rejects(f.kernel.portalSettings(f.as('designer'),{slug:'www',enabled:false,title:'Help',intro:'Ask us',accent:'teal',revision:0,
    forms:[{topic:'Help',prompt:'What happened?',provider:''}]}),/not free/);

  const moved=await ask('localhost:'+port,'/support/'+slug+'?from=mail');
  assert.equal(moved.status,308);assert.equal(moved.location,'http://'+own+'/?from=mail');
  assert.equal((await ask('localhost:'+port,'/support/'+slug+'/')).location,'http://'+own+'/');
  // The finder still opens on the platform, and a name the zone keeps does not move.
  assert.equal((await ask('localhost:'+port,'/support')).status,200);
  assert.equal((await ask('localhost:'+port,'/support/www')).status,200);

  const page=await ask(own,'/');
  assert.equal(page.status,200);assert.ok(page.body.includes('<meta name="portal" content="'+slug+'">'));
  assert.ok(page.body.includes('<meta name="platform" content="'+origin+'">'));
  assert.equal((await ask(own,'/support/'+slug)).status,200);
  assert.equal((await ask(own,'/public.js')).status,200);
  // A zone host shows its own page and nothing of the platform or of another page.
  for(const path of ['/workspace','/login','/api/support/other-page/site','/support/other-page'])assert.equal((await ask(own,path)).status,404,path);
  for(const host of ['www.'+zone,'a.'+slug+'.'+zone,zone,slug+'.'+zone+':1'])assert.equal((await ask(host+(host.includes(':')?'':':'+port),'/')).status,403,host);

  const workspace=await ask('localhost:'+port,'/workspace');
  assert.ok(workspace.body.includes('<meta name="support-zone" content="'+zone+'">'));
});
