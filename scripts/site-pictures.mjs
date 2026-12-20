// Takes the pictures of the app that the website shows. Run it again when a screen changes.
//   docker compose -p nouniq-integration-check must run on localhost:4321 (see acceptance.mjs)
//   node scripts/site-pictures.mjs [name ...]
// Each picture is a real screen of a made-up company. A wide one and a phone one go to src/pictures.
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {launchBrowser} from './browser-launch.mjs';
import {demoCompany,origin} from './demo-company.mjs';

const only=process.argv.slice(2),saved=process.env.NOUNIQ_DEMO;
const demo=saved?JSON.parse(readFileSync(saved)):await demoCompany();
// The people in the pictures work in the daytime, whatever the time is here.
const ahead=14-new Date().getUTCHours(),timezoneId='Etc/GMT'+(ahead<0?'+'+-ahead:'-'+Math.min(ahead,14));
const role={Maya:'initiator',Ana:'initiator',Omar:'initiator',Theo:'provider',Priya:'provider',Elena:'manager',Nadia:'designer'};
const main='main';
const say=words=>async p=>{await p.getByPlaceholder('Say it in your own words').fill(words);await p.waitForTimeout(700);};
// name, person, page, what to do first, which part to keep, and how tall it may be on a wide screen and on a phone
const pictures=[
  {name:'ask',who:'Maya',view:'Overview',first:say('my laptop is slow'),tall:[640,700]},
  {name:'form',who:'Maya',view:'Overview',open:async p=>{await say('my laptop is slow')(p);await p.getByText('Get a laptop that fits your work.').first().click();},first:async p=>{await p.getByText('Power, 14 inch').first().click();await p.waitForTimeout(1500);},tall:[900,1000]},
  {name:'request',who:'Maya',view:'My requests',open:p=>p.getByRole('button',{name:'Answer'}).first().click(),tall:[900,1060]},
  {name:'works',who:'Omar',view:'My requests',open:p=>p.getByRole('button',{name:'Tell us'}).first().click(),tall:[700,900]},
  {name:'things-mine',who:'Maya',view:'Assets',tall:[520,700]},
  {name:'job',who:'Theo',view:'',open:(p,phone)=>phone&&p.getByText('Set up the laptop').first().click(),tall:[900,1000]},
  {name:'note',who:'Theo',view:'',open:(p,phone)=>phone&&p.getByText('Set up the laptop').first().click(),first:async p=>{await p.getByRole('tab',{name:/Team note/}).first().click();await p.getByRole('textbox').last().fill('The backup is clean. I would keep the old disk for a week.');},keep:p=>p.getByRole('tablist').last().locator('xpath=ancestor::*[2]'),edge:20,tall:[600,600]},
  {name:'queue',who:'Theo',view:'Team queue',tall:[860,1060]},
  {name:'stuck',who:'Elena',view:'Stuck',tall:[760,1010]},
  {name:'open-work',who:'Elena',view:'',tall:[860,1060]},
  {name:'same',who:'Elena',view:'Same',tall:[820,1060]},
    {name:'plan',who:'Elena',view:'Plan',tall:[860,1060]},
  {name:'time',who:'Elena',view:'Reports',wide:1400,tall:[700,860]},
  {name:'ratings',who:'Elena',view:'Ratings',tall:[420,560]},
  {name:'cover',who:'Elena',view:'Cover',tall:[470,560]},
  {name:'builder',who:'Nadia',view:'Build',q:'New laptop',tall:[860,900]},
  {name:'changes',who:'Nadia',view:'Changes',q:'New laptop',tall:[860,1060]},
  {name:'history',who:'Nadia',view:'History',tall:[760,900]},
  {name:'things',who:'Nadia',view:'Things',tall:[760,900]},
  {name:'portal',path:'/support/'+demo.slug,keep:p=>p.locator('body'),tall:[760,1060]}
];
const list=new URL('../src/pictures/sizes.json',import.meta.url),sizes=existsSync(list)?JSON.parse(readFileSync(list)):{};
const browser=await launchBrowser(),blank=await browser.newPage();
for(const s of pictures.filter(s=>!only.length||only.includes(s.name)))for(const phone of [false,true]){
  const context=await browser.newContext({viewport:phone?{width:400,height:900}:{width:s.wide??1180,height:900},deviceScaleFactor:phone?2:1.6,timezoneId,reducedMotion:'reduce',colorScheme:'light'}),page=await context.newPage();
  page.setDefaultTimeout(8000);
  if(s.who)await context.addCookies(demo.people[s.who].cookie.split(/;\s*/).map(c=>({name:c.slice(0,c.indexOf('=')),value:c.slice(c.indexOf('=')+1),url:origin})));
  await page.goto(origin+(s.path??'/workspace?'+new URLSearchParams({workspace:demo.tenant,role:role[s.who],view:s.view,...(s.q?{q:s.q}:{})})));
  await page.waitForLoadState('networkidle').catch(()=>{});await page.waitForTimeout(900);
  try{await s.open?.(page,phone);if(s.open)await page.waitForTimeout(1200);await s.first?.(page);}catch(e){console.log(s.name,phone?'phone':'wide','could not prepare:',e.message.split('\n')[0]);}
  await page.evaluate(()=>{document.activeElement?.blur();scrollTo(0,0);});
  // The menus take space and say nothing new, so the picture starts beside them.
  if(phone)await page.addStyleTag({content:'.dock{display:none!important}'}).catch(()=>page.evaluate(()=>{const s=new CSSStyleSheet();s.replaceSync('.dock{display:none!important}');document.adoptedStyleSheets=[...document.adoptedStyleSheets,s];}));
  await page.mouse.move(0,0);await page.waitForTimeout(300);
  const box=await (s.keep?.(page)??page.locator(main).first()).boundingBox();
  if(s.edge)for(const side of ['x','y'])box[side]-=s.edge;
  if(s.edge)for(const side of ['width','height'])box[side]+=2*s.edge;
  const height=Math.min(s.tall[+phone],box.height),bytes=await page.screenshot({fullPage:true,clip:{x:box.x,y:box.y,width:box.width,height}});
  // The browser can write webp, so this needs no image library. An empty page does it, because the app blocks such work.
  const webp=await blank.evaluate(async data=>{const picture=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob()),canvas=new OffscreenCanvas(picture.width,picture.height);canvas.getContext('2d').drawImage(picture,0,0);
    const bytes=new Uint8Array(await (await canvas.convertToBlob({type:'image/webp',quality:.82})).arrayBuffer());let text='';for(const b of bytes)text+=String.fromCharCode(b);return [btoa(text),picture.width,picture.height];},bytes.toString('base64')).catch(e=>{console.log(e.message);return null;});
  if(webp){sizes[s.name+(phone?'-phone':'')]=[webp[1],webp[2]];writeFileSync(new URL('../src/pictures/'+s.name+(phone?'-phone':'')+'.webp',import.meta.url),Buffer.from(webp[0],'base64'));console.log(s.name,phone?'phone':'wide',webp[1],webp[2],Math.round(webp[0].length*.75/1024)+' KB');}
  await context.close();
}
await browser.close();
// The page keeps the room for a picture before it comes, so nothing moves.
writeFileSync(list,JSON.stringify(sizes,null,1)+'\n');
