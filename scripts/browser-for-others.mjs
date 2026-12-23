// A request for another person, and the page behind the email to a person without an account (ADR-042).
import {submitSignup} from './browser-signup.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {AxeBuilder} from '@axe-core/playwright';
import {launchBrowser} from './browser-launch.mjs';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321',inbox='http://localhost:'+(process.env.NOUNIQ_MAIL_PORT??4326);
const shots=process.argv[2];if(shots)mkdirSync(shots,{recursive:true});
const browser=await launchBrowser(),end=randomUUID().slice(0,6)+'.example',password=randomBytes(24).toString('base64url');
const wide={width:1440,height:960},phone={width:390,height:844};
const tab=async()=>{const p=await (await browser.newContext({viewport:wide,reducedMotion:'reduce'})).newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>{throw e;});return p;};
const look=async(p,name)=>{
  await p.waitForTimeout(400);// A panel can still move.
  if(shots)await p.screenshot({path:shots+'/'+name+'.png'});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits the screen');
  const {violations}=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  assert.deepEqual(violations.map(v=>v.id+': '+v.nodes.map(n=>n.target).join(' ')),[],name);
};
const small=async(p,name)=>{await p.setViewportSize(phone);await look(p,name+'-phone');await p.setViewportSize(wide);};
const button=(p,name)=>p.getByRole('button',{name,exact:true}),panel=(p,name)=>p.getByRole('dialog',{name});
const api=(p,path,body)=>p.evaluate(async([path,body])=>{const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});if(!r.ok)throw Error(path+' '+r.status+' '+await r.text());return r.json();},[path,body]);
const mail=async(to,subject)=>{
  for(let i=0;i<80;i++){
    const found=(await (await fetch(inbox+'/api/v1/search?query='+encodeURIComponent('to:'+to))).json()).messages?.find(m=>subject.test(m.Subject));
    if(found){const m=await (await fetch(inbox+'/api/v1/message/'+found.ID)).json();return {html:m.HTML,path:(m.HTML+m.Text).match(/\/request#[\w-]+/)?.[0]};}
    await new Promise(done=>setTimeout(done,250));
  }
  throw Error('No email '+subject+' came to '+to);
};
try{
  const boss=await tab();
  await boss.goto(origin+'/signup');await boss.getByLabel('Your name',{exact:true}).fill('Mina Park');await boss.getByRole('textbox',{name:'Work email',exact:true}).fill('mina@'+end);
  await boss.getByLabel('Password',{exact:true}).fill(password);await submitSignup(boss);await boss.waitForURL('**/workspace');
  const {tenant}=await api(boss,'/api/workspaces',{title:'Kestrel Foods',first:['repair'],key:randomUUID()}),base='/api/tenants/'+tenant+'/',at=(role,view,extra={})=>origin+'/workspace?'+new URLSearchParams({workspace:tenant,role,view,...extra});
  const dana='person:'+randomUUID(),to='dana@'+end;
  await api(boss,base+'people/save',{id:dana,revision:0,name:'Dana Ruiz',job:'Director of claims',email:to,phone:'',team:null});

  // The box is the same as before, with one small link under it.
  await boss.goto(at('initiator','Overview'));await button(boss,'Ask for somebody else').waitFor();await look(boss,'ask');await small(boss,'ask');
  await button(boss,'Ask for somebody else').click();const pick=panel(boss,'Who is it for?');await pick.getByRole('searchbox',{name:'Search people'}).fill('claims');
  await pick.getByText('Dana Ruiz').waitFor();await look(boss,'pick');await small(boss,'pick');
  await pick.getByRole('button',{name:/Dana Ruiz/}).click();await pick.waitFor({state:'hidden'});await boss.getByText('This is for').waitFor();await look(boss,'ask-for-dana');
  await button(boss,'It is for me').click();await button(boss,'Ask for somebody else').waitFor();

  // The same from the page of the person.
  await boss.goto(at('designer','People',{find:'Dana'}));await button(boss,'Dana Ruiz').click();await boss.getByRole('heading',{level:1,name:'Dana Ruiz'}).waitFor();await button(boss,'New request').waitFor();await look(boss,'person');await small(boss,'person');
  await button(boss,'New request').click();await boss.getByText('This is for').waitFor();
  const words='The printer in my office is broken';
  await boss.getByRole('textbox').or(boss.getByRole('searchbox')).or(boss.getByRole('combobox')).first().fill(words);
  await boss.getByText(new RegExp('as written','i')).first().click();
  await boss.getByText(/For Dana Ruiz/).first().waitFor();await look(boss,'your-requests');

  // Dana has no account. The email opens the request.
  const news=await mail(to,/We have a request for you/),reader=await tab();
  await reader.setContent(news.html);if(shots)await reader.screenshot({path:shots+'/email.png',fullPage:true});
  await reader.goto(origin+news.path);await reader.getByRole('heading',{level:1}).waitFor();await reader.getByText(/Mina Park at Kestrel Foods/).waitFor();await look(reader,'link');await small(reader,'link');
  const {rows}=await api(boss,base+'person-requests?'+new URLSearchParams({id:dana,term:'',state:'',page:'0'})),run=rows[0].run;
  assert.equal(rows[0].by,'Mina Park');
  await button(reader,'Stop emails').click();await button(reader,'Send emails again').click();await button(reader,'Stop emails').waitFor();
  // The worker asks if it works. Dana answers on the page, without an account.
  const me=(await api(boss,'/api/me').catch(()=>null))?.id??(await api(boss,base+'lookup/designer/people?'+new URLSearchParams({term:'Mina',page:'0'})).then(r=>r.rows[0].actor));
  await api(boss,base+'reassign',{run,node:'fulfill',revision:1,provider:me,reason:'Fix it'});
  await api(boss,base+'ask',{run,node:'fulfill',id:randomUUID(),question:'The printer has a new part. Does it print now?',confirmation:true});
  const ask=await mail(to,/Does it work now/);await reader.goto('about:blank');await reader.goto(origin+ask.path);
  await reader.getByRole('heading',{name:'Does it work?'}).waitFor();await look(reader,'link-question');await small(reader,'link-question');
  await reader.getByRole('button',{name:/^Yes/}).click();await reader.getByRole('heading',{level:1,name:words}).waitFor();await look(reader,'link-answered');
  assert.equal((await api(boss,base+'request-detail/'+run)).clarifications[0].verdict,'confirmed');
  await reader.goto(origin+'/request#'+'x'.repeat(32));await reader.getByRole('heading',{name:'This link does not work now'}).waitFor();await look(reader,'link-old');
  await boss.goto(at('designer','People',{find:'Dana'}));await button(boss,'Dana Ruiz').click();await boss.getByRole('row',{name:/Mina Park/}).waitFor();await look(boss,'person-requests');
  console.log('Passed a request for another person, the email and its page.');
}catch(e){for(const c of browser.contexts())for(const p of c.pages())if(shots)await p.screenshot({path:shots+'/failed-'+Date.now()+'.png'}).catch(()=>{});throw e;}
finally{await browser.close();}
