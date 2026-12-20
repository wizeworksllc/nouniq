import {submitSignup} from './browser-signup.mjs';
// Run against a dedicated local Compose project. Browser accounts use unique synthetic emails.
import {launchBrowser} from './browser-launch.mjs';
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
async function verifyDirectoryWorkflow(admin,requester,provider,manager,workspace,base){
  const group=randomUUID(),object=randomUUID(),title='Directory access verification';
  await button(admin,'Administration').click();
  await admin.getByRole('button',{name:'Microsoft Entra identities',exact:true}).click();
  if(process.argv.includes('--dispatch-control')){
    const panel=admin.getByRole('region',{name:'Directory dispatch'});await button(panel,'Pause directory dispatch').click();
    await panel.getByLabel('Reason for dispatch change').fill('Directory credential change.');await button(panel,'Save dispatch change').click();
    await panel.getByText(/Dispatch paused ·/).waitFor();
  }
  await admin.getByLabel('Workspace member',{exact:true}).selectOption({label:'Riley'});
  await admin.getByLabel('Entra user object ID').fill(object);
  await button(admin,'Save identity link').click();await admin.getByText('Identity linked.',{exact:true}).waitFor();
  const reads=[];
  const observe=req=>{const url=new URL(req.url());if(req.method()==='GET'&&url.pathname===base+'entra/members')reads.push(url.searchParams.get('actor'));};
  admin.on('request',observe);
  await admin.reload();const choice=admin.getByLabel('Workspace member',{exact:true});
  await choice.selectOption({label:'Riley'});
  const member=await choice.inputValue(),field=admin.getByLabel('Entra user object ID');
  await field.waitFor();admin.off('request',observe);assert.deepEqual(reads,[member]);
  if(process.argv.includes('--dispatch-control')){
    const newer=randomUUID();assert.equal((await api(admin,base+'entra/members',{actor:member,objectId:newer,expected:object})).status,200);
    await field.fill(randomUUID());await button(admin,'Save identity link').click();
    await admin.getByText('Identity mapping changed. Reload the current mapping to review your edit.').waitFor();
    await button(admin,'Reload current mapping').click();await admin.getByText('Current mapping reloaded.').waitFor();
    assert.equal(await field.inputValue(),newer);
    await field.fill(object);await button(admin,'Save identity link').click();await admin.getByText('Identity linked.',{exact:true}).waitFor();
  }
  assert.equal(await admin.getByLabel('Entra user object ID').inputValue(),object);
  assert.equal((await api(requester,base+'entra/members')).status,403);
  await button(admin,'Workflows').click();
  await admin.getByLabel('Starting point').selectOption('');
  await button(admin,'Create workflow').click();
  await admin.getByLabel('Workflow name').fill(title);
  await admin.locator('[data-step-id="verify"]').click();
  await admin.getByLabel('Work calendar').selectOption('weekdays');await admin.getByLabel('Holiday date').fill('2030-12-25');
  await button(admin,'Exclude holiday').click();await button(admin,'Remove holiday 2030-12-25').click();
  await admin.getByLabel('Pause deadline while waiting for the requester').check();
  await button(admin,'Remove step').click();
  await button(admin,'+ Manager approval').click();await admin.getByLabel('Assigned to').selectOption({label:'Robin'});
  await admin.getByLabel('Instructions').fill('Review the group request.');
  await button(admin,'+ Wait for signal').click();await admin.getByLabel('Signal to wait for').fill('License approved');
  await button(admin,'+ Grant Entra group access').click();await admin.getByLabel('Entra group object ID').fill(group);
  await admin.getByLabel('Fallback provider').selectOption({label:'Sky'});
  await button(admin,'+ Notify requester').click();await admin.getByLabel('Requester update',{exact:true}).fill('Your access was verified.');
  await button(admin,'Save draft').click();
  if(process.argv.includes('--dispatch-control')){
    await button(admin,'Test run').click();
    const simulation=admin.getByRole('region',{name:'Test run',exact:true});
    for(const outcome of ['Workspace dispatch paused','Directory permission denied']){
      await simulation.getByText('Test external and related work outcomes',{exact:true}).click();
      await simulation.getByRole('combobox',{name:/Directory access test outcome/}).selectOption({label:outcome});
      await button(simulation,'Start simulation').click();
      await button(simulation,'Approve test').click();
      await button(simulation,'Simulate resumption').click();
      if(outcome==='Workspace dispatch paused')await button(simulation,'Simulate dispatch resuming').click();
      else await button(simulation,'Simulate unavailable access').click();
      await simulation.getByRole('heading',{name:outcome==='Workspace dispatch paused'?'Completed':'Declined',exact:true}).waitFor();
      await button(simulation,'Restart test').click();
    }
    await button(simulation,'Close test').click();
  }
  await button(admin,'Publish').click();
  await admin.getByText(/Version .+ published\./).waitFor();
  await button(admin,'Administration').click();
  await admin.getByRole('button',{name:'Automation',exact:true}).click();
  await admin.getByText('Outbound webhooks',{exact:true}).click();
  await admin.getByLabel('Webhook connection').fill('integration-test');await admin.getByLabel('Workflow to monitor').selectOption(title);
  await button(admin,'Subscribe to events').click();await button(admin,'Pause webhook').click();await button(admin,'Enable webhook').click();
  await button(admin,'Pause webhook').waitFor();
  await accessibility(admin,'Administration and webhook subscriptions');
  const studio=(await api(admin,base+'studio')).data;const version=studio.drafts.find(d=>d.definition===title).published;
  const result=await api(requester,base+'start',{definition:title,version,key:randomUUID(),answers:{}});
  assert.equal(result.status,200);const run=result.data.run;
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  const decision=manager.locator('article.task').filter({hasText:title});
  await button(decision,'Delegate approval').click();await decision.getByLabel('Delegate to').selectOption({label:'Morgan'});
  await decision.getByLabel('Reason for delegation').fill('Coverage for this review');await button(decision,'Transfer approval').click();
  await decision.waitFor({state:'detached'});
  await button(admin,'Reports').click();await admin.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Approvals'});await button(admin.locator('article.task').filter({hasText:title}),'Approve').click();
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'History'}));
  await button(admin,'Confirm License approved').click();
  if(process.argv.includes('--dispatch-control')){
    await requester.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests',request:run}));
    await requester.getByText('Waiting for directory verification to resume.',{exact:true}).waitFor();
    await button(admin,'Administration').click();await admin.getByRole('button',{name:'Microsoft Entra identities',exact:true}).click();const panel=admin.getByRole('region',{name:'Directory dispatch'});
    await panel.getByText(/1 queued/).waitFor();await button(panel,'Resume directory dispatch').click();
    await panel.getByLabel('Reason for dispatch change').fill('Directory worker ready.');await button(panel,'Save dispatch change').click();
    await panel.getByText(/Dispatch enabled ·/).waitFor();
  }
  await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',q:run}));
  const detail=provider.getByRole('region',{name:'Task details'});
  await detail.getByRole('heading',{name:title,exact:true}).waitFor();
  await detail.getByText(/Verify Entra membership and fulfill manually/).first().waitFor();
  assert.ok(await button(detail,'Confirm verified access').isDisabled());
  await detail.getByLabel('Access result').selectOption('verified');
  await button(detail,'Confirm verified access').click();
  await requester.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests',request:run}));
  await requester.getByText('Your access was verified.',{exact:false}).first().waitFor();
  await requester.getByText('Workflow completed',{exact:false}).first().waitFor();
  await button(admin,'Administration').click();
  await admin.getByRole('button',{name:'Automation',exact:true}).click();
  await admin.getByText('Outbound webhooks',{exact:true}).click();
  await button(admin,'Retry webhook').click();await admin.getByText('Delivery queued.',{exact:true}).waitFor();
  await admin.getByLabel('Service to schedule').selectOption(title);
  await admin.getByLabel('Frequency',{exact:true}).selectOption('once');
  await admin.getByLabel('First start in your time zone').fill('2035-04-20T10:00');
  await button(admin,'Create schedule').click();await admin.getByText('Schedule created.',{exact:true}).waitFor();
  await button(admin,'Pause schedule').click();await button(admin,'Resume schedule').click();
  await button(admin,'Pause schedule').waitFor();
  await admin.getByText('Change next start',{exact:true}).click();
  await admin.getByLabel('New start in your time zone').fill('2035-04-22T10:00');
  await button(admin,'Save next start').click();
  await admin.getByText(/Next start.*Apr 22/).waitFor();
  const savedSchedule=(await api(admin,base+'schedules')).data.find(s=>s.definition===title);
  assert.equal(savedSchedule.minutes,null);assert.equal(new Date(savedSchedule.next_at).getDate(),22);
  await admin.getByRole('combobox',{name:'Settings area'}).selectOption({label:'Operations and audit'});
  await admin.getByLabel('Search audit events').fill(run);
  await button(admin,'Search history').click();await admin.getByText(/provisioning.manual/).waitFor();
  const download=admin.waitForEvent('download');await button(admin,'Export page as JSON').click();
  const stream=await (await download).createReadStream();const chunks=[];for await(const part of stream)chunks.push(part);
  const entries=JSON.parse(Buffer.concat(chunks).toString());
  assert.ok(entries.length>0 && entries.every(e=>e.run===run));assert.ok(entries.some(e=>e.event==='run.completed'));
  assert.equal((await api(requester,base+'audit/search',{search:'',before:null,exportPage:false})).status,403);
  await button(admin,'Workflows').click();await admin.getByText('Import or export a workflow',{exact:true}).click();
  await admin.getByLabel('Published workflow',{exact:true}).selectOption(title);
  const pendingPackage=admin.waitForEvent('download');await button(admin,'Export workflow').click();
  const contents=[];for await(const part of await (await pendingPackage).createReadStream())contents.push(part);
  await admin.getByLabel('Workflow package').setInputFiles({name:'workflow.json',mimeType:'application/json',buffer:Buffer.concat(contents)});
  await admin.getByLabel('Imported workflow name').fill('Imported directory workflow');
  assert.ok(await button(admin,'Import as draft').isDisabled());
  await admin.getByLabel(/^Destination provider for /).selectOption({label:'Sky'});
  await admin.getByLabel(/^Destination manager for /).selectOption({label:'Robin'});
  await admin.getByLabel(/^Destination group for /).fill(group);
  await button(admin,'Import as draft').click();
  await admin.getByRole('table',{name:'Workflow definitions'}).getByRole('row').filter({hasText:'Imported directory workflow'}).getByText(/Awaiting publication/).waitFor();
}
async function workspaceDestination(page,label){
  const menu=button(page,'Navigation menu');
  await page.getByRole('main').waitFor();
  if(await menu.isVisible() && await menu.getAttribute('aria-expanded')==='false')await menu.click();
  const destination=button(page.getByRole('navigation',{name:'Workspace views'}),label);
  await destination.waitFor();
  return destination;
}
async function verifyOnboarding(admin,requester,provider,manager,workspace,base){
  const service='New colleague onboarding',employee='Sam Morgan';
  await button(admin,'Workflows').click();await admin.getByText('Set up employee onboarding',{exact:true}).click();
  await admin.getByLabel('Onboarding service name').fill(service);
  for(const label of ['People operations owner','IT owner','Facilities owner'])await admin.getByLabel(label,{exact:true}).selectOption({label:'Sky'});
  await admin.getByLabel('Readiness approver',{exact:true}).selectOption({label:'Robin'});
  await button(admin,'Publish onboarding workflows').click();
  await admin.getByText('Published '+service+' and its three related workflows.',{exact:true}).waitFor();
  if(process.argv.includes('--onboarding-exceptions')){
    const {onboardingExceptions}=await import('./browser-onboarding-exceptions.mjs');
    return onboardingExceptions({admin,requester,provider,manager,workspace,base,service,employee,api,button,origin,accessibility});
  }
  await button(admin.getByRole('table',{name:'Workflow definitions'}).getByRole('row').filter({has:admin.getByRole('heading',{name:service,exact:true})}),'Edit').click();
  await admin.locator('[data-step-id="departments"]').click();
  const mapping=admin.getByRole('group',{name:service+' · IT inputs',exact:true});
  assert.equal(await mapping.getByLabel('Parent answer for Employee name').inputValue(),'newHire');
  await button(admin,'Test run').click();
  const simulation=admin.getByRole('region',{name:'Test run',exact:true});
  await simulation.getByLabel(/Employee name/).fill('Test employee');
  await simulation.getByLabel(/Start date/).fill('2027-02-01');
  await simulation.getByText('Test external and related work outcomes').click();
  await simulation.getByRole('combobox',{name:/Related workflows test outcome/}).selectOption({label:service+' · IT declines'});
  await button(simulation,'Start simulation').click();
  await button(simulation,'Simulate resumption').click();
  await simulation.getByText('Declined in '+service+' · IT',{exact:true}).waitFor();
  await button(simulation,'Close test').click();
  await (await workspaceDestination(requester,'Services')).click();
  await requester.getByRole('searchbox',{name:'Find a service'}).fill(service);
  await button(requester,'Request '+service).click();
  await requester.getByLabel('Employee name').fill(employee);
  await requester.getByLabel('Start date').fill('2027-02-01');
  await button(requester,'Review request').click();
  await button(requester.getByRole('region',{name:'Review your request'}),'Submit request').click();
  await requester.getByText('0 of 3 finished',{exact:true}).waitFor();
  const run=new URL(requester.url()).searchParams.get('request');
  assert.ok(run);
  const children=(await api(requester,base+'request-detail/'+run)).data.children;
  for(const child of children){
    await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',q:child.run}));
    const detail=provider.getByRole('region',{name:'Task details'});
    await detail.getByRole('heading',{name:child.definition,exact:true}).waitFor();
    await detail.getByText(employee,{exact:true}).waitFor();
    await button(detail,'Complete task').click();
  }
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  await button(manager.locator('article.card.task').filter({hasText:service}),'Approve').click();
  await requester.getByText('Employee ready to start',{exact:true}).waitFor();
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'Workflows'}));
  await admin.getByText('Import or export a workflow',{exact:true}).click();
  await admin.getByLabel('Published workflow',{exact:true}).selectOption(service);
  const download=admin.waitForEvent('download');await button(admin,'Export workflow').click();
  const stream=await (await download).createReadStream(),chunks=[];for await(const part of stream)chunks.push(part);
  const bytes=Buffer.concat(chunks);assert.equal(JSON.parse(bytes).dependencies.length,3);
  await admin.getByLabel('Workflow package').setInputFiles({name:'onboarding.json',mimeType:'application/json',buffer:bytes});
  await admin.getByLabel('Imported workflow name').fill('Transferred onboarding');
  assert.ok(await button(admin,'Import as draft').isDisabled());
  await admin.getByLabel(/^Destination provider for /).selectOption({label:'Sky'});
  await admin.getByLabel(/^Destination manager for /).selectOption({label:'Robin'});
  await button(admin,'Import as draft').click();
  await admin.getByRole('heading',{name:'Review and publish in this order'}).waitFor();
  const copy=admin.getByRole('table',{name:'Workflow definitions'}).getByRole('row').filter({has:admin.getByRole('heading',{name:'Transferred onboarding',exact:true})});
  await button(copy,'Edit').waitFor();
  await button(admin,'Administration').click();await admin.getByRole('button',{name:'Service policies',exact:true}).click();await admin.getByText('Update multiple services',{exact:true}).click();
  const selected=admin.getByRole('group',{name:'Services to update'});
  const review=(await api(admin,base+'catalog-settings')).data.find(s=>s.definition===service)?.review_on;
  assert.match(review,/^\d{4}-\d{2}-\d{2}$/);
  await selected.getByRole('checkbox',{name:service+' \u00b7 Review '+review,exact:true}).check();
  await selected.getByRole('checkbox',{name:'Transferred onboarding',exact:true}).check();
  await admin.getByLabel('Policy change',{exact:true}).selectOption('review');
  await admin.getByLabel('New review date',{exact:true}).fill('2027-04-01');
  await button(admin,'Preview service changes').click();
  const preview=admin.getByRole('region',{name:'Service change preview'});
  await preview.getByRole('listitem').first().waitFor();assert.equal(await preview.getByRole('listitem').count(),2);
  await accessibility(admin,'Bulk service policy review');
  await preview.getByLabel('Reason for service changes').fill('Quarterly access review');
  await button(preview,'Apply service changes').click();
  await admin.getByText('Updated 2 services.',{exact:true}).waitFor();
}
async function verifyWorkspaceRecords(admin,requester,workspace,base){
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'Administration'}));
  await admin.getByRole('button',{name:'Workspace record types',exact:true}).click();
  await admin.getByText('Manage record types',{exact:true}).click();
  await admin.getByLabel('Type name',{exact:true}).fill('Research study');
  await button(admin,'Add record field').click();
  await admin.getByLabel('Field label',{exact:true}).fill('Research area');
  await admin.getByLabel('Required field',{exact:true}).check();
  await button(admin,'Add record field').click();
  await admin.getByLabel('Field label',{exact:true}).last().fill('Confidential review');
  await admin.getByLabel('Administrators only',{exact:true}).last().check();
  await button(admin,'Publish record type').click();
  await admin.getByText('Manage workspace records',{exact:true}).click();
  await admin.getByLabel('Workspace record reference',{exact:true}).fill('ST-42');
  await admin.getByLabel('Workspace record name',{exact:true}).fill('Wetland survey');
  await admin.getByLabel('Research area',{exact:true}).fill('Estuary');
  await admin.getByLabel('Confidential review',{exact:true}).fill('CoastlineMarker');
  await button(admin,'Save workspace record').click();
  await admin.getByLabel('Workspace record to edit').getByRole('option',{name:'ST-42 · Wetland survey'}).waitFor({state:'attached'});
  await requester.getByLabel('Search NounIQ').fill('Estuary');
  await requester.getByRole('button',{name:/Wetland survey.*Workspace record/}).click();
  await requester.getByText('Research study details',{exact:true}).click();
  await requester.getByText('Estuary',{exact:true}).waitFor();
  assert.equal(await requester.getByText(/CoastlineMarker|Confidential review/).count(),0);
  await requester.getByLabel('Request title').fill('Review field study');
  await requester.getByLabel('What needs to happen?').fill('Check the survey results for ST-42.');
  await button(requester,'Save for later').click();
  await button(requester,'Review request').click();
  await requester.getByRole('region',{name:'Review your request'}).getByText('ST-42 · Wetland survey',{exact:true}).waitFor();
  await button(requester,'Submit request').click();
  await requester.getByText('ST-42 · Wetland survey',{exact:true}).first().waitFor();
  await accessibility(requester,'Requester custom-record request');
  const submitted=(await api(requester,base+'requests')).data.runs.find(r=>r.subject==='Review field study');
  assert.ok(submitted);assert.equal((await api(requester,base+'request-detail/'+submitted.run)).data.request_type,'custom');
}

