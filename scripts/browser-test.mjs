import {submitSignup} from './browser-signup.mjs';
// Run against a dedicated local Compose project. Browser accounts use unique synthetic emails.
import {launchBrowser} from './browser-launch.mjs';
import {builderUrl,createWorkspace,find,menu,openStep,pageUrl,publish,row,saved,step,unfold,yourAccount} from './browser-parts.mjs';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';

const origin = process.env.LOCAL_TEST_ORIGIN ?? 'http://localhost:4321';
if (!/^http:\/\/localhost:\d+$/.test(origin)) throw Error('Use a dedicated localhost test project');
const browser = await launchBrowser();
const faults = [];
const key = randomUUID().slice(0, 8);
async function capture(page,view) {
  if (!process.env.NOUNIQ_SCREENSHOTS) return;
  await page.emulateMedia({colorScheme:'light'});
  await page.evaluate(async () => {
    window.scrollTo(0,0);
    await new Promise(requestAnimationFrame);
    await Promise.allSettled(document.getAnimations()
      .filter(animation => animation instanceof CSSTransition)
      .map(animation => animation.finished));
  });
  await page.screenshot({path:join(process.env.NOUNIQ_SCREENSHOTS,view+'.png'),animations:'disabled'});
  await page.emulateMedia({colorScheme:null});
}
async function accessibility(page, view) {
  // Firefox suspends animation frames on background tabs.
  await page.bringToFront();
  const original=await page.locator('html').getAttribute('data-theme');
  for (const colorScheme of ['light', 'dark']) {
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,colorScheme);
    // Sample the settled palette after the browser applies the media change.
    await page.evaluate(async () => {
      await Promise.race([new Promise(requestAnimationFrame),new Promise(resolve=>setTimeout(resolve,500))]);
      // Finish only theme transitions so a background tab cannot leave the scan pending.
      for(const animation of document.getAnimations()){
        if(animation instanceof CSSTransition)animation.finish();
      }
    });
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    assert.deepEqual(
      result.violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
      [],
      view + ' accessibility checks in ' + colorScheme + ' mode'
    );
  }
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,original);
}
async function account(name) {
  const ctx = await browser.newContext({viewport:{width:1536,height:900},colorScheme:'dark'});
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => faults.push(e.message));
  await page.goto(origin+'/login');
  if (name === 'Morgan') await accessibility(page, 'Sign-in');
  await page.getByRole('button', { name: 'I am new here' }).click();
  await page.getByLabel('Your name',{exact:true}).fill(name);
  await page.getByRole('textbox',{name:'Work email',exact:true}).fill(name + '-' + key + '@example.test');
  await page.getByLabel('Password', { exact: true }).fill(randomBytes(24).toString('hex'));
  await submitSignup(page);
  await page.waitForURL('**/workspace');
  return page;
}
const button = (p, name) => p.getByRole('button', { name, exact: true });
async function waitForRecord(page,path,ready,description){
  const deadline=Date.now()+12000;
  do {
    const result=await api(page,path);
    assert.equal(result.status,200,description);
    if(ready(result.data))return;
    await sleep(150);
  }while(Date.now()<deadline);
  assert.fail('Timed out waiting for '+description);
}
async function waitForCount(list,count){
  const deadline=Date.now()+12000;
  while(await list.count()!==count&&Date.now()<deadline)await sleep(100);
  assert.equal(await list.count(),count);
}
async function api(page, path, body) {
  return page.evaluate(
    async ({ path, body }) => {
      const r = await fetch(
        path,
        body === undefined
          ? {}
          : {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(body),
            }
      );
      return { status: r.status, data: await r.json() };
    },
    { path, body }
  );
}
// The time of a job can be one minute. Wait until it is over.
async function waitForLate(page,base,run){
  for(const stop=Date.now()+90000;Date.now()<stop;await sleep(1000)){
    const r=(await api(page,base+'open-work/'+run)).data;
    if(r.reason==='late')return;
  }
  assert.fail('The job did not get late');
}
async function verifyDirectoryWorkflow(admin,requester,provider,manager,workspace,base){
  const group=randomUUID(),object=randomUUID(),title='Directory access verification';
  const visit=(role,view='',extra={})=>pageUrl(origin,workspace.tenant,role,view,extra),settings=area=>admin.goto(visit('designer','Administration',{q:area}));
  await settings('Identities');
  const link=admin.getByRole('region',{name:'The connection with Microsoft'});
  const turn=async(on,why)=>{
    const name=on?'Turn it on':'Turn it off';
    await button(link,name).click();await link.getByLabel('Why?').fill(why);await button(link,name).click();
    await link.getByText(on?'The connection is on.':'The connection is off.').waitFor();
  };
  if(process.argv.includes('--dispatch-control'))await turn(false,'Directory credential change.');
  const line=button(admin,'Change the Microsoft account of Riley'),field=admin.getByLabel('Object ID in Microsoft Entra');
  await line.click();await field.fill(object);await button(admin,'Connect it').click();await field.waitFor({state:'hidden'});
  await admin.getByRole('region',{name:/^1 of \d people are connected$/}).waitFor();
  await admin.reload();await line.click();
  assert.equal(await field.inputValue(),object);
  if(process.argv.includes('--dispatch-control')){
    const member=(await api(requester,'/api/auth/get-session')).data.user.id;
    const newer=randomUUID();assert.equal((await api(admin,base+'entra/members',{actor:member,objectId:newer,expected:object})).status,200);
    await field.fill(randomUUID());await button(admin,'Connect it').click();
    await admin.getByRole('alert').waitFor();
    await button(admin,'Load it again').click();
    await admin.waitForFunction(value=>[...document.querySelectorAll('input')].some(i=>i.value===value),newer);
    await field.fill(object);await button(admin,'Connect it').click();await field.waitFor({state:'hidden'});
    await line.click();assert.equal(await field.inputValue(),object);
  }
  assert.equal((await api(requester,base+'entra/members')).status,403);
  await admin.goto(visit('designer','New'));
  await admin.getByLabel('The name that people see').fill(title);await button(admin,'Make it').click();
  const add=async(after,what)=>{await button(admin,'Add a step after step '+after).click();await admin.getByRole('menu',{name:'Add a step after step '+after}).getByRole('menuitem',{name:what,exact:true}).click();return openStep(admin,after+1);};
  const job=await openStep(admin,2);
  await job.getByRole('combobox',{name:'Time to do it'}).selectOption('1 working day');
  await button(job,'Change the exact time and the working hours').click();
  await job.getByLabel('Free day',{exact:true}).fill('2030-12-25');await button(job,'Add a free day').click();
  await button(job,'Take out the free day 2030-12-25').click();
  await job.getByRole('checkbox',{name:/^Stop the clock when we wait/}).check();
  await button(job,'Take it out').click();
  const yes=await add(1,'Somebody says yes or no');
  // The cursor goes into the new step. The next menu stays open when a person is fast.
  await admin.waitForFunction(()=>document.activeElement?.closest('[role=group]')?.getAttribute('aria-label')?.startsWith('Step 2 of '));
  const next=admin.getByRole('menu',{name:'Add a step after step 3'});
  await add(2,'Wait for a signal');await button(admin,'Add a step after step 3').click();await next.waitFor();await sleep(400);
  assert.equal(await next.count(),1);await admin.keyboard.press('Escape');await next.waitFor({state:'hidden'});
  await button(await openStep(admin,3),'Take it out').click();await openStep(admin,2);
  await yes.getByRole('combobox',{name:'Who says yes or no'}).selectOption({label:'Robin'});
  await yes.getByRole('textbox',{name:'What they decide'}).fill('Review the group request.');
  await (await add(2,'Wait for a signal')).getByRole('textbox',{name:'Name of the signal'}).fill('License approved');
  const access=await add(3,'Add to a Microsoft group');
  await access.getByRole('textbox',{name:/^Number of the Microsoft group/}).fill(group);
  await access.getByRole('combobox',{name:'Who does it by hand'}).selectOption({label:'Sky'});
  await (await add(4,'Tell the person who asked')).getByRole('textbox',{name:'The message'}).fill('Your access was verified.');
  await saved(admin);
  if(process.argv.includes('--dispatch-control')){
    await button(admin,'Try each step yourself').click();
    const simulation=admin.getByRole('region',{name:'Try each step yourself'});
    for(const outcome of ['The connection is off','Microsoft says no']){
      const off=outcome==='The connection is off';
      await simulation.getByRole('combobox',{name:/^What happens at step 4/}).selectOption({label:outcome});
      await button(simulation,'Start the test').click();
      await button(simulation,'Say yes').click();
      await button(simulation,'Go on').click();
      await button(simulation,off?'Turn the connection on':'It is not possible').click();
      await simulation.getByText(off?'Done.':'It stops here.',{exact:true}).waitFor();
      await button(simulation,'Start again').click();
    }
    await button(simulation,'Stop the test').click();
  }
  await publish(admin);
  await settings('Connections');
  await button(admin,'Connect something').click();
  await admin.getByLabel('Name of the connection').fill('integration-test');await admin.getByRole('combobox',{name:'Workflow'}).selectOption(title);
  await button(admin,'Connect it').click();
  const hook='Turn integration-test for '+title;
  await button(admin,hook+' off').click();await button(admin,hook+' on').click();
  await button(admin,hook+' off').waitFor();
  await accessibility(admin,'Connected systems');
  const studio=(await api(admin,base+'studio')).data;const version=studio.drafts.find(d=>d.definition===title).published;
  const result=await api(requester,base+'start',{definition:title,version,key:randomUUID(),answers:{}});
  assert.equal(result.status,200);const run=result.data.run;
  await manager.goto(visit('manager','Stuck'));
  const decision=manager.getByRole('article',{name:title+' for Riley'});
  await button(decision,'Not for me').click();await button(decision,'Pick somebody else').click();
  await decision.getByRole('combobox',{name:'Who must decide?'}).selectOption({label:'Morgan'});
  await decision.getByLabel('Why?').fill('Coverage for this review');await button(decision,'Give it away').click();
  await manager.getByText('Morgan decides now.').waitFor();await decision.waitFor({state:'detached'});
  await admin.goto(visit('manager','Stuck'));await button(admin.getByRole('article',{name:title+' for Riley'}),'Yes, go ahead').click();
  await admin.getByText('You said yes. The work goes on.').waitFor();
  await admin.goto(visit('designer','Requests'));
  await admin.getByRole('button',{name:'Go on with '+title+', number '+run.slice(0,8)}).click();
  const asked=visit('initiator','My requests',{request:run});
  if(process.argv.includes('--dispatch-control')){
    await requester.goto(asked);
    await requester.getByText(/The connection to Microsoft is off now/).first().waitFor();
    await settings('Identities');
    await link.getByText(/1 wait/).waitFor();await turn(true,'Directory worker ready.');
  }
  await provider.goto(visit('provider','',{q:run}));
  const detail=provider.getByRole('region',{name:'This job'});
  await detail.getByRole('heading',{level:2,name:title,exact:true}).waitFor();
  const result2=detail.getByRole('combobox',{name:'Does Riley have the access now?'});await result2.waitFor();
  assert.ok(await button(detail,'Mark it done').isDisabled());
  await result2.selectOption('verified');
  await button(detail,'Mark it done').click();
  await requester.goto(asked);
  await requester.getByText('Your access was verified.',{exact:false}).first().waitFor();
  await requester.getByText(/^Done Closed /).first().waitFor();
  // The address of this connection is not known, so the message comes back and an administrator sends it again.
  await settings('Connections');
  await admin.getByRole('heading',{name:'integration-test gets no messages about “'+title+'”'}).waitFor();
  await button(admin,'Try again').click();await admin.getByText('We send it again.',{exact:true}).waitFor();
  await settings('Automation');
  await admin.getByRole('combobox',{name:'What we ask for'}).selectOption(title);
  await admin.getByRole('combobox',{name:'One time or again and again'}).selectOption('once');
  await admin.getByLabel('The first time').fill('2035-04-20T10:00');
  await button(admin,'Make the plan').click();await admin.getByText('The plan is on.',{exact:true}).waitFor();
  await button(admin,'Turn off '+title).click();await button(admin,'Turn on '+title).click();
  await button(admin,'Turn off '+title).waitFor();
  await button(admin,'Change the next time of '+title).click();
  await admin.getByLabel('The next one').fill('2035-04-22T10:00');
  await button(admin,'Save it').click();
  await admin.getByRole('region',{name:'Plans'}).getByText(/the next one .*April 22|the next one .*Apr 22/).waitFor();
  const savedSchedule=(await api(admin,base+'schedules')).data.find(s=>s.definition===title);
  assert.equal(savedSchedule.minutes,null);assert.equal(new Date(savedSchedule.next_at).getDate(),22);
  await admin.goto(visit('designer','History'));
  await admin.getByRole('combobox',{name:'Area'}).selectOption('all');
  await admin.getByRole('searchbox',{name:'Search the log'}).fill(run);
  const happened=admin.getByRole('region',{name:'Audit log'}).locator('tbody tr');
  await happened.filter({hasText:run.slice(0,8)}).first().waitFor();
  const download=admin.waitForEvent('download');await button(admin,'Export log').click();
  const stream=await (await download).createReadStream();const chunks=[];for await(const part of stream)chunks.push(part);
  const entries=JSON.parse(Buffer.concat(chunks).toString());
  assert.ok(entries.length>0 && entries.every(e=>e.run===run));for(const name of ['Sky','Riley'])assert.ok(entries.some(e=>e.name===name),name);assert.ok(entries.some(e=>e.event==='run.completed'));assert.ok(entries.some(e=>e.event==='provisioning.manual'));
  assert.equal((await api(requester,base+'audit/search',{search:'',before:null,exportPage:false})).status,403);
  await admin.goto(visit('designer','Changes',{q:title}));
  const pendingPackage=admin.waitForEvent('download');await button(admin,'Save a copy as a file').click();
  const contents=[];for await(const part of await (await pendingPackage).createReadStream())contents.push(part);
  await admin.goto(visit('designer','Import'));
  await admin.locator('input[type=file]:enabled').setInputFiles({name:'workflow.json',mimeType:'application/json',buffer:Buffer.concat(contents)});
  await admin.getByLabel('Its name here').fill('Imported directory workflow');
  // People from this workspace are known. The number of the Microsoft group is always a question.
  assert.ok(await button(admin,'Bring it in').isDisabled());
  assert.equal(await admin.getByRole('combobox',{name:/^Person who does the work for /}).locator('option:checked').innerText(),'Sky');
  assert.equal(await admin.getByRole('combobox',{name:/^Manager for /}).locator('option:checked').innerText(),'Robin');
  await admin.getByRole('textbox',{name:/^Microsoft group for /}).fill(group);
  await button(admin,'Bring it in').click();
  await admin.getByText('It is here. Nobody sees it before you publish.').waitFor();
  await admin.goto(visit('designer','Workflows'));
  await admin.getByRole('row').filter({hasText:'Imported directory workflow'}).getByText('Not live yet').first().waitFor();
}
async function verifyOnboarding(admin,requester,provider,manager,workspace,base){
  const service='New colleague onboarding',employee='Sam Morgan';
  await admin.goto(pageUrl(origin,workspace.tenant,'designer','New'));
  await admin.getByRole('radiogroup',{name:'Start with'}).getByText('A new person starts, with three teams').click();
  const teams=admin.getByRole('region',{name:'Who does each part?'});
  await teams.getByLabel('The name that people see').fill(service);
  for(const team of ['People operations','IT','Facilities'])await teams.getByRole('combobox',{name:'Who does the part of '+team,exact:true}).selectOption({label:'Sky'});
  await teams.getByLabel('Who says that all is ready').selectOption({label:'Robin'});
  await button(teams,'Make them and publish').click();
  const workflows=admin.getByRole('region',{name:'Processes',exact:true});
  await workflows.getByRole('searchbox',{name:'Search processes'}).fill(service);
  for(const name of [service,...['People operations','IT','Facilities'].map(t=>service+' · '+t)])await button(workflows,name).waitFor();
  if(process.argv.includes('--onboarding-exceptions')){
    const {onboardingExceptions}=await import('./browser-onboarding-exceptions.mjs');
    return onboardingExceptions({admin,requester,provider,manager,workspace,base,service,employee,api,button,origin,accessibility,askToCancel,unfold,pageUrl,row});
  }
  await button(workflows,service).click();
  const parts=await openStep(admin,2);
  const mapping=parts.getByRole('group',{name:'Answers for “'+service+' · IT”'});
  assert.equal(await mapping.getByRole('combobox',{name:'Where the answer comes from: Employee name'}).inputValue(),'newHire');
  await button(admin,'Try each step yourself').click();
  const simulation=admin.getByRole('region',{name:'Try each step yourself'});
  await simulation.getByRole('textbox',{name:/Employee name/}).fill('Test employee');
  await simulation.getByLabel(/Start date/).fill('2027-02-01');
  await simulation.getByRole('combobox',{name:/^What happens at step 2/}).selectOption({label:'“'+service+' · IT” stops'});
  await button(simulation,'Start the test').click();
  await button(simulation,'Go on').click();
  await simulation.getByText('It stops here.',{exact:true}).waitFor();
  await simulation.getByText(new RegExp(service+' · IT')).first().waitFor();
  await button(simulation,'Stop the test').click();
  await requester.goto(pageUrl(origin,workspace.tenant,'initiator','Services'));
  await requester.getByRole('textbox',{name:'What do you need?'}).fill(service);
  await button(requester,'Ask for '+service).click();
  await requester.getByRole('textbox',{name:'Employee name'}).fill(employee);
  await requester.getByLabel('Start date').fill('2027-02-01');
  await button(requester,'Send request').click();
  await requester.getByText('0 of 3 finished',{exact:true}).waitFor();
  const run=new URL(requester.url()).searchParams.get('request');
  assert.ok(run);
  const children=(await api(requester,base+'request-detail/'+run)).data.children;
  for(const child of children){
    await provider.goto(pageUrl(origin,workspace.tenant,'provider','',{q:child.run}));
    const detail=provider.getByRole('region',{name:'This job'});
    await detail.getByRole('heading',{level:2,name:child.definition,exact:true}).waitFor();
    await detail.getByText(employee,{exact:true}).first().waitFor();
    await button(detail,'Mark it done').click();
    await provider.getByText('Done. Good work.').first().waitFor();
  }
  await manager.goto(pageUrl(origin,workspace.tenant,'manager','Stuck'));
  await button(manager.getByRole('article',{name:service+' for Riley'}),'Yes, go ahead').click();
  await requester.getByText(/^Employee ready to start/).first().waitFor();
  await admin.goto(pageUrl(origin,workspace.tenant,'designer','Changes',{q:service}));
  const download=admin.waitForEvent('download');await button(admin,'Save a copy as a file').click();
  const stream=await (await download).createReadStream(),chunks=[];for await(const part of stream)chunks.push(part);
  const bytes=Buffer.concat(chunks);assert.equal(JSON.parse(bytes).dependencies.length,3);
  await admin.goto(pageUrl(origin,workspace.tenant,'designer','Import'));
  await admin.locator('input[type=file]:enabled').setInputFiles({name:'onboarding.json',mimeType:'application/json',buffer:bytes});
  await admin.getByLabel('Its name here').fill('Transferred onboarding');
  // The same people are here, so they are picked already. Without a person, nothing comes in.
  const worker=admin.getByRole('combobox',{name:/^Person who does the work for /}).first(),boss=admin.getByRole('combobox',{name:/^Manager for /});
  assert.equal(await worker.locator('option:checked').innerText(),'Sky');assert.equal(await boss.locator('option:checked').innerText(),'Robin');
  await worker.selectOption('');assert.ok(await button(admin,'Bring it in').isDisabled());
  await worker.selectOption({label:'Sky'});
  await button(admin,'Bring it in').click();
  await admin.getByText('Look at them and publish them, in this order:').waitFor();
  await admin.getByRole('button',{name:/Transferred onboarding$/}).waitFor();
  await admin.goto(pageUrl(origin,workspace.tenant,'designer','Administration',{q:'Services'}));
  const many=await unfold(admin.getByRole('main'),'Change many at the same time');
  const review=(await api(admin,base+'catalog-settings')).data.find(s=>s.definition===service)?.review_on;
  assert.match(review,/^\d{4}-\d{2}-\d{2}$/);
  const which=many.getByRole('group',{name:'Which ones'});
  await which.getByRole('checkbox',{name:service,exact:true}).check();
  await which.getByRole('checkbox',{name:'Transferred onboarding',exact:true}).check();
  await many.getByRole('combobox',{name:'What changes'}).selectOption('review');
  await many.getByLabel('Day',{exact:true}).fill('2027-04-01');
  await button(many,'Show me what changes').click();
  const preview=many.getByRole('region',{name:'What changes'});
  await preview.getByRole('listitem').first().waitFor();assert.equal(await preview.getByRole('listitem').count(),2);
  await accessibility(admin,'Change many services at once');
  await preview.getByLabel('Why?').fill('Quarterly access review');
  await button(preview,'Change these 2').click();
  await admin.getByText('We changed 2.',{exact:true}).waitFor();
}
async function verifyWorkspaceRecords(admin,requester,workspace,base){
  await admin.goto(pageUrl(origin,workspace.tenant,'designer','Administration',{q:'Records'}));
  await button(admin,'Make a kind').click();
  const kind=admin.getByRole('region',{name:'A new kind'});
  await kind.getByLabel('Name',{exact:true}).fill('Research study');
  await button(kind,'Add a field').click();
  const first=kind.getByRole('group',{name:'Field 1'}),second=kind.getByRole('group',{name:'Field 2'});
  await first.getByRole('textbox',{name:'Field 1'}).fill('Research area');
  await first.getByLabel('Must have an answer').check();
  await button(kind,'Add a field').click();
  await second.getByRole('textbox',{name:'Field 2'}).fill('Confidential review');
  await second.getByLabel('Only administrators see it').check();
  await button(kind,'Make it').click();
  const list=admin.getByRole('region',{name:'The list'});
  await button(list,'Research study').click();
  await list.getByLabel('Name',{exact:true}).fill('Wetland survey');
  await list.getByLabel('Number',{exact:true}).fill('ST-42');
  await list.getByLabel('Research area',{exact:true}).fill('Estuary');
  await list.getByLabel('Confidential review (only administrators)',{exact:true}).fill('CoastlineMarker');
  await button(list,'Add it').click();
  await button(list,'Change Wetland survey').waitFor();
  await find(requester,'Estuary',/Wetland survey/);
  await requester.getByText('Research study details',{exact:true}).click();
  await requester.getByText('Estuary',{exact:true}).waitFor();
  assert.equal(await requester.getByText(/CoastlineMarker|Confidential review/).count(),0);
  await requester.getByLabel('Say it in a few words').fill('Review field study');
  await requester.getByRole('textbox',{name:'Tell us more'}).fill('Check the survey results for ST-42.');
  await button(requester,'Save for later').click();
  // The saved request is one form. It names the record, and it goes out from there.
  await requester.getByText(/^Draft saved/).waitFor();
  // The list of records loads after the draft, so wait for the name.
  await requester.getByRole('combobox',{name:'Related record'}).locator('option:checked',{hasText:/Wetland survey · ST-42/}).waitFor({state:'attached'});
  await button(requester,'Send request').click();
  await requester.getByRole('complementary',{name:'Details'}).getByText('Wetland survey',{exact:true}).waitFor();
  await requester.getByRole('complementary',{name:'Details'}).getByText('ST-42',{exact:true}).waitFor();
  await accessibility(requester,'Requester custom-record request');
  const submitted=(await api(requester,base+'requests')).data.runs.find(r=>r.subject==='Review field study');
  assert.ok(submitted);assert.equal((await api(requester,base+'request-detail/'+submitted.run)).data.request_type,'custom');
}

