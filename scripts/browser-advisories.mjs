import AxeBuilder from '@axe-core/playwright';
import {launchBrowser} from './browser-launch.mjs';
import {randomUUID,randomBytes} from 'node:crypto';
import {submitSignup} from './browser-signup.mjs';
import {row,unfold} from './browser-parts.mjs';
import assert from 'node:assert/strict';
const dir=process.env.NOUNIQ_PUBLIC_EVIDENCE?process.env.NOUNIQ_PUBLIC_EVIDENCE+'/':'';
const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321';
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
 await p.goto(origin+'/login');await btn(p,'I am new here').click();
 await p.getByLabel('Your name',{exact:true}).fill(name);
 await p.getByRole('textbox',{name:'Work email',exact:true}).fill('test-'+randomUUID()+'@example.test');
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
   const review=btn(page,'Ask for Printer repair');
   assert.ok(await review.evaluate(el=>{
     const box=el.getBoundingClientRect(),card=el.closest('section')?.getBoundingClientRect();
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
   await p.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:p===a?'manager':'initiator',view:p===a?'Guides':view}));
 }
 // One form writes all three kinds. The words of its boxes change with the kind.
 const words={incident:['Something is broken','What happens?','What must people do?'],maintenance:['We plan work','What do you plan?','What must people know?'],
   guide:['How to do it','What does it explain?','Write the steps']};
 const form=a.getByRole('region',{name:/^(Tell people something|Change it)$/});
 const text=kind=>form.getByRole('textbox',{name:words[kind][2],exact:true});
 async function editor(kind,title,body){
   await btn(form,words[kind][0]).click();
   await form.getByRole('combobox',{name:'Who sees it?'}).selectOption(definition);
   await form.getByLabel(words[kind][1],{exact:true}).fill(title);await text(kind).fill(body);
 }
 async function change(title){
   if(!new URL(a.url()).searchParams.get('q'))await row(a,title).click();
   await btn(a,'Change it').click();
 }
 await visit(a);await editor('incident',title,'Use the east copier until the queue recovers.');
 await accessibility(a,'Manager update editor');
 await narrow(a,text('incident'),'notice-editor');
 await response(a,'service-board',btn(a,'Show it now'));
 await row(a.getByRole('region',{name:'News',exact:true}),title).waitFor();
 await visit(r,'New Request');
 await btn(r,'Anything else').click();
 await r.getByLabel('Say it in a few words',{exact:true}).fill('Cannot print');
 await r.getByLabel('Tell us more',{exact:true}).fill('Private notes about the copier');
 const matches=r.getByRole('region',{name:'These can be faster'});
 await unfold(matches,'Print queue offline');
 await response(r,'service-updates',btn(matches,'Tell me when it changes'));
 await btn(matches,'Stop telling me').waitFor();
 await response(r,'service-updates',btn(matches,'This helped'));
 await matches.getByRole('button',{name:'This helped',exact:true,pressed:true}).waitFor();
 await accessibility(r,'Suggested service and incident');
 if(dir)await matches.screenshot({path:dir+'suggested-service.png'});
 await narrow(r,btn(matches,'Stop telling me'),'notice-reader');
 const {id}=await response(r,'general-draft',btn(matches,'Ask for '+definition));
 await r.waitForURL('**draft='+id);await r.getByText(/Print queue offline/).first().waitFor();await r.getByText(definition,{exact:true}).first().waitFor();
 const drafts=(await api(r,base+'request-catalog')).drafts;
 assert.equal(drafts.length,2);
 // The form and its news are on one page. There is no separate review step.
 await btn(r,'Send request').waitFor();
 await r.getByText(/Print queue offline/).first().waitFor();
 const {run}=await response(r,'intake/submit',btn(r,'Send request'));
 await r.waitForURL('**request='+run);
 await r.getByText(/Print queue offline/).first().waitFor();
 await r.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:'My requests',draft:drafts.find(d=>d.id!==id).id}));
 await r.waitForFunction(()=>Array.from(document.querySelectorAll('textarea,input')).some(x=>x.value==='Private notes about the copier'));
 console.log('Verified eligible title matching, feedback, following, review, submission, progress and original draft recovery.');
 await visit(a);await row(a,title).click();await a.getByText('1 person follows this.').waitFor();
 await change(title);await form.getByRole('combobox',{name:'What now?'}).selectOption('resolved');
 await text('incident').fill('Printing has resumed.');
 await response(a,'service-board',btn(a,'Say it is fixed'));
 await row(a,title).click();
 await unfold(a.getByRole('main'),'Older versions, 2');
 await a.getByRole('listitem').getByText('Printing has resumed.',{exact:true}).waitFor();
 await a.getByRole('listitem').getByText('Use the east copier until the queue recovers.',{exact:true}).waitFor();
 await accessibility(a,'Publication history');
 if(dir)await a.screenshot({path:dir+'publication-history.png'});
 // The person asked for news. It waits on the first page.
 await visit(r,'Overview');
 const alerts=r.getByRole('region',{name:'What you must know'});
 await alerts.getByText(/Print queue offline.*It is fixed\. Printing has resumed\./).waitFor();
 await response(r,'service-updates',btn(alerts,'I have seen this'));
 await alerts.waitFor({state:'hidden'});
 await visit(r,'Help');
 await r.getByText(/Print queue offline.*It is fixed\. Printing has resumed\./).waitFor();
 await response(r,'service-updates',btn(r,'Stop telling me'));
 await btn(r,'Tell me when it changes').waitFor();
 await visit(a);await editor('guide','Clear a paper jam','Open the purple latch.');
 await response(a,'service-board',btn(a,'Show it now'));
 await editor('maintenance','Scheduled upgrade','Wait for the restart.');
 // The boxes show the time of the person. The browser runs on the same clock as this script.
 const local=h=>{const d=new Date(Date.now()+h*3600000);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
 for(const [name,h] of [['It starts',1],['It ends',3]])await form.getByLabel(name,{exact:true}).fill(local(h));
 await response(a,'service-board',btn(a,'Show it now'));
 await visit(r,'Services');await r.getByRole('textbox',{name:'What do you need?',exact:true}).fill('purple latch');
 await r.getByText(/Clear a paper jam/).first().click();await r.getByText('Open the purple latch.',{exact:true}).waitFor();
 await r.getByText(/Scheduled upgrade/).first().click();
 await r.getByText('Wait for the restart.',{exact:true}).waitFor();
 await narrow(r,r.getByText('Wait for the restart.',{exact:true}),'maintenance');
 await accessibility(r,'Catalog with maintenance and guidance');
 await visit(a);await change(title);await form.getByRole('combobox',{name:'What now?'}).selectOption('withdrawn');
 await response(a,'service-board',btn(a,'Take it away'));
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
   const progress=r.url();
   await visit(r,'My requests');await r.getByRole('button',{name:/^Not sent, 1/}).click();
   const unsent=r.getByRole('main');
   await r.getByRole('searchbox',{name:'Find a request'}).fill('Cannot print');
   await btn(unsent,'Finish Cannot print').waitFor();
   await r.getByRole('searchbox',{name:'Find a request'}).fill('A request that is not there');
   await unsent.getByText('No unsent request matches.',{exact:true}).waitFor();
   await accessibility(r,'Unsent requests and their search');
   await r.goto(progress);
   await r.getByText('How was our help?',{exact:true}).first().click();
   const survey=r.getByRole('region',{name:'How was our help?'});
   const satisfaction=survey.getByLabel('How is the result?',{exact:true});
   const ease=survey.getByLabel('How easy was it to get help?',{exact:true});
   await satisfaction.selectOption('4');assert.ok(await btn(survey,'Send').isDisabled());
   await ease.selectOption('3');await btn(survey,'Send').click();
   await survey.getByText('Thank you. We have your answers.',{exact:true}).waitFor();
   await r.reload();await r.getByText('What you said about our help',{exact:true}).click();
   assert.equal(await satisfaction.inputValue(),'4');
   await satisfaction.selectOption('5');await btn(survey,'Send').click();
   await survey.getByText('Thank you. We have your answers.',{exact:true}).waitFor();
   await btn(survey,'Take them away').click();await btn(survey,'Take them away').click();
   await survey.getByText('Your answers are gone.',{exact:true}).waitFor();
   assert.equal(await ease.inputValue(),'');
   await satisfaction.selectOption('5');await ease.selectOption('5');
   await btn(survey,'Send').click();await survey.getByText('Thank you. We have your answers.',{exact:true}).waitFor();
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
   await a.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'manager',view:'Ratings'}));
   await a.getByText(/says? it is easy|say easy|it is hard/).first().waitFor();
   const report=await unfold(a.getByRole('main'),'First answers, results and drafts');
   await report.getByText('67%',{exact:true}).waitFor();
   await report.getByLabel('Who asked').selectOption('Portal');
   await report.getByText('No request matches.',{exact:true}).waitFor();
   await report.getByLabel('Who asked').selectOption('Workspace');
   await a.getByRole('combobox',{name:'Show',exact:true}).selectOption('7');
   const activity=report.getByRole('region',{name:'Requests that people started to write'});
   await activity.waitFor();
   assert.deepEqual(await activity.locator('tbody tr').first().locator('td').allTextContents(),['2','1','0','1','0']);
   await report.getByRole('searchbox',{name:'Find a service'}).fill('Printer');
   await report.getByText('67%',{exact:true}).waitFor();
   const downloaded=a.waitForEvent('download');await btn(report,'Download the numbers').click();
   const csv=await downloaded;
   const lines=(await (await import('node:fs/promises')).readFile(await csv.path(),'utf8')).split('\r\n');
   assert.equal(lines.length,2);assert.ok(lines[1].startsWith('7,"Workspace","Printer repair",4,3,'));
   assert.ok(lines[1].endsWith(',1,3,0,0,3,67,3'));assert.ok(!lines[1].includes(run));
   if(dir)await csv.saveAs(dir+'experience.csv');
   await report.getByRole('searchbox',{name:'Find a service'}).fill('');
   await report.getByText(/1 waits for a first answer/).click();
   await btn(report,'Look at number '+waiting.slice(0,8)).waitFor();
   await accessibility(a,'Response report and drill down');
   if(dir)await report.screenshot({path:dir+'experience.png'});
   await a.getByText('Cards',{exact:true}).first().click();
   await report.locator('.card').first().waitFor();
   await narrow(a,btn(report,'Look at number '+waiting.slice(0,8)),'experience-cards');
   await btn(report,'Look at number '+waiting.slice(0,8)).click();
   await a.getByRole('region',{name:'About this request'}).waitFor();assert.equal(new URL(a.url()).searchParams.get('q'),waiting);
   console.log('Verified personal draft search and filters, score editing and removal, response drill down, feedback threshold, channels, dates, cards and CSV.');
 }
 assert.deepEqual(errors,[]);
 console.log('Verified publication, resolution, unread changes, scheduling, knowledge search, withdrawal, both themes and 320px.');
} catch(e){if(current&&dir)await current.screenshot({path:dir+'advisories-debug.png'});throw e;}finally{await browser.close();}