async function verifyAccess(admin,provider,workspace,base){
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'People'}));
  await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider'}));
  const people=admin.getByRole('combobox',{name:'Workspace member',exact:true});
  await people.selectOption({label:'Sky'});
  const roles=admin.getByRole('group',{name:'Roles for Sky'});
  const requesterRole=roles.getByRole('checkbox',{name:'Requester',exact:true});
  await requesterRole.check();await admin.getByLabel('Reason for role changes').fill('Support and request equipment');
  await button(admin,'Save workspace roles').click();
  await button(admin,'Save workspace roles').waitFor({state:'hidden'});
  assert.equal((await api(provider,base+'requests')).status,200);
  await requesterRole.uncheck();await admin.getByLabel('Reason for role changes').fill('Return to provider duties');
  await button(admin,'Save workspace roles').click();
  await button(admin,'Save workspace roles').waitFor({state:'hidden'});
  assert.equal((await api(provider,base+'requests')).status,403);
  await admin.getByLabel('Reason for access change').fill('End of coverage');
  await button(admin,'Suspend workspace access').click();
  await admin.getByText('Workspace access suspended.',{exact:true}).waitFor();
  assert.equal((await api(provider,base+'team-queue')).status,403);
  await provider.getByRole('heading',{name:'Workspace access unavailable'}).waitFor({timeout:22000});
  await accessibility(provider,'Suspended workspace access');
  await people.selectOption({label:'Sky · Suspended'});await admin.getByLabel('Reason for access change').fill('Coverage restored');
  await button(admin,'Restore workspace access').click();
  await admin.getByText('Workspace access restored.',{exact:true}).waitFor();
  await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider'}));
  await provider.getByRole('heading',{name:'My work',exact:true}).waitFor();
  assert.equal((await api(provider,base+'team-queue')).status,200);
}

