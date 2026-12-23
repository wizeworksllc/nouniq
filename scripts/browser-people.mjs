// People, invites by email, the audit log and the shared parts of a page with a table (ADR-039, ADR-040).
import {pressSignup,submitSignup} from './browser-signup.mjs';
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
  if(shots)await p.screenshot({path:shots+'/'+name+'.png'});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits the screen');
  const {violations}=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  assert.deepEqual(violations.map(v=>v.id+': '+v.nodes.map(n=>n.target).join(' ')),[],name);
};
const small=async(p,name)=>{await p.setViewportSize(phone);await look(p,name+'-phone');await p.setViewportSize(wide);};
const button=(p,name)=>p.getByRole('button',{name,exact:true}),panel=(p,name)=>p.getByRole('dialog',{name});
const api=(p,path,body)=>p.evaluate(async([path,body])=>{const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});if(!r.ok)throw Error(path+' '+r.status+' '+await r.text());return r.json();},[path,body]);
const link=async to=>{
  for(let i=0;i<60;i++){
    const found=(await (await fetch(inbox+'/api/v1/search?query='+encodeURIComponent('to:'+to))).json()).messages?.[0];
    if(found){const text=(await (await fetch(inbox+'/api/v1/message/'+found.ID)).json()),hit=(text.HTML+text.Text).match(/\/join#([\w-]+)/);if(hit)return '/join#'+hit[1];}
    await new Promise(done=>setTimeout(done,250));
  }
  throw Error('No invite came to '+to);
};
try{
  const boss=await tab();
  await boss.goto(origin+'/signup');await boss.getByLabel('Your name',{exact:true}).fill('Nadia Karim');await boss.getByRole('textbox',{name:'Work email',exact:true}).fill('nadia@'+end);
  await boss.getByLabel('Password',{exact:true}).fill(password);await submitSignup(boss);await boss.waitForURL('**/workspace');
  const {tenant}=await api(boss,'/api/workspaces',{title:'Kestrel Foods',first:['repair'],key:randomUUID()}),base='/api/tenants/'+tenant+'/',at=(view,extra={})=>origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view,...extra});
  const team=(await api(boss,base+'organization/unit',{kind:'team',title:'Claims'}).catch(()=>null))?.id;
  const rows=boss.locator('tbody tr');

  // A person who never signs in.
  await boss.goto(at('People'));await boss.getByRole('heading',{level:1,name:'People'}).waitFor();
  await button(boss,'Add person').click();const add=panel(boss,'Add person');
  await add.getByLabel('Name',{exact:true}).fill('Dana Ruiz');await add.getByLabel('Job title').fill('Director of claims');await add.getByLabel('Phone').fill('555-0142');
  await look(boss,'add-person');await small(boss,'add-person');
  await button(add,'Add person').click();await add.waitFor({state:'hidden'});
  await boss.getByRole('row',{name:/Dana Ruiz.*No account/}).waitFor();
  // A file with many people.
  await button(boss,'Import').click();const many=panel(boss,'Import people');
  await many.locator('input[type=file]').setInputFiles({name:'people.csv',mimeType:'text/csv',buffer:Buffer.from('Name,Job title,Email\nTom Osei,Front desk,tom@'+end+'\n'+Array.from({length:22},(_,i)=>'Clerk '+String(i+1).padStart(2,'0')+',Claims clerk,').join('\n'))});
  await many.getByText('Tom Osei').waitFor();await look(boss,'import');
  await button(many,'Add 23 people').click();await many.getByText('We added 23 people.').waitFor();await button(many,'Close').last().click();
  await many.waitFor({state:'hidden'});await boss.getByText('1–12 of 25').waitFor();
  await look(boss,'people');await small(boss,'people');
  await boss.getByRole('navigation',{name:'Pages of people'}).getByRole('button',{name:/next/i}).click();await boss.getByText('13–24 of 25').waitFor();

  // Search and filters stay in the address, so a reload shows the same people.
  await boss.getByRole('searchbox',{name:'Search people'}).fill('front desk');await boss.getByText('1–1 of 1').waitFor();await boss.reload();await boss.getByText('1–1 of 1').waitFor();
  assert.equal(await rows.count(),1);await button(boss,'Clear filters').click();
  await boss.getByRole('combobox',{name:'Account'}).selectOption('active');await boss.getByText('1–1 of 1').waitFor();
  await boss.getByRole('searchbox',{name:'Search people'}).fill('nobody');await boss.getByText('Nothing matches.').waitFor();await button(boss,'Clear filters').click();await boss.getByText('1–12 of 25').waitFor();

  // Invite one person from the list and one address. The list stays in use next to the panel.
  await button(boss,'Invite people').click();const invite=panel(boss,'Invite people'),who=invite.getByLabel('People',{exact:true});
  await who.fill('Tom');await invite.getByRole('button',{name:/^Tom Osei/}).click();await invite.getByText('tom@'+end).waitFor();
  await who.fill('lena@'+end+', ');await invite.getByText('lena@'+end).waitFor();
  await invite.getByRole('radio',{name:/^Support staff/}).check();await invite.getByLabel(/^Message/).fill('See evil.example');
  await invite.getByText('Take the web address or the email out of the message.').waitFor();assert.ok(await button(invite,'Send 2 invites').isDisabled());await look(boss,'invite-message');
  await invite.getByLabel(/^Message/).fill('here is your invite to nouniq.com');
  await look(boss,'invite');await small(boss,'invite');
  await button(invite,'Send 2 invites').click();await invite.getByText('We sent 2 invites.').waitFor();
  await button(invite,'Close').last().click();await invite.waitFor({state:'hidden'});
  await boss.getByRole('combobox',{name:'Account'}).selectOption('invited');await boss.getByText('1–2 of 2').waitFor();
  await boss.getByRole('button',{name:'Actions for lena@'+end}).click();await boss.getByRole('menuitem',{name:'Cancel invite'}).click();await boss.getByText('1–1 of 1').waitFor();

  // Tom opens the email, and joins without a code.
  const tom=await tab();await tom.goto(origin+await link('tom@'+end));await look(tom,'join');await small(tom,'join');
  await tom.getByLabel('Your full name').fill('Tom Osei');await tom.locator('#join form input[name=password]').fill(password);
  const terms=tom.locator('#join form input[name=terms]');if(await terms.count())await terms.check();
  await pressSignup(tom,tom.locator('#join form button:not([type=button])'));await tom.waitForURL('**/workspace**');
  await boss.goto(at('People',{find:'Tom'}));await boss.getByRole('row',{name:/Tom Osei.*Front desk.*Support staff.*Active/}).waitFor();
  assert.equal(await rows.count(),1,'One person, not two');

  // The page of one person.
  await button(boss,'Tom Osei').click();await boss.getByRole('heading',{level:1,name:'Tom Osei'}).waitFor();await boss.getByRole('heading',{name:'Details'}).waitFor();
  await look(boss,'person');await small(boss,'person');
  await button(boss,'Edit').click();const edit=panel(boss,'Edit Tom Osei');await edit.getByLabel('Job title').fill('Front desk lead');await button(edit,'Save changes').click();await edit.waitFor({state:'hidden'});
  await boss.getByText('Front desk lead').first().waitFor();
  await boss.getByRole('button',{name:'More actions for Tom Osei'}).click();await boss.getByRole('menuitem',{name:'See activity'}).click();
  await boss.getByRole('heading',{level:1,name:'Audit log'}).waitFor();await boss.getByRole('row',{name:/Tom Osei.*Invite accepted/}).waitFor();assert.equal(await boss.getByRole('combobox',{name:'Person'}).locator('option:checked').innerText(),'Person: Tom Osei');
  await boss.goto(at('People',{find:'Dana'}));await button(boss,'Dana Ruiz').click();await boss.getByRole('button',{name:'More actions for Dana Ruiz'}).click();await boss.getByRole('menuitem',{name:'Delete person'}).click();
  const sure=boss.getByRole('alertdialog',{name:'Delete Dana Ruiz?'});await sure.waitFor();await look(boss,'delete');await button(sure,'Delete person').click();
  await boss.getByRole('heading',{level:1,name:'People'}).waitFor();await boss.getByText('1–12 of 24').waitFor();

  // A code by hand, also for an agent.
  await button(boss,'Invite people').click();await button(invite,'Get a code').click();const code=panel(boss,'Get a code');await code.getByLabel('Role').selectOption('agent');await button(code,'Get a code').click();
  assert.ok((await code.getByRole('textbox',{name:'The code'}).inputValue()).length>8);await look(boss,'code');
  await code.getByRole('button',{name:/^Cancel the code/}).click();await code.getByText('The code does not work anymore.').waitFor();

  // The audit log.
  await boss.goto(at('History'));await boss.getByRole('heading',{level:1,name:'Audit log'}).waitFor();await rows.first().waitFor();await look(boss,'audit');await small(boss,'audit');
  await boss.getByRole('combobox',{name:'Action'}).selectOption({label:'Action: Person deleted'});await boss.getByText('1–1 of 1').waitFor();
  await rows.first().getByRole('button').first().click();const entry=panel(boss,'Log entry');await entry.getByText('person.deleted').waitFor();await look(boss,'audit-entry');
  await boss.keyboard.press('Escape');await entry.waitFor({state:'hidden'});
  for(const [view,name] of [['Access','access'],['Things','things'],['Administration','settings']]){await boss.goto(at(view));await boss.getByRole('heading',{level:1}).waitFor();await boss.waitForTimeout(700);await look(boss,name);await small(boss,name);}
  for(const [view,name] of [['Stuck','blocked'],['','open-work'],['Guides','guides'],['Reports','reports'],['Ratings','feedback'],['Cover','away']]){await boss.goto(at(view,{role:'manager'}));await boss.getByRole('heading',{level:1}).waitFor();await boss.waitForTimeout(700);await look(boss,name);}
  console.log('Passed people, invites by email, joining, the audit log and the pages with a table.');
}catch(e){for(const c of browser.contexts())for(const p of c.pages())if(shots)await p.screenshot({path:shots+'/failed-'+Date.now()+'.png'}).catch(()=>{});throw e;}
finally{await browser.close();}
