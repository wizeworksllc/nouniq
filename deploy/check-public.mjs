import assert from 'node:assert/strict';
import {lookup} from 'node:dns/promises';

const origin='https://nouniq.com';
const hosts=['nouniq.com','www.nouniq.com','mcp.nouniq.com'];
const answers=await Promise.all(hosts.map(async host=>{
  const ips=[...new Set((await lookup(host,{all:true})).map(a=>a.address))];
  assert.ok(ips.length,host+' has no addresses');
  console.log(host,'DNS',ips.join(', '));
  return ips;
}));

// A proxied hostname resolves to Cloudflare, whose anycast addresses change.
// Verify the TLS hostname, edge response, redirect target and actual app content.
async function check(url,status){
  const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(15000)});
  console.log(url,response.status,response.headers.get('server')??'');
  assert.equal(response.status,status,url);
  const index=hosts.indexOf(new URL(url).hostname);
  if(answers[index].some(ip=>ip!=='20.12.217.0')){
    assert.ok(response.headers.has('cf-ray'),url+' did not reach Cloudflare');
  }
  return response;
}
for(const host of hosts.slice(0,2)){
  const path='/login?check=1';
  const upgrade=await fetch('http://'+host+path,{redirect:'manual',signal:AbortSignal.timeout(15000)});
  assert.ok([301,308].includes(upgrade.status),host+' must redirect HTTP to HTTPS');
  assert.ok(['https://'+host+path,origin+path].includes(upgrade.headers.get('location')),host+' must preserve the path and query');
  console.log(host,'HTTP',upgrade.status,upgrade.headers.get('location'));
  await upgrade.body?.cancel();
}
for(const path of ['/','/login?check=1']){
  const redirect=await check('https://www.nouniq.com'+path,308);
  assert.equal(redirect.headers.get('location'),origin+path);
  await redirect.body?.cancel();
}
for(const [path,status] of [['/',200],['/privacy',200],['/terms',200],['/login',200],['/signup',200],['/api/auth/get-session',200],
  ['/api/workspaces',401],['/readyz',404],['/livez',404]]){
  const response=await check(origin+path,status);
  if(['/','/privacy','/terms'].includes(path))assert.match(await response.text(),/NounIQ/);
  else if(path==='/login'||path==='/signup')assert.match(await response.text(),/\/api\/auth\/sign-in\/email/);
  else if(path==='/api/auth/get-session')assert.equal(await response.json(),null);
  else if(path==='/api/workspaces')assert.equal((await response.json()).error,'Sign in to continue');
  else await response.body?.cancel();
}
// AI agents find the sign-in here (ADR-038). Nothing else is on this host.
const agents='https://mcp.nouniq.com',door=await fetch(agents,{method:'POST',signal:AbortSignal.timeout(15000)});
assert.equal(door.status,401,agents);
assert.match(door.headers.get('www-authenticate')??'',/resource_metadata="https:\/\/mcp\.nouniq\.com\/\.well-known\/oauth-protected-resource"/);
assert.equal((await (await check(agents+'/.well-known/oauth-protected-resource',200)).json()).resource,agents);
assert.equal((await (await check(origin+'/.well-known/oauth-authorization-server/api/auth',200)).json()).issuer,origin+'/api/auth');
await (await check(agents+'/login',404)).body?.cancel();
// The database answers, and the worker is awake.
assert.equal((await (await check(origin+'/api/status',200)).json()).works,true,'NounIQ says that something does not work');
console.log('Public HTTPS, redirects and anonymous access checks passed');