async function verifyDuplicates(admin,requester,manager,workspace,base){
  async function report(page,subject){
    const res=await api(page,base+'general-request',{key:randomUUID(),category:'general',context:'',subject,details:'Please inspect the door.',files:[]});
    assert.equal(res.status,200);return res.data.run;
  }
  const source=await report(requester,'North door sticks'),primary=await report(admin,'Lobby door jam');
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Duplicates'});
  await button(manager,'Review duplicate requests').click();
  const panel=manager.getByRole('region',{name:'Duplicate requests',exact:true});
  async function choose(label,title,id,suffix=''){
    const search=panel.getByRole('region',{name:label,exact:true});
    await search.getByRole('searchbox').fill(id);await button(search,'Search requests').click();
    await button(search,title+' · '+id.slice(0,8)+suffix).click();
  }
  await choose('Find request to review','North door sticks',source);
  await button(panel,'Mark as duplicate').click();
  await choose('Find primary request','Lobby door jam',primary);
  await panel.getByLabel('Review reason').fill('Internal duplicate review note');await button(panel,'Save duplicate review').click();
  const detail=panel.getByRole('region',{name:'Duplicate review details'});
  await detail.getByText('Duplicate review saved.',{exact:true}).waitFor();
  await button(detail,'Lobby door jam · '+primary.slice(0,8)).click();
  await detail.getByRole('heading',{name:'Requests marked as duplicates'}).waitFor();
  await button(panel,'Choose another request').click();
  const third=await report(requester,'Door latch seized');
  await choose('Find request to review','Door latch seized',third);
  await button(panel,'Mark as duplicate').click();
  await choose('Find primary request','North door sticks',source,' · Use primary request Lobby door jam');
  await accessibility(manager,'Duplicate review with a selected primary');
  await panel.getByLabel('Review reason').fill('Third report of the same door');
  await button(panel,'Save duplicate review').click();
  await detail.getByText('Duplicate review saved.').waitFor();
  await button(detail,'Lobby door jam · '+primary.slice(0,8)).click();
  await button(detail,'Door latch seized · '+third.slice(0,8)).waitFor();
  await button(detail,'North door sticks · '+source.slice(0,8)).click();
  await requester.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests',request:source}));
  await requester.getByRole('heading',{name:'North door sticks',exact:true}).waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('Internal duplicate review note'));
  assert.equal((await api(requester,base+'duplicate-review?run='+source)).status,403);
  await button(detail,'Clear duplicate link').click();await detail.getByLabel('Review reason').fill('Different door identified');
  await button(detail,'Save duplicate review').click();await detail.getByText('No primary request linked.').waitFor();
  assert.deepEqual((await api(manager,base+'duplicate-review?run='+primary)).data.members.map(m=>m.run),[third]);
}
async function verifyManagerPages(admin,requester,provider,manager,workspace,base){
  const ids=[];
  for(let i=1;i<=13;i++){
    const result=await api(requester,base+'general-request',{key:randomUUID(),category:'general',context:'',subject:'Dispatch item '+i,details:'Review the item.',files:[]});
    assert.equal(result.status,200);ids.push(result.data.run);
  }
  await requester.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests'}));
  const submitted=requester.getByRole('navigation',{name:'Submitted request pages'});
  await submitted.getByText('1–10 of 13',{exact:true}).waitFor();
  await button(submitted,'Next').click();await submitted.getByText('11–13 of 13',{exact:true}).waitFor();
  assert.equal(await requester.locator(':focus').getAttribute('id'),'my-requests');
  await accessibility(requester,'Paged request history');
  const oldTitle=await requester.locator('.request-history article h3').first().innerText();
  const oldRow=requester.locator('.request-history article').filter({has:requester.getByRole('heading',{name:oldTitle,exact:true})});
  await button(oldRow,'View progress').click();await requester.getByRole('heading',{name:'Request progress',exact:true}).waitFor();
  await requester.reload();await oldRow.getByRole('heading',{name:'Request progress',exact:true}).waitFor();await button(oldRow,'Hide progress').click();
  await requester.getByRole('searchbox',{name:'Find a submitted request'}).fill(ids[1]);
  await requester.getByRole('heading',{name:'Dispatch item 2',exact:true}).waitFor();await submitted.waitFor({state:'hidden'});
  await requester.getByLabel('Request status').selectOption('Closed requests');await requester.getByText('No requests match this search.').waitFor();
  assert.equal((await api(provider,base+'request-page')).status,403);
  assert.equal((await api(provider,base+'operations-page')).status,403);
  assert.equal((await api(manager,base+'operations-page?assignmentPage=-1')).status,400);
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Assignment queue'});
  const pages=manager.getByRole('navigation',{name:'Assignment pages'});
  await pages.getByText('1–10 of 13',{exact:true}).waitFor({timeout:45000});
  await button(pages,'Next').click();await pages.getByText('11–13 of 13',{exact:true}).waitFor();
  assert.equal(await manager.locator(':focus').getAttribute('id'),'assignment-queue');
  const find=manager.getByRole('searchbox',{name:'Find assignment'});await find.fill(ids[12]);
  await manager.getByText('1 of 13 open assignments',{exact:true}).waitFor();
  const row=manager.locator('article.row').filter({has:manager.getByRole('heading',{name:'Dispatch item 13',exact:true})});
  await button(row,'Assign provider').click();await row.getByLabel('New provider').selectOption({label:'Sky'});
  await row.getByLabel('Assignment instructions').fill('Receive the item from the final page');await button(row,'Assign task').click();
  await row.getByText(/Sky · Receive the item from the final page/).waitFor();
  await manager.getByLabel('Assignment owner',{exact:true}).selectOption({label:'Sky'});
  await manager.getByText('1 of 13 open assignments',{exact:true}).waitFor();
  await find.fill('No matching item');await manager.getByText('No assignments match these filters.').waitFor();
  await button(manager,'Clear assignment filters').click();await pages.getByText('1–10 of 13',{exact:true}).waitFor();
  await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',q:ids[12]}));
  await provider.getByRole('region',{name:'Task details'}).getByRole('heading',{name:'Dispatch item 13',exact:true}).waitFor();
  const reviewer=(await api(manager,'/api/auth/get-session')).data.user.id;
  for(const middle of [{id:'step',type:'approval',assignee:reviewer,instructions:'Approve the shipment',onReject:'Declined'},
    {id:'step',type:'delay',minutes:60}]){
    const definition='Shipment '+middle.type,graph={nodes:[{id:'s',type:'start'},middle,{id:'e',type:'end',outcome:'Released'}],edges:[{from:'s',to:'step'},{from:'step',to:'e'}]};
    assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
    assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
    const result=await api(requester,base+'start',{definition,version:1,key:randomUUID()});assert.equal(result.status,200);
    await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager',q:result.data.run}));
    if(middle.type==='approval'){
      await manager.getByRole('heading',{name:'Approve the shipment'}).waitFor();
      assert.equal(await manager.getByLabel('Find approval').inputValue(),result.data.run);
      const decision=manager.locator('article.card.task').filter({hasText:'Approve the shipment'});
      await button(decision,'Approve').click();await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Recent outcomes'});await manager.getByText('Released',{exact:true}).first().waitFor();
    }else{
      assert.equal(await manager.getByLabel('Find system wait').inputValue(),result.data.run);
      await manager.getByRole('region',{name:'Waiting on systems'}).getByRole('heading',{name:definition,exact:true}).waitFor();
    }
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
  await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',q:run}));
  const panel=provider.getByRole('region',{name:'Manual access verification'});
  await provider.setViewportSize({width:320,height:740});
  await panel.getByLabel('Access result').selectOption('license');
  await panel.getByText(/Message to requester · No license/).waitFor();
  assert.equal((await api(manager,base+'provisioning/unavailable',{run,node:'grant',revision:1,reason:'license'})).status,403);
  await accessibility(provider,'Phone-sized manual access refusal');
  await button(panel,'Close without granting access').press('Enter');
  await provider.getByText('Request closed without granting access.',{exact:true}).waitFor();
  await requester.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests',request:run}));
  await requester.getByText(/No license is available/).first().waitFor();
  await requester.getByText(/The provider could not grant access/).waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('License activated.'));
  console.log('Passed provider license refusal, requester outcome, manager denial and suppression of the success step.');
}
async function startApprovalTimeout(admin,requester,manager,workspace,base){
  const definition='Approval deadline check',assignee=(await api(manager,'/api/auth/get-session')).data.user.id;
  const nodes=[{id:'s',type:'start'},{id:'review',type:'approval',assignee,instructions:'Check travel funds',onReject:'Travel declined'},
    {id:'e',type:'end',outcome:'Travel approved'}];
  const graph={nodes,edges:[{from:'s',to:'review'},{from:'review',to:'e'}]};
  assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'Workflows',q:definition}));
  await admin.locator('[data-step-id="review"]').click();
  await admin.getByLabel('Work calendar').selectOption('elapsed');
  await admin.getByLabel('Time allowed (minutes)').fill('1');
  await admin.getByLabel('When approval is overdue').selectOption('decline');
  const outcome='Travel window expired before approval.';
  await admin.getByLabel('Outcome if approval expires').fill(outcome);
  const release=Promise.withResolvers();
  await admin.route('**'+base+'drafts',async route=>{
    await release.promise;await route.continue();
  },{times:1});
  const simulation=admin.getByRole('region',{name:'Test run',exact:true});
  try{
    await button(admin,'Save draft').click();
    await admin.getByText('Saving draft…',{exact:true}).waitFor();
    await button(admin,'Validate').click();
    await admin.getByText('Workflow is valid.',{exact:true}).waitFor();
    await button(admin,'Close validation').click();
    await button(admin,'Preview path').click();
    await admin.getByRole('heading',{name:'Path preview',exact:true}).waitFor();
    await button(admin,'Preview path').click();
    await button(admin,'Test run').click();
    await button(simulation,'Start simulation').click();
  }finally{release.resolve();}
  await button(simulation,'Simulate missed deadline').click();
  await simulation.getByRole('heading',{name:'Declined',exact:true}).waitFor();
  await simulation.getByText(outcome,{exact:true}).first().waitFor();
  await button(simulation,'Close test').click();
  await button(admin,'Publish').click();await admin.getByText(/Version .+ published\./).waitFor();
  const version=(await api(requester,base+'request-catalog')).data.services.find(s=>s.definition===definition).version;
  const created=await api(requester,base+'start',{definition,version,key:randomUUID()});
  assert.equal(created.status,200);
  const run=created.data.run;
  return async()=>{
    await requester.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests',request:run}));
    await requester.getByText(outcome,{exact:true}).waitFor({timeout:100000});
    await requester.getByText(/approval deadline passed and the request was declined automatically/).waitFor();
    assert.equal((await api(manager,base+'decisions',{run,node:'review',decision:'approved'})).status,404);
    console.log('Passed visual deadline authoring, missed-deadline simulation, automatic decline, requester outcome and denial of late decisions.');
  };
}
async function verifyCoverage(admin,requester,provider,manager,workspace,base){
  const visit=(role,params={})=>origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role,...params});
  const create=async()=>{
    const result=await api(requester,base+'start',{definition:'Shipment approval',version:1,key:randomUUID()});
    assert.equal(result.status,200);return result.data.run;
  };
  const first=await create();
  await manager.goto(visit('manager',{q:first}));
  await button(manager,'Approve').waitFor();
  assert.equal((await api(provider,base+'approvals/coverage')).status,403);
  await button(manager,'Manage approval coverage').click();
  const panel=manager.getByRole('region',{name:'Approval coverage'});
  await panel.getByLabel('Covering manager').selectOption({label:'Morgan'});
  const localTime=delta=>manager.evaluate(offset=>{
    const now=new Date(Date.now()+offset);
    return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,16);
  },delta);
  await panel.getByLabel('Coverage starts').fill(await localTime(-60000));
  await panel.getByLabel('Coverage ends').fill(await localTime(-120000));
  await panel.getByLabel('Reason for coverage').fill('Private leave details');
  await button(panel,'Save approval coverage').click();
  await panel.getByText(/Choose another manager, a valid time range/).waitFor();
  await panel.getByLabel('Coverage ends').fill(await localTime(3600000));
  await button(panel,'Save approval coverage').click();
  await panel.getByText('Morgan covers you',{exact:true}).waitFor();
  await button(manager,'Approve').waitFor({state:'hidden'});
  await manager.reload();await button(manager,'Manage approval coverage').click();
  await panel.getByText(/1 pending/).waitFor();
  await accessibility(manager,'Scheduled approval coverage');
  const second=await create();
  await admin.goto(visit('manager',{q:second}));
  const decision=admin.locator('article.card.task').filter({hasText:'Approve the shipment'});
  await decision.getByText('Assigned to you for temporary approval coverage.').waitFor();
  assert.equal(await button(decision,'Delegate approval').count(),0);
  const explanation='No shipping budget remains this quarter.';
  await decision.getByLabel('Explanation for the requester (optional)').fill(explanation);
  await button(decision,'Decline').click();
  await admin.getByText('Request declined.',{exact:true}).waitFor();
  await requester.goto(visit('initiator',{view:'My requests',request:second}));
  await requester.getByText(explanation,{exact:true}).waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('Private leave details'));
  await button(panel,'End coverage').click();await panel.getByText('Approval coverage ended.').waitFor();
  await button(manager,'Approve').click();await manager.getByText('Request approved.',{exact:true}).waitFor();
  console.log('Passed coverage validation, reassignment, new approval, private reason, requester explanation and return of pending work.');
}
async function verifyTimer(admin,requester,manager,workspace,base){
  const definition='Timed equipment delivery',nodes=[{id:'s',type:'start'},{id:'wait',type:'delay',minutes:15},{id:'e',type:'end',outcome:'Timer released'}];
  assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph:{nodes,edges:[{from:'s',to:'wait'},{from:'wait',to:'e'}]}})).status,200);
  assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
  const {run}=(await api(requester,base+'start',{definition,version:1,key:randomUUID()})).data;
  const url=(role,params={})=>origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role,...params});
  await manager.setViewportSize({width:320,height:740});
  await manager.goto(url('manager'));
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'System waits'});
  const wait=manager.getByRole('region',{name:'Waiting on systems'}).locator('article').filter({hasText:definition});
  await button(wait,'Reschedule workflow timer').click();await wait.getByLabel('New resume time in your time zone').fill('2031-06-16T13:30');
  await wait.getByLabel('Reason for changing the timer').fill('Review with the shift lead.');
  await accessibility(manager,'Phone-sized timer change');
  await button(wait,'Save resume time').press('Enter');await wait.getByText('Workflow timer rescheduled.',{exact:true}).waitFor();
  await requester.goto(url('initiator',{view:'My requests',request:run}));
  await requester.locator('.request-details .timeline li').filter({hasText:'Scheduled continuation time changed'}).waitFor();
  assert.ok(!(await requester.locator('body').innerText()).includes('Review with the shift lead.'));
}
async function verifyConfirmation(admin,requester,provider,workspace,base){
  const title='Confirm room repair',actor=(await api(provider,'/api/auth/get-session')).data.user.id;
  const nodes=[{id:'s',type:'start'},{id:'repair',type:'humanTask',assignee:actor,instructions:'Verify the repaired display.',requireConfirmation:true},{id:'e',type:'end',outcome:'Room ready'}];
  assert.equal((await api(admin,base+'drafts',{definition:title,revision:0,graph:{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))}})).status,200);
  assert.equal((await api(admin,base+'publish',{definition:title,revision:1})).status,200);
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'Workflows',q:title}));
  await admin.locator('[data-step-id="repair"]').click();
  assert.ok(await admin.getByLabel('Require requester confirmation before completion').isChecked());
  await button(admin,'Test run').click();const simulation=admin.getByRole('region',{name:'Test run',exact:true});
  await button(simulation,'Start simulation').click();await button(simulation,'Simulate more work requested').click();
  await simulation.getByText('More work requested',{exact:true}).waitFor();
  await button(simulation,'Simulate requester confirmation').click();await button(simulation,'Complete test task').click();
  await simulation.getByText('Room ready',{exact:true}).first().waitFor();await button(simulation,'Close test').click();
  const {run}=(await api(requester,base+'start',{definition:title,version:1,key:randomUUID()})).data;
  const visit=(role,params)=>origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role,...params});
  await provider.goto(visit('provider',{q:run}));await requester.goto(visit('initiator',{view:'My requests',request:run}));
  const task=provider.getByRole('region',{name:'Task details'});
  await task.getByRole('heading',{name:'Verify the repaired display.'}).waitFor();
  assert.ok(await button(task,'Complete task').isDisabled());
  await button(task,'Ask requester').click();
  await task.getByLabel('Question for the requester').fill('What model is on the label?');
  await button(task,'Send question').click();
  await requester.getByLabel('Your reply').waitFor();
  await button(task,'Remind requester').click();await button(task,'Send reminder').click();
  await requester.getByText('Provider sent a reminder',{exact:false}).waitFor();
  await provider.reload();await task.getByText(/Reminder requested/).waitFor();
  assert.equal(await button(task,'Remind requester').count(),0);
  await button(task,'Review no response').click();
  await button(task,'Request closure review').click();
  await task.getByText('Manager review requested. A reply cancels this review.').waitFor();
  await button(task,'Withdraw question').click();await button(task,'Cancel').click();
  await button(task,'Withdraw question').click();await button(task,'Confirm withdrawal of question').click();
  await requester.getByText('Question withdrawn. No reply needed.',{exact:true}).waitFor();
  assert.equal(await requester.getByLabel('Your reply').count(),0);
  await task.getByText('Question withdrawn. No reply needed.',{exact:true}).waitFor();
  assert.ok(await button(task,'Complete task').isDisabled());
  console.log('Passed reminder, reload, withdrawal cancellation, removal of stale reply and required confirmation after withdrawal.');
  for(const [proposal,accept] of [['Replaced the cable.',false],['Replaced the display.',true]]){
    await button(task,'Request resolution confirmation').click();await task.getByLabel('Proposed resolution').fill(proposal);
    await button(task,'Send resolution for confirmation').click();
    const thread=requester.locator('.conversation').filter({hasText:proposal});await thread.getByText(proposal,{exact:true}).waitFor();
    assert.equal(await button(task,'Withdraw question').count(),0);
    if(!accept)await thread.getByLabel('Resolution feedback').fill('The display still flickers.');
    await button(thread,accept?'Confirm resolution':'Still needs work').click();
    await task.getByText(accept?'Resolution confirmed':'More work requested',{exact:true}).waitFor();
    if(!accept)assert.ok(await button(task,'Complete task').isDisabled());
  }
  await button(task,'Complete task').click();await requester.getByText('Room ready',{exact:true}).waitFor();
}
async function verifyWithdrawalFollowup(admin,requester,provider,manager,workspace,base){
  const title='Returned equipment verification',actor=(await api(provider,'/api/auth/get-session')).data.user.id;
  const steps=[{id:'s',type:'start'},{id:'deliver',type:'humanTask',assignee:actor,instructions:'Issue the temporary dock.'},
    {id:'wait',type:'signal',name:'Continue'},{id:'e',type:'end',outcome:'Dock issued'}];
  assert.equal((await api(admin,base+'drafts',{definition:title,revision:0,graph:{nodes:steps,edges:steps.slice(1).map((n,i)=>({from:steps[i].id,to:n.id}))}})).status,200);
  assert.equal((await api(admin,base+'publish',{definition:title,revision:1})).status,200);
  const {run}=(await api(requester,base+'start',{definition:title,version:1,key:randomUUID()})).data;
  const visit=(role,params={})=>origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role,...params});
  await provider.goto(visit('provider',{q:run}));const detail=provider.getByRole('region',{name:'Task details'});
  await button(detail,'Complete task').click();
  // A completed provider task advances the cursor before the worker commits the signal wait.
  await waitForRecord(admin,base+'history/'+run,state=>state.node==='wait'&&state.state==='waiting'
    &&state.history.some(e=>e.event==='signal.waiting'&&e.node==='wait'),'the committed signal wait before withdrawal');
  await requester.goto(visit('initiator',{view:'My requests',request:run}));
  const original=requester.locator('article').filter({has:requester.getByRole('heading',{name:title,exact:true})});
  await original.getByText('Request withdrawal',{exact:true}).click();
  await original.getByLabel('Reason for withdrawal').fill('Loan cancelled.');await button(original,'Send withdrawal request').click();
  await manager.goto(visit('manager'));await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Withdrawals'});const review=manager.getByRole('region',{name:'Withdrawal reviews'}).locator('article').filter({hasText:title});
  await button(review,'Review withdrawal').click();
  await review.getByRole('checkbox',{name:/deliver/}).check();
  await review.getByLabel(/^Provider for /).selectOption(actor);
  const instructions='Verify return with the equipment desk.';
  await review.getByLabel(/^Private instructions for /).fill(instructions);
  await review.getByLabel('Decision shared with requester').fill('The loan has ended.');
  const closing=manager.waitForResponse(r=>r.url().endsWith('/withdrawals/resolve')&&r.request().method()==='POST');
  await button(review,'Accept withdrawal and close').click();
  const decision=await closing;assert.equal(decision.status(),200,await decision.text());await review.waitFor({state:'detached'});
  await original.getByText(/Awaiting provider verification/).waitFor();assert.ok(!(await original.innerText()).includes(instructions));
  await manager.getByText('Withdrawal follow-up history',{exact:true}).click();
  const record=manager.locator('details').filter({has:manager.getByText('Withdrawal follow-up history',{exact:true})});
  await record.getByText(/Awaiting verification/).waitFor();
  const result=(await api(manager,base+'withdrawals/followups?page=0')).data.rows.find(r=>r.source===title);
  await provider.goto(visit('provider',{q:result.run}));await detail.getByText(instructions,{exact:true}).waitFor();
  await detail.getByRole('region',{name:'Work to verify'}).getByText(title+' · deliver',{exact:true}).waitFor();
  assert.ok(await button(detail,'Record disposition and complete').isDisabled());
  await detail.getByLabel('Observed disposition').selectOption('reversed');
  const evidence='Equipment desk confirmed return under receipt 118.';
  await detail.getByLabel('Verification shared with managers').fill(evidence);
  const saved=provider.waitForResponse(r=>r.url().includes('/tasks/')&&r.url().endsWith('/complete')&&r.request().method()==='POST');
  await button(detail,'Record disposition and complete').click();assert.equal((await saved).status(),200);
  await original.getByText(/Effect reversed/).waitFor();assert.ok(!(await original.innerText()).includes(evidence));
  await record.getByRole('button',{name:'View verification evidence'}).click();
  await record.getByText(new RegExp(evidence)).waitFor();
}
async function verifyWithdrawal(requester,manager,workspace){
  const title='Withdraw equipment reservation';
  await button(requester,'New Request').click();
  await button(requester,'General request').click();
  await requester.getByLabel('Request title').fill(title);
  await requester.getByLabel('What needs to happen?').fill('Reserve equipment for the workshop.');
  const saved=requester.waitForResponse(r=>r.url().endsWith('/general-request')&&r.request().method()==='POST');
  await button(requester,'Submit request').click();
  const response=await saved;assert.equal(response.status(),200);
  const {run}=await response.json();
  await button(requester,'New Request').click();
  await requester.getByRole('button',{name:'General request',exact:true}).click();
  await requester.getByLabel('Request title').fill(title.toUpperCase());
  const similar=requester.getByRole('region',{name:'Similar open requests'});
  const opened=requester.waitForEvent('popup');
  await similar.getByRole('link',{name:title,exact:true}).click();
  const prior=await opened;
  await prior.getByRole('heading',{name:title,exact:true}).waitFor();await prior.close();
  assert.equal(await requester.getByLabel('Request title').inputValue(),title.toUpperCase());
  await requester.getByLabel('Request title').fill('');
  const link=origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests',request:run});
  await requester.goto(link);
  const row=requester.locator('article').filter({has:requester.getByRole('heading',{name:title,exact:true})});
  await row.getByText('Request withdrawal',{exact:true}).click();
  await row.getByLabel('Reason for withdrawal').fill('Workshop has been cancelled.');
  await button(row,'Send withdrawal request').click();
  await row.getByText('Withdrawal under review',{exact:true}).waitFor();
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  await button(manager,'Notification preferences').click();
  const withdrawalNotice=manager.locator('.inbox-items li').filter({hasText:'Withdrawal needs review'}).filter({hasText:title});
  await withdrawalNotice.getByRole('button').first().click();
  await manager.waitForURL(url=>url.searchParams.get('view')==='Withdrawal review');
  const review=manager.getByRole('region',{name:'Withdrawal reviews'}).locator('article').filter({hasText:title});
  await button(review,'Review withdrawal').click();
  await accessibility(manager,'Manager withdrawal review');
  await review.getByLabel('Decision shared with requester').fill('Reservation released.');
  for(let attempt=0;attempt<4;attempt++){
    const decision=manager.waitForResponse(r=>r.url().endsWith('/withdrawals/resolve')&&r.request().method()==='POST');
    await button(review,'Accept withdrawal and close').click();
    if((await decision).ok())break;
    await review.getByText(/Work changed|Work is being updated/).waitFor();
    await button(review,'Review withdrawal').click();
  }
  await review.waitFor({state:'hidden'});
  await requester.goto(link);
  await row.getByText('Request withdrawn',{exact:true}).waitFor();
  await row.getByText('Withdrawal approved',{exact:true}).waitFor();
  assert.ok((await row.innerText()).includes('Reservation released.'));
  assert.equal(await row.getByText('Request withdrawal',{exact:true}).count(),0);
}

async function verifyRelatedWork(admin,requester,manager,workspace,base){
  await button(admin,'People').click();
  await button(admin,'Create invitation').click();
  const invite=admin.getByLabel('Invitation code');
  await invite.waitFor();const unused=await invite.inputValue();
  await button(admin,'Revoke invitation').click();
  await admin.getByText('Invitation revoked.',{exact:true}).waitFor();
  await invite.waitFor({state:'hidden'});
  assert.equal((await api(requester,'/api/workspaces/join',{code:unused})).status,404);
  const related='Prepare onboarding equipment',parent='Coordinate new hire';
  async function publish(title,middle){
    const nodes=[{id:'start',type:'start'},middle,{id:'done',type:'end',outcome:'Ready'}];
    assert.equal((await api(admin,base+'drafts',{definition:title,revision:0,graph:{nodes,edges:[{from:'start',to:middle.id},{from:middle.id,to:'done'}]}})).status,200);
    assert.equal((await api(admin,base+'publish',{definition:title,revision:1})).status,200);
  }
  await publish(related,{id:'confirm',type:'signal',name:'Equipment received'});
  await publish(parent,{id:'launch',type:'children',workflows:[{definition:related,version:1}]});
  const started=await api(requester,base+'start',{definition:parent,version:1,key:randomUUID(),answers:{}});
  assert.equal(started.status,200);
  const url=(role,extra)=>origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role,...extra});
  await requester.goto(url('initiator',{view:'My requests',request:started.data.run}));
  await requester.getByText('Waiting on related work',{exact:true}).waitFor();
  await requester.getByText('0 of 1 finished',{exact:true}).waitFor();
  await button(requester.locator('.request-details'),related).click();
  await requester.locator('.request-history').getByRole('heading',{name:related,exact:true}).waitFor();
  await requester.getByText('Waiting for confirmation',{exact:true}).first().waitFor();
  await requester.reload();
  await button(requester,'Back to parent request').click();
  await requester.getByText('0 of 1 finished',{exact:true}).waitFor();
  await manager.goto(url('manager',{}));
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'System waits'});
  const system=manager.getByRole('region',{name:'Waiting on systems'});
  await system.getByRole('heading',{name:parent}).waitFor();
  await system.getByText('Awaiting confirmation of Equipment received.',{exact:true}).waitFor();
  await admin.goto(url('designer',{view:'History'}));
  await button(admin,'Confirm Equipment received').click();
  await requester.getByText('1 of 1 finished',{exact:true}).waitFor();
}

