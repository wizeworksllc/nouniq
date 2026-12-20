import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import assert from 'node:assert/strict';
import {launchBrowser} from '../scripts/browser-launch.mjs';

// Chrome still sees the real production origin. Only GET traffic for that
// origin goes to the loopback-only API tunnel. No DNS or certificate override.
// Launch the executable directly. Killing a Windows package-manager shim can
// leave its child listening on the local port after the smoke test exits.
import {existsSync} from 'node:fs';
import {join} from 'node:path';
const binary=join(process.env.ChocolateyInstall||'C:/ProgramData/chocolatey',
  'lib/kubernetes-cli/tools/kubernetes/client/bin/kubectl.exe');
const kubectl=process.env.KUBECTL_PATH||(process.platform==='win32'&&existsSync(binary)?binary:'kubectl');
const tunnel=spawn(kubectl,['--context','aks-sparx-prod-cus','-n','nouniq','port-forward',
  '--address','127.0.0.1','service/nouniq',':80'],{windowsHide:true,stdio:['ignore','pipe','inherit']});
let browser;
try {
  const port=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Forwarding timeout')),20000);
    tunnel.once('exit',()=>{clearTimeout(timer);reject(Error('Port forward exited'));});
    tunnel.once('error',reject);
    tunnel.stdout.on('data',chunk=>{
      const found=/127\.0\.0\.1:(\d+) ->/.exec(chunk.toString());
      if(found){clearTimeout(timer);resolve(Number(found[1]));}
    });
  });
  const origin='https://nouniq.com';
  browser=await launchBrowser('chrome');
  const page=await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=='GET')return route.abort();
    const response=await new Promise((resolve,reject)=>{
      const req=request({hostname:'127.0.0.1',port,path:url.pathname+url.search,headers:{host:url.host,connection:'close'}},resolve);
      req.on('error',reject);req.end();
    });
    const chunks=[];
    for await(const chunk of response)chunks.push(chunk);
    const headers={...response.headers};
    delete headers['transfer-encoding']; delete headers.connection; delete headers['keep-alive'];
    await route.fulfill({status:response.statusCode,headers,body:Buffer.concat(chunks)});
  });
  for(const path of ['/','/product','/solutions','/pricing','/docs','/contact','/support','/privacy','/terms','/data-agreement','/subprocessors','/cookies','/security','/accessibility','/about','/status','/login','/signup']){
    const result=await page.goto(origin+path);
    assert.equal(result.status(),200);
    const heading=page.locator('h1:visible').first();
    await heading.waitFor();
    console.log(path,await heading.innerText());
    if(path==='/signup')await page.getByRole('checkbox',{name:/I agree to the terms/}).waitFor();
    if(['/login','/signup'].includes(path))await page.locator('#account input[type=password]:visible').waitFor();
  }
  for(const [path,status] of [['/api/auth/get-session',200],['/api/workspaces',401],['/readyz',200],['/workspace',200],['/workspace.js',200]]){
    assert.equal(await page.evaluate(async p=>(await fetch(p)).status,path),status,path);
    console.log(path,status);
  }
  assert.deepEqual(errors,[]);
} finally {
  try{await browser?.close();}finally{
    if(tunnel.exitCode===null){const closed=once(tunnel,'exit');tunnel.kill();await closed;}
  }
}
