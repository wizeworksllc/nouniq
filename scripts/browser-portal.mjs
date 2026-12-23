import {launchBrowser} from './browser-launch.mjs';
import {AxeBuilder} from '@axe-core/playwright';
import {submitSignup} from './browser-signup.mjs';
import {randomBytes,randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {button,createWorkspace,exact,pageUrl,row,unfold} from './browser-parts.mjs';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321',capture='http://localhost:'+(process.env.NOUNIQ_MAIL_PORT??'4326');
const slug='help-'+randomUUID().slice(0,12),email=slug+'@example.test';
const path='/support/'+slug,api='/api'+path+'/';
const browser=await launchBrowser();
const faults=[];
async function fresh(){
  const p=await (await browser.newContext({viewport:{width:1440,height:960}})).newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror',e=>faults.push(e.message));
  return p;
}
const admin=await fresh(),p=await fresh(),other=await fresh();
const link=(p,name)=>p.getByRole('link',exact(name));
// The page looks for news when a person comes back to it.
const again=p=>p.evaluate(()=>{dispatchEvent(new Event('focus'));});
const topics=['Something is wrong','I have a question'];
const choose=name=>p.getByRole('radiogroup').getByText(name,{exact:true}).click();
const request=(page,path,body)=>page.evaluate(async({path,body})=>{
  const result=await fetch(path,body?{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{});
  return {status:result.status,data:await result.json()};
},{path,body});
const evidence=process.env.NOUNIQ_PUBLIC_EVIDENCE;
async function scan(page,label){
  await page.evaluate(()=>document.fonts.ready);
  if(evidence)await page.screenshot({path:evidence+'/'+label+'.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow');
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  for(const v of result.violations)faults.push([label,v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])]);
}
async function checkDownload(page,control,name,value){
  const event=page.waitForEvent('download');
  await control.click();
  const file=await event;
  assert.equal(file.suggestedFilename(),name);
  const stream=await file.createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  assert.equal(Buffer.concat(chunks).toString(),value);
}
async function mail(to){
  for(let i=0;i<40;i++){
    const data=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:'+to))).json();
    const message=data.messages.find(m=>m.Subject==='Your code for the support page');
    if(message){
      const result=await (await fetch(capture+'/api/v1/message/'+message.ID)).json();
      return result.Text.match(/\b\d{8}\b/)[0];
    }
    await delay(200);
  }
  throw Error('Missing verification mail');
}
async function verify(page,address,negative=false){
  await page.getByRole('textbox',exact('Email')).fill(address);
  await button(page,'Send me a code').click();
  const box=page.getByRole('textbox',{name:'Your code'});
  await box.waitFor();
  const code=await mail(address);
  if(negative){
    await box.fill(code==='00000000'?'11111111':'00000000');
    await button(page,'See my questions').click();
    await page.getByRole('alert').waitFor();
  }
  await box.fill(code);
  await button(page,'See my questions').click();
  await button(page,'Sign out').waitFor();
  assert.equal((await request(page,api+'verify',{email:address,code})).status,400);
}
try{
  await admin.goto(origin);
  await admin.getByRole('heading',{level:1}).waitFor();
  await scan(admin,'marketing');
  const start=admin.getByRole('banner').getByRole('link',exact('Create a workspace'));
  assert.ok(await start.evaluate(el=>getComputedStyle(el).color!==getComputedStyle(el).backgroundColor));
  const menu=admin.getByRole('banner').getByRole('navigation',{name:'Main'});
  await menu.getByRole('button',exact('Your team')).click();
  await admin.locator('.navigation-menu-popup a[href="/solutions"]').click();await admin.waitForURL('**/solutions');
  await button(admin,'Facilities').click();
  await admin.getByRole('heading',{name:'The screen in room 4B is dark'}).waitFor();
  await menu.getByRole('link',exact('Guides')).click();
  await admin.getByRole('main').getByText('Make a workflow live').first().waitFor();
  await start.click();
  await admin.getByLabel('Your name',{exact:true}).fill('Alex Support');
  await admin.getByRole('textbox',{name:'Work email',exact:true}).fill('staff-'+email);
  await admin.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('hex'));
  await submitSignup(admin);
  await createWorkspace(admin,'Support test '+slug);
  const {tenant}=(await request(admin,'/api/workspaces')).data[0],base='/api/tenants/'+tenant+'/';
  const settings=area=>admin.goto(pageUrl(origin,tenant,'designer','Administration',{q:area}));
  await settings('Portal');
  const save=async name=>{await button(admin,name).click();await admin.getByRole('region',{name:'Save your changes'}).waitFor({state:'detached'});};
  await admin.getByRole('textbox',{name:/^Short name in the web address/}).fill(slug);
  await admin.getByRole('textbox',exact('Title')).fill('Northwind Help Center');
  await button(admin,'Plum').click();
  // The preview has the light theme too, and the color must still win.
  await admin.waitForFunction(()=>getComputedStyle(document.querySelector('[data-theme][data-accent]')).getPropertyValue('--color-primary').trim()==='#5b2d56');
  await button(admin,'Change the topic '+topics[0]).click();
  await admin.getByRole('combobox',{name:/^Who gets it/}).selectOption({label:'Alex Support'});
  for(const [i,words] of ['Affected tool','First seen'].entries()){
    await button(admin,'Add a question').click();
    await admin.getByRole('textbox',{name:'Question '+(i+1),exact:true}).fill(words);
  }
  await admin.getByRole('combobox',exact('Kind of answer for question 1')).selectOption('choice');
  await admin.getByRole('textbox',exact('The list for question 1')).fill('Editor\nViewer');
  await admin.getByRole('combobox',exact('Kind of answer for question 2')).selectOption('date');
  await admin.getByRole('combobox',exact('When we ask question 2')).selectOption({label:'After one answer to: Affected tool'});
  await admin.getByRole('combobox',{name:/^When the answer is/}).selectOption('Editor');
  await admin.getByRole('checkbox',exact('Keep the answer to question 2 private')).check();
  await button(admin,'Add a topic').click();
  await button(admin,'Take the topic out').click();
  for(const [title,text] of [['Restore the editor','Start with a new tab.'],['Private draft','This must stay private.']]){
    await button(admin,'Write a guide').click();
    const guides=admin.getByRole('region',{name:'Guides for customers'});
    await guides.getByRole('textbox',exact('Title')).fill(title);
    await guides.getByRole('textbox',exact('Text')).fill(text);
  }
  await admin.getByRole('switch',exact('Customers can read Restore the editor')).click();
  const look=admin.getByRole('region',exact('How it looks'));
  await look.getByRole('textbox',{name:/^Company name/}).fill('Northwind');
  await look.locator('input[type=file]').setInputFiles('images/NounIQ-Logo-Pack/favicons/favicon-32x32.png');
  await look.getByText('favicon-32x32.png').waitFor();
  // Before it is saved, the preview holds the place of the logo with its file name.
  await admin.locator('[data-theme][data-accent]').getByText('favicon-32x32.png').waitFor();
  const more=await unfold(admin,'Small text and saved drafts');
  await more.getByRole('textbox',exact('Words at the end of the page')).fill('Monday to Friday');
  await more.getByRole('combobox',{name:/^We keep a text that nobody sent/}).selectOption('30');
  await scan(admin,'portal-settings');
  // Nobody outside sees the page before a person turns it on.
  await save('Save it');
  assert.equal((await request(other,'/api/support/'+slug+'/site').catch(()=>({status:404}))).status,404);
  // Nothing is changed now, so the page goes on from the note at the top.
  await button(admin,'Turn it on').click();
  await admin.getByText('It is on the page now.').waitFor();
  // Now the preview shows the saved logo from the app's own address.
  await admin.locator('[data-theme][data-accent] img[src*="/logo?v="]').waitFor();
  // The own address: on this computer the fake edge makes the lock at once, and the worker connects it.
  const own=admin.getByRole('region',exact('Your own address'));
  await own.getByRole('button',exact('Use a test address')).click();
  assert.equal(await own.getByRole('textbox',{name:/^Address/}).inputValue(),slug+'.localhost');
  // Count the reads of the address. A screen that loads again and again makes dozens in a few seconds.
  let reads=0;const count=r=>{if(r.method()==='GET'&&new URL(r.url()).pathname.endsWith('/support-portal/address'))reads++;};
  admin.on('request',count);
  await own.getByRole('button',exact('Use it')).click();
  await admin.getByText('Now add the record.').waitFor();
  await admin.waitForTimeout(4000);
  admin.off('request',count);
  assert.ok(reads<=6,'The own address screen read its address '+reads+' times in 4 seconds.');
  // The fake edge is fast, so the steps can be done before the page reloads.
  await own.getByRole('list',exact('What happens next')).or(own.getByText('Customers open the page at')).first().waitFor();
  await scan(admin,'own-address-steps');
  await own.getByText('Customers open the page at').waitFor({timeout:60000});
  await scan(admin,'own-address-live');
  const domain='http://'+slug+'.localhost:'+new URL(origin).port;
  const custom=await fresh();await custom.goto(domain);
  await custom.getByRole('heading',{level:1,name:'Northwind Help Center',exact:true}).waitFor();
  await scan(custom,'custom-host');
  assert.ok(await custom.getByRole('img',exact('Northwind')).evaluate(el=>el.naturalWidth>0));
  assert.equal((await request(custom,'/workspace')).status,404);
  assert.equal((await request(custom,'/api/support/other/site')).status,404);
  await link(custom,'Follow my question').click();
  await verify(custom,'custom-'+email);
  await custom.getByText('You have no questions yet.').waitFor();
  await button(custom,'Sign out').click();await link(custom,'Follow my question').waitFor();
  const config=(await request(admin,base+'support-portal')).data;
  assert.equal((await request(admin,base+'support-portal',{...config,revision:0})).status,422);
  await other.goto(origin+path);
  await other.waitForFunction(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()==='#5b2d56');
  assert.equal((await request(other,base+'support-portal')).status,401);
  console.log('Website, signup and admin publication passed.');
  await p.setViewportSize({width:320,height:800});
  await p.goto(origin);await p.getByRole('contentinfo').waitFor();await scan(p,'marketing-mobile');
  await p.goto(origin+'/support');await p.getByLabel('Link or short name').fill(slug);await scan(p,'finder');
  await button(p,'Open the page').click();
  await p.getByRole('heading',{level:1,name:'Northwind Help Center'}).waitFor();
  await scan(p,'support-mobile');
  const info=(await request(p,api+'site')).data;
  assert.equal(info.forms[0].provider,undefined);
  assert.ok(!JSON.stringify(info).includes('Private draft')&&!info.challenge);
  await p.getByRole('searchbox',{name:'Search the guides'}).fill('nonexistent');
  await p.getByText('No guide has these words. You can ask us.').waitFor();
  await button(p,'Show all guides').click();
  await link(p,'Restore the editor').click();
  await p.getByText('Start with a new tab.').waitFor();
  await p.reload();await p.getByText('Start with a new tab.').waitFor();
  await link(p,'Back to the first page').click();
  assert.equal((await request(p,api+'tickets',{})).status,401);
  const topic=name=>p.getByRole('region',{name:'Ask us'}).getByRole('link',{name:new RegExp('^'+name)});
  const words=p.getByRole('textbox',{name:/^Say it in a few words/}),story=p.getByRole('textbox',{name:/^What (did you expect, and what happened|do you want to know)/});
  await topic(topics[0]).click();
  await p.getByText('Then you can tell us about:').waitFor();
  await verify(p,email,true);
  assert.equal((await request(p,'/api/auth/get-session')).data,null);
  await words.fill('Designer cannot open project');
  await story.fill('The editor closes when I open a shared file.');
  // The marks show while the customer writes. A picture goes into the text and into the files.
  await story.press('End');await button(p,'Bold').click();await p.keyboard.type(' Every time.');
  await p.locator('main input[type=file][accept^="image/"]').setInputFiles('images/NounIQ-Logo-Pack/favicons/favicon-32x32.png');
  await story.locator('img[data-file]').waitFor();
  await choose('Viewer');
  assert.equal(await p.getByLabel('First seen').count(),0);
  await choose('Editor');
  await p.getByLabel('First seen').fill('2026-12-16');
  await p.getByText('Only you and the people who do this work can see your answer.').waitFor();
  const upload=(name,text)=>({name,mimeType:'text/plain',buffer:Buffer.from(text)});
  await p.getByLabel('Add photos or files').setInputFiles(upload('case.txt','Editor trace'));
  const waiting=p.getByRole('list',{name:'Files that go with your question'});
  await waiting.getByText('case.txt').waitFor();await waiting.getByText(/, in the text$/).waitFor();
  await scan(p,'support-form');
  const response=p.waitForResponse(r=>r.url().endsWith('/submit'));
  await button(p,'Send it').click();
  const submitted=await response,run=(await submitted.json()).run;
  assert.ok(run,'submit returned '+submitted.status());
  assert.equal((await request(p,api+'submit',submitted.request().postDataJSON())).data.run,run);
  assert.equal((await request(p,api+'tickets',{})).data.length,1);
  await p.getByRole('heading',{level:1,name:'Designer cannot open project'}).waitFor();
  // The question shows the words with their marks, and the picture in its place.
  const said=p.getByRole('region',{name:'Messages'});
  await said.locator('strong',{hasText:'Every time.'}).waitFor();
  await p.waitForFunction(()=>{const img=document.querySelector('section[aria-label="Messages"] img[src*="?view"]');return !!img&&img.complete&&img.naturalWidth>0;});
  await p.locator('main input[type=file]').setInputFiles(upload('extra.txt','More information'));
  await button(p,'Send').click();
  await p.getByText('We have it.',{exact:true}).waitFor();
  await p.getByRole('link',{name:/extra\.txt/}).waitFor();
  const url=await p.getByRole('link',{name:/case\.txt/}).getAttribute('href');
  const downloaded=await p.request.get(origin+url);assert.equal((await downloaded.body()).toString(),'Editor trace');
  await settings('Health');
  await admin.getByText(/^We looked at .* with people now\./).waitFor();
  await button(admin,'Look again').click();
  await settings('Safety');
  await admin.getByRole('combobox',exact('When a request that nobody sent can go')).selectOption('30');
  await admin.getByRole('combobox',exact('When files can go')).selectOption('90');
  await button(admin,'Save the rules').click();
  await button(admin,'Save the rules').waitFor({state:'detached'});
  await button(admin,'Look at the list').click();
  await admin.getByText('Nothing is old enough now.').waitFor();
  // The short number from the request page is enough to find the request.
  const never=admin.getByRole('region',exact('Never delete these'));
  await never.getByRole('textbox',exact('Number of the request')).fill('Number '+run.slice(0,8).toUpperCase());
  await button(never,'Look it up').click();
  await never.getByText('The normal rule is for this request.').waitFor();
  await button(never,'Never delete it').click();
  await never.getByText('We keep the messages of this request, always.').waitFor();
  await button(never,'Let it go').click();
  await never.getByText('The normal rule is for this request.').waitFor();
  console.log('Saved retention settings and confirmed fresh records were excluded.');
  await settings('Files');
  const lookUp=async()=>{
    await admin.getByRole('region',exact('Files of one request')).getByRole('textbox',exact('Number of the request')).fill(run.slice(0,8));
    const lookedUp=admin.waitForResponse(r=>r.url().endsWith('/files/control'));
    await button(admin,'Look it up').click();
    assert.equal((await lookedUp).status(),200);
  };
  await lookUp();
  const files=admin.getByRole('region',{name:'Files of one request'}),ruled=admin.getByRole('region',{name:'Files with a rule'}),one=files.getByRole('listitem').filter({hasText:/^Text file/}).first();
  for(const [action,name] of [['hold','Never delete'],['quarantine','Stop it'],['release','It is safe'],['unhold','Let it go']]){
    await button(one,name).click();
    await one.getByRole('textbox',exact('Why?')).fill('Review test attachment');
    const done=admin.waitForResponse(r=>r.url().endsWith('/files/control'));
    await button(one,'Save it').click();
    assert.equal((await done).status(),200);
    await button(one,{hold:'Let it go',quarantine:'It is safe',release:'Stop it',unhold:'Never delete'}[action]).waitFor();
    if(action==='unhold')await ruled.getByText('No file is stopped or kept now.').waitFor();
    else{
      const lookup=row(ruled,'Look at the files of request '+run.slice(0,8));
      await lookup.waitFor();
      if(action==='quarantine'){
        await ruled.getByText('1 that nobody can open, 1 that we never delete').waitFor();
        await admin.getByRole('textbox',exact('Number of the request')).fill('');
        await lookup.click();
        await one.getByText('Nobody can open it').waitFor();
      }
    }
    await again(p);
    if(action==='quarantine')await p.getByText('case.txt. We look at this file first.').waitFor();
    else await p.getByRole('link',{name:/case\.txt/}).waitFor();
    assert.equal((await p.request.get(origin+url)).status(),action==='quarantine'?404:200);
  }
  console.log('Passed queue health and independent download and retention controls, including direct download denial.');
  const invalid=await request(p,api+'attach',{run,file:{id:randomUUID(),name:'no.jpg',data:'YmFk'}});
  assert.equal(invalid.status,400);
  await link(other,'Follow my question').click();
  await verify(other,'other-'+email);
  assert.equal((await other.request.get(origin+url)).status(),404);
  assert.deepEqual((await request(other,api+'tickets',{})).data,[]);
  assert.equal((await request(other,api+'ticket',{run})).status,404);
  assert.equal((await request(other,api+'message',{run,body:'Forbidden',id:randomUUID(),revision:1})).status,404);
  await other.goto(origin+path+'-unknown');await other.getByText('We cannot open this page.').waitFor();
  console.log('Email challenge, mobile intake, access boundaries and idempotent submission passed.');
  await p.setViewportSize({width:1440,height:980});
  await again(p);
  const write=p.getByRole('textbox',{name:/^Write to Northwind/});
  await write.fill('It started this morning.');
  await button(p,'Send').click();
  await p.getByText('We have it.',{exact:true}).waitFor();
  const staff=await admin.context().newPage();staff.setDefaultTimeout(10000);
  await staff.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'provider',q:run}));
  const chat=staff.getByRole('region',{name:'Messages and notes'}),task=staff.getByRole('region',{name:'This job'});
  await chat.getByText('It started this morning.').waitFor();
  await staff.getByText('2026-12-16',{exact:true}).first().waitFor();
  const panel=await unfold(task,'Files');
  await staff.getByRole('link',{name:'extra.txt'}).waitFor();
  const staffPath=await staff.getByRole('link',{name:'case.txt'}).getAttribute('href');
  assert.equal((await (await staff.request.get(new URL(staffPath,origin).href)).body()).toString(),'Editor trace');
  await checkDownload(staff,staff.getByRole('link',{name:'extra.txt'}),'extra.txt','More information');
  await panel.locator('input[type=file]').setInputFiles(upload('instructions.txt','Reopen the project in a new tab.'));
  await button(panel,'Add the file').click();await panel.getByText('The file is added.').waitFor();
  await again(p);
  await checkDownload(p,p.getByRole('link',{name:/instructions\.txt/}),'instructions.txt','Reopen the project in a new tab.');
  console.log('Passed custom host, branding, knowledge, conditional fields, file validation and two-way private downloads.');
  const tell=async text=>{
    await chat.getByRole('textbox',{name:/^Write to the customer/}).fill(text);
    await button(chat,'Send').click();
    await chat.getByRole('list',{name:'What happened'}).getByText(text,{exact:true}).waitFor();
  };
  await tell('We are checking the editor.');
  // A team lead reads the same conversation and answers in it. Here the lead has the job too.
  const lead=await admin.context().newPage();lead.setDefaultTimeout(10000);
  await lead.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'manager',q:run}));
  const talk=lead.getByRole('region',{name:'Messages and notes'}),about=lead.getByRole('region',{name:'About this request'});
  await lead.getByRole('region',{name:'What they told us'}).locator('strong',{hasText:'Every time.'}).waitFor();
  await talk.getByText('We are checking the editor.',{exact:true}).waitFor();
  await unfold(about,'Files');await about.getByRole('link',{name:'case.txt'}).waitFor();
  await talk.getByRole('textbox',{name:/^Write to the customer/}).fill('The team lead looks at it too.');
  await button(talk,'Send').click();
  await talk.getByRole('list',{name:'What happened'}).getByText('The team lead looks at it too.',{exact:true}).waitFor();
  await scan(lead,'lead-conversation');
  await button(about,'Open my job').click();
  await lead.getByRole('region',{name:'This job'}).waitFor();
  await lead.close();
  await chat.getByRole('tab',exact('Ask and wait')).click();
  await chat.getByRole('textbox',{name:/^What must the customer tell you/}).fill('Which browser are you using?');
  await button(chat,'Ask').click();
  await button(task,'Remind the customer').waitFor();
  await p.reload();
  await p.getByText('We are checking the editor.').waitFor();
  await p.getByText('The team lead looks at it too.').waitFor();
  await p.getByRole('textbox',{name:/^Your answer/}).fill('Chrome on Windows');
  await scan(p,'support-thread');
  await button(p,'Send the answer').click();await p.getByText('We have your answer.').waitFor();
  await staff.getByText(/Chrome on Windows/).first().waitFor();
  for(const [verdict,proposal,reply] of [
    ['needs_work','Please retry in a new tab.','It still closes.'],
    ['confirmed','We restored the previous editor version.','']
  ]){
    // After a no, only the question is left: the job cannot close before the customer says yes.
    await task.getByRole('button',{name:verdict==='needs_work'?'Ask the customer first':'Ask the customer if it works',exact:true}).click();
    await task.getByRole('textbox',{name:/^What did you do/}).fill(proposal);
    await button(task,'Ask the customer if it works').click();
    await task.getByRole('heading',{name:'the customer checks if it works'}).waitFor();
    await task.getByText(proposal,{exact:true}).first().waitFor();
    await again(p);
    if(verdict==='needs_work'){
      await button(p,'No, something is wrong').click();
      await p.getByRole('textbox',{name:/^What is wrong/}).fill(reply);
      await button(p,'Send the answer').click();
    }else await button(p,'Yes, it is right').click();
    await p.getByText('We have your answer.').waitFor();
    if(verdict==='needs_work'){
      await task.getByText('the customer says it does not work yet.').waitFor();
      assert.equal(await button(task,'Mark it done').count(),0);
    }
  }
  await button(task,'Mark it done').click();
  await staff.getByText('Done. Good work.',{exact:true}).waitFor();
  for(let i=0;i<20;i++){
    await again(p);
    if(await p.getByText('This question is closed.').isVisible())break;
    await delay(350);
  }
  await p.getByText('This question is closed.').waitFor();
  assert.equal(await p.locator('main input[type=file]').count(),0);
  await checkDownload(p,p.getByRole('link',{name:/case\.txt/}),'case.txt','Editor trace');
  await lookUp();
  await button(one,'Delete').click();
  await one.getByRole('combobox',{name:/^Why/}).selectOption('mistake');
  assert.ok(await button(one,'Delete the file').isDisabled());
  await one.getByRole('checkbox',{name:/This is the right file/}).check();
  await button(one,'Delete the file').click();
  // The question has case.txt, the picture in its text and two more files. One is gone now.
  await files.getByRole('listitem').nth(3).waitFor({state:'detached'});
  assert.equal(await files.getByRole('listitem').count(),3);
  assert.equal((await p.request.get(origin+url)).status(),404);
  await again(p);await p.getByRole('link',{name:/case\.txt/}).waitFor({state:'detached'});
  await p.getByRole('link',{name:/extra\.txt/}).waitFor();
  console.log('Confirmed closed ticket attachment disposal and direct download denial, with other files preserved.');
  assert.equal((await staff.request.get(new URL(staffPath,origin).href)).status(),404);
  const all=()=>p.getByRole('banner').getByRole('link',{name:/questions, \d+$/i}).click();
  const ticket=subject=>row(p.getByRole('region',{name:'Your questions'}),subject);
  await all();
  await p.getByRole('listitem').filter({hasText:'Designer cannot open project'}).getByText('Solved',{exact:true}).waitFor();
  await scan(p,'support-history');
  let received=false;
  for(let i=0;i<40&&!received;i++){
    const results=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:'+email))).json();
    const notice=results.messages.find(m=>m.Subject==='Your request is done');
    if(!notice){await delay(250);continue;}
    const message=await (await fetch(capture+'/api/v1/message/'+notice.ID)).json();
    // The company's own host is the whole address. The old /support/<name> path is not part of it.
    assert.ok(message.Text.includes(domain+'/')&&!message.Text.includes(domain+path)&&!message.Text.includes('Designer cannot'));
    received=true;
  }
  assert.ok(received,'Portal completion notice arrived');
  await ticket('Designer cannot open project').click();
  await unfold(p,'How was our help?');
  const ratings=p.getByRole('region',{name:'How was our help?'});
  const result=ratings.getByRole('combobox',exact('How is the result?')),ease=ratings.getByRole('combobox',exact('How easy was it to get help?'));
  await result.selectOption('4');await ease.selectOption('5');
  await button(ratings,'Send').click();await ratings.getByText('Thank you. We have your answers.',{exact:true}).waitFor();
  await all();await ticket('Designer cannot open project').click();
  await unfold(p,'What you said about our help');
  assert.equal(await ease.inputValue(),'5');
  await scan(p,'support-survey');
  await button(ratings,'Take them away').click();await button(ratings,'Keep them').waitFor();await button(ratings,'Take them away').click();
  await ratings.getByText('Your answers are gone.',{exact:true}).waitFor();
  console.log('Verified portal survey, private retrieval and removal.');
  await unfold(p,'Do you still need help?');
  await p.getByRole('textbox',{name:/^What is still wrong/}).fill('The application stopped again.');
  await button(p,'Ask again').click();
  const followed='Follow-up - Designer cannot open project';
  await p.getByRole('heading',{level:1,name:followed,exact:true}).waitFor();
  await button(p,'See “Designer cannot open project”').click();
  await p.getByText('This question is closed.').waitFor();
  await all();
  await ticket(followed).waitFor();
  console.log('Linked customer follow-up and preserved closure passed.');
  const second=(await request(admin,'/api/workspaces',{title:'Second organization',key:randomUUID()})).data;
  const secondBase='/api/tenants/'+second.tenant+'/support-portal';
  assert.equal((await request(admin,secondBase,{...config,revision:0,slug:slug+'-two'})).status,200);
  await p.goto(origin+path+'-two');
  await link(p,'Follow my question').click();await p.getByRole('textbox',exact('Email')).waitFor();
  assert.equal((await request(p,api.slice(0,-1)+'-two/tickets',{})).status,401);
  await verify(p,email);
  await p.getByText('You have no questions yet.').waitFor();
  assert.equal((await request(p,api.slice(0,-1)+'-two/ticket',{run})).status,404);
  await button(p,'Sign out').click();await link(p,'Follow my question').waitFor();
  await p.goto(origin+path+'#questions');
  await ticket('Designer cannot open project').waitFor();
  console.log('Customer resolution feedback, independent sessions and tenant isolation passed.');
  const session=await request(admin,'/api/auth/get-session');
  assert.equal(session.status,200,'Signed-in workspace session check returned '+session.status);
  assert.ok(session.data?.user?.id,'Workspace session should survive customer sign-out');
  const actor=session.data.user.id;
  const setup=async(action,body)=>{
    const r=await request(admin,base+action,body);assert.equal(r.status,200,action+' '+r.data?.error);return r.data;
  };
  const team=(await setup('organization/team',{name:'Hardware desk'})).id;
  await setup('organization/member',{team,actor,enabled:true});
  const publish=async(definition,nodes)=>{
    const graph={nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
    await setup('drafts',{definition,graph,revision:0});await setup('publish',{definition,revision:1});
  };
  await publish('Hardware repair',[{type:'start',id:'s',ownerTeam:team,questions:[
    {id:'item',label:'Device',required:true},{id:'problem',label:'Fault',required:true},
    {id:'method',label:'Visit type',kind:'choice',required:true,options:['Remote','On site']},
    {id:'visit',label:'Visit date',kind:'date',required:true,when:{question:'method',equals:'On site'}}]},
    {type:'humanTask',id:'repair',assignee:actor,instructions:'Repair device'},{type:'end',id:'e',outcome:'Repaired'}]);
  await publish('Recovery test',[{type:'start',id:'s'},{type:'issueReceipt',id:'receipt',scenario:'recovery-drill'},
    {type:'end',id:'e',outcome:'Delivered'}]);
  await publish('Repair coordination',[{type:'start',id:'s'},{type:'children',id:'launch',workflows:[{definition:'Recovery test',version:1}]},
    {type:'end',id:'e',outcome:'Ready'}]);
  await setup('start',{definition:'Repair coordination',version:1,key:randomUUID(),answers:{}});
  const legacy=(await setup('catalog-settings')).find(r=>r.definition==='Hardware repair');
  await setup('catalog-settings',{id:legacy.id,revision:legacy.revision,retired:false,audience:null,hours:'',review:null});
  // The search of the customer shows up when there are more than four questions.
  const site=(await request(p,api+'site')).data;
  for(let i=0;i<3;i++)assert.equal((await request(p,api+'submit',{id:randomUUID(),topic:topics[1],subject:'Short question '+i,details:'A test question.',responses:{},files:[],revision:site.revision})).status,200);
  await settings('Services');
  await admin.getByRole('heading',{level:1,name:/need(s)? a look\.$/}).waitFor();
  await button(admin,'Show me').click();
  await admin.getByText('We fill in only what is empty:').waitFor();
  await button(admin,'Yes, fill them in').click();
  await admin.getByRole('heading',{level:1,name:'Hours and promises'}).waitFor();
  await button(admin,'Change the hours and promises of Hardware repair').click();
  const clock=admin.getByRole('group',exact('When it must be done'));
  await clock.getByRole('combobox',{name:/^The clock runs/}).selectOption('weekdays');
  await clock.getByLabel('The day starts').fill('08:00');
  await clock.getByLabel('The day ends').fill('16:00');
  await clock.getByLabel('From',{exact:true}).fill('17:00');
  await clock.getByLabel('To',{exact:true}).fill('19:00');
  await button(clock,'Add these hours').click();
  const day=clock.getByRole('combobox',exact('Day with other hours'));
  await day.selectOption('6');
  await button(clock,'Add these hours').click();
  await day.selectOption('date');
  await clock.getByLabel('Date',{exact:true}).fill('2027-03-13');
  await button(clock,'Closed that day').click();
  await clock.getByRole('checkbox',{name:/^Stop the clock when we wait/}).check();
  const wait=async(label,n)=>{
    await admin.getByRole('combobox',exact(label+', minutes, hours or days')).selectOption('1');
    await admin.getByRole('spinbutton',exact(label)).fill(String(n));
  };
  await wait('First answer',15);
  await unfold(admin,'Other hours for the first answer');
  await admin.getByRole('group',exact('Hours for the first answer')).getByRole('combobox',{name:/^The clock runs/}).selectOption('elapsed');
  await button(admin.getByRole('group',exact('Done: other places that help')),'Add a place').click();
  const desk=admin.getByRole('group',exact('Done, place 1'));
  await desk.getByRole('combobox',{name:/^Time zone/}).selectOption('Asia/Tokyo');
  await desk.getByLabel('The day starts').fill('09:30');
  await unfold(admin,'Other promises when it matters more or less');
  const urgent=admin.getByRole('group',exact('Urgent'));
  await urgent.getByRole('checkbox',exact('Urgent: another promise')).check();
  await urgent.getByRole('checkbox',{name:/^The clock runs day and night/}).check();
  await wait('Urgent: first answer',5);
  await wait('Urgent: done',20);
  await scan(admin,'service-promises');
  const saved=admin.waitForResponse(r=>r.url().endsWith('catalog-settings')&&r.request().method()==='POST');
  await button(admin,'Save it').click();assert.ok((await saved).ok());
  await admin.getByText('We saved “Hardware repair”.').waitFor();
  await settings('Portal');
  const route=async(name,label)=>{
    await button(admin,'Change the topic '+name).click();
    await admin.getByRole('combobox',{name:/^Who gets it/}).selectOption({label});
  };
  await route(topics[0],'Team: Hardware desk');
  await route(topics[1],'Workflow: Hardware repair');
  await admin.getByRole('checkbox',exact('Customers can see these questions')).check();
  await save('Save it');
  await admin.getByText('It is on the page now.').waitFor();
  await p.reload();
  const find=p.getByRole('searchbox',{name:'Search your questions'}),which=p.getByRole('combobox',exact('Which questions')),listed=p.getByRole('region',{name:'Your questions'}).getByRole('listitem');
  await find.fill('not in history');
  await p.getByText('We found no question like that.').waitFor();
  await find.fill('');
  await which.selectOption('closed');
  assert.equal(await listed.count(),1);
  await which.selectOption('all');
  assert.equal(await listed.count(),5);
  const home=()=>p.getByRole('banner').getByRole('link',{name:'Northwind'}).click();
  await home();await topic(topics[0]).click();
  await words.fill('Discard this draft');
  await button(p,'Keep it for later').click();await p.getByText('We keep your words. You can go on later.').waitFor();
  await all();
  const unsent=p.getByRole('region',{name:'Not sent yet'});
  await button(unsent,'Throw it away').click();
  await button(unsent,'Yes').click();await p.getByText('It is gone.').waitFor();
  for(const name of topics){
    await home();await topic(name).click();
    await words.fill(name+' from portal');
    await story.fill('My laptop will not start.');
    if(name===topics[0])await choose('Viewer');
    else{
      await choose('Remote');
      assert.equal(await p.getByLabel('Visit date').count(),0);
      await choose('On site');
      await button(p,'Keep it for later').click();
      await p.getByText('We keep your words. You can go on later.').waitFor();
      await all();await p.reload();
      await unsent.getByText(/We delete it /).waitFor();
      await button(unsent,'Go on').click();
      await words.waitFor();
      await button(p,'Sign out').click();
      await link(p,'Follow my question').waitFor();
      assert.equal((await request(p,api+'drafts',{})).status,401);
      await topic(name).click();
      let releaseDraft,signalRequest;
      const held=new Promise(resolve=>{releaseDraft=resolve;});
      const arrived=new Promise(resolve=>{signalRequest=resolve;});
      await p.route('**/drafts',async route=>{signalRequest();await held;await route.continue();},{times:1});
      const signIn=verify(p,email);
      try{
        await Promise.race([arrived,signIn.then(()=>assert.fail('Expected a draft lookup before completing sign-in'))]);
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
        assert.equal(await words.count(),0,'Do not mount a blank ticket while fetching the saved draft');
      }finally{releaseDraft();}
      await signIn;
      assert.equal(await words.inputValue(),name+' from portal');
      assert.ok(await p.getByRole('radio',{name:'On site'}).isChecked());
      await p.getByLabel('Visit date').fill('2027-04-14');
    }
    await button(p,'Send it').click();
    await p.getByRole('heading',{level:1,name:name+' from portal'}).waitFor();
    if(name===topics[1]){
      for(let i=0;i<10&&!await write.isVisible();i++){await delay(300);await again(p);}
      await write.fill('Power light is off.');
      await button(p,'Send').click();
      await p.getByText('We have it.',{exact:true}).waitFor();
    }
  }
  await all();
  assert.equal(await unsent.count(),0);
  const openStaff=(role,view)=>staff.goto(pageUrl(origin,tenant,role,view));
  console.log('Passed private draft discard and resumption, conditional service questions, ticket filters and submission.');
  await openStaff('provider','');
  await row(staff.getByRole('region',{name:'Your jobs'}),topics[1]+' from portal').click();
  await chat.getByText('Power light is off.',{exact:true}).waitFor();
  await task.getByText('2027-04-14',{exact:true}).waitFor();
  await openStaff('provider','Team queue');
  let resume;
  const gate=new Promise(resolve=>{resume=resolve;});
  await staff.route('**/team-queue/claim',async route=>{await gate;await route.continue();},{times:1});
  // The job has only its kind here. Its words stay hidden until somebody has it.
  const take=staff.getByRole('button',{name:/^Take .*, number/});
  await take.waitFor();assert.equal(await take.count(),1);
  assert.equal(await staff.getByText(topics[0]+' from portal').count(),0);
  try{
    await take.click();
    await staff.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='Take it'&&b.disabled));
    assert.equal(await task.count(),0);
  }finally{resume();}
  await task.getByRole('heading',{name:topics[0]+' from portal',exact:true}).waitFor();
  const update='Hardware desk has your ticket.';
  await tell(update);
  for(const name of topics)await route(name,'A manager sees it first');
  await save('Save it');
  await p.reload();
  await ticket(topics[0]+' from portal').click();
  await p.getByText(update,{exact:true}).waitFor();
  assert.equal(await p.getByText(update,{exact:true}).count(),1);
  await all();
  await ticket(topics[1]+' from portal').click();
  await p.getByText('Power light is off.',{exact:true}).waitFor();
  assert.equal(await p.getByText(update,{exact:true}).count(),0);
  console.log('Team claim and customer-visible update survived removal of both topic mappings.');
  await openStaff('manager','Reports');
  const promises=await unfold(staff,'Did we keep our promises');
  const rule=await unfold(promises,/^Hardware repair, rule/);
  for(const words of [/We answer in 15 minutes\./,'The clock stands still while the person answers.',/The clock for the work: .*08:00.*16:00.*17:00.*19:00/,
    /Also .*09:30.*Asia\/Tokyo/,'The clock for the first answer: every hour counts, also at night.',/^Urgent: an answer in 5 minutes, done in 20 minutes\. Every hour counts\.$/,
    /^Saturday: .*17:00.*19:00/,/^2027-03-13: closed/i])await rule.getByText(words).first().waitFor();
  await button(rule,'Look at it').first().click();
  await staff.getByRole('heading',{level:1,name:/ from portal/}).waitFor();
  assert.ok(new URL(staff.url()).searchParams.get('q'));
  await button(staff,'All open work').click();
  await staff.getByRole('searchbox',{name:'Find a request, person or thing'}).waitFor();
  assert.equal(await staff.getByRole('searchbox',{name:'Find a request, person or thing'}).inputValue(),'');
  await openStaff('manager','Reports');
  await staff.getByRole('combobox',{name:/^Show/}).selectOption('90');
  await (await unfold(staff,'Did we keep our promises')).getByText(/^Hardware repair, rule/).waitFor();
  console.log('Passed service configuration, published portal routing, team routing and pinned manager targets.');
  const report=async(reason,{count=1,timeout=25000}={})=>{
    await openStaff('designer','Requests');
    const stuck=button(staff,'It cannot go on');
    await stuck.nth(count-1).waitFor({timeout});
    await stuck.first().click();
    await staff.getByText(/The manager looks at the whole request|The manager and the person who asked can read this/).waitFor();
    await staff.getByRole('textbox',{name:/^Why can it not go on/}).fill(reason);
    await button(staff,'Ask a manager').click();
    await staff.getByText('A manager decides now. It stays open until then.').waitFor();
  };
  const stops=staff.getByRole('region',{name:'Stop these requests?'}),answer=stops.getByRole('textbox',{name:/^What do you tell/});
  const decide=async title=>{await openStaff('manager','Stuck');await button(stops,'Look at '+title).click();await answer.waitFor();};
  await report('Receipt delivery could not be verified');
  await decide('Repair coordination');
  await stops.getByText(/It stopped at “receipt” in Recovery test\./).waitFor();
  await stops.getByText(/If you close it, 2 parts stop\./).waitFor();
  await answer.fill('A provider will verify the receipt.');
  assert.ok(await button(stops,'Yes, close it').isDisabled());
  await stops.getByRole('checkbox',{name:/^Recovery test/}).check();
  await stops.getByRole('combobox',{name:/^Who checks Recovery test/}).selectOption(actor);
  await stops.getByRole('textbox',{name:/^What must they look at for Recovery test/}).fill('Check the original receipt before any retry.');
  await button(stops,'Yes, close it').click();
  await staff.getByText('“Repair coordination” is closed.').waitFor();
  assert.equal((await setup('withdrawals')).filter(w=>w.recovery).length,0);
  console.log('Passed blocked child receipt escalation, manager review and required verification assignment.');
  await openStaff('designer','Requests');
  await staff.getByRole('combobox',exact('Which requests')).selectOption('failed');
  await staff.getByText('It did not work',{exact:true}).first().waitFor();
  const repair=await setup('start',{definition:'Repair coordination',version:1,key:randomUUID(),answers:{}});
  await report('Check this delivery before closing.',{timeout:30000});
  await decide('Repair coordination');
  await answer.fill('We are retrying the receipt with its original reference.');
  await button(stops,'Try it again').click();
  await staff.getByText('We try it again now.').waitFor();
  for(let i=0;i<40&&(await setup('history/'+repair.run)).state!=='completed';i++)await delay(300);
  assert.equal((await setup('history/'+repair.run)).state,'completed');
  console.log('Reviewed receipt retry completed the child and resumed the parent.');
  await publish('Second recovery test',[{type:'start',id:'s'},{type:'issueReceipt',id:'second',scenario:'recovery-drill'},
    {type:'end',id:'e',outcome:'Delivered'}]);
  await publish('Parallel recovery',[{type:'start',id:'s'},{type:'children',id:'launch',
    workflows:['Recovery test','Second recovery test'].map(definition=>({definition,version:1}))},
    {type:'end',id:'e',outcome:'Ready'}]);
  const parallel=await setup('start',{definition:'Parallel recovery',version:1,key:randomUUID(),answers:{}});
  await report('Both branches need recovery.',{count:2,timeout:40000});
  await decide('Parallel recovery');
  const batch=button(stops,'Try all 2 steps again');
  await batch.waitFor();assert.ok(await batch.isDisabled());
  await answer.fill('Retry both checks using the original references.');
  await batch.click();await staff.getByText('We try it again now.').waitFor();
  for(let i=0;i<60&&(await setup('history/'+parallel.run)).state!=='completed';i++)await delay(300);
  assert.equal((await setup('history/'+parallel.run)).state,'completed');
  console.log('Reviewed parallel recovery resumed both branches and completed the parent.');
  await publish('Repair dependency',[{type:'start',id:'s'},{type:'issueReceipt',id:'receipt',scenario:'normal'},
    {type:'end',id:'e',outcome:'Ready'}]);
  await publish('Launch dependency',[{type:'start',id:'s'},{type:'children',id:'launch',workflows:[{definition:'Repair dependency',version:1}]},
    {type:'end',id:'e',outcome:'Ready'}]);
  async function retireDependency(retired){
    const service=(await setup('catalog-settings')).find(r=>r.definition==='Repair dependency');
    await setup('catalog-settings',{id:service.id,revision:service.revision,retired,audience:null,hours:'Open',review:null});
  }
  await retireDependency(true);
  const launch=await setup('start',{definition:'Launch dependency',version:1,key:randomUUID(),answers:{}});
  await report('Repair dependency unavailable');
  await retireDependency(false);
  await decide('Launch dependency');
  await answer.fill('Service restored. Retrying the launch.');
  await button(stops,'Try it again').click();
  await staff.getByText('We try it again now.').waitFor();
  for(let i=0;i<60&&(await setup('history/'+launch.run)).state!=='completed';i++)await delay(300);
  assert.equal((await setup('history/'+launch.run)).state,'completed');
  console.log('Manager retried a blocked child launch after service repair.');
  await button(p,'Sign out').click();await link(p,'Follow my question').waitFor();
  assert.equal((await request(p,api+'tickets',{})).status,401);
  await button(admin,'Turn the page off').click();
  await admin.getByText('Saved. The page is off.').waitFor();
  assert.equal((await request(other,api+'tickets',{})).status,404);
  assert.equal((await custom.goto(domain)).status(),403);
  assert.deepEqual(faults,[]);
  console.log('Provider assignment, two-way messages, question, completion, history, sign-out, unpublishing and accessibility passed.');
}catch(e){
  if(evidence)for(const [i,page] of [admin,p,other,...admin.context().pages().slice(1)].entries())
    await page.screenshot({path:evidence+'/debug-'+i+'.png'}).catch(()=>{});
  console.log(faults);throw e;
}finally{await browser.close();}
