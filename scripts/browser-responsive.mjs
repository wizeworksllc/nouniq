import {launchBrowser} from './browser-launch.mjs';
import {createHash} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=process.env.NOUNIQ_PUBLIC_EVIDENCE;
if(!root)throw Error('Set NOUNIQ_PUBLIC_EVIDENCE to a private test directory.');
for(const channel of [process.env.PLAYWRIGHT_CHANNEL||'chrome']){
const dir=root+'/'+channel+'/';
await mkdir(dir,{recursive:true});
const origin='http://localhost:4310',data={assets:{},routes:[],errors:[]};
for(const path of ['/workspace.js','/workspace.css','/public.js','/public.css','/silica.css','/appearance.js']){
 const hashes=await Promise.all([origin,'http://localhost:4321'].map(async o=>{
   const r=await fetch(o+path);assert.equal(r.status,200);return createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex');
 }));
 assert.equal(hashes[0],hashes[1]);data.assets[path]=hashes[0];
}
const browser=await launchBrowser(channel);
try{
data.channel=channel;data.engine=browser.browserType().name();data.version=browser.version();
const page=await browser.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>data.errors.push(e.message));
for(const width of [1440,390]){
 await page.setViewportSize({width,height:910});
 for(const path of ['/','/product','/product/asking','/product/work','/product/decisions','/product/workflows','/product/records','/product/support-pages','/product/reports','/product/connections','/solutions','/solutions/it','/solutions/people','/solutions/facilities','/solutions/customers','/fit','/moving','/pricing','/docs','/contact','/support','/support/delivery-lab','/login','/signup','/about','/status','/security','/accessibility','/privacy','/cookies','/terms','/data-agreement','/subprocessors']){
 const res=await page.goto(origin+path);assert.equal(res.status(),200);
 if(path==='/support/delivery-lab')await page.getByRole('heading',{name:'Ask us'}).waitFor();
 await page.locator('h1').first().waitFor();await page.evaluate(()=>document.fonts.ready);
 const title=await page.locator('h1').first().innerText();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),path+' overflow');
 data.routes.push({width,path,title});
 if(path==='/support/delivery-lab')await page.screenshot({path:dir+'Delivery-lab-'+width+'.png',fullPage:true});
 }
}
assert.deepEqual(data.errors,[]);console.log(data.channel,data.engine,data.version,data.routes.length,'page checks. Six app assets match the acceptance project.');
}finally{await browser.close();await writeFile(dir+'localhost.json',JSON.stringify(data,null,2))}
}
