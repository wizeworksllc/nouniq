import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

// Acceptance creates several independent workspaces from one browser host.
export async function submitSignup(page){
  await page.getByRole('checkbox',{name:/I agree to the terms/}).check();
  for(let attempt=0;attempt<4;attempt++){
    const response=page.waitForResponse(r=>r.url().endsWith('/sign-up/email')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Create my account',exact:true}).click();
    const result=await response;
    if(result.ok())return;
    assert.equal(result.status(),429,'Unexpected signup response '+result.status());
    const seconds=Number(result.headers()['x-retry-after']??result.headers()['retry-after']);
    await wait((Number.isFinite(seconds)&&seconds>0?Math.min(seconds,120):12)*1000+500);
  }
  throw Error('The account signup rate limit persisted after four attempts.');
}
