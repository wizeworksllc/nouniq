import {launchBrowser} from './browser-launch.mjs';
import {AxeBuilder} from '@axe-core/playwright';
import {submitSignup} from './browser-signup.mjs';
import {randomBytes,randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const origin='http://localhost:4321',capture='http://localhost:4326';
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
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const link=(p,name)=>p.getByRole('link',{name,exact:true});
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
    const message=data.messages.find(m=>m.Subject==='Your NounIQ support code');
    if(message){
      const result=await (await fetch(capture+'/api/v1/message/'+message.ID)).json();
      return result.Text.match(/\b\d{8}\b/)[0];
    }
    await delay(200);
  }
  throw Error('Missing verification mail');
}
async function verify(page,address,negative=false){
  await page.getByLabel('Email address').fill(address);
  await button(page,'Send verification code').click();
  await page.getByLabel('Verification code').waitFor();
  const code=await mail(address);
  if(negative){
    await page.getByLabel('Verification code').fill(code==='00000000'?'11111111':'00000000');
    await button(page,'Verify email').click();
    await page.getByText(/code is incorrect/).waitFor();
  }
  await page.getByLabel('Verification code').fill(code);
  await button(page,'Verify email').click();
  await button(page,'Sign out').waitFor();
  assert.equal((await request(page,api+'verify',{email:address,code})).status,400);
}
try{
  await admin.goto(origin);
  await admin.getByRole('heading',{level:1}).waitFor();
  await scan(admin,'marketing');
  assert.ok(await link(admin,'Get started').evaluate(el=>getComputedStyle(el).color!==getComputedStyle(el).backgroundColor));
  await admin.getByText('Facilities',{exact:true}).first().click();
  await admin.getByText('Conference room display offline').waitFor();
  for(let i=0;i<3;i++)await button(admin,'Complete step').click();
  await button(admin,'Restart example').click();
  await link(admin,'Product').click();await link(admin,'Request a product tour').waitFor();await link(admin,'FAQ').click();
  await admin.getByText('How do I set up a workspace?').click();
  await admin.getByText(/Create an account, name/).waitFor();
  await link(admin,'Get started').click();
  await admin.getByLabel('Your name',{exact:true}).fill('Alex Support');
  await admin.getByRole('textbox',{name:'Work email',exact:true}).fill('staff-'+email);
  await admin.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('hex'));
  await submitSignup(admin);
  await admin.getByLabel('Workspace name').fill('Support test '+slug);
  await button(admin,'Create workspace').click();
  await button(admin,'Administration').first().waitFor();
  const {tenant}=(await request(admin,'/api/workspaces')).data[0],base='/api/tenants/'+tenant+'/';
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view:'Administration'}));
  await admin.getByRole('button',{name:'Public support portal',exact:true}).click();
  await admin.locator('summary:has-text("Public support portal")').click();
  const enable=admin.getByLabel('Enable public support portal');
  await enable.check();
  await admin.getByLabel('Saved draft lifetime').selectOption('30');
  await admin.getByLabel('Portal address').fill(slug);
  await admin.getByLabel('Portal title').fill('Northwind Help Center');
  await admin.getByLabel('Accent color').selectOption('plum');
  await admin.getByRole('button',{name:'Intake',exact:true}).click();
  await admin.getByLabel('Route tickets to').first().selectOption({label:'Alex Support'});
  await admin.getByRole('button',{name:'Branding',exact:true}).click();
  await admin.getByLabel('Organization name',{exact:true}).fill('Northwind');
  await admin.getByLabel('Support hours or footer').fill('Monday to Friday');
  await admin.getByLabel('Organization logo').setInputFiles('images/NounIQ-Logo-Pack/favicons/favicon-32x32.png');
  await button(admin,'Remove logo').waitFor();
  await button(admin,'Use local preview domain').click();
  await admin.getByRole('button',{name:'Knowledge',exact:true}).click();
  await button(admin,'Add article').click();
  await admin.getByLabel('Article title').fill('Restore the editor');
  await admin.getByLabel('Article content').fill('Start with a new tab.');
  await admin.getByLabel('Publish article').check();
  await button(admin,'Add article').click();
  await admin.getByLabel('Article title').last().fill('Private draft');
  await admin.getByLabel('Article content').last().fill('This must stay private.');
  await admin.getByRole('button',{name:'Intake',exact:true}).click();
  const addQuestion=button(admin,'Add question').first();
  await addQuestion.click();
  await admin.getByLabel('Question text',{exact:true}).first().fill('Affected tool');
  await admin.getByLabel('Answer type for question 1').first().selectOption('choice');
  await admin.getByLabel('Choices, one per line').first().fill('Editor\nViewer');
  await addQuestion.click();
  await admin.getByLabel('Question text',{exact:true}).nth(1).fill('First seen');
  await admin.getByLabel('Answer type for question 2').first().selectOption('date');
  await admin.getByLabel('Show question 2 when').first().selectOption({label:'Affected tool'});
  await admin.getByLabel('Matching answer').first().fill('Editor');
  await admin.getByLabel('Restrict answer for question 2').first().check();
  await button(admin,'Add support form').click();
  await button(admin,'Remove form 3').click();
  await button(admin,'Save portal settings').click();
  await admin.getByText('Support portal published.').waitFor();
  await button(admin,'Verify domain').click();
  await admin.getByText('Domain connected.').waitFor();
  const domain='http://'+slug+'.localhost:4321';
  const custom=await fresh();await custom.goto(domain);
  await custom.getByText('Northwind Help Center',{exact:true}).waitFor();
  await scan(custom,'custom-host');
  assert.ok(await custom.locator('.portal-mark').evaluate(el=>el.naturalWidth>0));
  assert.equal((await request(custom,'/workspace')).status,404);
  assert.equal((await request(custom,'/api/support/other/site')).status,404);
  await verify(custom,'custom-'+email);
  await custom.getByText(/No tickets yet/).waitFor();
  await button(custom,'Sign out').click();await custom.getByLabel('Email address').waitFor();
  const config=(await request(admin,base+'support-portal')).data;
  assert.equal((await request(admin,base+'support-portal',{...config,revision:0})).status,422);
  await other.goto(origin+path);
  assert.equal((await request(other,base+'support-portal')).status,401);
  console.log('Website, interactive example, signup and admin publication passed.');
  await p.setViewportSize({width:320,height:800});
  await p.goto(origin);await link(p,'Support').waitFor();await scan(p,'marketing-mobile');
  await link(p,'Support').click();await p.getByLabel('Support address').fill(slug);await scan(p,'finder');
  await button(p,'Open portal').click();
  await p.getByText('Northwind Help Center').waitFor();
  await scan(p,'support-mobile');
  const info=(await request(p,api+'site')).data;
  assert.equal(info.forms[0].provider,undefined);
  assert.ok(!JSON.stringify(info).includes('Private draft')&&!info.challenge);
  await p.getByRole('searchbox',{name:'Search articles'}).fill('nonexistent');
  await button(p,'Clear filters').click();
  await p.getByLabel('Article category').selectOption('General');
  await p.locator('#knowledge').getByRole('link',{name:/Restore the editor/}).click();
  await p.getByText('Start with a new tab.').waitFor();
  await p.reload();await p.getByText('Start with a new tab.').waitFor();
  await link(p,'All articles').click();
  assert.equal((await request(p,api+'tickets',{})).status,401);
  await button(p,'Report a problem').click();
  await verify(p,email,true);
  assert.equal((await request(p,'/api/auth/get-session')).data,null);
  await p.getByLabel('Subject').fill('Designer cannot open project');
  await p.getByRole('textbox').last().fill('The editor closes when I open a shared file.');
  await p.getByLabel('Affected tool').selectOption('Viewer');
  assert.equal(await p.getByLabel('First seen').count(),0);
  await p.getByLabel('Affected tool').selectOption('Editor');
  await p.getByLabel('First seen').fill('2026-12-16');
  await p.getByText(/Only you and providers assigned/).waitFor();
  const upload=(name,text)=>({name,mimeType:'text/plain',buffer:Buffer.from(text)});
  await p.getByLabel('Attach files (optional)').setInputFiles(upload('case.txt','Editor trace'));
  await scan(p,'support-form');
  const response=p.waitForResponse(r=>r.url().endsWith('/submit'));
  await button(p,'Submit ticket').click();
  const submitted=await response,run=(await submitted.json()).run;
  assert.ok(run,'submit returned '+submitted.status());
  assert.equal((await request(p,api+'submit',submitted.request().postDataJSON())).data.run,run);
  assert.equal((await request(p,api+'tickets',{})).data.length,1);
  await p.getByText('Ticket submitted.').waitFor();
  await p.getByLabel('Choose a file').setInputFiles(upload('extra.txt','More information'));
  await button(p,'Attach file').click();
  await p.getByText('File attached.').waitFor();
  const url=await p.getByRole('link',{name:/case\.txt/}).getAttribute('href');
  const downloaded=await p.request.get(origin+url);assert.equal((await downloaded.body()).toString(),'Editor trace');
  await admin.getByLabel('Settings area').selectOption('Health');
  await admin.getByText('Queue health',{exact:true}).click();
  await admin.getByText(/Checked .*human tasks/).waitFor();
  await button(admin,'Refresh queues').click();
  await admin.getByLabel('Settings area').selectOption('Safety');
  await admin.getByText('Retention controls',{exact:true}).click();
  await admin.getByLabel('Workspace drafts since last save').selectOption('30');
  await admin.getByLabel('Attachments since closure or later upload').selectOption('90');
  await button(admin,'Save retention policy').click();
  await button(admin,'Preview cleanup').click();
  await admin.getByText('No eligible records.',{exact:true}).waitFor();
  await admin.getByText('Retention controls',{exact:true}).click();
  console.log('Saved retention settings and confirmed fresh records were excluded.');
  await admin.getByText('Attachment controls',{exact:true}).click();
  await admin.getByLabel('Request ID for file review').fill(run);
  const lookedUp=admin.waitForResponse(r=>r.url().endsWith('/files/control'));
  await button(admin,'Look up attachments').click();
  assert.equal((await lookedUp).status(),200);
  for(const action of ['hold','quarantine','release','unhold']){
    await admin.getByRole('combobox',{name:'File action'}).first().selectOption(action);
    await admin.getByLabel('Reason for file action').first().fill('Review test attachment');
    const done=admin.waitForResponse(r=>r.url().endsWith('/files/control'));
    await button(admin,'Apply file action').first().click();
    assert.equal((await done).status(),200);
    const summary=admin.locator('form').filter({has:admin.getByRole('combobox',{name:'File action'})}).first();
    await summary.getByText(action==='unhold'?/No hold/:/Retention hold/).waitFor();
    const restricted=admin.getByRole('region',{name:'Restricted attachments'});
    if(action==='unhold')await restricted.getByText('No restricted attachments on this page.').waitFor();
    else{
      const lookup=button(restricted,'Review request '+run.slice(0,8));
      await lookup.waitFor();
      if(action==='quarantine'){
        await restricted.getByText('1 blocked / 1 held').waitFor();
        await admin.getByLabel('Request ID for file review').fill('');
        await lookup.click();
        await summary.getByText(/Downloads blocked/).waitFor();
      }
    }
    await button(p,'Refresh').click();
    if(action==='quarantine')await p.getByText(/case.txt - Quarantined/).waitFor();
    else await p.getByRole('link',{name:/case\.txt/}).waitFor();
    assert.equal((await p.request.get(origin+url)).status(),action==='quarantine'?404:200);
  }
  console.log('Passed queue health and independent download and retention controls, including direct download denial.');
  const invalid=await request(p,api+'attach',{run,file:{id:randomUUID(),name:'no.jpg',data:'YmFk'}});
  assert.equal(invalid.status,400);
  await verify(other,'other-'+email);
  assert.equal((await other.request.get(origin+url)).status(),404);
  assert.deepEqual((await request(other,api+'tickets',{})).data,[]);
  assert.equal((await request(other,api+'ticket',{run})).status,404);
  assert.equal((await request(other,api+'message',{run,body:'Forbidden',id:randomUUID(),revision:1})).status,404);
  await other.goto(origin+path+'-unknown');await other.getByText(/portal is unavailable/).waitFor();
  console.log('Email challenge, mobile intake, access boundaries and idempotent submission passed.');
  await p.setViewportSize({width:1440,height:980});
  await button(p,'Refresh').click();
  await p.getByLabel('Message support').fill('It started this morning.');
  await button(p,'Send message').click();
  await p.getByText('Reply sent.').waitFor();
  const staff=await admin.context().newPage();staff.setDefaultTimeout(10000);
  await staff.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'provider',q:run}));
  const chat=staff.getByRole('region',{name:'Shared messages'});
  await chat.getByText('It started this morning.').waitFor();
  await staff.getByText('2026-12-16',{exact:true}).first().waitFor();
  await button(staff,'Attachments').first().click();
  await staff.getByRole('link',{name:'extra.txt'}).waitFor();
  const staffPath=await staff.getByRole('link',{name:'case.txt'}).getAttribute('href');
  assert.equal((await (await staff.request.get(new URL(staffPath,origin).href)).body()).toString(),'Editor trace');
  await checkDownload(staff,staff.getByRole('link',{name:'extra.txt'}),'extra.txt','More information');
  const panel=staff.locator('.files').filter({hasText:'extra.txt'});
  await panel.getByLabel('Choose a file').setInputFiles(upload('instructions.txt','Reopen the project in a new tab.'));
  await button(panel,'Attach file').click();await panel.getByText('File attached.').waitFor();
  await button(p,'Refresh').click();
  await checkDownload(p,p.getByRole('link',{name:/instructions\.txt/}),'instructions.txt','Reopen the project in a new tab.');
  console.log('Passed custom host, branding, knowledge, conditional fields, file validation and two-way private downloads.');
  await chat.getByLabel('Message to requester').fill('We are checking the editor.');
  await button(chat,'Send message').click();
  await chat.getByText('We are checking the editor.').waitFor();
  // The confirmation appears after the message list reloads.
  await chat.getByText('Message sent.',{exact:true}).waitFor();
  const task=staff.getByRole('region',{name:'Task details'});
  await button(task,'Ask requester').click();
  await task.getByLabel('Question for the requester').fill('Which browser are you using?');
  await button(task,'Send question').click();
  await button(task,'Remind requester').waitFor();
  await p.reload();await button(p,'View ticket').click();
  await p.getByText('We are checking the editor.').waitFor();
  await p.getByLabel('Your reply').fill('Chrome on Windows');
  await scan(p,'support-thread');
  await button(p,'Send reply').click();await p.getByText('Reply sent.').waitFor();
  await staff.getByText(/Chrome on Windows/).first().waitFor();
  for(const [verdict,proposal,reply] of [
    ['needs_work','Please retry in a new tab.','It still closes.'],
    ['confirmed','We restored the previous editor version.','My project opens now.']
  ]){
    await button(task,'Request resolution confirmation').click();
    await task.getByLabel('Proposed resolution').fill(proposal);
    await button(task,'Send resolution for confirmation').click();
    await button(task,'Send resolution for confirmation').waitFor({state:'detached'});
    await task.getByText(proposal,{exact:true}).waitFor();
    await button(p,'Refresh').click();
    await p.getByLabel('Was this resolved?').selectOption(verdict);
    await p.getByLabel('Your reply').fill(reply);
    await button(p,'Send reply').click();
    await p.getByText('Reply sent.').waitFor();
    await task.getByText(verdict==='confirmed'?'Resolution confirmed':'More work requested',{exact:true}).waitFor();
    if(verdict==='needs_work')assert.ok(await button(task,'Complete task').isDisabled());
  }
  await button(task,'Complete task').click();
  await staff.getByText('Task completed.',{exact:true}).waitFor();
  for(let i=0;i<20;i++){
    await button(p,'Refresh').click();
    if(await p.getByText('This ticket is closed.').isVisible())break;
    await delay(350);
  }
  await p.getByText('This ticket is closed.').waitFor();
  assert.equal(await p.getByLabel('Choose a file').count(),0);
  await checkDownload(p,p.getByRole('link',{name:/case\.txt/}),'case.txt','Editor trace');
  await button(admin,'Look up attachments').click();
  const removal=admin.locator('form').filter({has:admin.getByRole('combobox',{name:'File action'})}).first();
  await removal.getByLabel('File action',{exact:false}).first().selectOption('dispose');
  await removal.getByLabel('Disposal reason').selectOption('mistake');
  assert.ok(await button(removal,'Permanently remove file').isDisabled());
  await removal.getByLabel(/I verified this fingerprint/).check();
  await button(removal,'Permanently remove file').click();
  await admin.getByText('Attachment permanently removed from this request.').waitFor();
  assert.equal((await p.request.get(origin+url)).status(),404);
  await button(p,'Refresh').click();await p.getByRole('link',{name:/case\.txt/}).waitFor({state:'detached'});
  await p.getByRole('link',{name:/extra\.txt/}).waitFor();
  console.log('Confirmed closed ticket attachment disposal and direct download denial, with other files preserved.');
  assert.equal((await staff.request.get(new URL(staffPath,origin).href)).status(),404);
  await button(p,'All tickets').click();
  await p.getByText('completed',{exact:true}).waitFor();
  await scan(p,'support-history');
  let received=false;
  for(let i=0;i<40&&!received;i++){
    const results=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:'+email))).json();
    const notice=results.messages.find(m=>m.Subject==='Request completed');
    if(!notice){await delay(250);continue;}
    const message=await (await fetch(capture+'/api/v1/message/'+notice.ID)).json();
    assert.ok(message.Text.includes(domain+path)&&!message.Text.includes('Designer cannot'));
    received=true;
  }
  assert.ok(received,'Portal completion notice arrived');
  await button(p,'View ticket').click();
  await p.getByText('Rate this service',{exact:true}).click();
  const ratings=p.getByRole('region',{name:'Service feedback'});
  await ratings.getByLabel('How satisfied were you with the outcome?',{exact:true}).selectOption('4');
  await ratings.getByLabel('How easy was it to get help?',{exact:true}).selectOption('5');
  await button(ratings,'Save ratings').click();await ratings.getByText('Ratings saved.',{exact:true}).waitFor();
  await button(p,'All tickets').click();await button(p,'View ticket').click();
  await p.getByText('Your service ratings',{exact:true}).click();
  assert.equal(await ratings.getByLabel('How easy was it to get help?',{exact:true}).inputValue(),'5');
  await scan(p,'support-survey');
  await button(ratings,'Remove ratings').click();await button(ratings,'Confirm removal').click();
  await ratings.getByText('Ratings removed.',{exact:true}).waitFor();
  console.log('Verified portal survey, private retrieval and removal.');
  await p.getByLabel(/Still need help/).fill('The application stopped again.');
  await button(p,'Create follow-up').click();
  await p.getByRole('heading',{name:'Follow-up - Designer cannot open project',exact:true}).waitFor();
  await button(p,'Related ticket - Designer cannot open project').click();
  await p.getByText('completed',{exact:true}).waitFor();
  await button(p,'All tickets').click();
  await p.getByText('Follow-up - Designer cannot open project',{exact:true}).waitFor();
  console.log('Linked customer follow-up and preserved closure passed.');
  const second=(await request(admin,'/api/workspaces',{title:'Second organization',key:randomUUID()})).data;
  const secondBase='/api/tenants/'+second.tenant+'/support-portal';
  assert.equal((await request(admin,secondBase,{...config,domain:'',revision:0,slug:slug+'-two'})).status,200);
  await p.goto(origin+path+'-two');
  await p.getByLabel('Email address').waitFor();
  assert.equal((await request(p,api.slice(0,-1)+'-two/tickets',{})).status,401);
  await verify(p,email);
  await p.getByText(/No tickets yet/).waitFor();
  assert.equal((await request(p,api.slice(0,-1)+'-two/ticket',{run})).status,404);
  await button(p,'Sign out').click();await p.getByLabel('Email address').waitFor();
  await p.goto(origin+path);
  await p.getByText('Designer cannot open project',{exact:true}).waitFor();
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
  await admin.reload();
  await admin.getByLabel('Settings area').selectOption('Services');
  await admin.getByRole('heading',{name:'Service readiness'}).waitFor();
  await button(admin,'Preview missing defaults').click();
  await admin.getByText(/Only the missing settings/).waitFor();
  await button(admin,'Apply missing defaults').click();
  await admin.getByText('No outstanding catalog checks.').waitFor();
  await admin.getByLabel('Service to configure').selectOption({label:'Hardware repair'});
  await admin.getByRole('group',{name:'Resolution target',exact:true}).getByLabel('Work calendar').selectOption('weekdays');
  await admin.getByLabel('Shift starts').fill('08:00');
  await admin.getByLabel('Shift ends').fill('16:00');
  await admin.getByLabel('Additional opening time').fill('17:00');
  await admin.getByLabel('Additional closing time').fill('19:00');
  await button(admin,'Add shift').click();
  await admin.getByLabel('Hours for',{exact:true}).selectOption('6');
  await button(admin,'Add shift').click();
  await admin.getByLabel('Hours for',{exact:true}).selectOption('date');
  await admin.getByLabel('Override date').fill('2027-03-13');
  await button(admin,'Mark closed').click();
  await admin.getByLabel('Pause resolution while waiting for the requester').check();
  await admin.getByLabel('First response target').fill('15');
  await admin.getByRole('group',{name:'First response calendar',exact:true}).getByLabel('Work calendar').selectOption('elapsed');
  await button(admin,'Add resolution region').click();
  const desk=admin.getByRole('group',{name:'Resolution region 1',exact:true});
  await desk.getByLabel('Calendar time zone').selectOption('Asia/Tokyo');
  await desk.getByLabel('Shift starts').fill('09:30');
  await admin.getByLabel('Customize urgent priority').check();
  await admin.getByLabel('Use 24-hour coverage for urgent priority').check();
  await admin.getByLabel('Urgent response (minutes)').fill('5');
  await admin.getByLabel('Urgent resolution (minutes)').fill('20');
  const saved=admin.waitForResponse(r=>r.url().endsWith('catalog-settings')&&r.request().method()==='POST');
  await button(admin,'Save service settings').click();assert.ok((await saved).ok());
  await admin.getByLabel('Settings area').selectOption('Portal');
  await admin.locator('summary:has-text("Public support portal")').click();
  await admin.getByRole('button',{name:'Intake',exact:true}).click();
  await admin.getByLabel('Route tickets to').first().selectOption({label:'Team - Hardware desk'});
  await admin.getByLabel('Route tickets to').last().selectOption({label:'Service - Hardware repair v1'});
  await admin.getByLabel('Publish service questions for Ask a question').check();
  await button(admin,'Save portal settings').click();
  await admin.getByText('Support portal published.').waitFor();
  await p.reload();
  await p.getByLabel('Search tickets').fill('not in history');
  await p.getByText('No tickets match your search.').waitFor();
  await button(p,'Clear ticket filters').click();
  await p.getByLabel('Ticket status').selectOption('closed');
  assert.equal(await button(p,'View ticket').count(),1);
  await button(p,'Clear ticket filters').click();
  await button(p,'Report a problem').click();
  await p.getByLabel('Subject').fill('Discard this draft');
  await button(p,'Save draft').click();await button(p,'Discard draft').click();
  await button(p,'Confirm discard').click();await p.getByText('Draft discarded.').waitFor();
  for(const topic of ['Report a problem','Ask a question']){
    await button(p,topic).click();
    await p.getByLabel('Subject').fill(topic+' from portal');
    await p.getByLabel(topic==='Report a problem'?'What did you expect to happen, and what happened instead?':'What can we help you with?').fill('My laptop will not start.');
    if(topic==='Report a problem')await p.getByLabel(/Affected tool/).selectOption('Viewer');
    else{
      await p.getByLabel('Visit type').selectOption('Remote');
      assert.equal(await p.getByLabel('Visit date').count(),0);
      await p.getByLabel('Visit type').selectOption('On site');
      await button(p,'Save draft').click();
      await p.getByText(/Draft saved/).waitFor();await p.reload();
      await p.getByText(/^Expires /).waitFor();
      await button(p,'Resume draft').click();
      await button(p,'Sign out').click();
      await p.getByLabel('Email address').waitFor();
      assert.equal((await request(p,api+'drafts',{})).status,401);
      await button(p,topic).click();
      let releaseDraft,signalRequest;
      const held=new Promise(resolve=>{releaseDraft=resolve;});
      const arrived=new Promise(resolve=>{signalRequest=resolve;});
      await p.route('**/drafts',async route=>{signalRequest();await held;await route.continue();},{times:1});
      const signIn=verify(p,email);
      try{
        await Promise.race([arrived,signIn.then(()=>assert.fail('Expected a draft lookup before completing sign-in'))]);
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
        assert.equal(await p.getByLabel('Subject').count(),0,'Do not mount a blank ticket while fetching the saved draft');
      }finally{releaseDraft();}
      await signIn;
      assert.equal(await p.getByLabel('Subject').inputValue(),topic+' from portal');
      assert.equal(await p.getByLabel('Visit type').inputValue(),'On site');
      await p.getByLabel('Visit date').fill('2027-04-14');
    }
    await button(p,'Submit ticket').click();
    await p.getByText('Ticket submitted.').waitFor();
    if(topic==='Ask a question'){
      await button(p,'Refresh').click();
      for(let i=0;i<10&&!await p.getByLabel('Message support').isVisible();i++){
        await delay(300);await button(p,'Refresh').click();
      }
      await p.getByLabel('Message support').waitFor();
      await p.getByLabel('Message support').fill('Power light is off.');
      await button(p,'Send message').click();
      await p.getByText('Reply sent.').waitFor();
    }
    await button(p,'All tickets').click();
  }
  const openStaff=(role,view)=>staff.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role,view}));
  assert.equal(await button(p,'Resume draft').count(),0);
  console.log('Passed private draft discard and resumption, conditional service questions, ticket filters and submission.');
  await openStaff('provider','Team queue');
  const queue=staff.getByRole('region',{name:'Team queue'}).locator('.row').filter({hasText:'Hardware desk'});
  await button(staff,'Assigned to me').click();
  await chat.getByText('Power light is off.',{exact:true}).waitFor();
  await task.getByText('2027-04-14',{exact:true}).waitFor();
  await button(staff,'Team queue').click();
  let resume;
  const gate=new Promise(resolve=>{resume=resolve;});
  await staff.route('**/team-queue/claim',async route=>{await gate;await route.continue();},{times:1});
  try{
    await button(queue,'Claim task').click();
    await staff.getByText('Claiming task and opening the request...').waitFor();
    const oldEditor=staff.locator('#task-details .request-updates textarea');
    assert.equal(await oldEditor.evaluate(el=>{el.focus();return document.activeElement===el;}),false);
    assert.equal(await staff.locator('#task-details').evaluate(el=>!!el.closest('[inert]')),true);
  }finally{resume();}
  await task.getByText('Task claimed.',{exact:true}).waitFor();
  await task.getByRole('heading',{name:'Report a problem from portal',exact:true}).waitFor();
  const update='Hardware desk has your ticket.';
  await chat.getByLabel('Message to requester').fill(update);
  await button(chat,'Send message').click();
  await chat.locator('ol').getByText(update,{exact:true}).waitFor();
  await admin.getByLabel('Route tickets to').first().selectOption({label:'Manager triage'});
  await admin.getByLabel('Route tickets to').last().selectOption({label:'Manager triage'});
  const published=admin.waitForResponse(r=>r.url().endsWith('/support-portal')&&r.request().method()==='POST');
  await button(admin,'Save portal settings').click();
  assert.ok((await published).ok());
  await p.reload();
  const viewTicket=async subject=>button(p.locator('article').filter({hasText:subject}),'View ticket').click();
  await viewTicket('Report a problem from portal');
  await p.getByText(update,{exact:true}).waitFor();
  assert.equal(await p.getByText(update,{exact:true}).count(),1);
  await button(p,'All tickets').click();
  await viewTicket('Ask a question from portal');
  await p.getByText('Power light is off.',{exact:true}).waitFor();
  assert.equal(await p.getByText(update,{exact:true}).count(),0);
  console.log('Team claim and customer-visible update survived removal of both topic mappings.');
  await openStaff('manager','Reports');
  await staff.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Step performance'});
  await staff.getByRole('heading',{name:'Service targets'}).waitFor();
  await staff.getByText(/Hardware repair - policy/).click();
  await staff.getByText(/Resolution coverage .*Asia\/Tokyo .*09:30/).waitFor();
  await staff.getByText('First response calendar / Around the clock').waitFor();
  await staff.getByText('Resolution pauses for requester replies on the main request.').waitFor();
  await staff.getByText(/Respond in 15 min.*08:00 to 16:00/).waitFor();
  await staff.getByText('Urgent priority / Respond in 5 min. Resolve in 20 min. 24-hour coverage.').waitFor();
  await staff.getByText('Additional weekday hours / 17:00 to 19:00').waitFor();
  await staff.getByText('Saturday / 17:00 to 19:00').waitFor();
  await staff.getByText('2027-03-13 / Closed').waitFor();
  await button(staff,'View in queue').click();
  await staff.waitForFunction(()=>document.activeElement?.id==='assignment-queue');
  const linked=new URL(staff.url()).searchParams.get('q');
  assert.ok(linked);assert.equal(await staff.getByLabel('Find assignment').inputValue(),linked);
  await button(staff,'Show all work').click();
  assert.equal(await staff.getByLabel('Find assignment').inputValue(),'');
  await staff.getByRole('combobox',{name:'Report or queue'}).selectOption({label:'Step performance'});
  await staff.getByLabel('Performance period').selectOption('90');
  await staff.getByText(/Hardware repair - policy/).waitFor();
  console.log('Passed service configuration, published portal routing, team routing and pinned manager targets.');
  await openStaff('designer','History');
  await button(staff,'Review failed work').waitFor({timeout:25000});
  await button(staff,'Review failed work').click();
  await staff.getByText(/review the whole request/).waitFor();
  await staff.getByLabel('Reason shared with manager').fill('Receipt delivery could not be verified');
  await button(staff,'Send to manager').click();
  await staff.getByText(/Sent to manager withdrawal reviews/).waitFor();
  await openStaff('manager','Reports');
  await staff.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Withdrawals'});
  await button(staff,'Review withdrawal').click();
  await staff.getByText(/Blocked step: Recovery test/).waitFor();
  await staff.getByText(/2 open workflows will close/).waitFor();
  await staff.getByRole('checkbox',{name:/Recovery test/}).check();
  await staff.getByLabel(/Provider for Recovery test/).selectOption(actor);
  await staff.getByLabel(/Private instructions for Recovery test/).fill('Check the original receipt before any retry.');
  await staff.getByLabel('Decision shared with requester').fill('A provider will verify the receipt.');
  await button(staff,'Close failed work').click();
  await button(staff,'Close failed work').waitFor({state:'detached'});
  assert.equal((await setup('withdrawals')).filter(w=>w.recovery).length,0);
  console.log('Passed blocked child receipt escalation, manager review and required verification assignment.');
  await openStaff('designer','History');
  await staff.getByLabel('Execution filter').selectOption('failed');
  await staff.getByText('Fulfillment failed',{exact:true}).first().waitFor();
  const repair=await setup('start',{definition:'Repair coordination',version:1,key:randomUUID(),answers:{}});
  await openStaff('designer','History');
  await button(staff,'Review failed work').waitFor({timeout:30000});
  await button(staff,'Review failed work').click();
  await staff.getByLabel('Reason shared with manager').fill('Check this delivery before closing.');
  await button(staff,'Send to manager').click();
  await staff.getByText(/Sent to manager withdrawal reviews/).waitFor();
  await openStaff('manager','Reports');
  await staff.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Withdrawals'});
  await button(staff,'Review withdrawal').click();
  await staff.getByLabel('Decision shared with requester').fill('We are retrying the receipt with its original reference.');
  await button(staff,'Retry blocked receipt').click();
  await button(staff,'Retry blocked receipt').waitFor({state:'detached'});
  for(let i=0;i<40&&(await setup('history/'+repair.run)).state!=='completed';i++)await delay(300);
  assert.equal((await setup('history/'+repair.run)).state,'completed');
  console.log('Reviewed receipt retry completed the child and resumed the parent.');
  await publish('Second recovery test',[{type:'start',id:'s'},{type:'issueReceipt',id:'second',scenario:'recovery-drill'},
    {type:'end',id:'e',outcome:'Delivered'}]);
  await publish('Parallel recovery',[{type:'start',id:'s'},{type:'children',id:'launch',
    workflows:['Recovery test','Second recovery test'].map(definition=>({definition,version:1}))},
    {type:'end',id:'e',outcome:'Ready'}]);
  const parallel=await setup('start',{definition:'Parallel recovery',version:1,key:randomUUID(),answers:{}});
  await openStaff('designer','History');
  await button(staff,'Review failed work').nth(1).waitFor({timeout:40000});
  await button(staff,'Review failed work').first().click();
  await staff.getByLabel('Reason shared with manager').fill('Both branches need recovery.');
  await button(staff,'Send to manager').click();
  await staff.getByText(/Sent to manager withdrawal reviews/).waitFor();
  await openStaff('manager','Reports');
  await staff.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Withdrawals'});
  await button(staff,'Review withdrawal').click();
  const batch=button(staff,'Retry all blocked branches');
  await batch.waitFor();assert.ok(await batch.isDisabled());
  await staff.getByLabel('Decision shared with requester').fill('Retry both checks using the original references.');
  await batch.click();await batch.waitFor({state:'detached'});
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
  await openStaff('designer','History');
  await button(staff,'Review failed work').click();
  await staff.getByLabel('Reason shared with manager').fill('Repair dependency unavailable');
  await button(staff,'Send to manager').click();
  await staff.getByText(/Sent to manager withdrawal reviews/).waitFor();
  await retireDependency(false);
  await openStaff('manager','Reports');
  await staff.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Withdrawals'});
  await button(staff,'Review withdrawal').click();
  await staff.getByLabel('Decision shared with requester').fill('Service restored. Retrying the launch.');
  await button(staff,'Retry blocked launch').click();
  await button(staff,'Retry blocked launch').waitFor({state:'detached'});
  for(let i=0;i<60&&(await setup('history/'+launch.run)).state!=='completed';i++)await delay(300);
  assert.equal((await setup('history/'+launch.run)).state,'completed');
  console.log('Manager retried a blocked child launch after service repair.');
  await button(p,'Sign out').click();await p.getByLabel('Email address').waitFor();
  assert.equal((await request(p,api+'tickets',{})).status,401);
  await enable.uncheck();await button(admin,'Save portal settings').click();
  await admin.getByText('Support portal is offline.').waitFor();
  assert.equal((await request(other,api+'tickets',{})).status,404);
  assert.equal((await custom.goto(domain)).status(),403);
  assert.deepEqual(faults,[]);
  console.log('Provider assignment, two-way messages, question, completion, history, sign-out, unpublishing and accessibility passed.');
}catch(e){
  if(evidence)for(const [i,page] of [admin,p,other,...admin.context().pages().slice(1)].entries())
    await page.screenshot({path:evidence+'/debug-'+i+'.png'}).catch(()=>{});
  console.log(faults);throw e;
}finally{await browser.close();}