async function verifyAccess(admin,provider,workspace,base){
  await admin.goto(pageUrl(origin,workspace.tenant,'designer','Access'));
  await provider.goto(pageUrl(origin,workspace.tenant,'provider'));
  const people=admin.getByRole('region',{name:'People with access',exact:true});
  const decides=people.getByRole('checkbox',{name:'Sky, manager'}),why=admin.getByRole('textbox',{name:/Why\?$/});
  const change=async(on,reason,question)=>{
    await decides.setChecked(on);
    await admin.getByRole('textbox',{name:question+' Why?'}).fill(reason);await button(admin,'Save it').click();
    await admin.getByText('Saved. It works for Sky now.').waitFor();await why.waitFor({state:'hidden'});
  };
  assert.equal((await api(provider,base+'nav-counts/manager')).status,403);
  await change(true,'Support and decide','Let Sky decide?');
  assert.equal((await api(provider,base+'nav-counts/manager')).status,200);
  await change(false,'Return to provider duties','Sky cannot decide anymore?');
  assert.equal((await api(provider,base+'nav-counts/manager')).status,403);
  await button(admin,'More about Sky').click();
  await admin.getByRole('menuitem',{name:'Take all access away'}).click();
  await why.fill('End of coverage');await button(admin,'Take it away').click();
  await admin.getByText('Sky cannot come in anymore.').waitFor();
  assert.equal((await api(provider,base+'team-queue')).status,403);
  await provider.getByRole('heading',{level:1,name:'You cannot open this workspace now.'}).waitFor({timeout:22000});
  await accessibility(provider,'Suspended workspace access');
  await people.getByText('No access now').waitFor();
  await button(admin,'More about Sky').click();
  await admin.getByRole('menuitem',{name:'Give the access back'}).click();
  await why.fill('Coverage restored');await button(admin,'Save it').click();
  await admin.getByText('Sky can come in again.').waitFor();
  await provider.goto(pageUrl(origin,workspace.tenant,'provider'));
  await menu(provider,'My work').waitFor();
  assert.equal((await api(provider,base+'team-queue')).status,200);
}