async function verifyDisplay(admin,base){
  const graph={nodes:[{id:'start',type:'start'},{id:'end',type:'end',outcome:'Completed'}],edges:[{from:'start',to:'end'}]};
  for(const definition of ['Laptop delivery','Building maintenance','Access approval','Employee onboarding']){
    assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
    if(definition==='Employee onboarding')continue;
    assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
    assert.equal((await api(admin,base+'start',{definition,version:1,key:randomUUID()})).status,200);
  }
  for(const [kind,reference,title] of [['asset','DL-001','Design laptop'],['place','HQ-202','Maple meeting room']]){
    assert.equal((await api(admin,base+'records/save',{id:randomUUID(),revision:0,kind,reference,title,custodian:null,archived:false})).status,200);
  }
  const nav=admin.getByRole('navigation',{name:'Workspace views'});
  const results=admin.locator('.collection').first();
  const logo=admin.getByRole('img',{name:'NounIQ',exact:true});
  assert.ok(await logo.evaluate(img=>img.complete&&img.naturalWidth>0&&img.src.endsWith('nouniq-horizontal-ivory.svg')));
  for(const [dest,label,term] of [['Workflows','Workflow definitions','delivery'],['People','Workspace members','Morgan'],
     ['Services','Available services','delivery'],['Assets','Equipment directory','DL-001'],['Places','Available locations','Maple'],
     ['Requests','Submitted requests',''],['Reports','Service outcomes','']]){
    await button(nav,dest).click();
    if(dest==='Reports')await admin.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Service outcomes'});
    const dir=!!term;
    const scope=dir?results:dest==='Requests'?admin.locator('.request-history'):admin.getByRole('region',{name:label,exact:true});
    const cards=button(admin,'Cards'),table=button(admin,'Table');
    await (dir?scope.getByRole('table'):dest==='Requests'?scope.locator('.request-row').first():scope.getByRole('table')).waitFor();
    assert.equal(await table.getAttribute('aria-pressed'),'true',dest+' uses a separate preference');
    await capture(admin,dest+'-table');
    if(dir)await scope.getByRole('searchbox').fill(term);
    const names=dir?await scope.locator('tbody h3').allTextContents():[];
    if(dir)assert.equal(names.length,1);
    await cards.press('Enter');
    await scope.locator('.record-grid .card').first().waitFor();
    assert.equal(await cards.getAttribute('aria-pressed'),'true');
    if(dir){
      assert.equal(await scope.getByRole('searchbox').inputValue(),term);
      assert.deepEqual(await scope.locator('.record-grid h3').allTextContents(),names);
      await scope.getByRole('searchbox').fill('');
    }
    await admin.reload();
    await scope.locator('.record-grid .card').first().waitFor();
    await capture(admin,dest+'-cards');
    await accessibility(admin,dest+' cards');
    for(const width of [1024,768,390,320]){
      await admin.setViewportSize({width,height:800});
      if(width===320)await capture(admin,dest+'-mobile');
      const overflow=await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1?[]:
        [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.tagName+'.'+e.className).slice(0,6));
      assert.deepEqual(overflow,[],dest+' cards '+width);
    }
    await table.click();
    assert.equal(await table.getAttribute('aria-pressed'),'true');
    assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),dest+' table');
    await admin.setViewportSize({width:1536,height:900});
    if(dest==='People'){
      await cards.click();
      assert.equal(await button(admin,'Manage Morgan').count(),0);
      await button(admin,'Manage Riley').click();
      assert.match(await admin.getByLabel('Workspace member',{exact:true}).locator('option:checked').innerText(),/Riley/);
      await table.click();
    }
    if(dest==='Requests'){
      await cards.click();
      await scope.getByRole('button',{name:'View progress'}).first().click();
      await scope.getByRole('heading',{name:'Request progress'}).waitFor();
      await table.click();await scope.getByRole('heading',{name:'Request progress'}).waitFor();
    }
    console.log('Passed '+dest+' table and cards, reload, layout and accessibility.');
  }
}

