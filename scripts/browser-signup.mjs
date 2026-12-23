import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const capture='http://localhost:'+(process.env.NOUNIQ_MAIL_PORT??'4326');
export const signUpSubject='Your code for NounIQ';
// The newest email with this subject for this address, from the local mail catcher.
export async function mailTo(address,subject,after=''){
  for(let i=0;i<60;i++){
    const {messages}=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:'+address))).json();
    const found=messages?.find(m=>m.Subject===subject&&m.ID!==after);
    if(found)return (await fetch(capture+'/api/v1/message/'+found.ID)).json();
    await wait(200);
  }
  throw Error('No email: '+subject);
}
export const codeIn=letter=>String(letter.Text).match(/\b\d{8}\b/)[0];
// Acceptance creates several independent workspaces from one browser host.
export async function submitSignup(page){
  await page.getByRole('checkbox',{name:/I agree to the terms/}).check();
  let button='Create my account';
  const {signUpCode}=await page.evaluate(async()=>(await fetch('/api/account-capabilities')).json());
  if(signUpCode){
    const email=await page.getByRole('textbox',{name:'Work email',exact:true}).inputValue();
    await page.getByRole('button',{name:button,exact:true}).click();
    await page.getByRole('heading',{name:'Look in your inbox',exact:true}).waitFor();
    await page.locator('#sign-code').getByLabel('Your code').fill(codeIn(await mailTo(email,signUpSubject)));
    button='Open my account';
  }
  await pressSignup(page,page.getByRole('button',{name:button,exact:true}));
}
// A new account can meet the limit of 3 in 10 seconds. The page says how long to wait, and the same button works then.
export async function pressSignup(page,button){
  for(let attempt=0;attempt<4;attempt++){
    const response=page.waitForResponse(r=>r.url().endsWith('/sign-up/email')&&r.request().method()==='POST');
    await button.click();
    const result=await response;
    if(result.ok())return;
    assert.equal(result.status(),429,'Unexpected signup response '+result.status());
    const seconds=Number(result.headers()['x-retry-after']??result.headers()['retry-after']);
    await wait((Number.isFinite(seconds)&&seconds>0?Math.min(seconds,120):12)*1000+500);
  }
  throw Error('The account signup rate limit persisted after four attempts.');
}