async function verifyDuplicates(admin,requester,manager,workspace,base){
  async function report(page,subject){
    const res=await api(page,base+'general-request',{key:randomUUID(),category:'general',context:'',subject,details:'Please inspect the door.',files:[]});
    assert.equal(res.status,200);return res.data.run;
  }
  const source=await report(requester,'North door sticks'),primary=await report(admin,'Lobby door jam');
  // The page of one request leads to the page where a manager joins it with another one.
  await manager.goto(pageUrl(origin,workspace.tenant,'manager','',{q:source}));
  await unfold(manager.getByRole('region',{name:'About this request'}),'Same as another request?');
  await button(manager,'Join it with another one').click();
  const joined=manager.getByRole('region',{name:'Joined requests'}),main=manager.getByRole('main');
  async function choose(id,title,also){
    await main.getByRole('searchbox',{name:'Title or number of a request'}).fill(id);await button(main,'Find it').click();
    const line=row(main.getByRole('list',{name:'Requests that match'}),title);
    if(also)await main.getByRole('list',{name:'Requests that match'}).getByText(also).waitFor();
    await line.click();
  }
  await choose(primary,'Lobby door jam');
  await main.getByText('“North door sticks” and “Lobby door jam” become one job.').waitFor();
  await main.getByLabel('Why?').fill('Internal duplicate review note');await button(main,'Make it one job').click();
  await main.getByText('Joined. It is one job now.',{exact:true}).waitFor();
  await main.getByText('Internal duplicate review note').waitFor();
  await row(joined,'Lobby door jam').waitFor();
  const third=await report(requester,'Door latch seized');
  const same=run=>manager.goto(pageUrl(origin,workspace.tenant,'manager','Same',{q:run}));
  await same(third);
  await choose(source,'North door sticks',/Joined with Lobby door jam/);
  await main.getByText('“Door latch seized” and “Lobby door jam” become one job.').waitFor();
  await accessibility(manager,'Two requests that become one job');
  await main.getByLabel('Why?').fill('Third report of the same door');
  await button(main,'Make it one job').click();
  await main.getByText('Joined. It is one job now.',{exact:true}).waitFor();
  await same(primary);
  await row(joined,'Door latch seized').waitFor();await row(joined,'North door sticks').waitFor();
  await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests',{request:source}));
  await requester.getByRole('heading',{level:1,name:'North door sticks',exact:true}).waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('Internal duplicate review note'));
  assert.equal((await api(requester,base+'duplicate-review?run='+source)).status,403);
  await button(joined,'Split North door sticks, number '+source.slice(0,8)).click();
  await main.getByText('They are apart again.',{exact:true}).waitFor();
  assert.equal(await row(joined,'North door sticks').count(),0);
  assert.deepEqual((await api(manager,base+'duplicate-review?run='+primary)).data.members.map(m=>m.run),[third]);
}
async function verifyManagerPages(admin,requester,provider,manager,workspace,base){
  const ids=[];
  for(let i=1;i<=23;i++){
    const result=await api(requester,base+'general-request',{key:randomUUID(),category:'general',context:'',subject:'Dispatch item '+i,details:'Review the item.',files:[]});
    assert.equal(result.status,200);ids.push(result.data.run);
  }
  await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests'));
  const submitted=requester.getByRole('navigation',{name:'More requests'}),mine=requester.getByRole('list',{name:'Open requests'});
  await submitted.getByText('Page 1 of 3',{exact:true}).waitFor();
  // Two fast clicks while page 2 is still on its way must end on page 3.
  const slow=url=>url.pathname.endsWith('/request-page')&&url.searchParams.get('page')==='1';
  await requester.route(slow,async route=>{await new Promise(r=>setTimeout(r,700));await route.continue().catch(()=>{});});
  await button(submitted,'Older').click();await button(submitted,'Older').click();await submitted.getByText('Page 3 of 3',{exact:true}).waitFor();
  await requester.unroute(slow);
  await waitForCount(mine.getByRole('listitem'),3);
  await accessibility(requester,'Paged request history');
  await row(mine,'Dispatch item 1').last().click();
  const title=requester.getByRole('heading',{level:1,name:/^Dispatch item \d+$/});
  await title.waitFor();const old=await title.innerText();
  await requester.waitForFunction(()=>document.activeElement?.id.startsWith('run-'));
  await requester.reload();await requester.getByRole('heading',{level:1,name:old,exact:true}).waitFor();
  await requester.getByRole('navigation',{name:'Main'}).getByRole('button',{name:'Your requests'}).click();
  await requester.getByRole('searchbox',{name:'Find a request'}).fill(ids[1]);
  await waitForCount(mine.getByRole('listitem'),1);await row(mine,'Dispatch item 2').waitFor();await submitted.waitFor({state:'hidden'});
  await requester.getByRole('button',{name:/^Finished, /}).click();await requester.getByText('No request matches those words.').waitFor();
  assert.equal((await api(provider,base+'request-page')).status,403);
  assert.equal((await api(provider,base+'operations-page')).status,403);
  assert.equal((await api(provider,base+'open-work')).status,403);
  assert.equal((await api(manager,base+'operations-page?assignmentPage=-1')).status,400);
  await waitForRecord(manager,base+'nav-counts/manager',data=>data.open===23,'all open work');
  await manager.goto(pageUrl(origin,workspace.tenant,'manager'));
  const pages=manager.getByRole('navigation',{name:'Pages of requests'}),open=manager.getByRole('region',{name:'Open requests'}),lines=open.getByRole('checkbox');
  await open.getByText('1–20 of 23',{exact:true}).waitFor({timeout:45000});
  await pages.getByRole('button',{name:/next/i}).click();await open.getByText('21–23 of 23',{exact:true}).waitFor();
  assert.equal(await manager.locator(':focus').getAttribute('id'),'open-work');
  const look=manager.getByRole('searchbox',{name:'Find a request, person or thing'});await look.fill(ids[12]);
  await waitForCount(lines,1);await button(open,'Dispatch item 13').click();
  const about=manager.getByRole('region',{name:'About this request'});
  await about.getByText('Nobody has it').waitFor();
  await about.getByLabel('What must they know?').fill('Receive the item from the final page');
  await button(about,'Give it to').click();await manager.getByRole('menuitem',{name:/^Sky/}).click();
  await manager.getByText('Sky has it now.').waitFor();
  await manager.getByRole('list',{name:'Notes of the team'}).getByText('Receive the item from the final page').waitFor();
  await button(manager,'All open work').click();
  await button(manager,'More filters').click();
  const owner=manager.getByRole('combobox',{name:'Who has it'});
  const sky=await owner.locator('option').filter({hasText:/^Sky, 1$/}).getAttribute('value');
  await owner.selectOption(sky);await waitForCount(lines,1);await button(open,'Dispatch item 13').waitFor();
  await look.fill('No matching item');await manager.getByText('No request matches.').waitFor();
  await button(manager,'Show everything').click();await open.getByText('1–20 of 23',{exact:true}).waitFor();
  await provider.goto(pageUrl(origin,workspace.tenant,'provider','',{q:ids[12]}));
  await provider.getByRole('region',{name:'This job'}).getByRole('heading',{name:'Dispatch item 13',exact:true}).waitFor();
  const reviewer=(await api(manager,'/api/auth/get-session')).data.user.id;
  for(const middle of [{id:'step',type:'approval',assignee:reviewer,instructions:'Approve the shipment',onReject:'Declined'},
    {id:'step',type:'delay',minutes:60}]){
    const definition='Shipment '+middle.type,graph={nodes:[{id:'s',type:'start'},middle,{id:'e',type:'end',outcome:'Released'}],edges:[{from:'s',to:'step'},{from:'step',to:'e'}]};
    assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
    assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
    const result=await api(requester,base+'start',{definition,version:1,key:randomUUID()});assert.equal(result.status,200);
    await waitForRecord(manager,base+'open-work/'+result.data.run,r=>middle.type==='approval'?r.kind==='approval':!!r.wake_at,'the open step');
    await manager.goto(pageUrl(origin,workspace.tenant,'manager','',{q:result.data.run}));
    if(middle.type==='approval'){
      await manager.getByText(/Approve the shipment\./).waitFor();
      await button(manager,'Yes, go ahead').click();
      await manager.getByText('You said yes. The work goes on.').waitFor();
      await manager.getByText(/Released\./).waitFor();
      // A finished request stays in the list of finished ones.
      await button(manager,'All open work').click();await button(manager,'More filters').click();
      await manager.getByRole('combobox',{name:'Show',exact:true}).selectOption({label:'Finished'});
      await button(manager.getByRole('region',{name:'Finished requests'}),definition).waitFor();
    }else await manager.getByText(/^It goes on by itself /).waitFor();
  }
}
async function verifyAccessUnavailable(admin,requester,provider,manager,workspace,base){
  const fallback=(await api(provider,'/api/auth/get-session')).data.user.id;
  const definition='Restricted license request';
  const nodes=[{id:'s',type:'start'},{id:'grant',type:'entraGroup',group:randomUUID(),fallback},
    {id:'notify',type:'notify',message:'License activated.'},{id:'end',type:'end',outcome:'Granted'}];
  const graph={nodes,edges:nodes.slice(1).map((step,index)=>({from:nodes[index].id,to:step.id}))};
  assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
  assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
  const created=await api(requester,base+'start',{definition,version:1,key:randomUUID()});
  assert.equal(created.status,200);
  const run=created.data.run;
  await waitForRecord(provider,base+'nav-counts/provider',data=>data.mine===2,'the access check');
  await provider.setViewportSize({width:320,height:740});
  await provider.goto(pageUrl(origin,workspace.tenant,'provider','',{q:run}));
  const panel=provider.getByRole('region',{name:'Check the access'});
  await panel.getByLabel('Does Riley have the access now?').selectOption({label:'No, there is no free license'});
  await panel.getByText(/^We tell Riley: There is no free license/).waitFor();
  assert.equal((await api(manager,base+'provisioning/unavailable',{run,node:'grant',revision:1,reason:'license'})).status,403);
  await accessibility(provider,'Phone-sized manual access refusal');
  await button(panel,'Close it without access').press('Enter');
  await provider.getByText('Closed. Nobody got access.').first().waitFor();
  await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests',{request:run}));
  await requester.getByText(/There is no free license/).first().waitFor();
  await unfold(requester.getByRole('complementary',{name:'Details'}),'Every step');
  await requester.getByText('We could not give you the access').waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('License activated.'));
  await provider.setViewportSize({width:1536,height:900});
  console.log('Passed provider license refusal, requester outcome, manager denial and suppression of the success step.');
}
async function startApprovalTimeout(admin,requester,manager,workspace,base){
  const definition='Approval deadline check',assignee=(await api(manager,'/api/auth/get-session')).data.user.id;
  const nodes=[{id:'s',type:'start'},{id:'review',type:'approval',assignee,instructions:'Check travel funds',onReject:'Travel declined'},
    {id:'e',type:'end',outcome:'Travel approved'}];
  const graph={nodes,edges:[{from:'s',to:'review'},{from:'review',to:'e'}]};
  assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
  await admin.goto(builderUrl(origin,workspace.tenant,definition));
  const yes=await openStep(admin,2);
  await yes.getByRole('combobox',{name:'Time to answer'}).selectOption('1 hour');
  await button(yes,'Change the exact time and the working hours').click();
  await yes.getByRole('spinbutton',{name:'Time limit'}).fill('1');
  await yes.getByRole('combobox',{name:/^Time limit, /}).selectOption('1');
  await yes.getByRole('combobox',{name:'What happens then'}).selectOption('stop');
  const outcome='Travel window expired before approval.';
  const release=Promise.withResolvers();
  await admin.route('**'+base+'drafts',async route=>{
    await release.promise;await route.continue();
  },{times:1});
  await yes.getByLabel('What the person reads when nobody answers in time').fill(outcome);
  const simulation=admin.getByRole('region',{name:'Try each step yourself'});
  try{
    // A slow save does not stop the person from looking at the way and trying it.
    await admin.getByText(/Saving…/).waitFor();
    await admin.getByRole('list',{name:'The way it goes'}).getByText('Travel declined').waitFor();
    assert.equal(await admin.getByRole('button',{name:/to finish$/}).count(),0);
    await button(admin,'Try each step yourself').click();
    await button(simulation,'Start the test').click();
  }finally{release.resolve();}
  await button(simulation,'Nobody does it in time').click();
  await simulation.getByText('It stops here.',{exact:true}).waitFor();
  await simulation.getByText(outcome,{exact:true}).first().waitFor();
  await button(simulation,'Stop the test').click();
  await saved(admin);await publish(admin);
  const version=(await api(requester,base+'request-catalog')).data.services.find(s=>s.definition===definition).version;
  const created=await api(requester,base+'start',{definition,version,key:randomUUID()});
  assert.equal(created.status,200);
  const run=created.data.run;
  return async()=>{
    await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests',{request:run}));
    await requester.getByText(new RegExp('^'+outcome)).first().waitFor({timeout:100000});
    await unfold(requester.getByRole('complementary',{name:'Details'}),'Every step');
    await requester.getByText('Nobody answered in time, so the request stopped').waitFor();
    assert.equal((await api(manager,base+'decisions',{run,node:'review',decision:'approved'})).status,404);
    console.log('Passed visual deadline authoring, missed-deadline simulation, automatic decline, requester outcome and denial of late decisions.');
  };
}
async function verifyCoverage(admin,requester,provider,manager,workspace,base){
  const visit=(role,params={},view='')=>pageUrl(origin,workspace.tenant,role,view,params);
  const create=async()=>{
    const result=await api(requester,base+'start',{definition:'Shipment approval',version:1,key:randomUUID()});
    assert.equal(result.status,200);await waitForRecord(manager,base+'open-work/'+result.data.run,r=>r.kind==='approval','the decision');return result.data.run;
  };
  const first=await create();
  await manager.goto(visit('manager',{q:first}));
  await button(manager,'Yes, go ahead').waitFor();
  assert.equal((await api(provider,base+'approvals/coverage')).status,403);
  await yourAccount(manager).click();await manager.getByRole('menuitem',{name:'Out of office'}).click();
  const plan=manager.getByRole('region',{name:'Pick who decides for you'}),out=manager.getByRole('region',{name:'Who decides for you',exact:true});
  await plan.getByLabel('Who decides for you').selectOption({label:'Morgan'});
  const today=await manager.evaluate(()=>{const now=new Date();return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10);});
  const before=new Date(Date.parse(today)-864e5).toISOString().slice(0,10);
  await plan.getByLabel('First day').fill(today);
  await plan.getByLabel('Last day').fill(before);
  await plan.getByLabel('Why',{exact:true}).fill('Private leave details');
  assert.ok(await button(plan,'Save it').isDisabled(),'The last day cannot be before the first day');
  const morgan=(await api(admin,'/api/auth/get-session')).data.user.id;
  assert.equal((await api(manager,base+'approvals/coverage',{id:randomUUID(),delegate:morgan,startsAt:new Date(Date.now()-6e4).toISOString(),endsAt:new Date(Date.now()-12e4).toISOString(),reason:'Private leave details'})).status,422);
  await plan.getByLabel('Last day').fill(today);
  await button(plan,'Save it').click();
  await manager.getByText('Morgan decides for you then.',{exact:true}).waitFor();
  await out.getByText('Morgan',{exact:true}).waitFor();
  await manager.goto(visit('manager',{q:first}));
  await manager.getByRole('heading',{level:1}).waitFor();
  assert.equal(await button(manager,'Yes, go ahead').count(),0);
  await manager.goto(visit('manager',{},'Cover'));
  await out.getByText(/1 decision waits\./).waitFor();
  await accessibility(manager,'Somebody else decides for a while');
  const second=await create();
  await admin.goto(visit('manager',{q:second}));
  await admin.getByText(/^You decide this for another manager who is away\./).waitFor();
  assert.equal(await button(admin,'Not for me').count(),0);
  const explanation='No shipping budget remains this quarter.';
  await button(admin,'No').click();
  await admin.getByLabel(/^Why not\?/).fill(explanation);
  await button(admin,'Say no').click();
  await admin.getByText('You said no. Riley knows it now.',{exact:true}).waitFor();
  await requester.goto(visit('initiator',{request:second},'My requests'));
  await requester.getByRole('list',{name:'What happened'}).getByText(explanation,{exact:true}).waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('Private leave details'));
  await button(out,'Stop Morgan').click();await manager.getByText('You decide again.').waitFor();
  await manager.goto(visit('manager',{q:first}));
  await button(manager,'Yes, go ahead').click();await manager.getByText('You said yes. The work goes on.',{exact:true}).waitFor();
  console.log('Passed coverage validation, reassignment, new approval, private reason, requester explanation and return of pending work.');
}
async function verifyTimer(admin,requester,manager,workspace,base){
  const definition='Timed equipment delivery',nodes=[{id:'s',type:'start'},{id:'wait',type:'delay',minutes:15},{id:'e',type:'end',outcome:'Timer released'}];
  assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph:{nodes,edges:[{from:'s',to:'wait'},{from:'wait',to:'e'}]}})).status,200);
  assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
  const {run}=(await api(requester,base+'start',{definition,version:1,key:randomUUID()})).data;
  await manager.setViewportSize({width:320,height:740});
  // The manager finds it under the work that waits by itself.
  await manager.goto(pageUrl(origin,workspace.tenant,'manager'));
  await button(manager,'More filters').click();await manager.getByRole('combobox',{name:'Show',exact:true}).selectOption({label:'Waits by itself'});
  await button(manager.getByRole('region',{name:'Open requests'}),definition).click();
  await manager.getByText(/^It goes on by itself /).waitFor();
  await button(manager,'Change the time').click();
  await manager.getByLabel('When must it go on?').fill('2031-06-16T13:30');
  await manager.getByLabel('Why?',{exact:true}).fill('Review with the shift lead.');
  await accessibility(manager,'Phone-sized timer change');
  assert.ok(await manager.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await button(manager,'Save the time').press('Enter');await manager.getByText('We changed the time.',{exact:true}).waitFor();
  await manager.getByText(/^It goes on by itself on June 16, 2031/).waitFor();
  await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests',{request:run}));
  await unfold(requester.getByRole('complementary',{name:'Details'}),'Every step');
  await requester.getByRole('list',{name:'Every step'}).getByText('The time changed').waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('Review with the shift lead.'));
}
async function verifyConfirmation(admin,requester,provider,workspace,base){
  const title='Confirm room repair',actor=(await api(provider,'/api/auth/get-session')).data.user.id;
  const nodes=[{id:'s',type:'start'},{id:'repair',type:'humanTask',assignee:actor,instructions:'Verify the repaired display.',requireConfirmation:true},{id:'e',type:'end',outcome:'Room ready'}];
  assert.equal((await api(admin,base+'drafts',{definition:title,revision:0,graph:{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))}})).status,200);
  assert.equal((await api(admin,base+'publish',{definition:title,revision:1})).status,200);
  await admin.goto(builderUrl(origin,workspace.tenant,title));
  assert.ok(await (await openStep(admin,2)).getByRole('checkbox',{name:/^Ask the person who asked if it works/}).isChecked());
  await button(admin,'Try each step yourself').click();const simulation=admin.getByRole('region',{name:'Try each step yourself'});
  await button(simulation,'Start the test').click();await button(simulation,'It does not work').click();
  await simulation.getByText('It does not work yet',{exact:true}).waitFor();
  await button(simulation,'It works').click();
  await simulation.getByText('Room ready',{exact:true}).first().waitFor();await button(simulation,'Stop the test').click();
  const {run}=(await api(requester,base+'start',{definition:title,version:1,key:randomUUID()})).data;
  await provider.goto(pageUrl(origin,workspace.tenant,'provider','',{q:run}));await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests',{request:run}));
  const task=provider.getByRole('region',{name:'This job'}),story=requester.getByRole('list',{name:'What happened'});
  await task.getByRole('heading',{name:'Verify the repaired display.'}).waitFor();
  assert.equal(await button(task,'Mark it done').count(),0);
  await task.getByText('It closes after Riley says it works.').waitFor();
  await task.getByRole('tab',{name:'Ask and wait'}).click();
  await task.getByLabel('What must Riley tell you?').fill('What model is on the label?');
  await button(task,'Ask').click();
  await requester.getByLabel('Your answer').waitFor();
  await button(task,'Remind Riley').click();await button(task,'Send the reminder').click();
  await unfold(requester.getByRole('complementary',{name:'Details'}),'Every step');
  await requester.getByRole('list',{name:'Every step'}).getByText('We asked you again').waitFor();
  await provider.reload();await task.getByText(/^You reminded Riley /).waitFor();
  assert.equal(await button(task,'Remind Riley').count(),0);
  await button(task,'No answer? Ask a manager').click();
  await button(task,'Ask a manager').click();
  await task.getByText('A manager looks at it now. An answer stops that.').waitFor();
  await button(task,'I do not need it anymore').click();await button(task,'Not now').click();
  await button(task,'I do not need it anymore').click();await button(task,'Take the question back').click();
  await story.getByText(/^does not need that answer now/).waitFor();
  assert.equal(await requester.getByLabel('Your answer').count(),0);
  await task.getByText('asked, but do not need the answer now').waitFor();
  assert.equal(await button(task,'Mark it done').count(),0);
  console.log('Passed reminder, reload, withdrawal cancellation, removal of stale reply and required confirmation after withdrawal.');
  for(const [proposal,accept] of [['Replaced the cable.',false],['Replaced the display.',true]]){
    await button(task,'Ask Riley if it works').click();await task.getByLabel('What did you do?').fill(proposal);
    await button(task,'Ask Riley if it works').click();
    await task.getByRole('heading',{name:'Riley checks if it works'}).waitFor();
    await requester.getByText(proposal).first().waitFor();
    assert.equal(await button(task,'I do not need it anymore').count(),0);
    if(!accept){
      await button(requester,'No, something is wrong').click();
      await requester.getByLabel('What is wrong?').fill('The display still flickers.');
      await button(requester,'Send it back to Sky').click();
      await task.getByText('Riley says it does not work yet.').waitFor();
      assert.equal(await button(task,'Mark it done').count(),0);
    }else{
      await button(requester,'Yes, it works').click();
      await task.getByText('said it works').waitFor();
    }
  }
  await button(task,'Mark it done').click();await requester.getByText(/^Room ready/).first().waitFor();
}
// The person who asked wants to stop it. A manager looks first.
async function askToCancel(page,reason){
  await unfold(page.getByRole('complementary',{name:'Details'}),'Cancel this request');
  await page.getByLabel('Why do you want to cancel?').fill(reason);
  await button(page,'Ask to cancel').click();
  await page.getByText('A manager looks at your cancel request',{exact:true}).waitFor();
}
async function verifyWithdrawalFollowup(admin,requester,provider,manager,workspace,base){
  const title='Returned equipment verification',actor=(await api(provider,'/api/auth/get-session')).data.user.id;
  const steps=[{id:'s',type:'start'},{id:'deliver',type:'humanTask',assignee:actor,instructions:'Issue the temporary dock.'},
    {id:'wait',type:'signal',name:'Continue'},{id:'e',type:'end',outcome:'Dock issued'}];
  assert.equal((await api(admin,base+'drafts',{definition:title,revision:0,graph:{nodes:steps,edges:steps.slice(1).map((n,i)=>({from:steps[i].id,to:n.id}))}})).status,200);
  assert.equal((await api(admin,base+'publish',{definition:title,revision:1})).status,200);
  const {run}=(await api(requester,base+'start',{definition:title,version:1,key:randomUUID()})).data;
  const visit=(role,params={},view='')=>pageUrl(origin,workspace.tenant,role,view,params);
  await provider.goto(visit('provider',{q:run}));const detail=provider.getByRole('region',{name:'This job'});
  await button(detail,'Mark it done').click();
  // A completed provider task advances the cursor before the worker commits the signal wait.
  await waitForRecord(admin,base+'history/'+run,state=>state.node==='wait'&&state.state==='waiting'
    &&state.history.some(e=>e.event==='signal.waiting'&&e.node==='wait'),'the committed signal wait before withdrawal');
  await requester.goto(visit('initiator',{request:run},'My requests'));
  const original=requester.getByRole('complementary',{name:'Details'});
  await askToCancel(requester,'Loan cancelled.');
  await manager.goto(visit('manager',{},'Stuck'));const review=manager.getByRole('region',{name:'Stop these requests?'}).getByRole('listitem').filter({hasText:title}).first();
  await button(review,'Look at '+title).click();
  await review.getByRole('checkbox',{name:/^Returned equipment verification, a job, Sky, “deliver”/}).check();
  await review.getByRole('combobox',{name:/^Who checks /}).selectOption(actor);
  const instructions='Verify return with the equipment desk.';
  await review.getByRole('textbox',{name:/^What must they look at for /}).fill(instructions);
  await review.getByLabel('What do you tell Riley?').fill('The loan has ended.');
  const closing=manager.waitForResponse(r=>r.url().endsWith('/withdrawals/resolve')&&r.request().method()==='POST');
  await button(review,'Yes, close it').click();
  const decision=await closing;assert.equal(decision.status(),200,await decision.text());await review.waitFor({state:'detached'});
  await original.getByText('We check what was already done').waitFor();assert.ok(!(await requester.locator('body').innerText()).includes(instructions));
  await manager.goto(visit('manager'));await button(manager,'More filters').click();
  await manager.getByRole('combobox',{name:'Show',exact:true}).selectOption({label:'Finished'});
  const record=manager.getByRole('region',{name:'Checks after a request stopped'});
  await record.getByText('Sky checks it.').waitFor();
  const result=(await api(manager,base+'withdrawals/followups?page=0')).data.rows.find(r=>r.source===title);
  await provider.goto(visit('provider',{q:result.run}));await detail.getByText(instructions,{exact:true}).first().waitFor();
  await detail.getByRole('region',{name:'What to check'}).getByText(title+', deliver',{exact:true}).waitFor();
  assert.ok(await button(detail,'Save and mark it done').isDisabled());
  await detail.getByRole('combobox',{name:'What did you find?'}).selectOption('reversed');
  const evidence='Equipment desk confirmed return under receipt 118.';
  await detail.getByRole('textbox',{name:/^How do you know\?/}).fill(evidence);
  const reported=provider.waitForResponse(r=>r.url().includes('/tasks/')&&r.url().endsWith('/complete')&&r.request().method()==='POST');
  await button(detail,'Save and mark it done').click();assert.equal((await reported).status(),200);
  await original.getByText('It is undone').waitFor();assert.ok(!(await requester.locator('body').innerText()).includes(evidence));
  await record.getByText(/^It is undone\. Sky, /).waitFor({timeout:20000});
  await button(record,'How do they know?').click();
  await record.getByText(new RegExp(evidence)).waitFor();
}
async function verifyWithdrawal(requester,manager,workspace){
  const title='Withdraw equipment reservation';
  const write=async words=>{
    await requester.goto(pageUrl(origin,workspace.tenant,'initiator','New Request'));
    await row(requester.getByRole('main'),'Anything else').click();
    await requester.getByLabel('Say it in a few words').fill(words);
  };
  await write(title);
  await requester.getByRole('textbox',{name:'Tell us more'}).fill('Reserve equipment for the workshop.');
  const sent=requester.waitForResponse(r=>r.url().endsWith('/general-request')&&r.request().method()==='POST');
  await button(requester,'Send request').click();
  const response=await sent;assert.equal(response.status(),200);
  const {run}=await response.json();
  await write(title.toUpperCase());
  const similar=requester.getByRole('region',{name:'Similar open requests'});
  const opened=requester.waitForEvent('popup');
  await similar.getByRole('link',{name:title,exact:true}).click();
  const prior=await opened;
  await prior.getByRole('heading',{level:1,name:title,exact:true}).waitFor();await prior.close();
  assert.equal(await requester.getByLabel('Say it in a few words').inputValue(),title.toUpperCase());
  await requester.getByLabel('Say it in a few words').fill('');
  const link=pageUrl(origin,workspace.tenant,'initiator','My requests',{request:run});
  await requester.goto(link);
  const details=requester.getByRole('complementary',{name:'Details'});
  await askToCancel(requester,'Workshop has been cancelled.');
  await manager.goto(pageUrl(origin,workspace.tenant,'manager','Inbox'));
  const news=manager.getByRole('listitem').filter({hasText:'Should this request stop? You decide'}).filter({hasText:title});
  await news.getByRole('button').click();
  await manager.waitForURL(url=>url.searchParams.get('view')==='Withdrawal review');
  const review=manager.getByRole('region',{name:'Stop this request?'});
  await review.getByLabel('What do you tell Riley?').waitFor();
  await accessibility(manager,'Manager withdrawal review');
  for(let attempt=0;attempt<4;attempt++){
    await review.getByLabel('What do you tell Riley?').fill('Reservation released.');
    const decision=manager.waitForResponse(r=>r.url().endsWith('/withdrawals/resolve')&&r.request().method()==='POST');
    await button(review,'Yes, close it').click();
    if((await decision).ok())break;
    await review.getByText(/Work changed|Work is being updated/).waitFor();
    await button(review,'Look at '+title).click();
  }
  await manager.getByText('“'+title+'” is closed.').waitFor();
  await review.waitFor({state:'hidden'});
  await requester.goto(link);
  await requester.getByText(/^Cancelled Closed /).waitFor();
  await details.getByText('Cancelled',{exact:true}).waitFor();
  assert.ok((await details.innerText()).includes('Reservation released.'));
  assert.equal(await details.getByText('Cancel this request',{exact:true}).count(),0);
}

async function verifyRelatedWork(admin,requester,manager,workspace,base){
  await admin.goto(pageUrl(origin,workspace.tenant,'designer','People',{panel:'code'}));
  await button(admin,'Get a code').click();
  const invite=admin.getByRole('textbox',{name:'The code'});
  await invite.waitFor();const unused=await invite.inputValue();
  await button(admin,'Cancel the code from Morgan').click();
  await admin.getByText('The code does not work anymore.',{exact:true}).waitFor();
  await invite.waitFor({state:'hidden'});
  assert.equal((await api(requester,'/api/workspaces/join',{code:unused})).status,404);
  const related='Prepare onboarding equipment',parent='Coordinate new hire';
  async function live(title,middle){
    const nodes=[{id:'start',type:'start'},middle,{id:'done',type:'end',outcome:'Ready'}];
    assert.equal((await api(admin,base+'drafts',{definition:title,revision:0,graph:{nodes,edges:[{from:'start',to:middle.id},{from:middle.id,to:'done'}]}})).status,200);
    assert.equal((await api(admin,base+'publish',{definition:title,revision:1})).status,200);
  }
  await live(related,{id:'confirm',type:'signal',name:'Equipment received'});
  await live(parent,{id:'launch',type:'children',workflows:[{definition:related,version:1}]});
  const started=await api(requester,base+'start',{definition:parent,version:1,key:randomUUID(),answers:{}});
  assert.equal(started.status,200);
  const url=(role,extra,view='')=>pageUrl(origin,workspace.tenant,role,view,extra);
  await requester.goto(url('initiator',{request:started.data.run},'My requests'));
  const work=requester.getByRole('region',{name:'Related work'}).or(requester.getByRole('main'));
  await requester.getByRole('heading',{name:'Related work'}).waitFor();
  await work.getByText('0 of 1 finished',{exact:true}).first().waitFor();
  await row(requester.getByRole('main'),related).click();
  await requester.getByRole('heading',{level:1,name:related,exact:true}).waitFor();
  await requester.getByText(/^It waits for an answer from another system/).first().waitFor({state:'attached'});
  await requester.reload();
  await button(requester,'The main request').click();
  await requester.getByRole('heading',{level:1,name:parent,exact:true}).waitFor();
  await requester.getByText('0 of 1 finished',{exact:true}).waitFor();
  const child=(await api(requester,base+'request-detail/'+started.data.run)).data.children[0].run;
  // The manager sees both requests under the work that waits by itself, and what each one waits for.
  await manager.goto(url('manager',{}));await button(manager,'More filters').click();
  await manager.getByRole('combobox',{name:'Show',exact:true}).selectOption({label:'Waits by itself'});
  const system=manager.getByRole('region',{name:'Open requests'});
  await button(system,parent).waitFor();await button(system,related).waitFor();
  await system.getByText('Part of '+parent).waitFor();
  await manager.goto(url('manager',{q:child}));
  await manager.getByText('It waits for Equipment received.',{exact:true}).waitFor();
  await manager.goto(url('manager',{q:started.data.run}));
  await manager.getByText('It waits for related work to finish.',{exact:true}).waitFor();
  await admin.goto(url('designer',{},'Requests'));
  await button(admin,'“Equipment received” came').or(admin.getByRole('button',{name:new RegExp('^Go on with '+related)})).first().click();
  await requester.getByText('1 of 1 finished',{exact:true}).waitFor();
}

