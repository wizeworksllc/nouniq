import {submitSignup} from './browser-signup.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {launchBrowser} from './browser-launch.mjs';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321',capture='http://localhost:'+(process.env.NOUNIQ_MAIL_PORT??'4326');
const browser=await launchBrowser();
const secret=()=>randomBytes(24).toString('base64url');
const initial=secret(),changed=secret(),restored=secret(),email='recovery-'+randomUUID()+'@example.test';
const page=await browser.newPage(),other=await browser.newPage(),guest=await browser.newPage();
async function session(p){return p.evaluate(async()=>await (await fetch('/api/auth/get-session')).json());}
async function signIn(p,password){
  await p.goto(origin+'/?account');
  await p.getByRole('textbox',{name:'Work email',exact:true}).fill(email);
  await p.getByLabel('Password',{exact:true}).fill(password);
  await p.getByRole('button',{name:'Sign in',exact:true}).click();
  await p.getByRole('heading',{name:'Your account'}).waitFor();
}
try{
  await page.goto(origin+'/?account');
  await page.getByRole('button',{name:'I am new here'}).click();
  await page.getByLabel('Your name',{exact:true}).fill('Recovery test');
  await page.getByRole('textbox',{name:'Work email',exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill(initial);
  await submitSignup(page);
  await page.getByRole('heading',{name:'Your account'}).waitFor();
  let reads=0,writes=0;
  page.on('request',req=>{
    if(req.url().endsWith('/get-session'))reads++;
    if(req.url().endsWith('/sign-up/email'))writes++;
  });
  await page.route('**/api/auth/get-session',route=>route.fulfill({status:429,headers:{'Retry-After':'1'}}),{times:1});
  await page.reload();
  await page.getByRole('heading',{name:'Your account'}).waitFor();
  assert.equal(reads,2);assert.equal(writes,0);
  console.log('Account recovered from a throttled session read without replaying signup.');
  await signIn(other,initial);
  await page.locator('#change-password').getByLabel('Password now').fill(initial);
  await page.locator('#change-password').getByLabel('New password').fill(changed);
  await page.getByRole('button',{name:'Save my new password'}).click();
  await page.getByText('Your new password is ready. We signed you out on your other devices.').waitFor();
  assert.equal((await session(page)).user.email,email);
  assert.equal(await session(other),null);
  await guest.goto(origin+'/login');
  await guest.getByRole('button',{name:'I forgot my password'}).click();
  await guest.locator('#recovery').getByLabel('Work email').fill(email);
  await guest.getByRole('button',{name:'Send me the link'}).click();
  await guest.getByText('If this address has an account, the link comes by email.').waitFor();
  let message;
  for(let i=0;i<60 && !message;i++){
    const result=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:'+email))).json();
    const match=result.messages?.find(m=>m.Subject==='Reset your NounIQ password');
    if(match)message=await (await fetch(capture+'/api/v1/message/'+match.ID)).json();
    else await delay(200);
  }
  assert.ok(message,'The synthetic mailbox received the reset email');
  const link=String(message.Text).split(/\s+/).find(word=>word.startsWith(origin+'/api/auth/reset-password/'));
  assert.ok(link,'The email contains a same-origin recovery link');
  await guest.goto(link);
  await guest.locator('#set-password').getByLabel('New password',{exact:true}).fill(restored);
  await guest.getByRole('button',{name:'Save my new password',exact:true}).click();
  await guest.getByText('Your new password is ready. Sign in with it.').waitFor();
  assert.equal(await session(page),null);
  await signIn(other,restored);
  await guest.goto(link);
  await guest.getByText('This link does not work now. Ask for a new one.').waitFor();
  console.log('Passed: account password change, revocation of other devices, email recovery, single-use reset and sign-in with the new password.');
}finally{await browser.close();}
