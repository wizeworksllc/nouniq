import AxeBuilder from '@axe-core/playwright';
import {launchBrowser} from './browser-launch.mjs';
import {randomUUID,randomBytes} from 'node:crypto';
import {submitSignup} from './browser-signup.mjs';
import assert from 'node:assert/strict';
const dir=process.env.NOUNIQ_PUBLIC_EVIDENCE?process.env.NOUNIQ_PUBLIC_EVIDENCE+'/':'';
const origin='http://localhost:4321';
const browser=await launchBrowser();
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
let current;
const errors=[];
async function api(p,path,data,status=200){
 const r=await p.request.fetch(origin+path,{method:data?'POST':'GET',data,headers:{Origin:origin}});
 assert.equal(r.status(),status,path+' '+r.status());return r.json();
}
async function signup(name){
 const context=await browser.newContext({viewport:{width:1280,height:880}});const p=await context.newPage();current=p;
 p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12500);
 await p.goto(origin+'/login');await btn(p,'Create an account').click();
 await p.getByLabel('Name',{exact:true}).fill(name);
 await p.getByLabel('Email',{exact:true}).fill('test-'+randomUUID()+'@example.test');
 await p.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('hex'));
 await submitSignup(p);await p.waitForURL('**/workspace');return p;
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
  await page.evaluate(async theme=>{
    document.documentElement.dataset.theme=theme;
    await new Promise(resolve=>requestAnimationFrame(resolve));
    for(const transition of document.getAnimations())if(transition instanceof CSSTransition)transition.finish();
  },original);
}
async function response(page,route,button){
 const saved=page.waitForResponse(r=>r.url().endsWith('/'+route)&&r.request().method()==='POST');
 await button.click();const res=await saved;assert.ok(res.ok(),route+' '+res.status());return res.json();
}
async function narrow(page,subject,file){
 await page.mouse.move(1,1);await page.setViewportSize({width:320,height:760});
 await subject.scrollIntoViewIfNeeded();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),file+' overflow');
 if(file==='notice-reader'){
   const review=btn(page,'Save draft and review Printer repair');
   assert.ok(await review.evaluate(el=>{
     const box=el.getBoundingClientRect(),card=el.closest('.card')?.getBoundingClientRect();
     return card&&box.left>=card.left&&box.right<=card.right&&el.scrollWidth<=el.clientWidth+1;
   }),'The review action must fit inside its card');
 }
 if(dir)await page.screenshot({path:dir+file+'.png'});
 await page.setViewportSize({width:1280,height:880});
}
try{
 const a=await signup('Service lead'),r=await signup('Staff member');
 const {tenant}=await api(a,'/api/workspaces',{title:'Service updates',key:randomUUID()});
 const base='/api/tenants/'+tenant+'/',definition='Printer repair',title='Print queue offline';
 const {code}=await api(a,base+'invites',{role:'initiator'});await api(r,'/api/workspaces/join',{code});
 const assignee=(await api(a,'/api/auth/get-session')).user.id;
 const nodes=[{id:'s',type:'start',searchPhrases:'Cannot print'},{id:'repair',type:'humanTask',assignee,instructions:'Check printer'},
   {id:'e',type:'end',outcome:'Repaired'}];
 await api(a,base+'drafts',{definition,revision:0,graph:{nodes,edges:[{from:'s',to:'repair'},{from:'repair',to:'e'}]}});
 await api(a,base+'publish',{definition,revision:1});
 async function visit(p,view=''){
   current=p;await p.bringToFront();
   await p.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:p===a?'manager':'initiator',view}));
   if(p===a)await p.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Service updates'});
   if(p===a)await p.getByText('Service updates and guides',{exact:true}).click();
 }
 const field=name=>name==='Guidance for requesters'?board.locator('textarea'):['Visibility','Affected service','Update type'].includes(name)?a.getByRole('combobox',{name,exact:true}):a.getByLabel(name,{exact:true});
 const board=a.locator('#service-board');
 async function editor(kind,title,body){
   await btn(a,'New service update').click();
   await field('Affected service').selectOption({label:definition});await field('Update type').selectOption(kind);
   await field('Update title').fill(title);await field('Guidance for requesters').fill(body);
 }
 await visit(a);await editor('incident',title,'Use the east copier until the queue recovers.');
 await accessibility(a,'Manager update editor');
 await narrow(a,field('Guidance for requesters'),'notice-editor');
 await response(a,'service-board',btn(a,'Publish update'));
 await btn(a,'Edit '+title).waitFor();
 await visit(r,'New Request');
 await r.getByRole('button',{name:'General request',exact:true}).click();
 await r.getByLabel('Request title',{exact:true}).fill('Cannot print');
 await r.getByLabel('What needs to happen?',{exact:true}).fill('Private notes about the copier');
 const matches=r.getByRole('region',{name:'Suggested services'});
 await matches.getByText(/Print queue offline/).first().click();
 await response(r,'service-updates',btn(matches,'Follow'));
 await btn(matches,'Unfollow').waitFor();
 await response(r,'service-updates',btn(matches,'Helpful'));
 await matches.getByRole('button',{name:'Helpful',exact:true,pressed:true}).waitFor();
 await accessibility(r,'Suggested service and incident');
 if(dir)await matches.screenshot({path:dir+'suggested-service.png'});
 await narrow(r,btn(matches,'Unfollow'),'notice-reader');
 const {id}=await response(r,'general-draft',btn(matches,'Save draft and review '+definition));
 await r.waitForURL('**draft='+id);await r.getByText(/Print queue offline/).first().waitFor();await r.getByText(definition,{exact:true}).first().waitFor();
 const drafts=(await api(r,base+'request-catalog')).drafts;
 assert.equal(drafts.length,2);
 await btn(r,'Review request').click();
 await r.getByRole('heading',{name:'Review your request'}).waitFor();
 await r.getByText(/Print queue offline/).first().waitFor();
 const {run}=await response(r,'intake/submit',btn(r,'Submit request'));
 await r.waitForURL('**request='+run);
 await r.getByText(/Print queue offline/).first().waitFor();
 await r.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:'My requests',draft:drafts.find(d=>d.id!==id).id}));
 await r.waitForFunction(()=>Array.from(document.querySelectorAll('textarea,input')).some(x=>x.value==='Private notes about the copier'));
 console.log('Verified eligible title matching, feedback, following, review, submission, progress and original draft recovery.');
 await visit(a);await board.getByText(/1 following/).first().waitFor();
 await btn(a,'Edit '+title).click();await field('Visibility').selectOption('resolved');
 await field('Guidance for requesters').fill('Printing has resumed.');
 await response(a,'service-board',btn(a,'Publish resolution'));
 await board.getByText('Revision history (2)',{exact:true}).click();
 await board.getByText('Printing has resumed.',{exact:true}).waitFor();
 await a.getByText('Cards',{exact:true}).first().click();
 await board.locator('.card').filter({hasText:title}).first().waitFor();
 await a.getByText('Table',{exact:true}).first().click();
 await board.locator('table').waitFor();
 await board.getByText('Revision history (2)',{exact:true}).click();
 await accessibility(a,'Publication history');
 if(dir)await board.screenshot({path:dir+'publication-history.png'});
 await visit(r);
 const alerts=r.getByRole('region',{name:'Service alerts'});
 await alerts.getByText(/New update/).first().click();
 await alerts.getByText('Printing has resumed.',{exact:true}).waitFor();
 await response(r,'service-updates',btn(alerts,'Mark read'));
 await btn(alerts,'Mark read').waitFor({state:'hidden'});
 await response(r,'service-updates',btn(alerts,'Unfollow'));
 await btn(alerts,'Follow').waitFor();
 await visit(a);await editor('guide','Clear a paper jam','Open the purple latch.');
 await response(a,'service-board',btn(a,'Publish update'));
 await editor('maintenance','Scheduled upgrade','Wait for the restart.');
 for(const [name,h] of [['Starts (UTC)',1],['Ends (UTC)',3]])await field(name).fill(new Date(Date.now()+h*3600000).toISOString().slice(0,16));
 await response(a,'service-board',btn(a,'Publish update'));
 await visit(r,'Services');await r.getByLabel('Find a service',{exact:true}).fill('purple latch');
 await r.getByText(/Clear a paper jam/).first().click();await r.getByText('Open the purple latch.',{exact:true}).waitFor();
 await r.getByText(/Scheduled upgrade/).first().click();
 await r.getByText('Wait for the restart.',{exact:true}).waitFor();
 await narrow(r,r.getByText('Wait for the restart.',{exact:true}),'maintenance');
 await accessibility(r,'Catalog with maintenance and guidance');
 await visit(a);await btn(a,'Edit '+title).click();await field('Visibility').selectOption('withdrawn');
 await response(a,'service-board',btn(a,'Confirm withdrawal'));
 await visit(r,'Services');await r.getByText(/Clear a paper jam/).first().waitFor();
 assert.equal(await r.getByText(/Print queue offline/).count(),0);
 {
   async function finish(run){
     for(let n=0;n<60;n++){
       if((await api(a,base+'history/'+run)).state==='waiting')break;
       await new Promise(done=>setTimeout(done,250));
     }
     await api(a,base+'tasks/'+run+'/repair/complete',{revision:1});
     for(let n=0;n<60;n++){
       if((await api(a,base+'history/'+run)).state==='completed')return;
       await new Promise(done=>setTimeout(done,250));
     }
     throw Error('Expected a closed repair');
   }
   await finish(run);
   current=r;await r.bringToFront();
   await r.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:'My requests',request:run}));
   const draftsPanel=r.getByRole('region',{name:'Unfinished requests',exact:true});
   await draftsPanel.getByLabel('Find a draft').fill('Cannot print');
   await btn(draftsPanel,'Resume Cannot print').waitFor();
   await draftsPanel.getByLabel('Draft status').selectOption('Inactive for 7 days');
   await draftsPanel.getByText(/No matching results/).waitFor();
   await draftsPanel.getByLabel('Draft status').selectOption('');
   await r.getByText('Rate this service',{exact:true}).click();
   const survey=r.getByRole('region',{name:'Service feedback'});
   const satisfaction=survey.getByLabel('How satisfied were you with the outcome?',{exact:true});
   const ease=survey.getByLabel('How easy was it to get help?',{exact:true});
   await satisfaction.selectOption('4');assert.ok(await btn(survey,'Save ratings').isDisabled());
   await ease.selectOption('3');await btn(survey,'Save ratings').click();
   await survey.getByText('Ratings saved.',{exact:true}).waitFor();
   await r.reload();await r.getByText('Your service ratings',{exact:true}).click();
   assert.equal(await satisfaction.inputValue(),'4');
   await satisfaction.selectOption('5');await btn(survey,'Save ratings').click();
   await survey.getByText('Ratings saved.',{exact:true}).waitFor();
   await btn(survey,'Remove ratings').click();await btn(survey,'Confirm removal').click();
   await survey.getByText('Ratings removed.',{exact:true}).waitFor();
   assert.equal(await ease.inputValue(),'');
   await satisfaction.selectOption('5');await ease.selectOption('5');
   await btn(survey,'Save ratings').click();await survey.getByText('Ratings saved.',{exact:true}).waitFor();
   await accessibility(r,'Requester survey and draft search');
   await narrow(r,ease,'service-rating');
   const third=await signup('Another requester');
   const invite=await api(a,base+'invites',{role:'initiator'});await api(third,'/api/workspaces/join',{code:invite.code});
   for(const p of [a,third]){
     const request=await api(p,base+'start',{definition,version:1,key:randomUUID()});
     await finish(request.run);
     await api(p,base+'requests/rate',{run:request.run,revision:0,satisfaction:p===a?1:4,ease:2});
   }
   const waiting=(await api(r,base+'start',{definition,version:1,key:randomUUID()})).run;
   current=a;await a.bringToFront();
   await a.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'manager',view:'Reports'}));
   await a.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Experience'});
   if(await btn(a,'View service report').count())await btn(a,'View service report').click();
   await a.getByText('Request experience and ratings',{exact:true}).click();
   const report=a.getByRole('region',{name:'Request experience',exact:true});
   await report.getByText('67%',{exact:true}).waitFor();
   await report.getByLabel('Request channel').selectOption('Portal');
   await report.getByText('No requests match this period and filter.',{exact:true}).waitFor();
   await report.getByLabel('Request channel').selectOption('Workspace');
   await a.getByLabel('Performance period',{exact:true}).selectOption('7');
   const activity=report.getByRole('region',{name:'Draft activity'});
   await activity.waitFor();
   assert.deepEqual(await activity.locator('tbody tr').first().locator('td').allTextContents(),['2','1','0','1','0']);
   await report.getByLabel('Find service or topic').fill('Printer');
   await report.getByText('67%',{exact:true}).waitFor();
   const downloaded=a.waitForEvent('download');await btn(report,'Download experience CSV').click();
   const csv=await downloaded;
   const lines=(await (await import('node:fs/promises')).readFile(await csv.path(),'utf8')).split('\r\n');
   assert.equal(lines.length,2);assert.ok(lines[1].startsWith('7,"Workspace","Printer repair",4,3,'));
   assert.ok(lines[1].endsWith(',1,3,0,0,3,67,3'));assert.ok(!lines[1].includes(run));
   if(dir)await csv.saveAs(dir+'experience.csv');
   await report.getByLabel('Find service or topic').fill('');
   await report.getByText(/Awaiting response .*1/).first().click();
   await btn(report,'Review '+waiting.slice(0,8)).waitFor();
   await accessibility(a,'Response report and drill down');
   if(dir)await report.screenshot({path:dir+'experience.png'});
   await a.getByText('Cards',{exact:true}).first().click();
   await report.locator('.card').first().waitFor();
   await narrow(a,btn(report,'Review '+waiting.slice(0,8)),'experience-cards');
   await btn(report,'Review '+waiting.slice(0,8)).click();
   await btn(a,'Show all work').waitFor();assert.equal(new URL(a.url()).searchParams.get('q'),waiting);
   console.log('Verified personal draft search and filters, score editing and removal, response drill down, feedback threshold, channels, dates, cards and CSV.');
 }
 assert.deepEqual(errors,[]);
 console.log('Verified publication, resolution, unread changes, scheduling, knowledge search, withdrawal, both themes and 320px.');
} catch(e){if(current&&dir)await current.screenshot({path:dir+'advisories-debug.png'});throw e;}finally{await browser.close();}