async function verifyDisplay(admin,base){
  const tenant=base.split('/')[3],graph={nodes:[{id:'start',type:'start'},{id:'end',type:'end',outcome:'Completed'}],edges:[{from:'start',to:'end'}]};
  for(const definition of ['Laptop delivery','Building maintenance','Access approval','Employee onboarding']){
    assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
    if(definition==='Employee onboarding')continue;
    assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
    assert.equal((await api(admin,base+'start',{definition,version:1,key:randomUUID()})).status,200);
  }
  for(const [kind,reference,title] of [['asset','DL-001','Design laptop'],['place','HQ-202','Maple meeting room'],['asset','DL-002','Spare phone']]){
    assert.equal((await api(admin,base+'records/save',{id:randomUUID(),revision:0,kind,reference,title,custodian:null,archived:false})).status,200);
  }
  const main=admin.getByRole('main'),fits=async what=>{
    for(const width of [1024,768,390,320]){
      await admin.setViewportSize({width,height:800});
      const overflow=await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1?[]:
        [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.tagName+'.'+e.className).slice(0,6));
      assert.deepEqual(overflow,[],what+' '+width);
    }
    await admin.setViewportSize({width:1536,height:900});
  };
  await admin.goto(pageUrl(origin,tenant,'designer','Workflows'));
  const logo=admin.getByRole('img',{name:'NounIQ',exact:true}).first();
  await logo.waitFor();
  assert.ok(await logo.evaluate(img=>img.complete&&img.naturalWidth>0&&img.src.endsWith('nouniq-horizontal-ivory.svg')));
  // One search finds the line with these words, on each page that has a list.
  const region=name=>main.getByRole('region',{name,exact:true});
  for(const [role,view,ready,box,term,list] of [
    ['designer','Workflows',()=>button(main,'Laptop delivery'),'Search processes','Laptop delivery',()=>region('Processes').getByRole('rowheader')],
    ['designer','People',()=>region('People').locator('tbody tr').first(),'Search people','Morgan',()=>region('People').locator('tbody tr')],
    ['designer','Things',()=>button(main,'Design laptop'),'Search things','DL-001',()=>region('Things').getByRole('rowheader')],
    ['designer','Places',()=>region('Places').getByRole('rowheader').first(),'Search places','Maple',()=>region('Places').getByRole('rowheader')],
    ['initiator','Overview',()=>main.getByRole('region').first(),'What do you need?','delivery',()=>main.getByRole('button',{name:/^Ask for (?!somebody else)/})],
    ['initiator','My requests',()=>main.getByRole('heading',{name:'Nothing is open.'}),null,'',null],
    ['manager','',()=>region('Open requests').or(main.getByText('No open requests.')).first(),null,'',null]
  ]){
    await admin.goto(pageUrl(origin,tenant,role,view));await ready().waitFor();
    if(box){
      const field=main.getByLabel(box,{exact:true}).first();
      await field.fill(term);await waitForCount(list(),1);await field.fill('');
    }
    await capture(admin,role+'-'+(view||'work'));
    await accessibility(admin,view+' '+role);await fits(view+' '+role);
    console.log('Passed '+(view||'open work')+' for '+role+': search, layout and accessibility.');
  }
  // Tables can also show as cards. Each page remembers its own choice.
  const fold=async()=>{await unfold(main,'How each kind of request ended');};
  const things=async()=>{await button(main,'All things at work').click();};
  for(const [role,view,open,label,term] of [['manager','Reports',fold,null,''],['initiator','Places',null,'Find a place','Maple'],['initiator','Assets',things,'Find a thing','DL-001']]){
    const what=role+' '+view;
    await admin.goto(pageUrl(origin,tenant,role,view));await open?.();
    const cards=button(main,'Cards'),table=button(main,'Table'),names=()=>main.locator('.record-grid h3');
    await main.getByRole('table').first().waitFor();
    assert.equal(await table.getAttribute('aria-pressed'),'true',what+' uses a separate preference');
    let found=[];
    if(label){
      await main.getByRole('searchbox',{name:label}).fill(term);await waitForCount(main.locator('tbody h3'),1);
      found=await main.locator('tbody h3').allTextContents();
    }
    await cards.press('Enter');await names().first().waitFor();
    assert.equal(await cards.getAttribute('aria-pressed'),'true');
    if(label){
      assert.equal(await main.getByRole('searchbox',{name:label}).inputValue(),term);
      assert.deepEqual(await names().allTextContents(),found);
      await main.getByRole('searchbox',{name:label}).fill('');
    }
    await admin.reload();await open?.();await names().first().waitFor();
    await capture(admin,view+'-cards');await accessibility(admin,view+' cards');await fits(view+' cards');
    await table.click();await main.getByRole('table').first().waitFor();
    assert.equal(await table.getAttribute('aria-pressed'),'true');await fits(view+' table');
    console.log('Passed '+view+' table and cards, reload, layout and accessibility.');
  }
  // A person in the list leads to what that person can do.
  await admin.goto(pageUrl(origin,tenant,'designer','People'));
  await region('People').getByRole('button',{name:/^Riley/}).click();
  await button(main,'More actions for Riley').click();await admin.getByRole('menuitem',{name:'Roles and access'}).click();
  await main.getByRole('checkbox',{name:/^Riley, /}).first().waitFor();
  // A request opens from the list, and the page says how far it is.
  await admin.goto(pageUrl(origin,tenant,'initiator','My requests'));
  await button(main,'See finished ones').or(main.getByRole('button',{name:/^Finished, /})).first().click();
  await row(main,'Laptop delivery').first().click();
  await admin.getByRole('heading',{level:1,name:'Laptop delivery'}).waitFor();await admin.getByRole('complementary',{name:'Details'}).waitFor();
}

