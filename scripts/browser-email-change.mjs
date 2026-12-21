// A person changes the email of the account, and the old address takes it back (ADR-036).
import {submitSignup} from './browser-signup.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {AxeBuilder} from '@axe-core/playwright';
import {launchBrowser} from './browser-launch.mjs';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321',capture='http://localhost:'+(process.env.NOUNIQ_MAIL_PORT??'4326');
const shots=process.argv[2];if(shots)mkdirSync(shots,{recursive:true});
const browser=await launchBrowser(),secret=()=>randomBytes(24).toString('base64url');
const context=await browser.newContext({viewport:{width:1280,height:800}}),page=await context.newPage(),thief=await (await browser.newContext()).newPage(),owner=await (await browser.newContext({viewport:{width:390,height:844}})).newPage();
const old='maya-'+randomUUID().slice(0,8)+'@kestrel.example',fresh='maya-'+randomUUID().slice(0,8)+'@northwind.example',password=secret(),changed=secret();
const look=async(p,name)=>{
  if(shots)await p.screenshot({path:shots+'/'+name+'.png',fullPage:true});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits the screen');
  const {violations}=await new AxeBuilder({page:p}).analyze();
  assert.deepEqual(violations.map(v=>v.id+': '+v.nodes.map(n=>n.target).join(' ')),[],name);
};
async function letter(to,subject){
  for(let i=0;i<60;i++){
    const {messages}=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:'+to))).json();
    const found=messages?.find(m=>m.Subject===subject);
    if(found)return (await fetch(capture+'/api/v1/message/'+found.ID)).json();
    await delay(200);
  }
  throw Error('No email: '+subject);
}
async function signIn(p,email,word){
  await p.goto(origin+'/?account');
  await p.getByRole('textbox',{name:'Work email',exact:true}).fill(email);
  await p.getByLabel('Password',{exact:true}).fill(word);
  // The walk before this one signs in too, and the limit of sign-ins counts both. Wait for it, as a person does.
  for(let attempt=0;attempt<4;attempt++){
    const answer=p.waitForResponse(r=>r.url().endsWith('/sign-in/email')&&r.request().method()==='POST');
    await p.getByRole('button',{name:'Sign in',exact:true}).click();
    const response=await answer;
    if(response.status()!==429)return;
    await delay((Number(response.headers()['x-retry-after'])||12)*1000+500);
  }
}
try{
  await page.goto(origin+'/?account');
  await page.getByRole('button',{name:'I am new here'}).click();
  await page.getByLabel('Your name',{exact:true}).fill('Maya Okafor');
  await page.getByRole('textbox',{name:'Work email',exact:true}).fill(old);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await submitSignup(page);
  await page.getByRole('heading',{name:'Your account'}).waitFor();
  await signIn(thief,old,password);
  await thief.getByRole('heading',{name:'Your account'}).waitFor();
  await page.getByRole('link',{name:'Change my email'}).click();
  await page.getByRole('heading',{name:'Change your email'}).waitFor();
  await page.getByText(old).waitFor();
  await look(page,'1-form');
  await page.getByLabel('New email').fill(fresh);
  await page.locator('#new-email').getByLabel('Password now').fill('not my password');
  await page.getByRole('button',{name:'Send the code'}).click();
  await page.getByRole('alert').filter({hasText:'This password is not right.'}).waitFor();
  await page.getByRole('button',{name:'I forgot my password'}).waitFor();
  await look(page,'2-wrong-password');
  await page.locator('#new-email').getByLabel('Password now').fill(password);
  await page.getByRole('button',{name:'Send the code'}).click();
  await page.getByRole('heading',{name:'Look in your new inbox'}).waitFor();
  await look(page,'3-code');
  await page.locator('#email-code').getByLabel('Your code').fill('00000000');
  await page.getByRole('button',{name:'Change my email'}).click();
  await page.getByRole('alert').filter({hasText:'This code is not right'}).waitFor();
  await look(page,'4-wrong-code');
  // A reload goes on with the code that waits.
  await page.reload();
  await page.getByRole('heading',{name:'Look in your new inbox'}).waitFor();
  const code=String((await letter(fresh,'Your code to change your email')).Text).match(/\b\d{8}\b/)[0];
  await page.locator('#email-code').getByLabel('Your code').fill(code);
  await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'Your email is changed'}).waitFor();
  await look(page,'5-done');
  await thief.reload();
  await thief.getByRole('heading',{name:'Hello again'}).waitFor();
  const note=await letter(old,'Your NounIQ email changed');
  assert.doesNotMatch(note.Text+note.HTML,new RegExp(fresh));
  const link=String(note.Text).match(/\S+\/login#undo=\S+/)[0];
  await owner.goto(link);
  await owner.getByRole('heading',{name:'Was this not you?'}).waitFor();
  assert.doesNotMatch(owner.url(),/undo/);
  await look(owner,'6-undo');
  await owner.getByRole('button',{name:'Put it back'}).click();
  await owner.getByRole('heading',{name:'Your old email is back'}).waitFor();
  await look(owner,'7-undone');
  await owner.locator('#set-password').getByLabel('New password',{exact:true}).fill(changed);
  await owner.getByRole('button',{name:'Save my password'}).click();
  await owner.getByText('Your new password is ready. Sign in with it.').waitFor();
  await page.goto(origin+'/?account');
  await page.getByRole('heading',{name:'Hello again'}).waitFor();
  await signIn(owner,old,changed);
  await owner.getByRole('heading',{name:'Your account'}).waitFor();
  await letter(fresh,'Your NounIQ email changed back');
  await thief.goto('about:blank');await thief.goto(link);
  await thief.getByRole('heading',{name:'This link is too old'}).waitFor();
  await look(thief,'8-too-old');
  console.log('Passed: new email with a password and a code, other devices signed out, and the old address took the account back one time.');
}finally{await browser.close();}
