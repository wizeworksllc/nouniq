// A new account proves its address, and a workspace lets in only the addresses of its list (ADR-037).
import {codeIn,mailTo,signUpSubject} from './browser-signup.mjs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {AxeBuilder} from '@axe-core/playwright';
import {launchBrowser} from './browser-launch.mjs';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321';
const shots=process.argv[2];if(shots)mkdirSync(shots,{recursive:true});
const browser=await launchBrowser(),end=randomUUID().slice(0,6)+'.example';
const wide={width:1280,height:800},phone={width:390,height:844};
const tab=async(viewport=wide)=>{const p=await (await browser.newContext({viewport,reducedMotion:'reduce'})).newPage();p.setDefaultTimeout(20000);return p;};
const look=async(p,name)=>{
  if(shots)await p.screenshot({path:shots+'/'+name+'.png',fullPage:true});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits the screen');
  const {violations}=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  assert.deepEqual(violations.map(v=>v.id+': '+v.nodes.map(n=>n.target).join(' ')),[],name);
};
const button=(p,name)=>p.getByRole('button',{name,exact:true}),heading=(p,name)=>p.getByRole('heading',{name,exact:true});
const wrong=code=>String((Number(code)+1)%100000000).padStart(8,'0');
async function newcomer(p,name,email){
  await p.goto(origin+'/signup');
  await p.getByLabel('Your name',{exact:true}).fill(name);
  await p.getByRole('textbox',{name:'Work email',exact:true}).fill(email);
  await p.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('base64url'));
  await p.getByRole('checkbox',{name:/I agree to the terms/}).check();
  await button(p,'Create my account').click();
  await heading(p,'Look in your inbox').waitFor();
}
// The limit of sign-ups counts the walks before this one too.
async function open(p,code){
  const box=p.locator('#sign-code').getByLabel('Your code');
  await box.fill(code);
  for(let i=0;i<5;i++){
    const answer=p.waitForResponse(r=>r.url().endsWith('/sign-up/email'));
    await button(p,'Open my account').click();
    const r=await answer;if(r.status()!==429)return r.status();
    await delay((Number(r.headers()['x-retry-after'])||10)*1000+500);
  }
}
async function account(p,name,email){
  await newcomer(p,name,email);
  assert.equal(await open(p,codeIn(await mailTo(email,signUpSubject))),200);
  await p.waitForURL('**/workspace');
}
const api=(p,path,body)=>p.evaluate(async([path,body])=>{const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});if(!r.ok)throw Error(path+' '+r.status);return r.json();},[path,body]);
const type=async(p,code)=>{await button(p,'I have an invite').click();await p.getByLabel('Your code',{exact:true}).fill(code);await button(p,'Go in').click();};
try{
  const boss=await tab(),mail='nadia@'+end;
  await newcomer(boss,'Nadia Karim',mail);
  await look(boss,'1-sign-code');
  const code=codeIn(await mailTo(mail,signUpSubject));
  assert.equal(await open(boss,wrong(code)),400);
  await boss.getByRole('alert').filter({hasText:'This code is not right'}).waitFor();
  await look(boss,'2-wrong-code');
  await button(boss,'Other address').click();
  await heading(boss,'Nice to meet you').waitFor();
  assert.equal(await boss.getByLabel('Your name',{exact:true}).inputValue(),'Nadia Karim');
  await button(boss,'Create my account').click();await heading(boss,'Look in your inbox').waitFor();
  const first=await mailTo(mail,signUpSubject);
  await button(boss,'New code').click();await boss.getByText('A new code is on its way.').waitFor();
  let next=await mailTo(mail,signUpSubject);
  for(let i=0;i<20&&next.ID===first.ID;i++){await delay(200);next=await mailTo(mail,signUpSubject);}
  assert.equal(await open(boss,codeIn(next)),200);await boss.waitForURL('**/workspace');

  // Somebody else types this address. The screen is the same, and the owner gets an email.
  const small=await tab(phone);
  await newcomer(small,'Somebody',mail);await look(small,'3-phone-sign-code');
  assert.match((await mailTo(mail,'You have a NounIQ account already')).Text,/Nothing changed/);

  await boss.getByLabel('What is your company called?').fill('Kestrel Foods');await button(boss,'Open my workspace').click();
  await heading(boss,'Nothing needs you.').waitFor();
  const {tenant}=(await api(boss,'/api/workspaces'))[0],base='/api/tenants/'+tenant+'/';
  await look(boss,'4-settings');
  await boss.getByRole('button',{name:/^Whose email fits/}).click();
  await heading(boss,'Whose email fits').waitFor();
  await boss.getByRole('radio',{name:/^Anybody with a code/}).waitFor();
  await look(boss,'5-anybody');
  // Tom comes in before the list.
  const tom=await tab();await account(tom,'Tom Osei','tom@osei-repairs.example'.replace('tom','tom'+Date.now()));
  await type(tom,(await api(boss,base+'invites',{role:'provider'})).code);await button(tom,'I have an invite').waitFor({state:'hidden'});

  await boss.getByRole('radio',{name:/^Only these addresses/}).click();
  await boss.getByText('The list is on. It works for the next person.').waitFor();
  await boss.getByText('1 person. Yours ends like this too.').waitFor();
  const box=boss.getByLabel('Add one');
  await box.fill('gmail');await button(boss,'Add it').click();await boss.getByText('Type the part after the @, like company.com.').waitFor();
  await box.fill('@gmail.com');await button(boss,'Add it').click();
  await boss.getByText('Everybody can get an address at gmail.com.').waitFor();
  await look(boss,'6-public');
  await box.fill('@farms-'+end);await button(boss,'Add it').click();
  await boss.getByText('@farms-'+end+' fits now.').waitFor();
  await boss.getByRole('region',{name:'Do not fit the list'}).getByText('Tom Osei').waitFor();
  await look(boss,'7-only');
  await boss.setViewportSize(phone);await look(boss,'8-phone-only');await boss.setViewportSize(wide);

  await boss.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view:'People'}));
  await button(boss,'Invite people').click();await button(boss,'Get a code').click();
  const invite=boss.getByRole('dialog',{name:'Get a code'});
  await invite.getByRole('radio',{name:/^An address from your list/}).waitFor();
  await button(invite,'Get a code').click();
  const listed=await invite.getByRole('textbox',{name:'The code',exact:true}).inputValue();
  const guest='lena'+Date.now()+'@gmail.example';
  await invite.getByRole('radio',{name:/^One other address/}).click();
  await invite.getByLabel('Their email').fill(guest);
  await look(boss,'9-invite');
  await button(invite,'Get a code').click();await boss.getByText('Only '+guest+'.').waitFor();
  const own=await invite.getByRole('textbox',{name:'The code',exact:true}).inputValue();
  await look(boss,'10-waiting');

  // Lena has a code for the list first. It says no. Then her own code works.
  const lena=await tab();await account(lena,'Lena Fischer',guest);
  await type(lena,listed);await heading(lena,'This email does not fit').waitFor();
  await lena.getByText('@farms-'+end).waitFor();
  await look(lena,'11-not-fit');
  await lena.setViewportSize(phone);await look(lena,'12-phone-not-fit');await lena.setViewportSize(wide);
  await button(lena,'Other code').click();
  await lena.getByLabel('Your code',{exact:true}).fill(own);await button(lena,'Go in').click();
  await button(lena,'Go in').waitFor({state:'hidden'});
  assert.equal((await api(lena,'/api/workspaces'))[0].tenant,tenant);

  // An account from before has no proof. It types one code, and only one time.
  const old='omar@farms-'+end,omar=await tab();await account(omar,'Omar Haddad',old);
  execFileSync('docker',['compose','-p',process.env.NOUNIQ_STACK??'nouniq-integration-check','exec','-T','db','gosu','postgres','psql','-U','postgres','-d','nouniq','-q','-v','ON_ERROR_STOP=1','-c',
    `UPDATE auth."user" SET "emailVerified"=false WHERE email='${old}'`]);
  await type(omar,listed);await heading(omar,'Is this your email?').waitFor();
  const sent=codeIn(await mailTo(old,'Your code to join a workspace'));
  await omar.getByLabel('Your code',{exact:true}).fill(wrong(sent));await button(omar,'Go in').click();
  await omar.getByText('This code is not right').waitFor();
  await look(omar,'16-prove');
  await omar.getByLabel('Your code',{exact:true}).fill(sent);await button(omar,'Go in').click();
  await button(omar,'Go in').waitFor({state:'hidden'});
  assert.equal((await api(omar,'/api/workspaces'))[0].tenant,tenant);

  // Lena shows as a person who got in with a code of her own.
  await boss.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view:'Administration',q:'Emails'}));
  await boss.getByText('You let this address in.').waitFor();
  await look(boss,'13-both');
  await lena.goto(origin+'/?account=email');await heading(lena,'Change your email').waitFor();
  await lena.getByLabel('New email').fill('lena@other.example');await lena.locator('#new-email').getByLabel('Password now').fill('anything');
  await button(lena,'Send the code').click();
  await lena.getByRole('alert').filter({hasText:'Kestrel Foods lets in only @'+end+' and @farms-'+end+'.'}).waitFor();
  await look(lena,'14-change-no');

  await boss.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view:'History'}));
  const lines=boss.getByRole('row',{name:/Email rules changed/}),entry=boss.getByRole('dialog',{name:'Log entry'});await lines.nth(1).waitFor();
  await lines.last().getByRole('button').first().click();await entry.getByText(/turned the email list on/).waitFor();await boss.keyboard.press('Escape');await entry.waitFor({state:'hidden'});
  await lines.filter({hasText:'Email rules changed'}).first().getByRole('button').first().click();await entry.getByText(/@farms-\S+/).waitFor();
  await look(boss,'15-history');
  console.log('Passed: a code for a new account, a list of addresses, a code for one other person, one proof for an old account, and a refusal that says what fits.');
}finally{await browser.close();}