async function verifyNavigation(admin,users){
  const asks=['Ask','Your requests','Your things','Help'],does=['My work','Team queue','People','Places','Things','Guides'],leads=['Blocked requests','All open work','Things','Your team','Guides','Reports','Feedback'];
  // An owner sees the pages of every role in one menu. The other people see only their own.
  const owns=['My work','Team queue','Blocked requests','All open work','People','Places','Things','Processes','Your team','Guides','Reports','Feedback','Audit log','Settings'];
  const tenant=(await api(admin,'/api/workspaces')).data[0].tenant;
  for(const [who,page,parts] of [['admin',admin,[['designer',owns],['initiator',asks]]],['requester',users.initiator,[['initiator',asks]]],['provider',users.provider,[['provider',does]]],['manager',users.manager,[['manager',leads]]]]){
    for(const [role,labels] of parts){
      await page.goto(pageUrl(origin,tenant,role,role==='initiator'?'Overview':''));
      await menu(page,labels[0]).waitFor();
      const shown=(await page.getByRole('navigation').getByRole('button').allTextContents()).map(n=>n.replace(/\d+$/,'')).filter(n=>n&&n!=='Ask for something');
      assert.deepEqual(shown,labels,who+' '+role);
      for(const label of labels){
        const target=menu(page,label),title=page.getByRole('heading',{level:1}).first();
        await target.click();await title.waitFor();
        assert.equal(await target.getAttribute('aria-current'),'page',label);
        const url=page.url();await page.reload();await title.waitFor();
        assert.equal(page.url(),url);await target.waitFor();assert.equal(await target.getAttribute('aria-current'),'page',label+' after a reload');
        if(process.argv.includes('--role-actions')){
          if(label==='Reports'){
            for(const [part,inside] of [['How long each step takes','How long each step takes'],['How each kind of request ended','How each kind of request ended']]){
              const line=page.locator('summary').filter({hasText:part}),box=page.locator('details').filter({has:line}).first();
              await line.press('Enter');await box.getByText(/^(Nothing to show for these days\.|From the moment|All requests since)/).first().waitFor();
              await line.press('Enter');await page.waitForFunction(text=>[...document.querySelectorAll('details')].some(d=>!d.open&&d.textContent.startsWith(text)),inside);
            }
          }
          if(label==='My work'){
            await menu(page,'Team queue').press('Enter');await page.locator('#team-queue').waitFor();
            assert.equal(await page.locator('#my-work').count(),0);
            await menu(page,'My work').press('Enter');await page.locator('#my-work').waitFor();
            for(const option of ['Due today','Late','Waiting for an answer','High or urgent']){
              const sort=page.getByRole('button',{name:/^Find and sort/});
              await sort.waitFor();if(await sort.getAttribute('aria-expanded')==='false')await sort.press('Enter');
              const show=page.getByRole('combobox',{name:'Show',exact:true});
              await show.focus();await show.selectOption({label:option});
              assert.equal(await show.locator('option:checked').innerText(),option);
              await page.getByRole('button',{name:'Find and sort, a filter is on'}).waitFor();
              await button(page.getByRole('region',{name:'Your jobs'}),'Show everything').press('Enter');
              assert.equal(await show.locator('option:checked').innerText(),'Everything');
            }
          }
        }
        if(process.argv.includes('--all-route-scans')){
          const screen=label+', '+role;
          await accessibility(page,'Menu page '+screen);
          const desktop=page.viewportSize();
          await page.setViewportSize({width:320,height:740});
          if(process.argv.includes('--mobile-themes')){
            const original=await page.locator('html').getAttribute('data-theme');
            for(const theme of ['light','dark']){
              await page.evaluate(async value=>{
                document.documentElement.dataset.theme=value;
                await document.fonts.ready;
                await new Promise(requestAnimationFrame);
              },theme);
              await title.waitFor();
              assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),screen+' overflows in '+theme);
            }
            await page.evaluate(value=>document.documentElement.dataset.theme=value,original);
          }
          await page.emulateMedia({reducedMotion:'reduce',forcedColors:'active'});
          await title.waitFor();
          const overflow=await page.evaluate(()=>{
            if(document.documentElement.scrollWidth<=innerWidth+1)return [];
            return Array.from(document.querySelectorAll('main *,header *,nav *'))
              .filter(el=>el.getBoundingClientRect().right>innerWidth+1)
              .slice(0,12).map(el=>el.tagName+'.'+el.className).concat('document width '+document.documentElement.scrollWidth);
          });
          assert.deepEqual(overflow,[],screen+' overflows the narrow viewport');
          await page.setViewportSize(desktop);
          await page.emulateMedia({reducedMotion:null,forcedColors:null});
        }
      }
      // These are the same for every job: the news, your settings and the finder.
      await page.getByRole('button',{name:/^What is new/}).first().click();await page.getByRole('heading',{level:1,name:'What is new'}).waitFor();
      await yourAccount(page).press('Enter');await page.getByRole('menu').waitFor();
      await page.keyboard.press('Escape');await page.getByRole('menu').waitFor({state:'detached'});
      await yourAccount(page).click();await page.getByRole('menuitem',{name:'You and your settings'}).click();
      await page.getByRole('group',{name:'How it looks'}).waitFor();
      await page.keyboard.press('Control+k');const search=page.getByRole('dialog').getByPlaceholder('A person, a place, a thing or a request');
      await search.waitFor();assert.ok(await search.evaluate(el=>el===document.activeElement));
      const last=labels.at(-1);await search.fill(last);
      await page.getByRole('option',{name:new RegExp('^'+last)}).last().click();
      await page.getByRole('heading',{level:1}).first().waitFor();await page.getByRole('dialog').waitFor({state:'hidden'});
      if(role==='initiator'){
        await menu(page,'Help').click();await button(page,'Ask a question').click();
        await page.getByRole('heading',{level:1,name:'Tell us what you need'}).waitFor();
        await page.getByLabel('Say it in a few words').waitFor();
      }else if(parts.length>1){
        await button(page,'Ask for something').click();await menu(page,'Ask').waitFor();
        await button(page,'Back to work').click();await menu(page,labels[0]).waitFor();
      }
    }
  }
}
async function verifyRequestEntry(admin,requester,provider,manager,workspace,base){
  const visit=(role,view='',extra={})=>pageUrl(origin,workspace.tenant,role,view,extra),main=requester.getByRole('main');
  const batch={format:'nouniq.directory.v1',records:[{kind:'place',reference:'RM-201',title:'Training room',custodian:null,archived:false}]};
  const picked={name:'rooms.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(batch))},many=admin.getByRole('dialog',{name:'Import places and things'});
  await admin.goto(visit('designer','Places'));
  await button(admin,'Import').click();await many.locator('input[type=file]').setInputFiles(picked);
  await many.getByText('We add 1.',{exact:true}).waitFor();
  await button(many,'Add 1').click();await many.waitFor({state:'hidden'});
  await button(admin.getByRole('region',{name:'Places',exact:true}),'Training room').waitFor();
  await button(admin,'Import').click();await many.locator('input[type=file]').setInputFiles(picked);
  await many.getByText('There is nothing new in it. 1 is here already.',{exact:true}).waitFor();
  assert.ok(await button(many,'Add them').isDisabled());
  await admin.goto(visit('designer','Things'));await button(admin,'Add thing').click();
  await admin.getByLabel('Number',{exact:true}).fill('LT-102');
  await admin.getByLabel('Name',{exact:true}).fill('Design laptop');
  await admin.getByRole('combobox',{name:'Who can see it'}).selectOption({label:'Only Riley'});
  await button(admin.getByRole('dialog',{name:'Add thing'}),'Add thing').click();
  await admin.getByRole('heading',{level:1,name:'Design laptop'}).waitFor();
  await admin.reload();
  await button(admin,'Edit').click();await admin.getByRole('dialog',{name:'Edit Design laptop'}).waitFor();
  assert.equal(await admin.getByLabel('Name',{exact:true}).inputValue(),'Design laptop');
  assert.equal(await admin.getByRole('combobox',{name:'Who can see it'}).locator('option:checked').innerText(),'Only Riley');
  await requester.goto(visit('initiator','New Request'));
  await requester.getByRole('heading',{level:1,name:'Tell us what you need'}).waitFor();
  await find(requester,'LT-102',/^Design laptop/);
  const thing=requester.getByRole('combobox',{name:'Which thing?'});await thing.waitFor();
  await accessibility(requester,'Equipment request entry');
  await thing.selectOption('');await thing.waitFor();
  const other=()=>button(main,'It is about something else').click();
  await other();await row(main,'A place').click();await requester.getByRole('combobox',{name:'Which place?'}).waitFor();
  await other();await row(main,'Anything else').click();await requester.getByLabel('Say it in a few words').waitFor();
  assert.equal(await requester.getByRole('combobox',{name:'Which thing?'}).count(),0);
  await other();await row(main,'Something from the list').click();
  await requester.getByRole('searchbox',{name:'Find in the list'}).waitFor();
  await requester.goto(visit('initiator','Assets'));
  const size=requester.viewportSize();
  await requester.setViewportSize({width:320,height:740});
  const help=button(requester,'Report a problem with Design laptop');await help.waitFor();
  assert.ok(await requester.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await help.click();
  await requester.setViewportSize(size);
  await thing.waitFor();
  const chosen=await thing.inputValue();
  assert.ok(chosen);
  // The choice stays when a person looks at the kinds again and picks the same one.
  await other();await row(main,'A thing').click();
  assert.equal(await thing.inputValue(),chosen);
  await requester.getByLabel('Say it in a few words').fill('Repair my design laptop');
  await requester.getByRole('textbox',{name:'Tell us more'}).fill('The charging port needs repair.');
  const created=requester.waitForResponse(r=>r.url().endsWith('/general-request') && r.request().method()==='POST');
  await button(requester,'Send request').click();
  const response=await created;assert.equal(response.status(),200);
  const run=(await response.json()).run,title=page=>page.getByRole('heading',{level:1,name:'Repair my design laptop'});
  await title(requester).waitFor();
  if(size.width>767)assert.equal(await menu(requester,'Your requests').getAttribute('aria-current'),'page');
  await requester.reload();await title(requester).waitFor();
  if(size.width>767)assert.equal(await menu(requester,'Your requests').getAttribute('aria-current'),'page');
  const details=requester.getByRole('complementary',{name:'Details'});
  await unfold(details,'What you told us');await details.getByText(/Design laptop/).first().waitFor();
  await manager.goto(visit('manager','Inbox'));
  await manager.getByRole('listitem').filter({hasText:'Nobody has this: Repair my design laptop'}).getByRole('button').click();
  await manager.waitForURL(url=>url.searchParams.get('q')===run);
  const about=manager.getByRole('region',{name:'About this request'});
  await about.getByRole('combobox',{name:'How much does it matter?'}).selectOption({label:'Urgent'});
  await waitForRecord(manager,base+'open-work',d=>d.rows.some(r=>r.run===run&&r.priority===3),'the new priority');
  await about.getByLabel('What must they know?').fill('Inspect the charging port');
  await button(about,'Give it to').click();await manager.getByRole('menuitem',{name:/^Sky/}).click();
  await manager.getByText('Sky has it now.').waitFor();
  await provider.goto(visit('provider','',{q:run}));
  const detail=provider.getByRole('region',{name:'This job'});
  await detail.getByRole('heading',{level:2,name:'Repair my design laptop'}).waitFor();
  await detail.getByRole('complementary',{name:'About this job'}).getByText('Number LT-102').waitFor();
  await detail.getByText('Inspect the charging port',{exact:true}).first().waitFor();
  await detail.getByText('Urgent',{exact:true}).first().waitFor();
  const equipment=detail.getByRole('region',{name:'The thing'}),which=scope=>scope.getByRole('combobox',{name:'Which thing?'});
  await which(equipment).selectOption({label:'Design laptop, LT-102'});
  const due=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  await equipment.getByLabel(/^Back by/).fill(due(3));
  await button(equipment,'Give it to Riley').click();await equipment.getByText('Riley has it now.').waitFor();
  const assets=await requester.context().newPage();
  await assets.goto(visit('initiator','Assets'));
  const mine=assets.getByRole('region',{name:'Your things'}),loan=mine.getByRole('listitem').filter({hasText:'Design laptop, on loan'});
  await loan.waitFor();
  if(process.argv.includes('--borrower-return')){
    await assets.goto(visit('initiator','Overview'));
    // The menu leads to the things of this person. One of them must come back soon.
    await menu(assets,'Your things').click();
    await assets.getByText(/Design laptop: it must come back /).first().waitFor();
    await button(assets,'Keep it one more week').press('Enter');
    await assets.getByText(/You asked to keep it until /).first().waitFor();
    const overview=await manager.context().newPage();
    try{
      await overview.goto(visit('manager','Loans'));
      await overview.getByRole('heading',{level:1,name:'Things'}).waitFor();
      const loans=overview.getByRole('region',{name:'On loan now'});
      await loans.getByRole('combobox',{name:'Status'}).selectOption('pending');
      await loans.getByRole('listitem').filter({hasText:'Design laptop'}).waitFor();
      await button(loans,'Yes, keep it longer').waitFor();
      await overview.setViewportSize({width:320,height:860});
      assert.ok(await overview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Loan review at 320px');
      await overview.setViewportSize({width:1440,height:950});
      if(process.env.NOUNIQ_PUBLIC_EVIDENCE)await loans.screenshot({path:join(process.env.NOUNIQ_PUBLIC_EVIDENCE,'extensions.png')});
      await accessibility(overview,'Equipment extension review');
      await button(loans,'Yes, keep it longer').click();
      await overview.getByText('Design laptop: they can keep it longer',{exact:true}).waitFor();
      await assets.goto(visit('initiator','Assets'));
      await waitForRecord(assets,base+'equipment/mine?returned=false&page=0',rows=>rows[0]?.due===due(10),'the later day');
      await loan.getByText(/Back by /).waitFor();
      console.log('Provider recorded the due date, borrower requested an extension and an independent manager approved it.');
    }finally{await overview.close();}
    await button(mine,'Give it back now').click();await assets.getByRole('heading',{level:1,name:'Return Design laptop',exact:true}).waitFor();
    const returnRun=new URL(assets.url()).searchParams.get('request');
    assert.ok(returnRun);
    await assets.goto(visit('initiator','Assets'));await button(assets,'See the return').waitFor();
    await manager.goto(visit('manager','',{q:returnRun}));
    await manager.getByRole('heading',{level:1,name:/^Return Design laptop/}).waitFor();
    await about.getByLabel('What must they know?').fill('Receive the returned laptop');
    await button(about,'Give it to').click();await manager.getByRole('menuitem',{name:/^Sky/}).click();
    await manager.getByText('Sky has it now.').waitFor();
    const receiving=await provider.context().newPage();
    await receiving.goto(visit('provider','',{q:returnRun}));
    const receipt=receiving.getByRole('region',{name:'This job'});
    await receipt.getByText('Write down that the thing came back. Then you can mark this done.').waitFor();
    assert.ok(await button(receipt,'Mark it done').isDisabled());
    await which(receipt).selectOption({label:'Design laptop, LT-102, Riley has it'});
    await button(receipt,'It came back').click();await receipt.getByText('Write down that the thing came back. Then you can mark this done.').waitFor({state:'hidden'});
    await button(receipt,'Mark it done').click();await receiving.getByText('Done. Good work.',{exact:true}).waitFor();
    await receiving.close();
  }else{
    await which(equipment).selectOption({label:'Design laptop, LT-102, Riley has it'});
    await button(equipment,'It came back').click();await equipment.getByText('It is back on the shelf.').waitFor();
  }
  await assets.reload();await assets.getByRole('heading',{level:1}).first().waitFor();await loan.waitFor({state:'detached'});
  if(process.argv.includes('--receipt-history')){
    await button(assets,'What you gave back').click();
    const back=assets.getByRole('region',{name:'What you gave back'});
    await back.getByText(/^LT-102\. You had it from /).waitFor();
    await back.getByText('How the day changed',{exact:true}).press('Enter');
    await back.getByText(/^At the start: /).waitFor();
    await back.getByText(/^A manager said yes: /).waitFor();
    assert.equal(await button(back,'Give it back now').count(),0);
    const download=assets.waitForEvent('download');
    await button(back,'Download the receipt').click();
    const file=await download;
    let text='';for await(const chunk of await file.createReadStream())text+=chunk.toString();
    assert.ok(text.includes('Reference / LT-102')&&text.includes('Final due date / '+due(10))&&text.includes('Issue request / '+run));
    if(process.env.NOUNIQ_PUBLIC_EVIDENCE){
      await file.saveAs(join(process.env.NOUNIQ_PUBLIC_EVIDENCE,'return-receipt.txt'));
      await back.screenshot({path:join(process.env.NOUNIQ_PUBLIC_EVIDENCE,'return-history.png')});
    }
    await assets.setViewportSize({width:320,height:850});
    assert.ok(await assets.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Return receipt fits on a phone');
    await accessibility(assets,'Borrower return history');
    await button(back,'See the request').click();
    await title(assets).waitFor();
    console.log('Borrower verified the extension history, downloaded the return receipt and reopened the original request.');
  }
  await assets.close();
  await admin.reload();await admin.getByRole('region',{name:'Its story'}).getByText('Riley gave it back').waitFor();
  await button(detail,'Mark it done').click();
  await requester.getByText(/^Request fulfilled/).first().waitFor();
  await requester.goto(visit('initiator','Inbox'));
  const notice=requester.getByRole('listitem').filter({hasText:'Repair my design laptop is done'}).first();
  await notice.getByText('New',{exact:true}).waitFor({state:'attached'});await notice.getByRole('button').first().click();
  await title(requester).waitFor();
  assert.equal(new URL(requester.url()).searchParams.get('request'),run);
  await requester.goto(visit('initiator','Inbox'));await notice.waitFor();
  assert.equal(await notice.getByText('New',{exact:true}).count(),0);
  await requester.goto(visit('initiator','New Request'));await row(main,'Anything else').click();await requester.getByLabel('Say it in a few words').fill('Unlisted furniture');
  await requester.getByRole('textbox',{name:'Tell us more'}).fill('Check availability for a standing desk.');
  await button(requester,'Save for later').click();await requester.getByText('Draft saved. You can leave and come back.',{exact:true}).waitFor();
  await requester.reload();assert.equal(await requester.getByRole('textbox',{name:'Request',exact:true}).inputValue(),'Unlisted furniture');
  await button(requester,'Send request').click();
  await requester.getByRole('heading',{level:1,name:'Unlisted furniture',exact:true}).waitFor();
}

async function verifyRouting(admin,requester,provider,manager,workspace,base) {
  const visit=(role,view='',extra={})=>pageUrl(origin,workspace.tenant,role,view,extra),name='Routed software access';
  await admin.goto(visit('designer','Administration',{q:'Teams'}));
  await admin.getByRole('heading',{level:1,name:'Teams',exact:true}).waitFor();
  const make=admin.getByRole('region',{name:'Make a team'});
  if(!await make.isVisible())await button(admin,'Make a team').or(make).first().waitFor();
  if(!await make.isVisible())await button(admin,'Make a team').click();
  await make.getByLabel('Name').fill('IT Fulfillment');
  await button(make,'Make it').click();
  await admin.getByRole('checkbox',{name:'Sky',exact:true}).check();
  const slots=admin.getByRole('spinbutton',{name:'Jobs at the same time for Sky'});
  await slots.fill('4');
  await admin.getByRole('textbox',{name:'Skills of Sky'}).fill('Licensing, Software');
  const stored=admin.waitForResponse(r=>r.url().endsWith('/organization/capacity')&&r.request().method()==='POST');
  await button(admin,'Save the limits of Sky').click();assert.equal((await stored).status(),200);
  await button(admin,'Save the limits of Sky').waitFor({state:'hidden'});
  await manager.goto(visit('manager','Team'));
  const capacity=(await unfold(manager.getByRole('main'),'How full each team is')).getByRole('row').filter({hasText:'IT Fulfillment'});
  await capacity.waitFor();
  // Open jobs, jobs that nobody took, people, room for jobs, and how full the team is.
  assert.deepEqual(await capacity.getByRole('cell').allTextContents(),['0','0','1','4','0%']);
  if(process.argv.includes('--allocation-history')){
    const changes=await unfold(manager.getByRole('main'),'What changed in your teams');
    await changes.getByRole('combobox',{name:'Show'}).selectOption('90');
    const allocation=changes.getByRole('row').filter({hasText:'Can have 4 jobs'});
    await allocation.getByRole('cell',{name:'Sky',exact:true}).or(allocation.getByText('Sky',{exact:true})).first().waitFor();
    await allocation.getByRole('cell',{name:'Morgan',exact:true}).waitFor();
    await allocation.getByRole('cell',{name:'licensing, software',exact:true}).waitFor();
  }
  await admin.getByRole('combobox',{name:'Manager of Riley'}).selectOption({label:'Robin'});
  await admin.getByText('Saved.',{exact:true}).waitFor();
  await admin.goto(visit('designer','New'));
  await admin.getByRole('radiogroup',{name:'Start with'}).getByText('Get an app, with a short way').click();
  assert.equal(await admin.getByLabel('The name that people see').inputValue(),name);
  await button(admin,'Make it').click();
  const teamId=(await api(admin,base+'organization')).data.teams[0].id;
  await (await openStep(admin,1)).getByRole('combobox',{name:'Who looks after it'}).selectOption(teamId);
  const rule=await openStep(admin,2),pick=(scope,label)=>scope.getByRole('combobox',{name:label,exact:true});
  await pick(rule,'How to compare').first().selectOption('contains');
  await rule.getByRole('textbox',{name:'Answer',exact:true}).first().fill('Standard bund');
  await button(rule,'Add a rule').click();
  const second=rule.getByRole('group',{name:'Rule 1',exact:true});
  await pick(second,'How to compare').selectOption('different');
  await second.getByRole('textbox',{name:'Answer',exact:true}).fill('Restricted application');
  await pick(rule,'How many rules must match').selectOption('all');
  await button(rule,'Add a group of rules').click();
  const subgroup=rule.getByRole('group',{name:'A group of rules',exact:true});
  await pick(subgroup,'How many rules of this group must match').selectOption('any');
  await subgroup.getByRole('group',{name:'Rule 1',exact:true}).getByRole('textbox',{name:'Answer',exact:true}).fill('Standard bundle');
  await button(subgroup,'Add a rule to this group').click();
  await subgroup.getByRole('group',{name:'Rule 2',exact:true}).getByRole('textbox',{name:'Answer',exact:true}).fill('Pre-approved bundle');
  const job=await openStep(admin,4);
  await job.getByRole('combobox',{name:'Who does it'}).selectOption('team/'+teamId);
  await job.getByLabel(/^Skills for this job/).fill('licensing,software');
  await saved(admin);
  await button(admin,'Try each step yourself').click();
  const routingTest=admin.getByRole('region',{name:'Try each step yourself'});
  await routingTest.getByRole('textbox').fill('Standard bundle');
  await button(routingTest,'Start the test').click();
  await routingTest.getByText(/has the job\.$/).waitFor();
  await routingTest.getByText('Only people with these skills can take it: licensing, software.').waitFor();
  await button(routingTest,'Stop the test').click();
  await publish(admin);
  const {version,number}=(await api(admin,base+'versions?definition='+encodeURIComponent(name))).data[0];
  const routedStart=async value=>{const result=await api(requester,base+'start',{definition:name,version,key:randomUUID(),answers:{q1:value}});assert.equal(result.status,200);return result.data.run;};
  const standardRun=await routedStart('Standard bundle');
  await provider.goto(visit('provider'));
  await menu(provider,'Team queue').click();
  await provider.locator('#team-queue').waitFor();
  await provider.getByRole('button',{name:/^What is new/}).first().click();
  await provider.getByRole('listitem').filter({hasText:'Your team can take this: '+name}).getByRole('button').click();
  await provider.waitForURL(url=>url.searchParams.get('view')==='Team queue'&&url.searchParams.get('q')===standardRun);
  await provider.waitForFunction(()=>document.activeElement?.id==='team-queue');
  const take=button(provider,'Take '+name+', number '+standardRun.slice(0,8));
  await take.click();
  const detail=provider.getByRole('region',{name:'This job'});
  await detail.getByRole('heading',{level:2,name,exact:true}).waitFor();
  await button(provider,'Find and sort').click();
  await provider.getByRole('combobox',{name:'Kind of job'}).selectOption(name);
  assert.equal(await menu(provider,'My work').getAttribute('aria-current'),'page');
  await button(detail,'Give it back to IT Fulfillment').first().click();
  await detail.getByText('It is back in the team queue.',{exact:true}).waitFor();
  assert.equal(new URL(provider.url()).searchParams.has('q'),false);
  await button(detail,'See the team queue').click();
  await take.waitFor();
  await routedStart('Restricted application');
  await manager.goto(visit('manager','Stuck'));
  await button(manager.getByRole('article',{name:name+' for Riley'}),'No').click();
  await manager.getByLabel('Why not? Riley reads this.').fill('Use the standard bundle.');
  await button(manager,'Say no').click();await manager.getByText('You said no. Riley knows it now.').waitFor();
  await manager.goto(visit('manager'));await button(manager,'More filters').click();
  await manager.getByRole('combobox',{name:'Show',exact:true}).selectOption({label:'Finished'});
  const ended=manager.getByRole('region',{name:'Finished requests'});
  await ended.getByRole('row').filter({hasText:name}).getByText('A no',{exact:true}).waitFor();
  await button(ended,name).click();await manager.getByText(/Application access declined by manager/).first().waitFor();
  await manager.goto(visit('manager','Reports'));await manager.getByRole('main').getByRole('combobox',{name:'Show'}).first().selectOption('90');
  const teams=await unfold(manager.getByRole('main'),'What each team did');
  const choices=teams.getByRole('region',{name:'Which way requests went'}).getByRole('row').filter({hasText:name+', version '+number});
  await choices.waitFor();
  assert.deepEqual(await choices.getByRole('cell').allTextContents(),['route','1','1']);
  await teams.getByRole('region',{name:'Teams',exact:true}).getByRole('row').filter({hasText:'IT Fulfillment'}).waitFor();
  await teams.locator('summary').first().click();await teams.getByRole('region',{name:'Teams',exact:true}).waitFor({state:'hidden'});
}
try {
  const admin = await account('Morgan');
  await createWorkspace(admin,'Local evaluation '+key);
  await admin.getByRole('heading',{level:1}).waitFor();
  const surface=()=>admin.locator('html').evaluate(el=>getComputedStyle(el).backgroundColor);
  const light='rgb(248, 246, 238)',dark='rgb(24, 32, 40)';
  const look=async name=>{
    await yourAccount(admin).click();await admin.getByRole('menuitem',{name:'You and your settings'}).click();
    await button(admin.getByRole('group',{name:'How it looks'}),name).click();
  };
  assert.equal(await surface(),light,'A browser reporting dark mode opens the light workspace by default');
  await look('Dark');
  assert.equal(await surface(),dark);
  await admin.reload();
  await admin.getByRole('heading',{level:1,name:'Morgan'}).waitFor();
  assert.equal(await surface(),dark,'Explicit dark appearance survives a reload');
  await look('Light');
  assert.equal(await surface(),light);
  // One menu has the pages of every role, and it stays the same on all of them.
  {
    const first='My work';await menu(admin,first).waitFor();
    const names=async()=>(await admin.getByRole('navigation').getByRole('button').allTextContents()).map(n=>n.replace(/\d+$/,'')).filter(Boolean);
    const destinations=await names();
    assert.ok(destinations.includes(first));
    for(const destination of destinations.filter(d=>d!=='Ask for something')){
      await menu(admin,destination).click();
      await admin.getByRole('heading',{level:1}).first().waitFor();
      assert.equal(await menu(admin,destination).getAttribute('aria-current'),'page',destination);
      assert.deepEqual(await names(),destinations);
    }
  }
  await menu(admin,'Settings').click();await admin.getByRole('heading',{level:1,name:'Settings'}).waitFor();
  await find(admin,'reports',/^Reports/);
  await admin.getByRole('heading',{level:1,name:'Reports'}).waitFor();
  await admin.goBack();await admin.getByRole('heading',{level:1,name:'Settings'}).waitFor();
  await admin.goForward();await admin.getByRole('heading',{level:1,name:'Reports'}).waitFor();
  await admin.getByRole('main').getByRole('combobox',{name:'Show'}).first().selectOption('7');
  await admin.getByText('No request was finished in these 7 days.').waitFor();
  await menu(admin,'Settings').click();await admin.getByRole('heading',{level:1,name:'Settings'}).waitFor();
  await accessibility(admin,'Settings');
  const workspace = (await api(admin, '/api/workspaces')).data[0],
    base = '/api/tenants/' + workspace.tenant + '/';
  const users = {};
  for (const [name, role, can] of [
    ['Riley', 'initiator', 'Requester'],
    ['Sky', 'provider', 'Support staff'],
    ['Robin', 'manager', 'Manager'],
  ]) {
    await admin.goto(pageUrl(origin,workspace.tenant,'designer','People',{panel:'code'}));
    await admin.getByRole('dialog',{name:'Get a code'}).getByRole('combobox',{name:'Role'}).selectOption({label:can});
    await button(admin,'Get a code').click();
    const field = admin.getByRole('textbox',{name:'The code'});
    await field.waitFor();
    const code = await field.inputValue();
    const page = await account(name);
    await button(page,'I have an invite').click();
    await page.getByLabel('Your code').fill(code);
    await button(page,'Go in').click();
    await yourAccount(page).waitFor();
    users[role] = page;
    assert.equal((await api(page, base + 'studio')).status, 403);
    assert.equal((await api(admin, '/api/workspaces/join', { code })).status, 404);
  }
  if(process.argv.includes('--display-only')){
    await verifyDisplay(admin,base);
    assert.deepEqual(faults,[]);
  }else if(process.argv.includes('--message-retry-only')){
    const {initiator:requester,provider,manager}=users;
    const providers=(await api(manager,base+'providers')).data;
    const subject='Mobile monitor request';
    const {run}=(await api(requester,base+'general-request',{key:randomUUID(),category:'asset',subject,details:'Check loose connection',context:'',files:[]})).data;
    assert.ok(run);await waitForRecord(manager,base+'inbox/manager',rows=>rows.some(m=>m.run===run),'manager triage');
    const route=async(name,revision)=>assert.equal((await api(manager,base+'reassign',{run,revision,provider:providers.find(p=>p.name===name).actor,node:'fulfill',reason:'Cover this shift.'})).status,200);
    await route('Sky',1);
    const fit=async(p,label)=>{
     await p.evaluate(()=>document.fonts.ready);
     const width=await p.evaluate(()=>document.documentElement.scrollWidth);
     assert.ok(width<=320,label+' scrolls to '+width);
    };
    for (const p of [requester,provider])await p.setViewportSize({width:320,height:760});
    await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests',{request:run}));
    const input=requester.getByRole('textbox',{name:/^Write to /}),send=button(requester,'Send message'),story=requester.getByRole('list',{name:'What happened'}).first();
    const draft='Connector serial number '+('A'.repeat(450));
    await input.fill(draft);await route('Morgan',2);
    await button(requester,'Send it to them').waitFor();
    assert.equal(await input.inputValue(),draft);
    assert.ok(await send.isDisabled());
    await fit(requester,'stale draft');
    await button(requester,'Send it to them').click();
    await requester.getByText('Somebody else has this now. Check before you send.').waitFor({state:'hidden'});
    await route('Sky',3);
    await button(requester,'Send it to them').click();
    const path=base+'updates/initiator/'+run;
    // Lose the successful response after the server commits the first post.
    await requester.route('**'+path,async route=>{
     const sent=await route.fetch();assert.equal(sent.status(),200);
     await route.abort('failed');
    },{times:1});
    await send.click();
    await requester.getByRole('alert').first().waitFor();
    assert.equal(await input.inputValue(),draft);
    await send.click();
    await requester.getByText('Sent.',{exact:true}).waitFor({state:'attached'});
    assert.equal((await api(requester,path)).data.rows.length,1);
    await story.getByText(draft).waitFor();await fit(requester,'requester long message');
    await provider.goto(pageUrl(origin,workspace.tenant,'provider','',{q:run}));
    await provider.getByRole('list',{name:'What happened'}).getByText(draft).waitFor();await fit(provider,'provider long message');
    await provider.goto(pageUrl(origin,workspace.tenant,'provider','Inbox'));
    await provider.getByRole('listitem').filter({hasText:'Riley wrote to you'}).filter({hasText:subject}).waitFor();
    await fit(provider,'mobile inbox');await accessibility(provider,'Mobile unread notices');
    await provider.getByRole('listitem').filter({hasText:'Riley wrote to you'}).getByRole('button').click();
    await button(provider,'Mark it done').waitFor();await accessibility(provider,'Mobile conversation');
    await button(provider,'Mark it done').click();
    await requester.getByText(/^Request fulfilled/).first().waitFor();
    assert.deepEqual(faults,[]);
    console.log('Passed stale draft and reapproval twice, lost response and safe retry, long text and unread notices at 320px, light and dark accessibility, completion.');
  }else if(process.argv.includes('--messages-only')){
    const {initiator:requester,provider,manager}=users;
    const subject='Office monitor repair';
    await requester.goto(pageUrl(origin,workspace.tenant,'initiator','New Request'));
    await row(requester.getByRole('main'),'A thing').click();
    await requester.getByLabel('Say it in a few words').fill(subject);
    await requester.getByRole('textbox',{name:'Tell us more'}).fill('Inspect office monitor.');
    const created=requester.waitForResponse(r=>r.url().endsWith('/general-request') && r.request().method()==='POST');
    await button(requester,'Send request').click();
    const run=(await (await created).json()).run;
    assert.ok(run);
    await waitForRecord(manager,base+'inbox/manager',rows=>rows.some(m=>m.run===run),'manager assignment');
    await find(manager,run,subject);
    const about=manager.getByRole('region',{name:'About this request'});
    await manager.getByRole('heading',{name:/^Office monitor repair/}).first().waitFor();
    await about.getByLabel('What must they know?').fill('Check monitor');
    await button(about,'Give it to').click();await manager.getByRole('menuitem',{name:/^Sky/}).click();
    await manager.getByText('Sky has it now.').waitFor();
    const said=p=>p.getByRole('list',{name:'What happened'}).first();
    const send=async(p,to,text)=>{
      const input=p.getByRole('textbox',{name:'Write to '+to,exact:true});
      await input.fill(text);await button(p,p===requester?'Send message':'Send').press('Enter');
      await said(p).getByText(text,{exact:true}).waitFor();
      // The reply box of the team is an editor, not a text field. Both are empty after the message goes.
      assert.equal((await input.evaluate(e=>'value' in e?e.value:e.textContent)).trim(),'');
    };
    await send(requester,'Sky','Available after lunch.');
    await button(manager,'All open work').click();
    assert.equal(new URL(manager.url()).searchParams.has('q'),false);
    await provider.goto(pageUrl(origin,workspace.tenant,'provider','Inbox'));
    await provider.getByRole('listitem').filter({hasText:'Riley wrote to you'}).getByRole('button').click();
    const job=provider.getByRole('region',{name:'This job'});
    await said(provider).getByText('Available after lunch.',{exact:true}).waitFor();
    await provider.getByRole('region',{name:'Your jobs'}).getByRole('button').filter({hasText:subject}).click();
    await provider.reload();
    const handoff=said(provider).getByRole('listitem').filter({hasText:'gave this to Sky'});
    await handoff.getByText('Check monitor').waitFor();await handoff.getByText('Team only').waitFor();
    await job.getByRole('tab',{name:'Team note'}).click();
    await job.getByLabel('Write a note for your team').fill('Internal stock check');
    await button(job,'Save the note').click();
    await provider.getByText('Saved for the team.',{exact:true}).waitFor({state:'attached'});
    await said(provider).getByText('Internal stock check').waitFor();
    await job.getByRole('tab',{name:/^Reply/}).click();
    await send(provider,'Riley','Replacement cable ordered.');
    await accessibility(provider,'Provider messages and internal handoff');
    assert.equal((await api(admin,base+'updates/provider/'+run)).status,404);
    await requester.reload();
    await said(requester).getByText('Replacement cable ordered.',{exact:true}).waitFor();
    assert.equal(await requester.getByText('Internal stock check').count(),0);
    assert.equal(await requester.getByText('Check monitor',{exact:true}).count(),0);
    await requester.goto(pageUrl(origin,workspace.tenant,'initiator','Inbox'));
    await requester.getByRole('listitem').filter({hasText:'Sky wrote to you'}).getByText('New',{exact:true}).waitFor({state:'attached'});
    await button(requester,'I have seen these').click();
    await button(requester,'I have seen these').waitFor({state:'hidden'});
    assert.ok((await api(requester,base+'inbox/initiator')).data.every(m=>m.read));
    await requester.goto(pageUrl(origin,workspace.tenant,'initiator','My requests',{request:run}));
    await requester.getByRole('textbox',{name:'Write to Sky'}).waitFor();
    await accessibility(requester,'Shared conversation');
    await button(provider,'Mark it done').click();
    await provider.getByText('Done. Good work.',{exact:true}).waitFor();
    assert.equal(new URL(provider.url()).searchParams.has('q'),false);
    await requester.getByText(/^Request fulfilled/).first().waitFor();
    await requester.reload();
    await said(requester).getByText('Replacement cable ordered.',{exact:true}).waitFor();
    assert.equal(await requester.getByRole('textbox',{name:/^Write to /}).count(),0);
    await find(admin,'Sky',/^Sky/);
    await admin.getByRole('heading',{name:'Sky',exact:true}).first().waitFor();
    await find(admin,run,'General request');
    await admin.waitForURL(url=>url.searchParams.get('q')===run);
    await admin.getByRole('heading',{name:'Each step',exact:true}).waitFor();
    await admin.reload();await admin.getByRole('heading',{name:'Each step',exact:true}).waitFor();
    assert.equal(await admin.getByText(subject).count(),0);
    // A list keeps its filter in the address, and an old link still opens the same request.
    await button(admin,'All requests').click();
    await admin.getByRole('combobox',{name:'Status'}).selectOption('week');
    await row(admin.getByRole('region',{name:'Requests'}),'See each step of ').first().click();
    assert.equal(new URL(admin.url()).searchParams.get('q'),run);
    await admin.goto(pageUrl(origin,workspace.tenant,'designer','History',{trace:run}));await admin.getByRole('heading',{name:'Each step',exact:true}).waitFor();
    console.log('Passed shared messages, internal handoff privacy, notification controls, task links, member and execution search.');
  }else if(process.argv.includes('--team-transfer-only')){
    const manager=users.manager,first=users.provider,requester=users.initiator;
    const providers=(await api(manager,base+'providers')).data;
    let desk='';
    const makeTeam=async(name,provider)=>{
      const {id:team}=(await api(admin,base+'organization/team',{name})).data;
      const actor=providers.find(p=>p.name===provider).actor;
      assert.equal((await api(admin,base+'organization/member',{team,actor,enabled:true})).status,200);
      return team;
    };
    desk=await makeTeam('Service desk','Sky');await makeTeam('Facilities','Morgan');
    const subject='Workstation power outlet';
    const {run}=(await api(requester,base+'general-request',{key:randomUUID(),category:'asset',subject,details:'No power at desk',context:'',files:[]})).data;
    assert.ok(run);
    await waitForRecord(manager,base+'inbox/manager',rows=>rows.some(m=>m.run===run),'manager assignment');
    await manager.goto(pageUrl(origin,workspace.tenant,'manager','',{q:run}));
    const about=manager.getByRole('region',{name:'About this request'});
    const transfer=async(action,team,note)=>{
      await about.getByLabel('What must they know?').fill(note);
      await button(about,action).click();
      const response=manager.waitForResponse(r=>r.url().endsWith('/route-team')&&r.request().method()==='POST');
      await manager.getByRole('menuitem',{name:team,exact:true}).click();
      assert.equal((await response).status(),200);
      await manager.getByText(team+' has it now. The first free person takes it.').waitFor();
    };
    const claim=async page=>{
      await page.goto(pageUrl(origin,workspace.tenant,'provider','Team queue'));
      await page.getByRole('button',{name:new RegExp('^Take .*, number '+run.slice(0,8)+'$')}).click();
      const detail=page.getByRole('region',{name:'This job'});
      await detail.getByRole('heading',{name:subject,exact:true}).waitFor();
      return detail;
    };
    await transfer('Give it to','Service desk','Check dock power');
    // Nobody reads what somebody wrote before they take the job.
    assert.equal((await api(first,base+'search',{term:subject,role:'provider'})).data.length,0);
    await find(first,'Service desk','General request');
    await first.waitForURL(url=>url.searchParams.get('q')===run);
    const take=first.getByRole('button',{name:/^Take /});await take.waitFor();
    assert.equal(await first.getByText(subject).count(),0);
    await button(first,'See all jobs of your team').click();
    assert.equal(new URL(first.url()).searchParams.has('q'),false);await take.waitFor();
    for(let i=0;i<6;i++)assert.equal((await api(requester,base+'general-request',{key:randomUUID(),category:'asset',subject:'Extra '+i,details:'Extra work',context:'',files:[]})).status,200);
    await waitForRecord(manager,base+'open-work',d=>d.rows.filter(r=>r.title.startsWith('Extra ')&&r.kind==='humanTask').length===6,'six more requests');
    for(const r of (await api(manager,base+'open-work')).data.rows.filter(r=>r.title.startsWith('Extra ')))assert.equal((await api(manager,base+'route-team',{run:r.run,node:r.node,revision:r.assignment_revision,team:desk,reason:'More work.',id:randomUUID()})).status,200);
    const look=first.getByRole('searchbox',{name:'Search jobs'});await look.waitFor({timeout:30000});
    await first.getByRole('combobox',{name:'Priority'}).selectOption('urgent');
    await first.getByText('Nothing matches.',{exact:true}).waitFor();
    await button(first,'Clear filters').click();await waitForCount(take,7);
    await look.fill(run);await waitForCount(take,1);
    const original=await claim(first);
    await original.getByRole('list',{name:'What happened'}).getByText('Check dock power',{exact:true}).waitFor();
    await manager.reload();await button(about,'Sky').or(about.getByText(/^Sky/)).first().waitFor();
    await transfer('Move it to','Facilities','Private inspection instructions');
    assert.ok(!(await api(first,base+'team-queue')).data.some(t=>t.run===run));
    assert.ok([403,404,409].includes((await api(first,base+'tasks/'+run+'/fulfill/complete',{})).status));
    assert.ok([403,404,409].includes((await api(first,base+'handoff/provider/'+run)).status));
    const final=await claim(admin);
    await final.getByRole('list',{name:'What happened'}).getByText('Private inspection instructions',{exact:true}).waitFor();
    await button(final,'Mark it done').click();
    await admin.getByText('Done. Good work.',{exact:true}).waitFor();
    await waitForRecord(requester,base+'requests',data=>data.runs.some(r=>r.run===run&&r.state==='completed'),'requester completion after transfer');
    assert.ok(!JSON.stringify((await api(requester,base+'requests')).data).includes('Private inspection instructions'));
    assert.deepEqual(faults,[]);console.log('Passed team triage, claim, transfer from the wrong team, former owner denial, private handoff and closure.');
  }else if(process.argv.includes('--views-only')){
    // Two open questions give the requester the choice "Only the ones that need me".
    const need=users.initiator.getByRole('button',{name:'Only the ones that need me'}),actor=(await api(users.provider,'/api/auth/get-session')).data.user.id;
    for(let i=0;i<2;i++){
      const {run}=(await api(users.initiator,base+'general-request',{key:randomUUID(),category:'general',subject:'Question '+i,details:'Ask me.',context:'',files:[]})).data;
      await waitForRecord(users.manager,base+'inbox/manager',rows=>rows.some(m=>m.run===run),'manager triage');
      assert.equal((await api(users.manager,base+'reassign',{run,revision:1,provider:actor,node:'fulfill',reason:'Take it.'})).status,200);
      assert.equal((await api(users.provider,base+'ask',{run,node:'fulfill',id:randomUUID(),question:'Which one?',confirmation:false,revision:2})).status,200);
    }
    const choice=(page,name,value,normal)=>({set:on=>page.getByRole('combobox',{name,exact:true}).selectOption(on?value:normal),is:on=>page.getByRole('combobox',{name,exact:true}).and(page.locator(':visible')).evaluateAll((all,v)=>all.some(el=>el.value===v),on?value:normal)});
    const pressed=locator=>({is:async on=>on?await locator.getAttribute('aria-pressed')==='true':await locator.getAttribute('aria-pressed')!=='true',set:async on=>{if((await locator.getAttribute('aria-pressed')==='true')!==on)await locator.click();}});
    for(const [role,page,view,open,field] of [
      ['initiator',users.initiator,'My requests',null,pressed(need)],
      ['provider',users.provider,'','Find and sort',choice(users.provider,'Show','High or urgent','All work')],
      ['manager',users.manager,'','More filters',choice(users.manager,'Show','reply','')],
      ['designer',admin,'Requests',null,choice(admin,'Status','week','')]
    ]){
      const name='Saved '+role+' filters',url=pageUrl(origin,workspace.tenant,role,view);
      const visit=async()=>{await page.goto(url);await page.getByRole('main').waitFor();const more=open&&page.getByRole('button',{name:new RegExp('^'+open)});if(more){await more.waitFor();if(await more.getAttribute('aria-expanded')==='false')await more.click();}return unfold(page.getByRole('main'),'Your saved filters');};
      const is=async(on,what)=>{for(let i=0;i<60;i++){if(await field.is(on))return;await page.waitForTimeout(150);}assert.fail(name+': '+what);};
      let panel=await visit();
      if(role==='initiator')await need.waitFor();
      await field.set(true);await panel.getByLabel('Name').fill(name);
      await button(panel,'Save this filter').click();await panel.getByText('Saved.',{exact:true}).waitFor();
      if(role==='provider'){
        assert.equal((await api(users.initiator,base+'views/provider')).status,403);
        assert.deepEqual((await api(admin,base+'views/provider')).data,[]);
        await accessibility(page,'Private task filters');
      }
      panel=await visit();await is(false,'a new visit starts without a filter');
      await button(panel,name).press('Enter');await panel.getByText('“'+name+'” is on.').waitFor();await is(true,'the saved filter is on');
      await field.set(false);await button(panel,'Change '+name).click();await button(panel,'Yes, change it').click();
      await panel.getByText('Saved.',{exact:true}).waitFor();await field.set(true);await is(true,'the filter is on again');
      await button(panel,name).click();await is(false,'the changed filter is on');
      await button(panel,'Delete '+name).click();await button(panel,'Yes, delete it').click();
      await panel.getByText('It is gone.',{exact:true}).waitFor();
      assert.equal(await button(panel,name).count(),0);
    }
    assert.deepEqual(faults,[]);console.log('Passed private views for all four roles, keyboard apply, replacement, removal, role checks and same-role isolation.');
  }else if(process.argv.includes('--navigation-only')){
    await verifyNavigation(admin,users);assert.deepEqual(faults,[]);
    console.log('Passed every menu page of each job across four accounts, reloads, header utilities, keyboard search and new request.');
    if(process.argv.includes('--role-actions'))console.log('Passed personal and team queues from both entry points, four provider keyboard filters and separate report views.');
    if(process.argv.includes('--all-route-scans'))console.log('Passed light and dark accessibility scans and 320-pixel layout checks with forced colors and reduced motion at every permitted sidebar destination for all four signed-in roles.');
  }else if(process.argv.includes('--nouns-only')){
    await verifyWorkspaceRecords(admin,users.initiator,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed workspace schema publication, record editing, property search and saved requester intake.');
  }else if(process.argv.includes('--access-only')){
    await verifyAccess(admin,users.provider,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed suspension, live access denial, restoration and reentry.');
  }else if(process.argv.includes('--manager-page-only')){
    await verifyManagerPages(admin,users.initiator,users.provider,users.manager,workspace,base);
    await verifyCoverage(admin,users.initiator,users.provider,users.manager,workspace,base);
    const checkExpiry=await startApprovalTimeout(admin,users.initiator,users.manager,workspace,base);
    await verifyDuplicates(admin,users.initiator,users.manager,workspace,base);
    await verifyAccessUnavailable(admin,users.initiator,users.provider,users.manager,workspace,base);
    await checkExpiry();
    assert.deepEqual(faults,[]);console.log('Passed requester history search, pagination and link reload, manager full-queue search, assignment, provider receipt, private duplicate review and unlinking.');
  }else if(process.argv.includes('--timer-only')){
    await verifyTimer(admin,users.initiator,users.manager,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed manager timer rescheduling, requester progress and reason privacy.');
  }else if(process.argv.includes('--confirmation-only')){
    await verifyConfirmation(admin,users.initiator,users.provider,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed requester resolution, rework, positive confirmation and provider closure.');
  }else if(process.argv.includes('--withdrawal-only')){
    await verifyWithdrawal(users.initiator,users.manager,workspace);
    await verifyWithdrawalFollowup(admin,users.initiator,users.provider,users.manager,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed requester withdrawal, manager review, assigned follow-up, provider disposition and private manager evidence.');
  }else if(process.argv.includes('--onboarding-only')){
    await verifyOnboarding(admin,users.initiator,users.provider,users.manager,workspace,base);
    assert.deepEqual(faults,[]);
    if(!process.argv.includes('--onboarding-exceptions'))console.log('Passed onboarding installation, mapped intake, parallel departments, manager readiness and requester outcome.');
  }else if(process.argv.includes('--coordination-only')){
    await verifyRelatedWork(admin,users.initiator,users.manager,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed related-work navigation, status, manager blockers and completion.');
  }else if(process.argv.includes('--directory-workflow-only')){
    await verifyDirectoryWorkflow(admin,users.initiator,users.provider,users.manager,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed: identity mapping, workflow authoring, signal, manual Entra fallback, requester update and audit download.');
  }else if(process.argv.includes('--request-entry-only')) {
    if(process.argv.includes('--mobile-entry'))await users.initiator.setViewportSize({width:375,height:760});
    await verifyRequestEntry(admin,users.initiator,users.provider,users.manager,workspace,base);
    assert.deepEqual(faults,[]);console.log('Passed equipment directory, request destinations, manager assignment, provider completion and notification navigation.');
  } else if(process.argv.includes('--routing-only')) {
    await verifyRouting(admin,users.initiator,users.provider,users.manager,workspace,base);
    assert.deepEqual(faults,[]);
    console.log('Passed: four-account software routing, team configuration, simulation, claim, release and manager decision.');
  } else {
  const requester = users.initiator,
    provider = users.provider,
    manager = users.manager;
  const visit=(role,view='',extra={})=>pageUrl(origin,workspace.tenant,role,view,extra),name='Software access';
  const drafts=async page=>(await api(page,base+'studio')).data.drafts;
  const draftOf=async(page,definition)=>(await drafts(page)).find(d=>d.definition===definition);
  const end=page=>page.getByRole('textbox',{name:'What the person reads at the end'}),line=page=>page.getByRole('textbox',{name:'A short line about it'});
  const focusIn=(page,id)=>page.waitForFunction(id=>!!document.activeElement?.closest('#step-'+CSS.escape(id)),id);
  // A new step opens by itself and takes the keyboard.
  const landed=(n,of)=>admin.waitForFunction(name=>document.activeElement?.closest('[role=group]')?.getAttribute('aria-label')===name,'Step '+n+' of '+of);
  const fits=(page,what)=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1).then(ok=>assert.ok(ok,what));
  await admin.goto(visit('designer','New'));
  assert.ok(await button(admin,'Make it').isDisabled());
  await admin.getByLabel('The name that people see').fill(name);
  await button(admin,'Make it').click();
  await (await openStep(admin,2)).getByRole('combobox',{name:'Who does it'}).selectOption('');
  await openStep(admin,3);await end(admin).fill('');
  // A workflow that is not complete cannot go live, and the page leads to each thing that is missing.
  const publishIt=button(admin,'Publish'),tryEach=button(admin,'Try each step yourself');
  await button(admin,'Two things to finish').waitFor();
  assert.ok(await publishIt.isDisabled()&&await tryEach.isDisabled());
  await button(admin,'Two things to finish').press('Enter');
  await landed(2,3);
  const job=step(admin,2);
  await job.getByText('Pick the person who does this.').waitFor();
  await step(admin,3).getByText('Something is empty here. Open this step and fill it in.').waitFor();
  await accessibility(admin,'Builder validation');
  await job.getByRole('combobox',{name:'Who does it'}).selectOption({label:'Sky'});
  await job.getByRole('textbox',{name:'What to do'}).fill('Confirm software access.');
  await button(admin,'One thing to finish').press('Enter');
  await landed(3,3);
  await end(admin).fill('Equipment received');
  await admin.getByText('Ready to publish').waitFor();
  assert.ok(await publishIt.isEnabled());
  await openStep(admin,2);
  await job.getByRole('combobox',{name:'Time to do it'}).selectOption('1 hour');
  await button(job,'Change the exact time and the working hours').click();
  await job.getByRole('spinbutton',{name:'Time limit'}).fill('1');
  await job.getByRole('combobox',{name:/^Time limit, /}).selectOption('1');
  // The keyboard adds a step and goes to it.
  const firstGap=button(admin,'Add a step after step 1'),choices=admin.getByRole('menu');
  await firstGap.press('Enter');await choices.waitFor();
  await admin.keyboard.press('Escape');await choices.waitFor({state:'detached'});
  assert.ok(await firstGap.evaluate(el=>el===document.activeElement));
  await firstGap.press('Enter');await choices.waitFor();
  const wanted=choices.getByRole('menuitem',{name:'Somebody says yes or no'});
  for(let i=0;i<12&&!await wanted.evaluate(el=>el===document.activeElement);i++)await admin.keyboard.press('ArrowDown');
  assert.ok(await wanted.evaluate(el=>el===document.activeElement));
  await admin.keyboard.press('Enter');
  await landed(2,4);
  const yes=step(admin,2);
  await yes.getByRole('combobox',{name:'Who says yes or no'}).selectOption({label:'Robin'});
  await yes.getByRole('textbox',{name:'What they decide'}).fill('Review the access request.');
  await yes.getByRole('textbox',{name:'What the person reads after a no'}).fill('Request declined');
  const boxes=admin.getByRole('group',{name:/^Step \d+ of \d+$/});
  const kinds=async()=>(await boxes.allTextContents()).map(t=>/^When somebody asks/.test(t)?'start':/^Ask .*to say yes or no/.test(t)?'approval':/to do this:/.test(t)?'task':/^Write down that/.test(t)?'value':/^Then it is done/.test(t)?'end':t);
  assert.deepEqual(await kinds(),['start','approval','task','end']);
  await button(admin,'Close step 2').click();
  await yes.locator('[draggable=true]').dragTo(step(admin,3));
  assert.deepEqual(await kinds(),['start','task','approval','end']);
  await button(await openStep(admin,3),'Move it up').press('Enter');
  assert.deepEqual(await kinds(),['start','approval','task','end']);
  await landed(2,4);
  await button(admin,'Add a step after step 3').click();await choices.getByRole('menuitem',{name:'Write something down'}).click();await landed(4,5);
  await step(admin,4).getByRole('textbox',{name:'What we write down'}).fill('service');
  await step(admin,4).getByRole('textbox',{name:'The value'}).fill('software');
  assert.deepEqual(await kinds(),['start','approval','task','value','end']);
  await openStep(admin,5);await end(admin).fill('Software access confirmed');
  await openStep(admin,1);await line(admin).fill('Request a license for work.');
  await admin.getByRole('textbox',{name:'Other words people use'}).fill('design app\napplication license');
  const question=n=>admin.getByRole('textbox',{name:'Question '+n,exact:true}),needed=n=>admin.getByRole('checkbox',{name:'Question '+n+' needs an answer'});
  for(const [n,text] of [[1,'What do you need access for?'],[2,'Any setup preferences?'],[3,'Request contact']]){
    await button(admin,'Add a question').click();await question(n).fill(text);
    if(n>1)await needed(n).uncheck();
  }
  await admin.getByRole('combobox',{name:'What fills in question 3'}).selectOption('requester');
  await admin.getByText('Ready to publish').waitFor();await saved(admin);
  // The test never writes anything.
  const testWrites=[];
  const observeTest=request=>{if(request.url().includes(base) && request.method()!=='GET')testWrites.push(request.url());};
  admin.on('request',observeTest);
  await tryEach.click();
  const simulation=admin.getByRole('region',{name:'Try each step yourself'}),happened=simulation.getByRole('list',{name:'What happened'});
  const sample=simulation.getByRole('textbox',{name:'What do you need access for?'}),start=button(simulation,'Start the test');
  await sample.fill('   ');await start.click();
  await simulation.getByRole('alert').waitFor();
  await sample.fill('Design review');await start.click();
  await simulation.getByText('Robin must say yes or no.',{exact:true}).waitFor();
  await button(simulation,'Say no').click();
  await simulation.getByText('It stops here.',{exact:true}).waitFor();await simulation.getByText('Request declined',{exact:true}).first().waitFor();
  await button(simulation,'Start again').click();await start.click();
  await button(simulation,'Say yes').click();
  await simulation.getByText('Sky has the job.',{exact:true}).waitFor();
  await button(simulation,'Nobody does it in time').click();
  await happened.getByText('It is late. The managers hear about it').waitFor();
  await button(simulation,'The job is done').click();
  await simulation.getByText('Done.',{exact:true}).waitFor();await simulation.getByText('Software access confirmed',{exact:true}).first().waitFor();
  await happened.getByRole('listitem').filter({hasText:'We write it down'}).getByText(/software/).waitFor();
  await accessibility(admin,'Workflow test run');
  await button(simulation,'Stop the test').click();
  await admin.waitForFunction(()=>document.activeElement?.id==='try-each');
  admin.off('request',observeTest);
  assert.deepEqual(testWrites,[]);
  const way=admin.getByRole('list',{name:'The way it goes'});
  await way.getByText('Request declined',{exact:true}).waitFor();await way.getByText('Software access confirmed',{exact:true}).waitFor();
  await accessibility(admin,'Workflow editor');
  // On a phone the steps and the test are two pages of the same screen.
  const desktop=admin.viewportSize(),pane=admin.getByRole('group',{name:'What you see'});
  for(const width of [375,320]){
    await admin.setViewportSize({width,height:760});
    await button(pane,'Try it').click();await way.waitFor();assert.ok(!await step(admin,1).isVisible());
    await fits(admin,'The way on a phone, '+width);
    await button(pane,'Steps').click();await step(admin,1).waitFor();await fits(admin,'The steps on a phone, '+width);
  }
  await firstGap.click();await choices.waitFor();await accessibility(admin,'Mobile builder with the menu for a new step');
  await admin.keyboard.press('Escape');await choices.waitFor({state:'detached'});
  await admin.setViewportSize(desktop);
  await openStep(admin,2);await capture(admin,'workflow-builder');
  // To look at a step is not a change.
  await admin.getByText(/Saved just now\./).first().waitFor();
  const first=await draftOf(admin,name);
  await button(admin,'Versions').click();
  await admin.getByRole('heading',{level:1,name:'“'+name+'” is not live yet.'}).waitFor();
  const live=admin.getByRole('region',{name:'When you make it live'});
  await live.getByText('New requests use version 1',{exact:true}).waitFor();
  await live.getByText(/will see it for the first time\./).waitFor();
  assert.equal((await api(requester,base+'publication-impact?definition=Software%20access&revision='+first.revision)).status,403);
  await button(admin,'Make version 1 live').click();
  await admin.getByRole('heading',{level:1,name:'Version 1 of “'+name+'” is live.'}).waitFor();
  const authored=(await api(admin,base+'versions?definition=Software%20access')).data[0].graph;
  assert.deepEqual(authored.nodes.map(step=>step.type),['start','approval','humanTask','setValue','end']);
  assert.deepEqual(authored.edges,authored.nodes.slice(1).map((step,index)=>({from:authored.nodes[index].id,to:step.id})));
  console.log('Passed the builder: things to finish, keyboard, moving steps, questions, the test, phone and the first version.');

  const ask=requester.getByRole('textbox',{name:'What do you need?'}),askFor=button(requester,'Ask for '+name);
  await requester.goto(visit('initiator','Overview'));
  await ask.fill('gardening');
  await requester.getByText('Nothing matches those words.').waitFor();
  await button(requester,'Clear').click();await askFor.waitFor();
  await ask.fill('I need a design app');
  await requester.getByText(/Request a license for work\. Matches “design app”\./).waitFor();
  assert.equal((await api(requester, base + 'requests')).data.runs.length,0);
  await askFor.click();
  const answer=requester.getByRole('textbox',{name:'What do you need access for?'}),contact=requester.getByRole('textbox',{name:'Request contact'});
  await contact.waitFor();assert.equal(await contact.inputValue(),'Riley');
  await contact.fill('Riley from Design');await answer.fill('Design review');
  const keptText='Draft saved. You can leave and come back.',kept=page=>page.getByText(keptText,{exact:true});
  await requester.locator('input[type=file]').setInputFiles({name:'evidence.txt',mimeType:'text/plain',buffer:Buffer.from('Local workflow evidence')});
  const added=requester.getByRole('list',{name:'Files you added'}).getByRole('link',{name:'evidence.txt'});
  await added.waitFor();await kept(requester).waitFor();
  const draftUrl=requester.url();
  const draftId=new URL(draftUrl).searchParams.get('draft');
  assert.equal((await api(admin,base+'intake/'+draftId)).status,404);
  await requester.reload();
  await added.waitFor();
  assert.equal(await answer.inputValue(),'Design review');
  await menu(requester,'Your requests').click();
  await button(requester,'Not sent, 1').click();await button(requester,'Finish '+name).click();
  await added.waitFor();
  const secondTab=await requester.context().newPage();
  await secondTab.goto(draftUrl);
  const secondAnswer=secondTab.getByRole('textbox',{name:'What do you need access for?'});
  await secondAnswer.waitFor();
  // The server has the change, but the answer gets lost. The same change goes again and counts once.
  await requester.route('**/intake/save',async route=>{
    const saved=await route.fetch();
    assert.ok(saved.ok());
    await route.abort('failed');
  },{times:1});
  await answer.fill('Design team');
  await button(requester,'Save again').click();
  await kept(requester).waitFor();
  await secondAnswer.fill('Older tab');
  await button(secondTab,'Open the saved draft').click();
  await kept(secondTab).waitFor();
  assert.equal(await secondAnswer.inputValue(),'Design team');
  const send=button(requester,'Send request');
  await answer.fill('   ');await send.click();
  await requester.getByRole('alert').filter({hasText:/answer/i}).waitFor();
  await answer.fill('Interim design review');
  await kept(requester).waitFor();
  const plan=requester.getByRole('complementary',{name:'What happens after you send it'});
  await plan.getByText(/Robin/).first().waitFor();
  await accessibility(requester,'Restored request draft');
  const draftFile=await added.getAttribute('href');
  const reviewedFile=await requester.request.get(origin+draftFile);
  assert.equal(await reviewedFile.text(),'Local workflow evidence');
  assert.match(reviewedFile.headers()['content-disposition'],/^attachment;/);
  assert.equal((await admin.request.get(origin+draftFile)).status(),404);
  // A newer draft from another tab stops the first tab. Nobody sends words that they did not see.
  await secondTab.reload();await kept(secondTab).waitFor();
  await secondAnswer.fill('Design review');
  await secondTab.waitForFunction(text=>document.body.innerText.includes(text),keptText);
  await waitForRecord(requester,base+'intake/'+draftId,d=>Object.values(d.draft.answers).includes('Design review'),'the words of the second tab');
  await secondTab.close();
  await send.click();
  await button(requester,'Open the saved draft').click();
  await requester.waitForFunction(()=>[...document.querySelectorAll('textarea')].some(t=>t.value==='Design review'));
  assert.equal((await requester.request.get(origin+draftFile)).status(),404);
  assert.equal((await api(requester,base+'requests')).data.runs.length,0);
  const beforeSend=(await api(requester,base+'intake/'+draftId)).data.draft.revision;
  await send.click();
  await requester.waitForURL(url=>!!url.searchParams.get('request'));
  await requester.getByRole('heading',{level:1,name,exact:true}).waitFor();
  const run=new URL(requester.url()).searchParams.get('request'),number=run.slice(0,8);
  const receipt=await api(requester,base+'intake/'+draftId);
  assert.equal(receipt.data.run,run);
  await requester.waitForFunction(id=>document.activeElement?.id===id,'run-'+run);
  assert.deepEqual((await api(requester,base+'intake/submit',{id:draftId,revision:beforeSend})).data,receipt.data);
  console.log('Passed the request form: search, saved draft, files, lost answers, two tabs and sending once.');

  await manager.goto(visit('manager','Stuck'));
  const decision=manager.getByRole('article',{name:name+' for Riley'});
  await decision.getByText(/Design review/).first().waitFor();
  await manager.goto(visit('manager','',{q:run}));
  await manager.getByText(/Review the access request\./).first().waitFor();
  const about=manager.getByRole('region',{name:'About this request'});
  await unfold(about,'Files');
  const attachment=about.getByRole('link',{name:'evidence.txt'});
  const fileUrl=await attachment.getAttribute('href');
  const fileResponse=await manager.request.get(origin+fileUrl);
  assert.equal(await fileResponse.text(),'Local workflow evidence');
  assert.match(fileResponse.headers()['content-disposition'],/^attachment;/);
  await button(manager,'Yes, go ahead').click();
  await manager.getByText('You said yes. The work goes on.').waitFor();
  await provider.goto(visit('provider'));
  const task=provider.getByRole('region',{name:'This job'}),list=provider.getByRole('region',{name:'Your jobs'});
  await task.getByRole('heading',{name:'Confirm software access.',exact:true}).waitFor();
  await provider.getByRole('button',{name:/^Find and sort/}).click();
  const look=list.getByRole('searchbox',{name:'Find in your work'});
  await look.fill('no such assignment');
  await list.getByText('No job matches.').waitFor();
  await look.fill('');
  await task.getByRole('heading',{name:'Confirm software access.',exact:true}).waitFor();
  await capture(provider,'my-work');
  const privateNote='Reserved license verified by the evening shift.';
  await list.getByRole('combobox',{name:'Kind of job'}).selectOption(name);
  await list.getByRole('combobox',{name:'Order'}).selectOption('Oldest step');
  await task.getByText(/Design review/).first().waitFor();
  await task.getByRole('tab',{name:'Team note'}).click();
  await task.getByRole('textbox',{name:'Write a note for your team'}).fill(privateNote);
  await button(task,'Save the note').click();
  await task.getByRole('list',{name:'What happened'}).getByText(privateNote,{exact:true}).waitFor();
  // The manager finds the work of one person, and of one kind.
  await manager.goto(visit('manager'));
  const open=manager.getByRole('region',{name:'Open requests'}),lines=open.getByRole('checkbox'),filter=label=>manager.getByRole('combobox',{name:label,exact:true});
  await button(manager,'More filters').click();
  await filter('Who has it').selectOption(await filter('Who has it').locator('option').filter({hasText:/^Sky, 1$/}).getAttribute('value'));
  await filter('What it is').selectOption(name);
  await waitForCount(lines,1);
  await filter('Show').selectOption('reply');
  await manager.getByText('No request matches.').waitFor();
  assert.equal((await manager.request.get(origin+fileUrl)).status(),404);
  await task.getByRole('tab',{name:'Ask and wait'}).click();
  await task.getByLabel('What must Riley tell you?').fill('Which team should receive access?');
  await button(task,'Ask').click();
  await button(open,name).waitFor({timeout:40000});await waitForCount(lines,1);
  await button(open,name).click();
  const notes=manager.getByRole('list',{name:'Notes of the team'}),note=manager.getByRole('textbox',{name:'Write a note for your team'});
  await notes.getByText(privateNote,{exact:true}).waitFor();
  await note.fill('Manager checked entitlement.');
  await button(manager,'Save the note').click();
  await notes.getByText('Manager checked entitlement.',{exact:true}).waitFor();
  await task.getByText('Manager checked entitlement.',{exact:true}).waitFor({timeout:40000});
  assert.equal((await api(requester,base+'handoff/manager/'+run)).status,403);
  assert.ok(!JSON.stringify((await api(requester,base+'request-detail/'+run)).data).includes(privateNote));
  await requester.getByLabel('Your answer').fill('Product design');
  await button(requester.locator('form').filter({has:requester.getByLabel('Your answer')}),'Send').click();
  await requester.getByLabel('Your answer').waitFor({state:'detached'});
  await task.getByText('Product design',{exact:true}).waitFor({timeout:40000});
  // The minute of this job is over. Now it waits with the things that are stuck.
  await waitForLate(manager,base,run);
  await manager.goto(visit('manager','Stuck'));
  await manager.getByText(/^It should be done /).first().waitFor();
  await capture(manager,'manager-insights');
  await manager.goto(visit('manager','',{q:run}));
  await notes.getByText(privateNote,{exact:true}).waitFor();
  for(const person of ['Morgan','Sky']){
    if(person==='Morgan')await note.fill('Next provider can collect the license.');
    await about.getByLabel('What must they know?').fill('Cover this shift.');
    await button(about,'Move it to').click();await manager.getByRole('menuitem',{name:new RegExp('^'+person)}).click();
    await manager.getByText(person+' has it now.').waitFor();
    if(person==='Morgan'){
      await task.getByRole('heading',{name:'You do not have this job now.'}).or(task.getByRole('heading',{name:/^(No job matches|You have no open jobs)\.$/})).first().waitFor({timeout:40000});
      assert.equal((await api(provider,base+'handoff/provider/'+run)).status,404);
      const incoming=await api(admin,base+'handoff/provider/'+run);
      assert.equal(incoming.data[0].body,privateNote);
      assert.equal(incoming.data.at(-1).reason,'Cover this shift.');
      // The words were for the last person. The manager reads the page again before they go out.
      assert.ok(await button(manager,'Save the note').isDisabled());
      await button(manager,'Keep my words').click();
      await button(manager,'Save the note').click();
      await notes.getByText('Next provider can collect the license.',{exact:true}).waitFor();
    }
  }
  await provider.goto(visit('provider','',{q:run}));
  await task.getByText('gave this to Sky',{exact:true}).waitFor();
  await button(task,'Mark it done').click();
  await provider.getByText('Done. Good work.').first().waitFor();
  await requester.getByText(/^Software access confirmed/).first().waitFor();
  await manager.goto(visit('manager'));
  await button(manager,'More filters').click();await filter('Show').selectOption({label:'Finished'});
  await button(manager.getByRole('region',{name:'Finished requests'}),name).click();
  await notes.getByText(privateNote,{exact:true}).waitFor();
  assert.equal(await note.count(),0);
  // A second request, and a no.
  await requester.goto(visit('initiator','Overview'));
  await ask.fill(name);await askFor.click();
  await answer.fill('Second request');
  assert.equal(await requester.getByRole('list',{name:'Files you added'}).count(),0);
  await send.click();
  await requester.waitForURL(url=>!!url.searchParams.get('request'));
  await requester.getByRole('heading',{level:1,name,exact:true}).waitFor();
  const secondRun=new URL(requester.url()).searchParams.get('request');
  assert.ok(secondRun && secondRun!==run);
  const told=requester.getByRole('complementary',{name:'Details'});
  for(const again of [false,true]){
    if(again)await requester.reload();
    await unfold(told,'What you told us');await told.getByText('Second request',{exact:true}).waitFor();
  }
  await manager.goto(visit('manager','Stuck'));
  await button(decision,'No').click();
  await manager.getByLabel('Why not? Riley reads this.').fill('Use the shared license.');
  await button(manager,'Say no').click();
  await requester.getByText(/Request declined/).first().waitFor({timeout:40000});
  await manager.goto(visit('manager','Reports'));
  const ended=await unfold(manager.getByRole('main'),'How each kind of request ended');
  const report=ended.getByRole('row').filter({hasText:name});await report.waitFor();
  assert.deepEqual((await report.getByRole('cell').allTextContents()).slice(-9,-5),['2','0','1','1']);
  await accessibility(provider, 'Provider queue');
  await accessibility(manager, 'Operations');
  console.log('Passed the work: decision, files, notes, question, late job, two handovers, a no and the report.');
  await admin.goto(visit('designer','Email'));
  await admin.getByRole('listitem').filter({hasText:'To Robin, about “'+name+'”'}).filter({hasText:/late|Late|time/}).getByText('Sent',{exact:true}).first().waitFor();
  await admin.goto(visit('designer','Requests'));
  await button(admin,'See each step of '+name+', number '+number).click();
  await admin.getByRole('region',{name:'Each step'}).getByText(/ closed /).first().waitFor();
  const requests = (await api(requester, base + 'requests')).data;
  assert.deepEqual(requests.runs.map((r) => r.state).sort(), ['completed', 'rejected']);
  assert.equal((await api(requester, base + 'history/' + run)).status, 403);
  assert.equal((await api(admin, base + 'requests')).data.runs.length, 0);
  // A new version: see what is different, make it live, and go back to the old one.
  const newest=async()=>(await draftOf(admin,name)).revision,steps=admin.getByRole('main').getByRole('list',{name:'Steps'});
  // People see the count of live versions. The key of a version stays the number of the draft save.
  let count=1;
  const makeLive=async()=>{const v=await newest(),n=++count;await button(admin,'Make version '+n+' live').click();await admin.getByRole('heading',{level:1,name:'Version '+n+' of “'+name+'” is live.'}).waitFor();return v;};
  await admin.goto(builderUrl(origin,workspace.tenant,name));
  await openStep(admin,5);await end(admin).fill('Revised outcome');await saved(admin);
  await button(admin,'See changes').click();
  await admin.getByRole('heading',{level:1,name:'One change to “'+name+'”.'}).waitFor();
  const revised=steps.getByRole('listitem').filter({hasText:'Changed'}),words=async()=>[await revised.locator('del').allTextContents(),await revised.locator('ins').allTextContents()].map(list=>list.join(' ').replace(/[“”]/g,''));
  assert.deepEqual(await words(),['Software access confirmed','Revised outcome']);
  const second=await makeLive();
  await button(admin,'See what is different in version 1').click();
  await admin.getByText('One step is different.',{exact:true}).waitFor();
  assert.deepEqual(await words(),['Software access confirmed','Revised outcome']);
  await admin.getByRole('combobox',{name:'Next to'}).selectOption(String(second));
  assert.deepEqual(await words(),['Software access confirmed','Revised outcome']);
  await button(admin,'Back to the changes').click();
  await button(admin,'Use version 1 again').click();
  await admin.getByRole('heading',{level:1,name:'One change to “'+name+'”.'}).waitFor();
  assert.deepEqual(await words(),['Revised outcome','Software access confirmed']);
  await button(admin,'See what is different in version 1').click();
  await admin.getByText('There is no difference.',{exact:true}).waitFor();
  await button(admin,'Back to the changes').click();
  const third=await makeLive();
  const versions=(await api(admin,base+'versions?definition=Software%20access')).data;
  assert.deepEqual(versions.map(v=>v.version),[third,second,first.revision]);
  assert.deepEqual(versions[0].graph,versions[2].graph);
  assert.equal((await api(admin,base+'history/'+run)).data.version,first.revision);
  console.log('Passed email, history and three versions.');

  const originalName='Draft edit during save',copyName='Facilities workflow alternative';
  await admin.goto(visit('designer','New'));
  await admin.getByRole('radiogroup',{name:'Start with'}).getByText('Facilities repair',{exact:true}).click();
  const named=page=>page.getByLabel('The name that people see');
  assert.equal(await named(admin).inputValue(),'Facilities repair');
  await named(admin).fill(originalName);await button(admin,'Make it').click();
  await openStep(admin,1);
  assert.equal(await question(1).inputValue(),'Where is the repair needed?');
  await button(admin,'Add a step after step 3').click();await choices.getByRole('menuitem',{name:'Wait for a receipt'}).click();await landed(4,5);
  await step(admin,4).getByRole('combobox',{name:'What the receipt service does'}).selectOption('recovery-drill');
  await tryEach.click();
  await simulation.getByRole('textbox',{name:'Where is the repair needed?'}).fill('Test office');
  await simulation.getByRole('textbox',{name:'What needs attention?'}).fill('Test repair');
  await start.click();
  await button(simulation,'The job is done').click();
  await button(simulation,'The job is done').click();
  await simulation.getByText('The receipt service does not answer.',{exact:true}).waitFor();
  await button(simulation,'Try again').click();
  await simulation.getByText('Done.',{exact:true}).waitFor();await simulation.getByText('Repair verified',{exact:true}).first().waitFor();
  await button(simulation,'Stop the test').click();await saved(admin);
  // Words that a person types during a save also go to the server.
  await openStep(admin,1);
  const saving=Promise.withResolvers(),releaseSave=Promise.withResolvers();
  await admin.route('**'+base+'drafts',async route=>{
    saving.resolve();await releaseSave.promise;await route.continue();
  },{times:1});
  await line(admin).fill('Edited before the save.');
  await saving.promise;
  try {await line(admin).fill('Edited while the previous save was in flight.');}
  finally {releaseSave.resolve();}
  const summary=d=>d?.graph.nodes.find(n=>n.type==='start').summary;
  await waitForRecord(admin,base+'studio',d=>summary(d.drafts.find(x=>x.definition===originalName))==='Edited while the previous save was in flight.','the words of the second edit');
  await saved(admin);
  // Two tabs change the same workflow. Nobody loses words by accident.
  const otherTab=await admin.context().newPage(),builder=builderUrl(origin,workspace.tenant,originalName);
  const other=async text=>{await line(otherTab).fill(text);await waitForRecord(otherTab,base+'studio',d=>summary(d.drafts.find(x=>x.definition===originalName))===text,text);await saved(otherTab);};
  await otherTab.goto(builder);await openStep(otherTab,1);await other('Revised in the other tab.');
  const conflict=admin.getByRole('region',{name:'Somebody else changed this too'}),theirs=button(conflict,'Use theirs, and lose mine');
  await line(admin).fill('My first words.');await theirs.waitFor();
  assert.ok(await publishIt.isDisabled());
  await conflict.getByText(/Theirs: Revised in the other tab\. Yours: My first words\./).waitFor();
  await theirs.click();
  await openStep(admin,1);assert.equal(await line(admin).inputValue(),'Revised in the other tab.');
  await button(admin,'Versions').click();
  await button(admin,'Make version 1 live').waitFor();
  await other('Description kept in the original.');
  await button(admin,'Make version 1 live').click();
  await admin.getByRole('alert').filter({hasText:'Somebody else changed this workflow.'}).waitFor();
  await button(admin,'Load it again').click();
  await button(admin,'Make version 1 live').waitFor();
  assert.deepEqual((await api(admin,base+'versions?definition='+encodeURIComponent(originalName))).data,[]);
  await button(admin,originalName).click();await openStep(admin,1);
  await other('Final description kept in the original.');
  await line(admin).fill('Description for the alternative.');await theirs.waitFor();
  assert.equal(await line(admin).inputValue(),'Description for the alternative.');
  await conflict.getByText(/Theirs: Final description kept in the original\. Yours: Description for the alternative\./).waitFor();
  const keep=conflict.getByRole('textbox',{name:'Keep mine as a new workflow'});
  await keep.fill(name);await button(conflict,'Keep mine too').click();
  await conflict.getByRole('alert').filter({hasText:'There is a workflow with this name already.'}).waitFor();
  await keep.fill(copyName);await button(conflict,'Keep mine too').click();
  await admin.getByRole('heading',{level:1,name:copyName,exact:true}).waitFor();
  for(const [definition,text] of [[originalName,'Final description kept in the original.'],[copyName,'Description for the alternative.']]){
    const draft=await draftOf(admin,definition);
    assert.equal(draft.published,null);assert.equal(summary(draft),text);
  }
  assert.equal((await draftOf(admin,copyName)).revision,1);
  const incompleteName='Draft awaiting outcome';
  await otherTab.goto(visit('designer','New'));await named(otherTab).fill(copyName);
  await button(otherTab,'Make it').click();await otherTab.getByRole('alert').filter({hasText:'There is a workflow with this name already.'}).waitFor();
  await named(otherTab).fill(incompleteName);await button(otherTab,'Make it').click();
  await (await openStep(otherTab,2)).getByRole('textbox',{name:'What to do'}).fill('Look at it.');
  await openStep(otherTab,3);await end(otherTab).fill('');
  await button(otherTab,'One thing to finish').waitFor();
  assert.ok(await button(otherTab,'Publish').isDisabled());
  const studioDraft=await draftOf(otherTab,incompleteName);
  assert.equal((await api(otherTab,base+'publish',{definition:incompleteName,revision:studioDraft.revision})).status>=400,true);
  assert.deepEqual((await api(otherTab,base+'versions?definition='+encodeURIComponent(incompleteName))).data,[]);
  await saved(otherTab);
  // The server does not answer. The words stay on the page, and nothing goes live.
  const draftPath='**'+base+'drafts';
  let saveCount=0;
  await otherTab.route(draftPath,route=>{
    saveCount++;
    return route.fulfill({status:503,json:{error:'Temporarily unavailable'}});
  });
  const failed=otherTab.getByRole('alert').filter({hasText:'We could not save it.'}),again=button(otherTab,'Try again');
  await end(otherTab).fill('First edit');
  await end(otherTab).fill('Saved after retry');
  await failed.waitFor();
  await otherTab.waitForTimeout(1900);
  assert.equal(saveCount,1);
  assert.equal(await end(otherTab).inputValue(),'Saved after retry');
  await button(otherTab,'Publish').click();await failed.waitFor();
  assert.deepEqual((await api(otherTab,base+'versions?definition='+encodeURIComponent(incompleteName))).data,[]);
  await otherTab.unroute(draftPath);
  await again.click();await saved(otherTab);
  await otherTab.route(draftPath,async route=>{
    const committed=await route.fetch();
    assert.equal(committed.status(),200);
    await route.abort('failed');
  },{times:1});
  await end(otherTab).fill('Saved before connection loss');
  await failed.waitFor();await again.click();
  const recovery=otherTab.getByRole('region',{name:'Somebody else changed this too'});
  await recovery.getByText('There is no difference.',{exact:true}).waitFor();
  await button(recovery,'Use theirs, and lose mine').click();
  await otherTab.reload();await openStep(otherTab,3);
  assert.equal(await end(otherTab).inputValue(),'Saved before connection loss');
  // The page saves the last words when a person leaves.
  await end(otherTab).fill('Saved when I left');
  await button(otherTab,'Back to processes').click();
  await button(otherTab,incompleteName).waitFor();
  const preserved=await draftOf(otherTab,incompleteName);
  assert.equal(preserved.graph.nodes.find(n=>n.type==='end').outcome,'Saved when I left');
  assert.equal(preserved.published,null);
  console.log('Passed templates, two tabs, copies, lost connections and saving on the way out.');

  // A very long workflow. A person finds a step by its words or its number.
  const longName='Asset inventory review';
  const longSteps=[{id:'s',type:'start'},...Array.from({length:126},(_,i)=>({
    id:'field-'+i,type:'setValue',key:'inventory '+(i+1),value:i===122?'warehouse clearance':'pending',
  })),{id:'e',type:'end',outcome:''}];
  const longGraph={nodes:longSteps,edges:longSteps.slice(1).map((step,i)=>({from:longSteps[i].id,to:step.id}))};
  assert.equal((await api(otherTab,base+'drafts',{definition:longName,revision:0,graph:longGraph})).status,200);
  await otherTab.goto(builderUrl(origin,workspace.tenant,longName));
  const findStep=otherTab.getByRole('searchbox',{name:'Find a step'}),hits=otherTab.getByRole('group',{name:'Steps that match'});
  const inView=id=>otherTab.waitForFunction(id=>{const r=document.getElementById('step-'+id).getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.right<=innerWidth+1;},id);
  await findStep.fill('absent step');
  await hits.getByText('No step has these words.').waitFor();
  await findStep.fill('12');await waitForCount(hits.getByRole('button'),1);
  await findStep.press('Enter');
  await focusIn(otherTab,'field-10');await inView('field-10');
  await findStep.fill(' WAREHOUSE clearance ');
  await waitForCount(hits.getByRole('button'),1);
  await button(hits,'124. Write it down').press('Enter');
  await focusIn(otherTab,'field-122');await inView('field-122');
  assert.equal(await step(otherTab,124).getByRole('textbox',{name:'What we write down'}).inputValue(),'inventory 123');
  for(const [n,id] of [['128','e'],['1','s']]){await findStep.fill(n);await findStep.press('Enter');await focusIn(otherTab,id);await inView(id);}
  assert.ok(await button(otherTab,'Add a step after step 1').isDisabled());
  await otherTab.getByText('A workflow can have 128 steps. This one is full.').waitFor();
  await otherTab.setViewportSize({width:375,height:760});
  await findStep.fill('warehouse');await waitForCount(hits.getByRole('button'),1);
  await fits(otherTab,'A long workflow on a phone');
  await accessibility(otherTab,'Mobile builder with many steps');
  await findStep.press('Enter');await focusIn(otherTab,'field-122');await inView('field-122');
  await button(otherTab,'One thing to finish').click();
  await focusIn(otherTab,'e');await inView('e');
  assert.equal((await draftOf(otherTab,longName)).revision,1);
  await otherTab.close();
  // A service without questions. A file can go with it, and a draft can go away.
  const pickup='Confirm pickup',graph={nodes:[{id:'start',type:'start'},{id:'end',type:'end',outcome:'Pickup confirmed'}],edges:[{from:'start',to:'end'}]};
  assert.equal((await api(admin,base+'drafts',{definition:pickup,revision:0,graph})).status,200);
  assert.equal((await api(admin,base+'publish',{definition:pickup,revision:1})).status,200);
  await requester.goto(visit('initiator','Overview'));
  await ask.fill(pickup);await button(requester,'Add a file first').click();
  await requester.getByRole('heading',{level:1,name:pickup}).waitFor();await kept(requester).waitFor();
  assert.equal(await requester.getByRole('main').getByRole('textbox').count(),0);
  requester.once('dialog',dialog=>dialog.accept());
  await button(requester,'Throw it away').click();
  await requester.getByText('The draft is gone.').waitFor();
  await requester.goto(visit('initiator','Overview'));
  await button(requester,'Ask for '+pickup).first().click();
  await requester.getByRole('heading',{level:1,name:pickup,exact:true}).waitFor();
  await requester.getByText(/^Pickup confirmed/).first().waitFor();
  await requester.goto(visit('initiator','Overview'));await ask.waitFor();
  await capture(requester,'requester-home');
  console.log('Passed a workflow of 128 steps, and a service without questions.');

  // One person with two kinds of work, and then with twelve jobs.
  const owner=(await api(admin,'/api/auth/get-session')).data.user;
  for(const definition of ['Employee onboarding','Facilities repair']){
    const graph={nodes:[{id:'start',type:'start'},{id:'work',type:'humanTask',assignee:owner.id,instructions:'Review '+definition.toLowerCase()+'.'},
      {id:'end',type:'end',outcome:'Confirmed'}],edges:[{from:'start',to:'work'},{from:'work',to:'end'}]};
    assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
    assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
    assert.equal((await api(requester,base+'start',{definition,version:1,key:randomUUID()})).status,200);
  }
  const overview=await admin.context().newPage();
  await overview.goto(visit('provider'));
  const jobs=overview.getByRole('region',{name:'Your jobs'}),detail=overview.getByRole('region',{name:'This job'});
  await row(jobs,'Facilities repair').waitFor();
  await capture(overview,'workflow-overview');
  await row(jobs,'Employee onboarding').click();
  await detail.getByRole('heading',{name:'Review employee onboarding.',exact:true}).waitFor();
  await overview.goto(visit('manager','Reports'));
  await overview.getByRole('main').getByRole('combobox',{name:'Show'}).first().waitFor();
  await overview.setViewportSize({width:375,height:760});
  await accessibility(overview,'Reports on a phone');
  await fits(overview,'Reports on a phone');
  await overview.setViewportSize({width:1536,height:900});
  await overview.goto(visit('initiator','Overview'));
  await overview.getByRole('textbox',{name:'What do you need?'}).fill('software');
  await button(overview,'Ask for '+name).waitFor();
  await overview.goto(visit('designer','Things'));
  await overview.getByRole('heading',{level:1,name:/things?|Things?/}).first().waitFor();
  await overview.goto(visit('initiator','Help'));await button(overview,'Ask a question').click();
  await overview.getByRole('heading',{level:1,name:'Tell us what you need'}).waitFor();
  for(let i=0;i<10;i++){
    assert.equal((await api(requester,base+'start',{definition:'Employee onboarding',version:1,key:randomUUID()})).status,200);
  }
  await overview.goto(visit('provider'));
  const pages=overview.getByRole('navigation',{name:'More of your work'}),mine=jobs.getByRole('listitem');
  await pages.getByText('1 to 10 of 12',{exact:true}).waitFor();
  await overview.getByRole('navigation').getByRole('button',{name:/^My work ?12$/}).first().waitFor();
  await overview.getByRole('button',{name:/^Find and sort/}).click();
  await jobs.getByRole('combobox',{name:'Order'}).selectOption('Service name');
  await jobs.getByRole('combobox',{name:'Kind of job'}).selectOption('Facilities repair');
  await waitForCount(mine,1);
  await button(jobs,'Show everything').click();
  await pages.getByText('1 to 10 of 12',{exact:true}).waitFor();
  await button(pages,'More').click();
  await pages.getByText('11 to 12 of 12',{exact:true}).waitFor();
  await overview.waitForFunction(()=>document.activeElement?.id==='my-work');
  await waitForCount(mine,2);
  await jobs.getByRole('combobox',{name:'Kind of job'}).selectOption('Facilities repair');
  await detail.getByRole('heading',{name:'Review facilities repair.',exact:true}).waitFor();
  await waitForCount(mine,1);
  await row(jobs,'Facilities repair').click();
  await detail.getByRole('tab',{name:'Team note'}).click();
  await detail.getByRole('textbox',{name:'Write a note for your team'}).waitFor();
  await overview.setViewportSize({width:375,height:760});
  await detail.waitFor();
  await accessibility(overview,'A job with a team note on a phone');
  await fits(overview,'A job on a phone');
  await overview.close();
  await menu(requester,'Your requests').click();
  await requester.getByRole('list',{name:'Open requests'}).waitFor();
  await requester.setViewportSize({ width: 375, height: 760 });
  await accessibility(requester, 'Requester mobile');
  await fits(requester,'Mobile page fits the viewport');
  await requester.setViewportSize({width:1536,height:900});
  await verifyRouting(admin,requester,provider,manager,workspace,base);
  await verifyRequestEntry(admin,requester,provider,manager,workspace,base);
  await verifyDirectoryWorkflow(admin,requester,provider,manager,workspace,base);
  await verifyRelatedWork(admin,requester,manager,workspace,base);
  await verifyOnboarding(admin,requester,provider,manager,workspace,base);
  await verifyWithdrawal(requester,manager,workspace);
  await verifyWithdrawalFollowup(admin,requester,provider,manager,workspace,base);
  await verifyAccess(admin,provider,workspace,base);
  assert.deepEqual(faults, []);
  console.log(
    'Passed: four signed-in users, invitations, visual authoring, preview, publication, both approval outcomes, intake, byte-checked attachment download, revoked file access, deadline escalation, captured SMTP notification, requester follow-up, audited task transfer, service reporting, templates, isolation, execution history, mobile layout and automated accessibility scans in light and dark modes.'
  );
  }
} catch (error) {
  for (const context of browser.contexts())
    for (const page of context.pages()) {
      console.error(
        'Visible headings:',
        await page.locator('h1:visible,h2:visible,h3:visible,[role=alert]:visible').allTextContents()
      );
    }
  throw error;
} finally {
  await browser.close();
}
