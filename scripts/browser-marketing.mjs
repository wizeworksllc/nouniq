import {launchBrowser} from './browser-launch.mjs';
import {AxeBuilder} from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const origin='http://localhost:4321',capture='http://localhost:4326',dir=process.env.NOUNIQ_PUBLIC_EVIDENCE;
const browser=await launchBrowser();
const page=await (await browser.newContext()).newPage(),errors=[];
page.setDefaultTimeout(8000);
page.on('pageerror',e=>errors.push(e.message));
const link=name=>page.getByRole('link',{name,exact:true});
const button=name=>page.getByRole('button',{name,exact:true});
const field=name=>page.getByLabel(name);
async function visit(name){
  await link(name).click();
  await page.locator('h1').waitFor();
  await page.waitForFunction(name=>document.title===name+' | NounIQ',name);
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:950});
    await page.evaluate(()=>document.fonts.ready);
    if(dir&&[390,1440].includes(width))await page.screenshot({path:dir+'/'+name+'-'+width+'.png',fullPage:true});
    if(!await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))errors.push([name,width,'page overflow']);
    if([320,1440].includes(width)){
      const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
      for(const v of audit.violations)errors.push([name,width,v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    }
  }
}
try{
  await page.goto(origin);
  await visit('Product');
  await link('Request a product tour').click();
  assert.equal(await field('Topic').inputValue(),'Product tour');
  await visit('Solutions');
  for(const name of ['People operations','Facilities','Customer support','IT services']){
    await button(name).click();
    assert.equal(await button(name).getAttribute('aria-pressed'),'true');
  }
  await link('Read the setup guide').click();await page.waitForURL('**/docs#workflows');
  await visit('Documentation');
  await field('Search guides').fill('zzznomatch');await button('Show all guides').click();
  await field('Search guides').fill('DNS');await link('Connect a custom domain').click();
  await page.waitForURL('**/docs#domain');
  await visit('Contact');
  await button('Send message').click();assert.ok(await page.locator('form:invalid').count());
  await link('Find your support portal').first().click();await page.getByLabel('Support address').waitFor();
  await link('NounIQ home').click();
  await visit('Pricing');
  await page.getByLabel('People handling requests').selectOption('11 to 50');
  await page.getByLabel('Monthly requests').selectOption('Over 10,000');
  await link('Request pricing').click();
  assert.equal(await field('Topic').inputValue(),'Pricing');
  assert.match(await field('Message').inputValue(),/11 to 50.*Over 10,000/);
  const email=randomUUID()+'@example.test';
  await field('Name').fill('Website evaluation');await field('Organization').fill('Example lab');
  await field('Work email').fill(email);await button('Send message').click();
  await page.getByText('Message received').waitFor();
  const reference=await page.getByRole('status').locator('strong').innerText();
  let found=false;
  for(let i=0;i<30&&!found;i++){
    const matches=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:inquiries@nouniq.test'))).json();
    if(matches.messages.length){
      const message=await (await fetch(capture+'/api/v1/message/'+matches.messages[0].ID)).json();
      found=message.Text.includes(reference)&&message.Text.includes(email)&&message.Text.includes('11 to 50');
    }
    if(!found)await wait(200);
  }
  assert.ok(found,'Mailpit captured the submitted inquiry');
  await button('Send another message').click();await field('Name').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Passed five marketing pages, responsive layouts, accessibility, solution guides, documentation search, quote handoff, contact validation and mail capture.');
}finally{await browser.close();}