async function verifyNavigation(admin,users){
  const headings={Requests:'My requests',Workflows:'Workflow studio',Services:'Services',Assets:'Assets','My work':'My work',
    People:'People',Places:'Places',Reports:'Reports',Administration:'Administration'};
  const cases=[
    [admin,['Home','Requests','Workflows','Services','Assets','My work','People','Places','Reports','Administration'],/Workflows that keep/],
    [users.initiator,['Home','Requests','Services','Assets','Places'],/Riley/],
    [users.provider,['Home','My work'],'My work'],
    [users.manager,['Home','Reports'],'Operations overview']
  ];
  for(const [page,labels,home] of cases){
    const nav=page.getByRole('navigation',{name:'Workspace views'});
    assert.deepEqual(await nav.getByRole('button').allTextContents(),labels);
    for(const label of labels){
      const target=button(nav,label);
      await target.click();
      const title=page.getByRole('heading',{level:1,name:label==='Home'?home:headings[label],exact:label!=='Home'});
      await title.waitFor();assert.equal(await target.getAttribute('aria-current'),'page');
      const url=page.url();await page.reload();await title.waitFor();
      assert.equal(page.url(),url);assert.equal(await target.getAttribute('aria-current'),'page');
      if(process.argv.includes('--role-actions')){
        if(label==='Reports'){
          await page.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Step performance'});
          await page.getByRole('heading',{name:'Step performance',exact:true}).waitFor();
          for(const anchor of await page.getByRole('navigation',{name:'On this page'}).getByRole('link').all()){
            const id=await anchor.getAttribute('href');
            assert.equal(await page.locator(id).count(),1,'Missing report destination '+id);
          }
          await button(page,'Hide service report').click();
          assert.equal(await page.getByRole('heading',{name:'Step performance',exact:true}).count(),0);
          await button(page,'View service report').click();
          await page.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Service outcomes'});
          await page.getByRole('heading',{name:'Outcomes by service',exact:true}).waitFor();
        }
        if(label==='My work'||page===users.provider&&label==='Home'){
          await page.getByRole('button',{name:'Team queue',exact:true}).click();await page.locator('#team-queue').waitFor();
          assert.equal(await page.locator('#assigned-tasks').isVisible(),false);await page.getByRole('button',{name:'Assigned to me',exact:true}).click();await page.locator('#assigned-tasks').waitFor();
          for(const option of ['Due today','Overdue','Awaiting reply','Assigned to me']){
            const metric=page.getByRole('button',{name:new RegExp('^Filter tasks · '+option)});
            await metric.press('Enter');
            assert.equal(await page.getByLabel('Task filter').inputValue(),option==='Assigned to me'?'All work':option);
            assert.equal(await page.locator(':focus').getAttribute('id'),'assigned-tasks');
          }
        }
      }
      if(process.argv.includes('--all-route-scans')){
        const screen=label+' · '+new URL(url).searchParams.get('role');
        await accessibility(page,'Sidebar destination '+screen);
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
    for(const [trigger,heading] of [['Help','Workspace help'],['Notification preferences','Notifications']]){
      await button(page,trigger).click();await page.getByRole('heading',{name:heading,exact:true}).waitFor();
      await page.keyboard.press('Escape');assert.equal(await button(page,trigger).getAttribute('aria-expanded'),'false');
    }
    await button(page,'Workspace menu').click();await page.getByLabel('Appearance').waitFor();await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');const search=page.getByRole('searchbox',{name:'Search NounIQ'});
    assert.ok(await search.evaluate(el=>el===document.activeElement));
    const last=labels.at(-1);await search.fill(last);await button(page.locator('.search-results'),last).click();
    await page.getByRole('heading',{level:1,name:headings[last],exact:true}).waitFor();
    if(labels.includes('Requests')){
      await button(page,'New Request').click();await page.getByRole('heading',{level:1,name:'New request',exact:true}).waitFor();
    }
  }
}
async function verifyRequestEntry(admin,requester,provider,manager,workspace,base){
  await button(admin,'Administration').click();
  await admin.getByRole('button',{name:'Equipment and locations',exact:true}).click();
  await admin.getByText('Import equipment and locations',{exact:true}).click();
  const batch={format:'nouniq.directory.v1',records:[{kind:'place',reference:'RM-201',title:'Training room',custodian:null,archived:false}]};
  const input=admin.getByLabel('Directory import file');
  const picked={name:'rooms.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(batch))};
  await input.setInputFiles(picked);
  await admin.getByText('1 to add · 0 already present',{exact:true}).waitFor();
  await button(admin,'Import records').click();
  await admin.getByText('Directory import complete. Added 1 and kept 0 existing records.',{exact:true}).waitFor();
  await input.setInputFiles(picked);
  await admin.getByText('0 to add · 1 already present',{exact:true}).waitFor();
  assert.ok(await button(admin,'Import records').isDisabled());
  await admin.getByLabel('Reference',{exact:true}).fill('LT-102');
  await admin.getByLabel('Record name',{exact:true}).fill('Design laptop');
  await admin.getByLabel('Requester visibility',{exact:true}).selectOption({label:'Riley'});
  await button(admin,'Create record').click();
  await button(admin,'Save record').waitFor();
  await admin.reload();
  await admin.getByLabel('Directory record',{exact:true}).selectOption({label:'LT-102 · Design laptop'});
  assert.equal(await admin.getByLabel('Record name',{exact:true}).inputValue(),'Design laptop');
  await button(requester,'New Request').click();
  await requester.getByRole('heading',{name:'New request',exact:true}).waitFor();
  const search=requester.getByRole('searchbox',{name:'Search NounIQ'});
  await search.fill('LT-102');await requester.getByRole('button',{name:/Design laptop.*Equipment/}).click();
  await requester.getByRole('heading',{name:'Equipment request'}).waitFor();
  await accessibility(requester,'Equipment request entry');
  await requester.getByLabel('Related record',{exact:true}).selectOption('');
  await requester.getByRole('heading',{name:'Equipment request'}).waitFor();
  await requester.getByRole('button',{name:'Change type',exact:true}).click();
  await button(requester,'Place or facility').click();
  await requester.getByRole('heading',{name:'Facilities request'}).waitFor();
  await requester.getByRole('button',{name:'Change type',exact:true}).click();
  await button(requester,'General request').click();
  await requester.getByLabel('Request title').waitFor();
  await requester.getByRole('button',{name:'Change type',exact:true}).click();
  await button(requester,'Request a service').click();
  await requester.getByRole('heading',{name:'Request a service',exact:true}).waitFor();await requester.getByLabel('Find a service').waitFor();
  await (await workspaceDestination(requester,'Assets')).click();
  const size=requester.viewportSize();
  await requester.setViewportSize({width:320,height:740});
  await button(requester,'Request help with Design laptop').waitFor();
  assert.ok(await requester.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await button(requester,'Request help with Design laptop').click();
  await requester.setViewportSize(size);
  await requester.getByRole('heading',{name:'Equipment request'}).waitFor();
  const chosen=await requester.getByLabel('Related record',{exact:true}).inputValue();
  assert.ok(chosen);
  await button(requester,'Change type').click();
  await button(requester,'Equipment or asset').click();
  assert.equal(await requester.getByLabel('Related record',{exact:true}).inputValue(),chosen);
  await requester.getByLabel('Request title').fill('Repair my design laptop');
  await requester.getByLabel('What needs to happen?').fill('The charging port needs repair.');
  const created=requester.waitForResponse(r=>r.url().endsWith('/general-request') && r.request().method()==='POST');
  await button(requester,'Submit request').click();
  const response=await created;assert.equal(response.status(),200);
  const run=(await response.json()).run;
  await requester.getByRole('heading',{name:'Repair my design laptop'}).waitFor();
  assert.equal(await (await workspaceDestination(requester,'Requests')).getAttribute('aria-current'),'page');
  await requester.reload();await requester.getByRole('heading',{name:'Repair my design laptop'}).waitFor();
  assert.equal(await (await workspaceDestination(requester,'Requests')).getAttribute('aria-current'),'page');
  if(await button(requester,'Navigation menu').isVisible())await button(requester,'Navigation menu').press('Escape');
  await requester.getByText('LT-102 · Design laptop',{exact:true}).waitFor();
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  const row=manager.locator('article.row').filter({has:manager.getByRole('heading',{name:'Repair my design laptop'})});
  await button(manager,'Notification preferences').click();
  await manager.locator('.inbox-items li').filter({hasText:'A request needs a provider'}).filter({hasText:'Repair my design laptop'}).getByRole('button').first().click();
  // Wait for notification navigation to replace the previous unfiltered queue.
  await button(manager,'Show all work').waitFor();
  assert.equal(await manager.getByRole('searchbox',{name:'Find assignment'}).inputValue(),run);
  await row.getByText('Normal priority',{exact:true}).click();
  await row.getByLabel('Request priority',{exact:true}).selectOption({label:'Urgent'});
  await button(row,'Save priority').click();
  await row.getByText('Urgent priority',{exact:true}).waitFor();
  await button(row,'Assign provider').click();
  await row.getByLabel('New provider').selectOption({label:'Sky'});
  await row.getByLabel('Assignment instructions').fill('Inspect the charging port');
  await button(row,'Assign task').click();
  await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',q:run}));
  const detail=provider.getByRole('region',{name:'Task details'});
  await detail.getByRole('heading',{name:'Repair my design laptop'}).waitFor();
  await detail.getByText('LT-102 · Design laptop',{exact:true}).waitFor();
  await detail.getByRole('heading',{name:'Inspect the charging port',exact:true}).waitFor();
  await detail.getByText('Urgent priority',{exact:true}).waitFor();
  const equipment=detail.getByRole('region',{name:'Equipment handoff'});
  await equipment.getByLabel('Inventory item').selectOption({label:'LT-102 · Design laptop · Available'});
  const due=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
  await equipment.getByLabel('Return by (optional, UTC)').fill(due(3));
  await button(equipment,'Issue equipment').click();await equipment.getByText('Equipment issued to the requester.').waitFor();
  const assets=await requester.context().newPage();
  await assets.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'Assets'}));
  await assets.getByRole('region',{name:'Equipment issued to me'}).getByText('LT-102 · Design laptop',{exact:true}).waitFor();
  if(process.argv.includes('--borrower-return')){
    const mine=assets.getByRole('region',{name:'Equipment issued to me'});
    await button(assets,'Home').click();
    await button(assets,'Review my equipment').click();
    await mine.getByText('Due '+due(3),{exact:true}).waitFor();
    await mine.getByText('Request extension',{exact:true}).press('Enter');
    await mine.getByLabel('New return date (UTC)').fill(due(10));
    await button(mine,'Submit extension').click();
    await mine.getByText('Extension requested through '+due(10)).waitFor();
    const overview=await manager.context().newPage();
    try{
      await overview.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager',view:'Reports'}));
      await overview.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Equipment'});
      const loans=overview.getByRole('region',{name:'Equipment returns'});
      await loans.getByText('Equipment loans and extensions',{exact:true}).press('Enter');
      await loans.getByText('Cards',{exact:true}).click();
      await loans.locator('.card').filter({hasText:'Design laptop'}).first().waitFor();
      await loans.getByText('Table',{exact:true}).click();
      await loans.locator('table').first().waitFor();
      await loans.getByLabel('Loan status').selectOption('pending');
      await button(loans,'Approve extension').waitFor();
      await overview.setViewportSize({width:320,height:860});
      assert.ok(await overview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Loan review at 320px');
      await overview.setViewportSize({width:1440,height:950});
      if(process.env.NOUNIQ_PUBLIC_EVIDENCE)await loans.screenshot({path:join(process.env.NOUNIQ_PUBLIC_EVIDENCE,'extensions.png')});
      await accessibility(overview,'Equipment extension review');
      await button(loans,'Approve extension').click();
      await loans.getByText('LT-102 / Extension approved',{exact:true}).waitFor();
      await mine.getByText('Extension approved',{exact:true}).waitFor();
      await mine.getByText('Due '+due(10),{exact:true}).waitFor();
      console.log('Provider recorded the due date, borrower requested an extension and an independent manager approved it.');
    }finally{await overview.close();}
    await button(mine,'Submit return request').click();await assets.getByRole('heading',{name:'Return Design laptop',exact:true}).waitFor();
    const returnRun=new URL(assets.url()).searchParams.get('request');
    assert.ok(returnRun);
    await button(assets,'Assets').click();await button(assets.getByRole('region',{name:'Equipment issued to me'}),'View return request').waitFor();
    await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
    await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Assignment queue'});
    await manager.getByRole('searchbox',{name:'Find assignment'}).fill(returnRun);
    const allocation=manager.locator('article.row').filter({has:manager.getByRole('heading',{name:'Return Design laptop',exact:true})});
    await button(allocation,'Assign provider').click();
    await allocation.getByLabel('New provider').selectOption({label:'Sky'});
    await allocation.getByLabel('Assignment instructions').fill('Receive the returned laptop');
    await button(allocation,'Assign task').click();
    const receiving=await provider.context().newPage();
    await receiving.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',q:returnRun}));
    const receipt=receiving.getByRole('region',{name:'Task details'});
    await receipt.getByText('Record the equipment return before completing this task.').waitFor();
    assert.ok(await button(receipt,'Complete task').isDisabled());
    await receipt.getByLabel('Inventory item').selectOption({label:'LT-102 · Design laptop · On loan'});
    await button(receipt,'Record equipment return').click();await receipt.getByText('Equipment return recorded.').waitFor();
    await button(receipt,'Complete task').click();await receiving.getByText('Task completed.',{exact:true}).waitFor();
    await receiving.close();
  }else{
    await equipment.getByLabel('Inventory item').selectOption({label:'LT-102 · Design laptop · On loan'});
    await button(equipment,'Record equipment return').click();await equipment.getByText('Equipment return recorded.').waitFor();
  }
  await assets.reload();await assets.getByText('No current equipment loans on this page.').waitFor();
  if(process.argv.includes('--receipt-history')){
    const mine=assets.getByRole('region',{name:'Equipment issued to me'});
    await mine.getByRole('combobox',{name:'My equipment'}).selectOption('returned');
    await mine.getByText('LT-102 · Design laptop',{exact:true}).waitFor();
    await mine.getByText('Return date history',{exact:true}).press('Enter');
    await mine.getByText('Original date / '+due(3),{exact:true}).waitFor();
    await mine.getByText(/Extension approved \/ /).waitFor();
    assert.equal(await button(mine,'Submit return request').count(),0);
    const download=assets.waitForEvent('download');
    await button(mine,'Download return receipt').click();
    const file=await download;
    let text='';for await(const chunk of await file.createReadStream())text+=chunk.toString();
    assert.ok(text.includes('Reference / LT-102')&&text.includes('Final due date / '+due(10))&&text.includes('Issue request / '+run));
    if(process.env.NOUNIQ_PUBLIC_EVIDENCE){
      await file.saveAs(join(process.env.NOUNIQ_PUBLIC_EVIDENCE,'return-receipt.txt'));
      await mine.screenshot({path:join(process.env.NOUNIQ_PUBLIC_EVIDENCE,'return-history.png')});
    }
    await assets.setViewportSize({width:320,height:850});
    assert.ok(await assets.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Return receipt fits on a phone');
    await accessibility(assets,'Borrower return history');
    await button(mine,'View original request').click();
    await assets.getByRole('heading',{name:'Repair my design laptop',exact:true}).waitFor();
    console.log('Borrower verified the extension history, downloaded the return receipt and reopened the original request.');
  }
  await assets.close();
  await admin.getByRole('region',{name:'Equipment loan history'}).getByText(/Returned /).waitFor();
  await button(detail,'Complete task').click();
  await requester.getByText('Request fulfilled',{exact:true}).first().waitFor();
  await button(requester,'Notification preferences').click();
  const notice=requester.locator('.inbox-items li').filter({hasText:'Request completed'}).filter({hasText:'Repair my design laptop'}).first();
  await button(notice,'Mark read').click();
  await notice.getByRole('button',{name:'Mark read'}).waitFor({state:'detached'});
  await notice.getByRole('button').first().click();
  await requester.getByRole('heading',{name:'Repair my design laptop'}).waitFor();
  assert.equal(new URL(requester.url()).searchParams.get('request'),run);
  await button(requester,'New Request').click();await requester.getByRole('button',{name:'General request',exact:true}).click();await requester.getByLabel('Request title').fill('Unlisted furniture');
  await requester.getByLabel('What needs to happen?').fill('Check availability for a standing desk.');
  await button(requester,'Save for later').click();await requester.getByText('Draft saved',{exact:true}).waitFor();
  await requester.reload();assert.equal(await requester.getByRole('textbox',{name:'Request',exact:true}).inputValue(),'Unlisted furniture');
  await button(requester,'Review request').click();
  await button(requester.getByRole('region',{name:'Review your request'}),'Submit request').click();
  await requester.getByRole('heading',{name:'Unlisted furniture',exact:true}).waitFor();
}

async function verifyRouting(admin,requester,provider,manager,workspace,base) {
  await admin.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'People'}));
  await admin.getByRole('heading',{name:'Organization',exact:true}).waitFor();
  await admin.getByLabel('Name',{exact:true}).fill('IT Fulfillment');
  await button(admin,'Create team').click();
  await admin.getByRole('checkbox',{name:'Sky',exact:true}).check();
  await admin.getByText('Membership updated.',{exact:true}).waitFor();
  const slots=admin.getByRole('spinbutton',{name:'Concurrent tasks for Sky'});
  await slots.fill('4');
  await admin.getByLabel('Team skills for Sky').fill('Licensing, Software');
  const stored=admin.waitForResponse(r=>r.url().endsWith('/organization/capacity')&&r.request().method()==='POST');
  await button(admin,'Save capacity for Sky').click();assert.equal((await stored).status(),200);
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Capacity'});
  const capacity=manager.getByRole('region',{name:'Team capacity'}).getByRole('row').filter({hasText:'IT Fulfillment'});
  await capacity.getByRole('cell',{name:'1 of 1',exact:true}).waitFor();
  await capacity.getByRole('cell',{name:'4',exact:true}).waitFor();
  await capacity.getByRole('cell',{name:'0%',exact:true}).waitFor();
  if(process.argv.includes('--allocation-history')){
    await manager.getByText('Capacity allocation history',{exact:true}).click();
    await manager.getByLabel('Allocation history period').selectOption('90');
    const allocation=manager.getByRole('row').filter({hasText:'4 task slots'});
    await allocation.getByRole('cell',{name:'Sky',exact:true}).waitFor();
    await allocation.getByRole('cell',{name:'Morgan',exact:true}).waitFor();
    await allocation.getByRole('cell',{name:'licensing, software',exact:true}).waitFor();
  }
  await admin.getByLabel('Employee',{exact:true}).selectOption({label:'Riley'});
  await admin.getByLabel('Reporting manager',{exact:true}).selectOption({label:'Robin'});
  await button(admin,'Save reporting line').click();
  await admin.getByText('Reporting line saved.',{exact:true}).waitFor();
  await button(admin,'Workflows').click();
  await admin.getByLabel('Starting point').selectOption('Routed software access');
  await button(admin,'Create workflow').click();
  await admin.locator('[data-step-id="start"]').click();
  const teamId=(await api(admin,base+'organization')).data.teams[0].id;
  await admin.getByLabel('Service owner team',{exact:true}).selectOption(teamId);
  await admin.locator('[data-step-id="route"]').click();
  await admin.getByLabel('Comparison',{exact:true}).selectOption('contains');
  await admin.getByLabel('Comparison value',{exact:true}).fill('Standard bund');
  await button(admin,'Add comparison').click();
  const second=admin.getByRole('group',{name:'Comparison 2'});
  await second.getByLabel('Comparison operator').selectOption('different');
  await second.getByLabel('Compare with').fill('Restricted application');
  await admin.getByLabel('Route when',{exact:true}).selectOption('all');
  await button(admin,'Add comparison group').click();
  const subgroup=admin.getByRole('group',{name:'Comparison group 1',exact:true});
  await subgroup.getByLabel('Group matches when').selectOption('any');
  await subgroup.getByLabel('Compare with').fill('Standard bundle');
  await button(subgroup,'Add comparison').click();
  await subgroup.getByRole('group',{name:'Comparison 2',exact:true}).getByLabel('Compare with').fill('Pre-approved bundle');
  await admin.locator('[data-step-id="task1"]').click();
  await admin.getByLabel('Assigned to',{exact:true}).selectOption('team/'+teamId);
  await admin.getByLabel(/Required team skills/).fill('licensing,software');
  await button(admin,'Test run').click();
  const routingTest=admin.getByRole('region',{name:'Test run',exact:true});
  await routingTest.getByRole('textbox').fill('Standard bundle');
  await button(routingTest,'Start simulation').click();
  await routingTest.getByRole('heading',{name:'Waiting for task completion'}).waitFor();
  await routingTest.getByText('Required skills / licensing, software').waitFor();
  await button(routingTest,'Close test').click();
  await button(admin,'Save draft').click();
  await button(admin,'Publish').click();
  await admin.getByText('Version 1 published.',{exact:true}).waitFor();
  const routedStart=async value=>{const result=await api(requester,base+'start',{definition:'Routed software access',version:1,key:randomUUID(),answers:{q1:value}});assert.equal(result.status,200);return result.data.run;};
  const standardRun=await routedStart('Standard bundle');
  await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider'}));
  await button(provider,'Help').click();await button(provider,'Open team queue').click();
  await provider.waitForFunction(()=>document.activeElement?.textContent==='Team queue');
  await button(provider,'Notification preferences').click();
  const teamNotice=provider.locator('.inbox-items li').filter({hasText:'Your team has a task to claim'}).filter({hasText:'Routed software access'});
  await teamNotice.getByRole('button').first().click();
  await provider.waitForURL(url=>url.searchParams.get('view')==='Team queue'&&url.searchParams.get('q')===standardRun);
  const queueRow=provider.locator('.row').filter({hasText:standardRun});
  await button(queueRow,'Claim task').click();
  await provider.getByText('Task claimed.',{exact:true}).waitFor();
  await provider.getByLabel('Assigned service',{exact:true}).selectOption('Routed software access');
  assert.equal(await button(provider.getByRole('navigation',{name:'Workspace views'}),'My work').getAttribute('aria-current'),'page');
  await button(provider,'Release to team').click();
  await provider.getByRole('region',{name:'Task details'}).getByText('Returned to the team queue.',{exact:true}).waitFor();
  assert.equal(new URL(provider.url()).searchParams.has('q'),false);
  await provider.getByRole('button',{name:'Go to team queue',exact:true}).click();
  await button(queueRow,'Claim task').waitFor();
  await routedStart('Restricted application');
  await manager.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'manager'}));
  const approval=manager.locator('article.card.task').filter({hasText:'Routed software access'});
  await button(approval,'Decline').click();
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Recent outcomes'});await manager.getByText('Application access declined by manager',{exact:true}).first().waitFor();
  await manager.getByRole('button',{name:'Reports',exact:true}).click();await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Team activity'});
  await manager.getByLabel('Performance period').selectOption('90');
  await manager.getByRole('heading',{name:'Routing decisions'}).waitFor();
  const choices=manager.getByRole('row').filter({hasText:'Routed software access · Version 1'});
  assert.deepEqual(await choices.getByRole('cell').allTextContents(),['route','1','1']);
  await manager.getByRole('heading',{name:'Work by team'}).waitFor();
  await button(manager,'Hide service report').click();
}
try {
  const admin = await account('Morgan');
  await admin.getByLabel('Workspace name').fill('Local evaluation ' + key);
  await button(admin, 'Create workspace').click();
  await admin.getByRole('heading', { name: /Workflows that keep/ }).waitFor();
  const surface=()=>admin.locator('.workspace-body').evaluate(el=>getComputedStyle(el).backgroundColor);
  assert.equal(await surface(),'rgb(249, 246, 240)','A browser reporting dark mode opens the ivory workspace by default');
  await button(admin,'Workspace menu').click();
  await admin.getByLabel('Appearance').selectOption('dark');
  await admin.reload();
  await admin.getByRole('heading',{name:/Workflows that keep/}).waitFor();
  assert.equal(await surface(),'rgb(32, 41, 50)','Explicit dark appearance survives a reload');
  await button(admin,'Workspace menu').click();
  await admin.getByLabel('Appearance').selectOption('light');
  await button(admin,'Workspace menu').click();
  assert.equal(await surface(),'rgb(249, 246, 240)');
  const sidebar=admin.locator('.rail');
  const destinations=await sidebar.getByRole('button').allTextContents();
  assert.ok(destinations.includes('My work'));
  for(const destination of destinations){
    await sidebar.getByRole('button',{name:destination,exact:true}).click();
    assert.deepEqual(await sidebar.getByRole('button').allTextContents(),destinations);
    assert.equal(await sidebar.getByRole('navigation').count(),1);
  }
  await admin.keyboard.press('Control+k');
  await admin.getByRole('searchbox',{name:'Search NounIQ'}).fill('reports');
  await admin.locator('.search-results').getByRole('button',{name:'Reports'}).click();
  await admin.getByRole('heading',{name:'Reports',exact:true}).waitFor();
  await admin.goBack();await admin.getByRole('heading',{name:'Workspace administration'}).waitFor();
  await admin.goForward();await admin.getByRole('heading',{name:'Reports',exact:true}).waitFor();
  await button(admin,'Home').click();
  await admin.getByLabel('Reporting period').selectOption('7');
  await admin.getByRole('img',{name:/over 7 days/}).waitFor();
  await accessibility(admin,'Studio overview');
  const workspace = (await api(admin, '/api/workspaces')).data[0],
    base = '/api/tenants/' + workspace.tenant + '/';
  const users = {};
  for (const [name, role] of [
    ['Riley', 'initiator'],
    ['Sky', 'provider'],
    ['Robin', 'manager'],
  ]) {
    await button(admin, 'People').click();
    await admin.getByRole('combobox', { name: /^Role/ }).selectOption(role);
    await button(admin, 'Create invitation').click();
    const field = admin.getByLabel('Invitation code');
    await field.waitFor();
    const code = await field.inputValue();
    const page = await account(name);
    await button(page, 'I have an invitation').click();
    await page.getByLabel('Invitation code').fill(code);
    await button(page, 'Join workspace').click();
    await page.getByRole('navigation', { name: 'Workspace views' }).waitFor();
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
    const chat=p=>p.getByRole('region',{name:'Shared messages'}),fit=async(p,label)=>{
     await p.evaluate(()=>document.fonts.ready);
     const width=await p.evaluate(()=>document.documentElement.scrollWidth);
     assert.ok(width<=320,label+' scrolls to '+width);
    };
    for (const p of [requester,provider])await p.setViewportSize({width:320,height:760});
    await requester.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'initiator',view:'My requests',request:run}));
    const input=chat(requester).getByLabel('Message to provider');
    const draft='Connector serial number '+('A'.repeat(450));
    await input.fill(draft);await route('Morgan',2);
    await button(chat(requester),'Use current assignment').waitFor();
    assert.equal(await input.inputValue(),draft);
    assert.ok(await button(chat(requester),'Send message').isDisabled());
    await fit(requester,'stale draft');
    await button(chat(requester),'Use current assignment').click();
    await route('Sky',3);
    await button(chat(requester),'Use current assignment').click();
    const path=base+'updates/initiator/'+run;
    // Lose the successful response after the server commits the first post.
    await requester.route('**'+path,async route=>{
     const sent=await route.fetch();assert.equal(sent.status(),200);
     await route.abort('failed');
    },{times:1});
    await button(chat(requester),'Send message').click();
    await chat(requester).getByRole('alert').waitFor();
    assert.equal(await input.inputValue(),draft);
    await button(chat(requester),'Send message').click();
    await chat(requester).getByText('Message sent.',{exact:true}).waitFor();
    assert.equal((await api(requester,path)).data.rows.length,1);
    await fit(requester,'requester long message');
    await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',q:run}));
    await chat(provider).locator('li').filter({hasText:draft}).waitFor();await fit(provider,'provider long message');
    await button(provider,'Notification preferences').click();await button(provider,'Unread only').click();
    await provider.locator('.inbox-items li').filter({hasText:'New message from the requester'}).waitFor();
    await fit(provider,'mobile inbox');await accessibility(provider,'Mobile unread notices');
    await provider.keyboard.press('Escape');await accessibility(provider,'Mobile conversation');
    await button(provider,'Complete task').click();
    await requester.getByText('Request fulfilled',{exact:true}).first().waitFor();
    assert.deepEqual(faults,[]);
    console.log('Passed stale draft and reapproval twice, lost response and safe retry, long text and unread notices at 320px, light and dark accessibility, completion.');
  }else if(process.argv.includes('--messages-only')){
    const {initiator:requester,provider,manager}=users;
    const subject='Office monitor repair';
    const search=async(page,q,kind)=>{
      await page.keyboard.press('Control+k');
      await page.getByRole('searchbox',{name:'Search NounIQ'}).fill(q);
      await page.locator('.search-results button').filter({hasText:kind}).first().click();
    };
    await button(requester,'New Request').click();
    await button(requester,'Equipment or asset').click();
    await requester.getByLabel('Request title').fill(subject);
    await requester.getByLabel('What needs to happen?').fill('Inspect office monitor.');
    const created=requester.waitForResponse(r=>r.url().endsWith('/general-request') && r.request().method()==='POST');
    await button(requester,'Submit request').click();
    const run=(await (await created).json()).run;
    assert.ok(run);
    await waitForRecord(manager,base+'inbox/manager',rows=>rows.some(m=>m.run===run),'manager assignment');
    await search(manager,run,'Assignment');
    const row=manager.locator('article.row').filter({has:manager.getByRole('heading',{name:subject,exact:true})});
    await button(row,'Assign provider').click();
    await row.getByLabel('New provider').selectOption({label:'Sky'});
    await row.getByLabel('Assignment instructions').fill('Check monitor');
    await button(row,'Assign task').click();
    const chat=p=>p.getByRole('region',{name:'Shared messages'});
    const send=async(p,to,text)=>{
      const input=chat(p).getByLabel('Message to '+to);
      await input.fill(text);await button(chat(p),'Send message').press('Enter');
      await chat(p).locator('li').getByText(text,{exact:true}).waitFor();
      assert.equal(await input.inputValue(),'');
    };
    await send(requester,'provider','Available after lunch.');
    await button(manager,'Show all work').click();
    assert.equal(new URL(manager.url()).searchParams.has('q'),false);
    await button(provider,'Notification preferences').click();
    await button(provider,'Unread only').click();
    const notice=provider.locator('.inbox-items li').filter({hasText:'New message from the requester'});
    await notice.getByRole('button').first().click();
    await chat(provider).getByText('Available after lunch.',{exact:true}).waitFor();
    await provider.locator('.queue-item').filter({hasText:subject}).click();
    await provider.reload();
    await button(provider,'View handoff').click();
    await provider.getByText('Unassigned → Sky',{exact:true}).waitFor();
    await provider.getByLabel('Internal note',{exact:true}).fill('Internal stock check');
    await button(provider,'Post internal note').click();
    await provider.getByText('Internal note saved.',{exact:true}).waitFor();
    await send(provider,'requester','Replacement cable ordered.');
    await accessibility(provider,'Provider messages and internal handoff');
    assert.equal((await api(admin,base+'updates/provider/'+run)).status,404);
    await requester.reload();
    await chat(requester).getByText('Replacement cable ordered.',{exact:true}).waitFor();
    assert.equal(await requester.getByText('Internal stock check').count(),0);
    await button(requester,'Notification preferences').click();
    await button(requester,'Unread only').click();
    await requester.locator('.inbox-items li').filter({hasText:'Your provider sent an update'}).waitFor();
    await requester.getByRole('button',{name:/Mark shown read/}).click();
    await requester.getByText(/caught up/).waitFor();
    await requester.keyboard.press('Escape');
    await accessibility(requester,'Shared conversation');
    await button(provider,'Complete task').click();
    await provider.getByRole('region',{name:'Task details'}).getByText('Task completed.',{exact:true}).waitFor();
    assert.equal(new URL(provider.url()).searchParams.has('q'),false);
    await button(provider,'Show current assignments').click();
    assert.equal(new URL(provider.url()).searchParams.has('q'),false);
    await requester.getByText('Request fulfilled',{exact:true}).first().waitFor();
    await requester.reload();
    await chat(requester).getByText('Replacement cable ordered.',{exact:true}).waitFor();
    assert.equal(await button(chat(requester),'Send message').count(),0);
    await chat(requester).getByText(/This conversation is read-only/).waitFor();
    await search(admin,'Sky','Member');
    const option=admin.getByLabel('Workspace member',{exact:true}).locator('option:checked');
    await option.filter({hasText:'Sky'}).waitFor({state:'attached'});
    await search(admin,run,'Execution');
    await admin.getByRole('heading',{name:'Execution history',exact:true}).waitFor();
    await admin.reload();await admin.getByRole('heading',{name:'Execution history',exact:true}).waitFor();
    await button(admin,'Inspect').first().click();
    assert.equal(new URL(admin.url()).searchParams.get('trace'),run);
    await admin.reload();await admin.getByRole('heading',{name:'Execution history',exact:true}).waitFor();
    console.log('Passed shared messages, internal handoff privacy, notification controls, task links, member and execution search.');
  }else if(process.argv.includes('--team-transfer-only')){
    const manager=users.manager,first=users.provider,requester=users.initiator;
    const providers=(await api(manager,base+'providers')).data;
    const makeTeam=async(name,provider)=>{
      const {id:team}=(await api(admin,base+'organization/team',{name})).data;
      const actor=providers.find(p=>p.name===provider).actor;
      assert.equal((await api(admin,base+'organization/member',{team,actor,enabled:true})).status,200);
      return team;
    };
    const a=await makeTeam('Service desk','Sky'),b=await makeTeam('Facilities','Morgan');
    const subject='Workstation power outlet';
    const {run}=(await api(requester,base+'general-request',{key:randomUUID(),category:'asset',subject,details:'No power at desk',context:'',files:[]})).data;
    assert.ok(run);
    const open=(page,role,view)=>page.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role,view}));
    await open(manager,'manager','Reports');
    await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Assignment queue'});
    const row=manager.locator('article.row').filter({has:manager.getByRole('heading',{name:subject,exact:true})});
    const transfer=async(action,team,note)=>{
      await button(row,action).click();
      const field=row.getByLabel('Receiving team');
      await field.selectOption(team);
      assert.ok(await button(row,'Send to team queue').isDisabled());
      await row.getByLabel('Handoff instructions').fill(note);
      const response=manager.waitForResponse(r=>r.url().endsWith('/route-team')&&r.request().method()==='POST');
      await button(row,'Send to team queue').click();
      assert.equal((await response).status(),200);
      await button(row,'Change team').waitFor();
    };
    const claim=async page=>{
      await open(page,'provider','Team queue');
      const queue=page.getByRole('region',{name:'Team queue'}).locator('.row').filter({hasText:run});
      await button(queue,'Claim task').click();
      await page.getByText('Task claimed.',{exact:true}).waitFor();
      const detail=page.getByRole('region',{name:'Task details'});
      await detail.getByRole('heading',{name:subject,exact:true}).waitFor();
      return detail;
    };
    await transfer('Assign to team',a,'Check dock power');
    assert.equal((await api(first,base+'search',{term:subject,role:'provider'})).data.length,0);
    await first.getByRole('searchbox',{name:'Search NounIQ'}).fill('Service desk');
    await first.locator('.search-results button').filter({hasText:'Team task'}).click();
    assert.equal(new URL(first.url()).searchParams.get('q'),run);
    await button(first,'Claim task').waitFor();
    await open(first,'provider','Team queue');
    const shared=first.getByRole('region',{name:'Team queue'});
    await shared.getByLabel('Team task priority').selectOption('urgent');
    await shared.getByText('No team tasks match these filters.',{exact:true}).waitFor();
    await button(shared,'Clear team filters').click();
    await shared.getByLabel('Search team queue').fill(run);
    await shared.getByText('1 of 1 unclaimed tasks',{exact:true}).waitFor();
    await first.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'provider',view:'Team queue',q:run}));
    await button(shared,'Show all team tasks').click();
    assert.equal(new URL(first.url()).searchParams.has('q'),false);
    await shared.getByLabel('Search team queue').waitFor();
    const original=await claim(first);
    await button(original,'View handoff').click();
    await original.getByText('Check dock power',{exact:true}).waitFor();
    await manager.reload();await row.getByText(/^Sky /).first().waitFor();
    await transfer('Change team',b,'Private inspection instructions');
    assert.deepEqual((await api(first,base+'team-queue')).data,[]);
    assert.ok([403,404,409].includes((await api(first,base+'tasks/'+run+'/fulfill/complete',{})).status));
    assert.ok([403,404,409].includes((await api(first,base+'handoff/provider/'+run)).status));
    const final=await claim(admin);
    await button(final,'View handoff').click();
    await final.getByText('Private inspection instructions',{exact:true}).waitFor();
    await button(final,'Complete task').click();
    await admin.getByText('Task completed.',{exact:true}).waitFor();
    await waitForRecord(requester,base+'requests',data=>data.runs.some(r=>r.run===run&&r.state==='completed'),'requester completion after transfer');
    assert.ok(!JSON.stringify((await api(requester,base+'requests')).data).includes('Private inspection instructions'));
    assert.deepEqual(faults,[]);console.log('Passed team triage, claim, transfer from the wrong team, former owner denial, private handoff and closure.');
  }else if(process.argv.includes('--views-only')){
    const standard=new URLSearchParams({workspace:workspace.tenant});
    for(const [role,page,view,label,value] of [
      ['initiator',users.initiator,'My requests','Request status','Waiting for me'],
      ['provider',users.provider,'','Task filter','High or urgent'],
      ['manager',users.manager,'Reports','Waiting state','reply'],
      ['designer',admin,'History','Execution filter','week']
    ]){
      const name='Saved '+role+' filters';
      standard.set('role',role);standard.set('view',view);
      if(role==='manager')standard.set('section','Assignment queue');else standard.delete('section');
      const url=origin+'/workspace?'+standard;
      await page.goto(url);
      const field=page.getByLabel(label,{exact:true});
      await field.selectOption(value);
      const panel=page.locator('details.saved-views');
      await panel.locator('summary').click();await panel.getByLabel('View name').fill(name);
      await button(panel,'Save current view').click();await panel.getByText('View saved.',{exact:true}).waitFor();
      if(role==='provider'){
        assert.equal((await api(users.initiator,base+'views/provider')).status,403);
        assert.deepEqual((await api(admin,base+'views/provider')).data,[]);
        await accessibility(page,'Private task filters');
      }
      await page.goto(url);await panel.locator('summary').click();
      await button(panel,name).press('Enter');
      await page.waitForFunction(([label,value])=>Array.from(document.querySelectorAll('select')).some(el=>el.getAttribute('aria-label')===label&&el.value===value),[label,value]);
      await field.selectOption({index:0});await button(panel,'Update '+name).click();await button(panel,'Replace filters').click();
      await panel.getByText('View updated.',{exact:true}).waitFor();await field.selectOption(value);
      await button(panel,name).click();await page.waitForFunction(label=>Array.from(document.querySelectorAll('select')).some(el=>el.getAttribute('aria-label')===label&&el.selectedIndex===0),label);
      await button(panel,'Remove '+name).click();await button(panel,'Remove saved view').click();
      await panel.getByText('Saved view removed.',{exact:true}).waitFor();
      assert.equal(await button(panel,name).count(),0);
    }
    assert.deepEqual(faults,[]);console.log('Passed private views for all four roles, keyboard apply, replacement, removal, role checks and same-role isolation.');
  }else if(process.argv.includes('--navigation-only')){
    await verifyNavigation(admin,users);assert.deepEqual(faults,[]);
    console.log('Passed all 19 permitted sidebar destinations across four accounts, reloads, header utilities, keyboard search and new request.');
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
  await button(admin, 'Workflows').click();
  await button(admin, 'Create workflow').click();
  await admin.getByLabel('Workflow name').fill('');
  await admin.getByLabel('Assigned to').selectOption('');
  await admin.getByRole('button',{name:/^Outcome Equipment received/}).click();
  await admin.getByLabel('Successful outcome').fill('');
  await button(admin,'Test run').click();
  const validation=admin.getByRole('region',{name:'Workflow validation',exact:true});
  await validation.getByText('3 issues to resolve',{exact:true}).waitFor();
  assert.equal(await admin.locator(':focus').textContent(),'Workflow validation');
  assert.equal(await admin.getByRole('region',{name:'Test run',exact:true}).count(),0);
  await button(validation,'Workflow name').press('Enter');
  assert.equal(await admin.locator(':focus').getAttribute('id'),'workflow-name');
  await admin.getByLabel('Workflow name').fill('Software access');
  await button(validation,'Step 3 · Outcome').press('Enter');
  assert.equal(await admin.locator(':focus').textContent(),'Outcome');
  await admin.getByLabel('Successful outcome').fill('Equipment received');
  await validation.getByText('1 issue to resolve',{exact:true}).waitFor();
  await button(validation,'Step 2 · Provider task').press('Enter');
  assert.equal(await admin.locator(':focus').textContent(),'Provider task');
  await admin.locator('#inspector-issue').getByText('Choose a workspace provider for this step.').waitFor();
  await accessibility(admin,'Builder validation');
  await admin.getByLabel('Assigned to').selectOption({ label: 'Sky' });
  await validation.getByText('Workflow is valid.',{exact:true}).waitFor();
  await button(validation,'Close validation').click();
  assert.equal(await admin.locator(':focus').getAttribute('id'),'validate-workflow');
  await admin.getByLabel('Instructions').fill('Confirm software access.');
  await admin.getByLabel('Work calendar').selectOption('elapsed');
  await admin.getByLabel('Time allowed (minutes)').fill('1');
  const firstGap=button(admin,'Insert after step 1 · Request received');
  const firstChoices=admin.getByRole('group',{name:'Insert after step 1 · Request received'});
  await firstGap.press('Enter');
  await admin.keyboard.press('Tab');
  assert.equal(await admin.locator(':focus').getAttribute('aria-label'),'+ Provider task');
  await admin.keyboard.press('Escape');
  assert.equal(await firstGap.evaluate(el=>el===document.activeElement),true);
  await firstGap.press('Enter');
  await admin.keyboard.press('Tab');
  await admin.keyboard.press('Tab');
  assert.equal(await firstChoices.getByRole('button',{name:'+ Manager approval',exact:true}).evaluate(el=>el===document.activeElement),true);
  await admin.keyboard.press('Enter');
  assert.equal(await admin.locator(':focus').textContent(),'Manager approval');
  await admin.getByLabel('Assigned to').selectOption({ label: 'Robin' });
  await admin.getByLabel('Instructions').fill('Review the access request.');
  const nodes=admin.locator('.flow .node');
  const nodeTypes=()=>nodes.locator('span').allTextContents();
  assert.deepEqual(await nodeTypes(),['Request received','Manager approval','Provider task','Outcome']);
  await nodes.nth(1).dragTo(nodes.nth(2));
  assert.deepEqual(await nodeTypes(),['Request received','Provider task','Manager approval','Outcome']);
  await button(admin, 'Move up').click();
  await button(admin,'Insert after step 3 · Provider task').click();
  await button(admin.getByRole('group',{name:'Insert after step 3 · Provider task'}),'+ Record a value').click();
  assert.deepEqual(await nodeTypes(),['Request received','Manager approval','Provider task','Record a value','Outcome']);
  await admin.getByLabel('Field', { exact: true }).fill('service');
  await admin.getByLabel('Value', { exact: true }).fill('software');
  await admin.getByRole('button', { name: /^Outcome Equipment received/ }).click();
  await admin.getByLabel('Successful outcome').fill('Software access confirmed');
  await admin.getByRole('button', { name: /^Request received Start/ }).click();
  await admin.getByLabel('Service description').fill('Request a license for work.');
  await admin.getByRole('textbox', { name: 'Search phrases' }).fill('design app\napplication license');
  await button(admin, 'Add question').click();
  await admin.getByLabel('Question text').fill('What do you need access for?');
  await button(admin, 'Add question').click();
  const optional=admin.getByRole('group',{name:'Question 2',exact:true});
  await optional.getByLabel('Question text').fill('Any setup preferences?');
  await optional.getByLabel('Answer requirement').selectOption('optional');
  await button(admin,'Add question').click();
  const contact=admin.getByRole('group',{name:'Question 3',exact:true});
  await contact.getByLabel('Question text').fill('Request contact');
  await contact.getByLabel('Starting value for question 3').selectOption('requester');
  await contact.getByLabel('Answer requirement').selectOption('optional');
  await button(admin, 'Validate').click();
  await admin.getByText('Workflow is valid.', { exact: true }).waitFor();
  assert.equal(await button(admin,'Review impact').isEnabled(),false);
  const testWrites=[];
  const observeTest=request=>{if(request.url().includes(base) && request.method()!=='GET')testWrites.push(request.method());};
  admin.on('request',observeTest);
  await button(admin,'Test run').click();
  const simulation=admin.getByRole('region',{name:'Test run',exact:true});
  const sample=simulation.getByLabel('What do you need access for? (required)');
  await sample.fill('   ');
  await button(simulation,'Start simulation').click();
  await simulation.getByRole('alert').waitFor();
  await sample.fill('Design review');
  await button(simulation,'Start simulation').click();
  await simulation.getByText('Assigned to Robin',{exact:true}).waitFor();
  await button(simulation,'Decline test').click();
  await simulation.getByRole('status').getByText('Request declined',{exact:true}).waitFor();
  await button(simulation,'Restart test').click();
  await button(simulation,'Start simulation').click();
  await button(simulation,'Approve test').click();
  await simulation.getByText('Assigned to Sky',{exact:true}).waitFor();
  await button(simulation,'Simulate missed deadline').click();
  await simulation.getByText('Deadline escalated',{exact:true}).waitFor();
  await button(simulation,'Complete test task').click();
  await simulation.getByRole('status').getByText('Software access confirmed',{exact:true}).waitFor();
  await simulation.getByText('Recorded values',{exact:true}).click();
  await simulation.getByText('software',{exact:true}).waitFor();
  await accessibility(admin,'Workflow test run');
  await button(simulation,'Close test').click();
  assert.equal(await admin.locator(':focus').getAttribute('id'),'test-run-button');
  admin.off('request',observeTest);
  assert.deepEqual(testWrites,[]);
  await button(admin, 'Preview path').click();
  await admin.getByLabel('Scenario').selectOption({ label: 'Decline: Review the access request.' });
  await admin.getByText('Request declined', { exact: true }).waitFor();
  await accessibility(admin, 'Workflow editor');
  const canvasZoom=admin.getByRole('group',{name:'Canvas zoom'});
  await button(canvasZoom,'Zoom out').click();
  assert.equal(await button(canvasZoom,'Zoom out').isDisabled(),true);
  await button(canvasZoom,'Reset canvas zoom, currently 75%').click();
  const desktop=admin.viewportSize();
  await admin.setViewportSize({width:375,height:760});
  await button(admin,'Steps').click();
  await button(canvasZoom,'Zoom in').click();
  await button(canvasZoom,'Zoom in').click();
  assert.equal(await button(canvasZoom,'Zoom in').isDisabled(),true);
  assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Zoomed workflow editor fits the mobile viewport');
  await firstGap.click();
  await accessibility(admin,'Mobile workflow canvas with insertion controls');
  await firstGap.press('Escape');
  await button(canvasZoom,'Reset canvas zoom, currently 150%').click();
  await admin.setViewportSize(desktop);
  await admin.getByRole('button',{name:/^Manager approval Review the access request/}).click();
  await capture(admin,'workflow-builder');
  await button(admin, 'Save draft').click();
  await button(admin,'Review impact').click();
  const impact=admin.getByRole('region',{name:'Publication impact'});
  await impact.getByText('This workflow has no open runs.').waitFor();
  await impact.getByText(/would add Software access to the service catalog as version 1/).waitFor();
  assert.equal((await api(requester,base+'publication-impact?definition=Software%20access&revision=1')).status,403);
  await button(impact,'Close review').click();
  assert.equal(await admin.locator(':focus').getAttribute('id'),'impact-button');
  await button(canvasZoom,'Zoom out').click();
  assert.equal(await button(admin,'Save draft').isDisabled(),true);
  await button(canvasZoom,'Reset canvas zoom, currently 75%').click();
  await button(admin, 'Publish').click();
  await admin.getByText('Version 1 published.', { exact: true }).waitFor();
  const authored=(await api(admin,base+'versions?definition=Software%20access')).data[0].graph;
  assert.deepEqual(authored.nodes.map(step=>step.type),['start','approval','humanTask','setValue','end']);
  assert.deepEqual(authored.edges,authored.nodes.slice(1).map((step,index)=>({from:authored.nodes[index].id,to:step.id})));

  const search = requester.getByRole('searchbox', { name:'Find a service' });
  await search.fill('gardening');
  await requester.getByText('0 services match your search.').waitFor();
  await button(requester,'Show all services').click();
  await search.fill('I need a design app');
  await requester.getByText('Matches “design app”').waitFor();
  await requester.getByText('Request a license for work.').waitFor();
  assert.equal((await api(requester, base + 'requests')).data.runs.length,0);
  await button(requester, 'Request Software access').click();
  assert.equal(await requester.getByLabel('Request contact',{exact:true}).inputValue(),'Riley');
  await requester.getByLabel('Request contact',{exact:true}).fill('Riley from Design');
  await requester.getByLabel('What do you need access for?').fill('Design review');
  await requester.getByLabel('Attach files (optional)').setInputFiles({name:'evidence.txt',mimeType:'text/plain',buffer:Buffer.from('Local workflow evidence')});
  await requester.getByRole('list',{name:'Draft attachments'}).getByText(/evidence.txt/).waitFor();
  await requester.getByText('Draft saved',{exact:true}).waitFor();
  const draftUrl=requester.url();
  const draftId=new URL(draftUrl).searchParams.get('draft');
  assert.equal((await api(admin,base+'intake/'+draftId)).status,404);
  await requester.reload();
  await requester.getByRole('list',{name:'Draft attachments'}).getByText(/evidence.txt/).waitFor();
  assert.equal(await requester.getByLabel('What do you need access for?').inputValue(),'Design review');
  await button(requester,'Save and close').click();
  await button(requester,'Resume Software access').click();
  await requester.getByRole('list',{name:'Draft attachments'}).getByText(/evidence.txt/).waitFor();
  const secondTab=await requester.context().newPage();
  await secondTab.goto(draftUrl);
  const secondAnswer=secondTab.getByLabel('What do you need access for?');
  await secondAnswer.waitFor();
  await requester.route('**/intake/save',async route=>{
    const saved=await route.fetch();
    assert.ok(saved.ok());
    await route.abort('failed');
  },{times:1});
  const answer=requester.getByLabel('What do you need access for?');
  await answer.fill('Design team');
  await button(requester,'Retry save').click();
  await requester.getByText('Draft saved',{exact:true}).waitFor();
  await secondAnswer.fill('Older tab');
  await button(secondTab,'Reopen saved draft').click();
  await secondTab.getByText('Draft saved',{exact:true}).waitFor();
  assert.equal(await secondAnswer.inputValue(),'Design team');
  await answer.fill('   ');
  await button(requester,'Review request').click();
  await requester.getByRole('alert').filter({hasText:'Answer the required question'}).waitFor();
  await answer.fill('Interim design review');
  await requester.getByText('Draft saved',{exact:true}).waitFor();
  await accessibility(requester,'Restored request draft');
  await button(requester,'Review request').click();
  const review=requester.getByRole('region',{name:'Review your request'});
  await review.getByText('Interim design review',{exact:true}).waitFor();
  await button(requester,'Edit request').click();
  assert.equal(await answer.inputValue(),'Interim design review');
  await button(requester,'Review request').click();
  await review.waitFor();
  await requester.reload();
  await review.getByText('No answer',{exact:true}).waitFor();
  const reviewedUrl=await review.getByRole('link',{name:'evidence.txt'}).getAttribute('href');
  const reviewedFile=await requester.request.get(origin+reviewedUrl);
  assert.equal(await reviewedFile.text(),'Local workflow evidence');
  assert.match(reviewedFile.headers()['content-disposition'],/^attachment;/);
  assert.equal((await admin.request.get(origin+reviewedUrl)).status(),404);
  await secondTab.reload();
  await secondAnswer.fill('Design review');
  await secondTab.getByText('Draft saved',{exact:true}).waitFor();
  await secondTab.close();
  await button(requester,'Submit request').click();
  await button(requester,'Reopen saved draft').click();
  assert.equal(await answer.inputValue(),'Design review');
  assert.equal((await requester.request.get(origin+reviewedUrl)).status(),404);
  await button(requester,'Review request').click();
  await review.getByText('Design review',{exact:true}).waitFor();
  await accessibility(requester,'Request review');
  assert.equal((await api(requester,base+'requests')).data.runs.length,0);
  await button(requester, 'Submit request').click();
  await manager.getByText('Design review', { exact: true }).waitFor();
  const receipt=await api(requester,base+'intake/'+draftId);
  assert.ok(receipt.data.run);
  await requester.getByRole('heading',{name:'Request progress'}).waitFor();
  assert.equal(new URL(requester.url()).searchParams.get('request'),receipt.data.run);
  assert.equal(await requester.locator(':focus').getAttribute('id'),'run-'+receipt.data.run);
  await button(requester,'Hide progress').click();
  assert.deepEqual((await api(requester,base+'intake/submit',{id:draftId,revision:1})).data,receipt.data);
  await manager.getByRole('heading', { name: 'Review the access request.', exact: true }).waitFor();
  await button(manager,'Attachments').click();
  const attachment=manager.getByRole('link',{name:'evidence.txt'});
  const fileUrl=await attachment.getAttribute('href');
  const fileResponse=await manager.request.get(origin+fileUrl);
  assert.equal(await fileResponse.text(),'Local workflow evidence');
  assert.match(fileResponse.headers()['content-disposition'],/^attachment;/);
  await button(manager, 'Approve').click();
  await provider.getByRole('heading', { name: 'Confirm software access.', exact: true }).waitFor();
  await provider.getByLabel('Search assigned work').fill('no such assignment');
  await provider.getByText('No tasks match these filters.').waitFor();
  await provider.getByLabel('Search assigned work').fill('');
  await provider.getByRole('heading', { name: 'Confirm software access.', exact: true }).waitFor();
  await capture(provider,'my-work');
  const privateNote='Reserved license verified by the evening shift.';
  await provider.getByLabel('Assigned service').selectOption('Software access');
  await provider.getByLabel('Sort assigned work').selectOption('Oldest step');
  await button(provider,'View handoff').click();
  await provider.getByLabel('Internal note',{exact:true}).fill(privateNote);
  await button(provider,'Post internal note').click();
  await provider.getByText(privateNote,{exact:true}).waitFor();
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Team workload'});
  await button(manager,'Show assignments for Sky').click();
  await manager.locator('#assignment-queue:focus').waitFor();
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Team workload'});
  await button(manager,'Show assignments for service Software access').click();
  assert.equal(await manager.getByLabel('Manager service filter').inputValue(),'Software access');
  await manager.getByLabel('Waiting state').selectOption('reply');
  await manager.getByText('No assignments match these filters.').waitFor();
  assert.equal((await manager.request.get(origin+fileUrl)).status(),404);
  await provider.getByText('Design review', { exact: true }).waitFor();
  await button(provider,'Ask requester').click();
  await provider.getByLabel('Question for the requester').fill('Which team should receive access?');
  await button(provider,'Send question').click();
  await manager.getByText('1 of 1 open assignments',{exact:true}).waitFor();
  await button(manager,'View handoff').click();
  await manager.getByText(privateNote,{exact:true}).waitFor();
  await manager.getByLabel('Internal note',{exact:true}).fill('Manager checked entitlement.');
  await button(manager,'Post internal note').click();
  await provider.getByText('Manager checked entitlement.',{exact:true}).waitFor();
  await button(manager,'Clear assignment filters').click();
  assert.equal((await api(requester,base+'handoff/manager/'+receipt.data.run)).status,403);
  assert.ok(!JSON.stringify((await api(requester,base+'request-detail/'+receipt.data.run)).data).includes(privateNote));
  await button(requester,'View question').click();
  await requester.getByLabel('Your reply').fill('Product design');
  await button(requester,'Send reply').click();
  await provider.getByText('Product design',{exact:true}).waitFor();
  await button(requester,'Hide progress').click();
  await manager.getByRole('heading',{name:'Overdue tasks'}).waitFor({timeout:90000});
  await capture(manager,'manager-insights');
  // Changing filters while the reply is being processed can remove the row briefly.
  // Reopen its journal if it remounted, then check draft protection across both transfers.
  await button(manager,'Reassign task').waitFor();
  if(await button(manager,'View handoff').isVisible())await button(manager,'View handoff').click();
  await manager.getByText(privateNote,{exact:true}).waitFor();
  for (const name of ['Morgan','Sky']) {
    if(name==='Morgan') await manager.getByLabel('Internal note',{exact:true}).fill('Next provider can collect the license.');
    await button(manager,'Reassign task').click();
    await manager.getByLabel('New provider').selectOption({label:name});
    await manager.getByLabel('Reason for reassignment').fill('Cover this shift.');
    await button(manager,'Confirm reassignment').click();
    await manager.getByText(name+' · Confirm software access.',{exact:true}).waitFor();
    if (name === 'Morgan') {
      await button(provider,'Complete task').waitFor({state:'hidden'});
      assert.equal((await api(provider,base+'handoff/provider/'+receipt.data.run)).status,404);
      const incoming=await api(admin,base+'handoff/provider/'+receipt.data.run);
      assert.equal(incoming.data[0].body,privateNote);
      assert.equal(incoming.data.at(-1).reason,'Cover this shift.');
      assert.ok(await button(manager,'Post internal note').isDisabled());
      await button(manager,'Use current assignment').click();
      await button(manager,'Post internal note').click();
      await manager.getByText('Next provider can collect the license.',{exact:true}).waitFor();
    }
  }
  await button(provider,'View handoff').click();
  await provider.getByText('Morgan → Sky',{exact:true}).waitFor();
  await button(provider, 'Complete task').click();
  await requester.getByText('Software access confirmed', { exact: true }).waitFor();
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Recent outcomes'});
  const closedRun=manager.locator('article.row').filter({has:manager.getByText('Software access confirmed',{exact:true})});
  await button(closedRun,'View handoff').click();
  await closedRun.getByText(privateNote,{exact:true}).waitFor();
  assert.equal(await closedRun.getByLabel('Internal note',{exact:true}).count(),0);
  await button(requester, 'Request Software access').click();
  await requester.getByLabel('What do you need access for?').fill('Second request');
  await button(requester,'Review request').click();
  await requester.getByText('No attachments',{exact:true}).waitFor();
  await button(requester, 'Submit request').click();
  await requester.getByRole('heading',{name:'Request progress',exact:true}).waitFor();
  await requester.getByText('Second request',{exact:true}).waitFor();
  const secondRun=new URL(requester.url()).searchParams.get('request');
  assert.ok(secondRun && secondRun!==receipt.data.run);
  await requester.reload();
  await requester.getByText('Second request',{exact:true}).waitFor();
  await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Approvals'});
  await button(manager, 'Decline').click();
  await requester.getByText('Request declined', { exact: true }).waitFor();
  await requester.getByRole('heading', {name:'Request progress'}).waitFor();
  await requester.getByText('Second request',{exact:true}).waitFor();
  await manager.getByRole('button',{name:'Reports',exact:true}).click();await manager.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Service outcomes'});
  await manager.getByRole('row', {name:'Software access 2 0 1 1'}).waitFor();
  await accessibility(provider, 'Provider queue');
  await accessibility(manager, 'Operations');

  await button(admin, '← Workflows').click();
  await button(admin,'Email').click();
  await admin.locator('article').filter({hasText:'An open task passed its deadline'}).filter({hasText:'Robin'}).filter({hasText:'Accepted by SMTP'}).waitFor();
  await button(admin, 'History').click();
  await button(admin, 'Inspect').last().click();
  await admin.getByRole('heading', { name: 'Execution history' }).waitFor();
  await admin.getByText('run completed', { exact: true }).waitFor();
  const requests = (await api(requester, base + 'requests')).data;
  assert.deepEqual(requests.runs.map((r) => r.state).sort(), ['completed', 'rejected']);
  assert.equal((await api(requester, base + 'history/' + requests.runs[0].run)).status, 403);
  assert.equal((await api(admin, base + 'requests')).data.runs.length, 0);
  await button(admin, 'Workflows').click();
  await button(admin, 'Edit').click();
  await admin.getByRole('button', { name: /^Outcome Software access confirmed/ }).click();
  await admin.getByLabel('Successful outcome').fill('Revised outcome');
  await admin.getByText('Published versions', { exact: true }).click();
  await button(admin,'Compare version 1').click();
  const comparison=admin.getByRole('region',{name:'Version comparison'});
  await comparison.getByText('1 step differs',{exact:true}).waitFor();
  const outcomeChange=comparison.getByRole('row',{name:/Successful outcome/});
  assert.deepEqual(await outcomeChange.getByRole('cell').allTextContents(),['Software access confirmed','Revised outcome']);
  await admin.getByText('Draft revision 2',{exact:true}).waitFor();
  await button(admin, 'Publish').click();
  await admin.getByText('Version 2 published.', { exact: true }).waitFor();
  await comparison.getByLabel('Compare with').selectOption('2');
  assert.deepEqual(await outcomeChange.getByRole('cell').allTextContents(),['Software access confirmed','Revised outcome']);
  await comparison.getByLabel('Compare with').selectOption('draft');
  await button(admin, 'Use version 1 in draft').click();
  await comparison.getByText('No differences',{exact:true}).waitFor();
  await admin.getByText('Draft revision 3',{exact:true}).waitFor();
  await button(admin, 'Publish').click();
  await admin.getByText('Version 3 published.', { exact: true }).waitFor();
  const versions=(await api(admin,base+'versions?definition=Software%20access')).data;
  assert.deepEqual(versions.map(v=>v.version),[3,2,1]);
  assert.deepEqual(versions[0].graph,versions[2].graph);
  assert.equal((await api(admin,base+'history/'+requests.runs[0].run)).data.version,1);
  await button(admin, '← Workflows').click();
  await admin.getByLabel('Starting point').selectOption({label:'Facilities repair'});
  await button(admin, 'Create workflow').click();
  assert.equal(await admin.getByLabel('Workflow name').inputValue(),'Facilities repair');
  await admin.getByRole('button', { name: /^Request received Start/ }).click();
  assert.equal(await admin.getByLabel('Question text').first().inputValue(),'Where is the repair needed?');
  await button(admin,'+ Issue receipt').click();
  await admin.getByLabel('Local receiver behavior').selectOption('recovery-drill');
  await button(admin,'Test run').click();
  await simulation.getByLabel('Where is the repair needed? (required)').fill('Test office');
  await simulation.getByLabel('What needs attention? (required)').fill('Test repair');
  await button(simulation,'Start simulation').click();
  await button(simulation,'Complete test task').click();
  await button(simulation,'Complete test task').click();
  await simulation.getByRole('heading',{name:'Waiting for delivery recovery'}).waitFor();
  await button(simulation,'Retry test delivery').click();
  await simulation.getByRole('status').getByText('Repair verified',{exact:true}).waitFor();
  await button(simulation,'Close test').click();
  const pickup='Confirm pickup';
  await admin.getByLabel('Workflow name').fill('Draft edit during save');
  await admin.getByRole('button',{name:/^Request received Start/}).click();
  const saving=Promise.withResolvers(),releaseSave=Promise.withResolvers();
  await admin.route('**'+base+'drafts',async route=>{
    saving.resolve();await releaseSave.promise;await route.continue();
  },{times:1});
  await button(admin,'Save draft').click();
  await saving.promise;
  try {await admin.getByLabel('Service description').fill('Edited while the previous save was in flight.');}
  finally {releaseSave.resolve();}
  await admin.getByText('Draft revision 2',{exact:true}).waitFor();
  await button(admin,'Review impact').click();
  await impact.getByText(/would add Draft edit during save to the service catalog as version 2/).waitFor();
  await button(impact,'Close review').click();
  const graph={nodes:[{id:'start',type:'start'},{id:'end',type:'end',outcome:'Pickup confirmed'}],edges:[{from:'start',to:'end'}]};
  const originalName='Draft edit during save',copyName='Facilities workflow alternative';
  const otherTab=await admin.context().newPage();
  await otherTab.goto(origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role:'designer',view:'Workflows'}));
  const originalRow=otherTab.getByRole('table',{name:'Workflow definitions'}).getByRole('row').filter({has:otherTab.getByRole('heading',{name:originalName,exact:true})});
  await button(originalRow,'Edit').click();
  await otherTab.getByRole('button',{name:/^Request received Start/}).click();
  const otherDescription=otherTab.getByLabel('Service description');
  await otherDescription.fill('Revised in the other tab.');
  await button(otherTab,'Save draft').click();
  await otherTab.getByText('Draft revision 3',{exact:true}).waitFor();
  await button(admin,'Publish').click();
  const conflict=admin.getByRole('region',{name:'Review conflicting drafts'});
  await button(conflict,'Load revision 3').waitFor();
  assert.equal(await button(admin,'Publish').isEnabled(),false);
  admin.once('dialog',dialog=>dialog.accept());
  await button(conflict,'Load revision 3').click();
  assert.equal(await admin.getByLabel('Service description').inputValue(),'Revised in the other tab.');
  await otherDescription.fill('Description kept in the original.');
  await button(otherTab,'Save draft').click();
  await otherTab.getByText('Draft revision 4',{exact:true}).waitFor();
  await button(admin,'Review impact').click();
  await button(impact,'Compare drafts').click();
  admin.once('dialog',dialog=>dialog.accept());
  await button(conflict,'Load revision 4').click();
  await otherDescription.fill('Final description kept in the original.');
  await button(otherTab,'Save draft').click();
  await otherTab.getByText('Draft revision 5',{exact:true}).waitFor();
  const localDescription=admin.getByLabel('Service description');
  await localDescription.fill('Description for the alternative.');
  admin.once('dialog',dialog=>dialog.dismiss());
  await button(conflict,'Load revision 5').click();
  assert.equal(await localDescription.inputValue(),'Description for the alternative.');
  const descriptions=conflict.getByRole('row',{name:/Service description/});
  assert.deepEqual(await descriptions.getByRole('cell').allTextContents(),['Final description kept in the original.','Description for the alternative.']);
  await conflict.getByLabel('New draft name').fill('Software access');
  await button(conflict,'Save as separate draft').click();
  await conflict.getByRole('alert').waitFor();
  await conflict.getByLabel('New draft name').fill(copyName);
  await button(conflict,'Save as separate draft').click();
  await admin.getByText('Draft revision 1',{exact:true}).waitFor();
  assert.equal(await admin.getByLabel('Workflow name').inputValue(),copyName);
  const savedDrafts=(await api(admin,base+'studio')).data.drafts;
  for(const [name,rev,summary] of [[originalName,5,'Final description kept in the original.'],[copyName,1,'Description for the alternative.']]){
    const saved=savedDrafts.find(d=>d.definition===name);
    assert.equal(saved.revision,rev);
    assert.equal(saved.published,null);
    assert.equal(saved.graph.nodes.find(n=>n.type==='start').summary,summary);
  }
  await button(otherTab,'← Workflows').click();
  await button(otherTab,'Create workflow').click();
  await otherTab.getByLabel('Workflow name').fill(copyName);
  await button(otherTab,'Save draft').click();
  await otherTab.getByText(/A workflow with this name already exists/).waitFor();
  await otherTab.getByRole('button',{name:/^Outcome /}).click();
  await otherTab.getByLabel('Successful outcome').fill('');
  const incompleteName='Draft awaiting outcome';
  await otherTab.getByLabel('New draft name').fill(incompleteName);
  await button(otherTab,'Save as separate draft').click();
  await otherTab.getByText('Draft revision 1',{exact:true}).waitFor();
  await button(otherTab,'Publish').click();
  const incomplete=otherTab.getByRole('region',{name:'Workflow validation'});
  await incomplete.getByText(/for outcome/).waitFor();
  assert.deepEqual((await api(otherTab,base+'versions?definition='+encodeURIComponent(incompleteName))).data,[]);
  const draftPath='**'+base+'drafts';
  let saveCount=0;
  await otherTab.route(draftPath,route=>{
    saveCount++;
    return route.fulfill({status:503,json:{error:'Temporarily unavailable'}});
  });
  const outcome=otherTab.getByLabel('Successful outcome');
  await outcome.fill('First edit');
  await outcome.fill('Saved after retry');
  await otherTab.getByRole('alert').filter({hasText:'Draft save failed.'}).waitFor();
  await otherTab.waitForTimeout(1900);
  assert.equal(saveCount,1);
  assert.equal(await outcome.inputValue(),'Saved after retry');
  assert.equal(await button(otherTab,'Publish').isEnabled(),false);
  await otherTab.unroute(draftPath);
  await button(otherTab,'Save draft').click();
  await otherTab.getByText('Draft revision 2',{exact:true}).waitFor();
  await otherTab.route(draftPath,async route=>{
    const committed=await route.fetch();
    assert.equal(committed.status(),200);
    await route.abort('failed');
  },{times:1});
  await outcome.fill('Saved before connection loss');
  await otherTab.getByRole('alert').filter({hasText:'Draft save failed.'}).waitFor();
  await button(otherTab,'Save draft').click();
  const recovery=otherTab.getByRole('region',{name:'Review conflicting drafts'});
  await recovery.getByText('No differences',{exact:true}).waitFor();
  await button(recovery,'Load revision 3').click();
  await otherTab.reload();
  const reopenedRow=otherTab.getByRole('table',{name:'Workflow definitions'}).getByRole('row').filter({has:otherTab.getByRole('heading',{name:incompleteName,exact:true})});
  await button(reopenedRow,'Edit').click();
  await otherTab.getByRole('button',{name:/^Outcome Saved before connection loss/}).click();
  assert.equal(await outcome.inputValue(),'Saved before connection loss');
  await outcome.fill('Discard this pending change');
  otherTab.once('dialog',dialog=>dialog.accept());
  await button(otherTab,'← Workflows').click();
  await otherTab.waitForTimeout(1900);
  const preserved=(await api(otherTab,base+'studio')).data.drafts.find(d=>d.definition===incompleteName);
  assert.equal(preserved.revision,3);
  assert.equal(preserved.graph.nodes.find(n=>n.type==='end').outcome,'Saved before connection loss');
  assert.equal(preserved.published,null);
  const longName='Asset inventory review';
  const longSteps=[{id:'s',type:'start'},...Array.from({length:126},(_,i)=>({
    id:'field-'+i,type:'setValue',key:'inventory '+(i+1),value:i===122?'warehouse clearance':'pending',
  })),{id:'e',type:'end',outcome:''}];
  const longGraph={nodes:longSteps,edges:longSteps.slice(1).map((step,i)=>({from:longSteps[i].id,to:step.id}))};
  assert.equal((await api(otherTab,base+'drafts',{definition:longName,revision:0,graph:longGraph})).status,200);
  await otherTab.reload();
  await button(otherTab.getByRole('table',{name:'Workflow definitions'}).getByRole('row').filter({has:otherTab.getByRole('heading',{name:longName,exact:true})}),'Edit').click();
  const mapButton=button(otherTab,'Step map');
  const map=otherTab.getByRole('region',{name:'Step map',exact:true});
  const stepsViewport=otherTab.getByRole('region',{name:'Workflow steps'});
  const selectionVisible=()=>stepsViewport.evaluate(el=>{
    const card=el.querySelector('.node[aria-pressed="true"]').getBoundingClientRect();
    const bounds=el.getBoundingClientRect();
    return card.top>=bounds.top-1 && card.bottom<=bounds.bottom+1;
  });
  await mapButton.press('Enter');
  const findStep=map.getByRole('searchbox',{name:'Find a step'});
  assert.ok(await findStep.evaluate(el=>el===document.activeElement));
  await findStep.fill('absent step');
  await map.getByText('0 matching steps').waitFor();
  await findStep.fill('#12');
  await map.getByText('1 matching step').waitFor();
  await findStep.press('Enter');
  assert.equal(await otherTab.locator(':focus').getAttribute('data-step-id'),'field-10');
  await mapButton.click();
  await findStep.fill(' WAREHOUSE clearance ');
  await map.getByText('1 matching step').waitFor();
  await map.getByRole('button',{name:/124\. Record a value.*warehouse clearance/}).press('Enter');
  assert.equal(await otherTab.getByLabel('Field',{exact:true}).inputValue(),'inventory 123');
  assert.equal(await otherTab.locator(':focus').getAttribute('data-step-id'),'field-122');
  assert.ok(await selectionVisible());
  await mapButton.click();
  const slider=map.getByRole('slider',{name:'Navigate workflow steps'});
  await slider.press('End');
  assert.equal(await slider.getAttribute('aria-valuetext'),'Step 128 of 128, Outcome');
  await slider.press('Home');
  assert.equal(await slider.getAttribute('aria-valuetext'),'Step 1 of 128, Request received');
  await otherTab.setViewportSize({width:375,height:760});
  await button(otherTab,'Steps').click();
  const track=await slider.boundingBox();
  await slider.click({position:{x:track.width/2,y:track.height-1}});
  assert.equal(await slider.getAttribute('aria-valuetext'),'Step 128 of 128, Outcome');
  assert.ok(await selectionVisible());
  await findStep.fill('warehouse');
  assert.ok(await otherTab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await accessibility(otherTab,'Mobile workflow step map');
  await findStep.press('Escape');
  assert.ok(await mapButton.evaluate(el=>el===document.activeElement));
  await stepsViewport.evaluate(el=>{el.scrollTop=0;});
  await button(otherTab,'Workflow tools').click();
  await button(otherTab,'Validate').click();
  await button(otherTab,'Step 128 · Outcome').click();
  await otherTab.locator('.inspector').waitFor();
  assert.equal(await otherTab.locator(':focus').textContent(),'Outcome');
  await button(otherTab,'Steps').click();
  await stepsViewport.locator('.node[aria-pressed=true]').scrollIntoViewIfNeeded();
  assert.ok(await selectionVisible());
  assert.equal(await button(otherTab,'Save draft').isDisabled(),true);
  assert.equal((await api(otherTab,base+'studio')).data.drafts.find(d=>d.definition===longName).revision,1);
  await otherTab.close();
  assert.equal((await api(admin,base+'drafts',{definition:pickup,revision:0,graph})).status,200);
  assert.equal((await api(admin,base+'publish',{definition:pickup,revision:1})).status,200);
  const card=requester.locator('.service-list article').filter({has:requester.getByRole('heading',{name:pickup,exact:true})});
  await card.getByRole('button',{name:'Request with files'}).click();
  await button(requester,'Review request').click();
  await review.getByText('No attachments',{exact:true}).waitFor();
  assert.equal(await review.getByRole('heading',{name:'Answers'}).count(),0);
  await button(requester,'Edit request').click();
  requester.once('dialog',dialog=>dialog.accept());
  await button(requester,'Discard draft').click();
  await button(requester,'Request '+pickup).click();
  await requester.getByText('Pickup confirmed',{exact:true}).waitFor();
  await requester.getByRole('heading',{name:'Request progress',exact:true}).waitFor();
  await button(requester,'Hide progress').click();
  await requester.getByRole('heading',{level:1}).scrollIntoViewIfNeeded();
  await capture(requester,'requester-home');
  // Assign two separate services to exercise opening the specific row from Home.
  const owner=(await api(admin,'/api/auth/get-session')).data.user;
  for(const definition of ['Employee onboarding','Facilities repair']){
    const graph={nodes:[{id:'start',type:'start'},{id:'work',type:'humanTask',assignee:owner.id,instructions:'Review '+definition.toLowerCase()+'.'},
      {id:'end',type:'end',outcome:'Confirmed'}],edges:[{from:'start',to:'work'},{from:'work',to:'end'}]};
    assert.equal((await api(admin,base+'drafts',{definition,revision:0,graph})).status,200);
    assert.equal((await api(admin,base+'publish',{definition,revision:1})).status,200);
    assert.equal((await api(requester,base+'start',{definition,version:1,key:randomUUID()})).status,200);
  }
  const overview=await admin.context().newPage();
  await overview.goto(origin+'/workspace?'+new URLSearchParams({role:'designer',workspace:workspace.tenant}));
  await overview.getByRole('img',{name:/submitted.*completed over/}).waitFor();
  const work=overview.locator('.home-work');
  await work.getByRole('button',{name:/Facilities repair/}).waitFor();
  await capture(overview,'workflow-overview');
  await work.getByRole('button',{name:/Employee onboarding/}).click();
  await overview.locator('.work-detail').getByRole('heading',{name:'Employee onboarding',exact:true}).waitFor();
  await button(overview,'Home').click();
  await overview.getByLabel('Reporting period').waitFor();
  await overview.setViewportSize({width:375,height:760});
  await accessibility(overview,'Mobile Home');
  assert.ok(await overview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Mobile Home fits the viewport');
  await overview.setViewportSize({width:1536,height:900});
  await button(overview,'Request Software').click();
  assert.equal(await overview.getByRole('searchbox',{name:'Find a service'}).inputValue(),'software');
  await button(overview,'Assets').click();
  await overview.getByRole('heading',{level:1,name:'Assets'}).waitFor();
  await button(overview,'New Request').click();
  await overview.getByRole('heading',{level:1,name:'New request'}).waitFor();
  for(let i=0;i<10;i++){
    assert.equal((await api(requester,base+'start',{definition:'Employee onboarding',version:1,key:randomUUID()})).status,200);
  }
  await button(overview,'My work').click();
  await overview.locator('.metric').filter({hasText:'Assigned to me'}).getByText('12',{exact:true}).waitFor();
  await overview.getByLabel('Sort assigned work').selectOption('Service name');
  await overview.getByLabel('Assigned service').selectOption('Facilities repair');
  await button(overview,'Clear filters').click();
  const pages=overview.getByRole('navigation',{name:'Assigned work pages'});
  await pages.getByText('1–10 of 12',{exact:true}).waitFor();
  await button(pages,'Next').click();
  await pages.getByText('11–12 of 12',{exact:true}).waitFor();
  assert.equal(await overview.locator(':focus').getAttribute('id'),'assigned-tasks');
  assert.equal(await overview.locator('.queue-item').count(),2);
  await overview.getByLabel('Assigned service').selectOption('Facilities repair');
  await overview.getByRole('region',{name:'Task details'}).getByRole('heading',{name:'Facilities repair',exact:true}).waitFor();
  assert.equal(await overview.locator('.queue-item').count(),1);
  await button(overview,'View handoff').click();
  await overview.getByLabel('Internal note',{exact:true}).waitFor();
  await overview.locator('.queue-item').first().click();
  await overview.setViewportSize({width:375,height:760});
  await overview.locator('.work-detail').waitFor();
  await accessibility(overview,'Mobile provider handoff');
  assert.ok(await overview.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Provider handoff fits mobile viewport');
  await overview.close();
  await requester.getByRole('link',{name:'My requests',exact:true}).click();
  assert.equal(await requester.locator(':focus').getAttribute('id'),'my-requests');
  await requester.setViewportSize({ width: 375, height: 760 });
  await accessibility(requester, 'Requester mobile');
  assert.ok(
    await requester.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    'Mobile page fits the viewport'
  );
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
