import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {test} from 'node:test';
import pg from 'pg';
import {localAuth} from '../src/auth.ts';
import {pageTitle,sitePages} from '../src/company.ts';
import {localhostServer} from '../src/http.ts';
import {fixture} from '../scripts/fixture.ts';

test('outside pages have their own title, answer HEAD, and say 404 when they are not here',async t=>{
  const f=await fixture(),origin='http://localhost:4313';
  const accounts=new pg.Pool({connectionString:process.env.AUTH_DATABASE_URL,options:'-c search_path=auth'});
  const server=localhostServer(localAuth(accounts,origin,randomBytes(32).toString('hex')),f.kernel,origin);
  const listening=once(server,'listening');server.listen(4313,'127.0.0.1');await listening;
  t.after(async()=>{await new Promise<void>(done=>server.close(()=>done()));await accounts.end();await f.close();});
  const page=(path:string,method='GET')=>fetch(origin+path,{method,headers:{accept:'text/html'}});
  for(const path of Object.keys(sitePages)){
    const r=await page(path),html=await r.text();
    assert.equal(r.status,200,path);
    assert.ok(html.includes('<title>'+pageTitle(path)+'</title>'),path);
    assert.ok(html.includes('<link rel="canonical" href="'+origin+path+'">'),path);
    assert.ok(!html.includes('noindex'),path);
  }
  const head=await page('/privacy','HEAD');
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  const picture=await fetch(origin+'/pictures/ask.webp');
  assert.equal(picture.status,200);assert.equal(picture.headers.get('content-type'),'image/webp');
  assert.notEqual((await fetch(origin+'/pictures/sizes.json')).status,200);
  const gone=await page('/not-a-page');
  assert.equal(gone.status,404);assert.match(await gone.text(),/noindex/);
  const api=await fetch(origin+'/api/not-a-page');
  assert.ok(api.status>=400);assert.match(api.headers.get('content-type')??'',/json/);
  const map=await (await page('/sitemap.xml')).text();
  for(const path of ['/privacy','/terms','/security'])assert.ok(map.includes(origin+path),path);
  assert.match(await (await page('/robots.txt')).text(),/Sitemap: /);
  assert.match(await (await page('/.well-known/security.txt')).text(),/Contact: .*\nExpires: /);
  const health=await (await fetch(origin+'/api/status')).json();
  assert.equal(health.works,true);assert.equal(health.worker,true);assert.ok(Date.parse(health.at)>0);
});

test('each part that the footer links to exists on a rule page',()=>{
  const foot=readFileSync(new URL('../src/ui/foot.tsx',import.meta.url),'utf8'),
    rules=readFileSync(new URL('../src/ui/rules.tsx',import.meta.url),'utf8'),guides=readFileSync(new URL('../src/ui/site-guides.ts',import.meta.url),'utf8');
  for(const [,path,id] of foot.matchAll(/'(\/[a-z/-]+)(?:#([a-z]+))?'/g)){
    if(path in sitePages&&id)assert.ok((path==='/docs'?guides:rules).includes("{id:'"+id+"'"),path+'#'+id);
  }
});
