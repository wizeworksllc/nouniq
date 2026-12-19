// A fresh workspace owner can exercise every step with the roles granted at creation.
import {submitSignup} from './browser-signup.mjs';
import {launchBrowser} from './browser-launch.mjs';
import AxeBuilder from '@axe-core/playwright';
import {randomBytes,randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {join} from 'node:path';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321';
if(!/^http:\/\/localhost:\d+$/.test(origin))throw Error('Use a localhost test workspace');
const browser=await launchBrowser();
const context=await browser.newContext({viewport:{width:320,height:740},reducedMotion:'reduce'});
const page=await context.newPage();
page.setDefaultTimeout(15000);
const faults=[];
page.on('pageerror',error=>faults.push(error.message));
const button=(name,owner=page)=>owner.getByRole('button',{name,exact:true});
async function activate(item){
  await item.focus();
  assert.ok(await item.evaluate(el=>document.activeElement===el));
  await item.press('Enter');
}
async function api(path,data){
  const result=await page.request.fetch(origin+path,{method:data?'POST':'GET',headers:{Origin:origin},data});
  assert.ok(result.ok(),path+' returned '+result.status());
  return result.json();
}
async function inspect(name,focus){
  // Animation frames and accessibility evaluation can stall on an occluded test page.
  // Fail the scenario with its location instead of waiting indefinitely.
  let watchdog;
  try{
    await Promise.race([scan(name,focus),new Promise((_,reject)=>{
      watchdog=setTimeout(()=>reject(Error('Timed out checking both themes for '+name)),60000);
    })]);
  }finally{clearTimeout(watchdog);}
}
async function scan(name,focus){
  await page.bringToFront();
  await focus.scrollIntoViewIfNeeded();
  for(const theme of ['light','dark']){
    console.log('Checking '+name+' in '+theme);
    await page.evaluate(async value=>{
      document.documentElement.dataset.theme=value;
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      const transitions=document.getAnimations().filter(x=>x instanceof CSSTransition);
      for(const transition of transitions)transition.finish();
      await new Promise(requestAnimationFrame);
    },theme);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' page overflow');
    const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(results.violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary])]),[],name+' '+theme);
    if(process.env.NOUNIQ_SCREENSHOTS&&theme==='light'){
      await focus.evaluate(el=>el.scrollIntoView({block:'center'}));
      await page.screenshot({path:join(process.env.NOUNIQ_SCREENSHOTS,name+'.png'),animations:'disabled'});
    }
  }
  await page.evaluate(()=>document.documentElement.dataset.theme='light');
  console.log('Passed 320px light and dark checks for '+name);
}
try{
  await page.goto(origin+'/login');
  await activate(button('Create an account'));
  await page.getByLabel('Name',{exact:true}).fill('Jordan Lane');
  await page.getByLabel('Email',{exact:true}).fill('queue-'+randomUUID()+'@example.test');
  await page.getByLabel('Password',{exact:true}).fill(randomBytes(26).toString('hex'));
  await submitSignup(page);
  await page.getByLabel('Workspace name').fill('Queue walkthrough');
  await activate(button('Create workspace'));
  await page.getByRole('heading',{name:/Workflows that keep/}).waitFor();
  const {tenant:workspace}=(await api('/api/workspaces'))[0],base='/api/tenants/'+workspace+'/';
  const open=(role,view='',params={})=>page.goto(origin+'/workspace?'+new URLSearchParams({workspace,role,view,...params}));
  const {id:team}=await api(base+'organization/team',{name:'Workplace support'});
  const [{actor}]=await api(base+'providers');
  await api(base+'organization/member',{team,actor,enabled:true});
  await activate(button('New Request'));
  await activate(button('Equipment or asset'));
  const subject='Reception display';
  await page.getByLabel('Request title').fill(subject);
  await page.getByLabel('What needs to happen?').fill('The monitor loses power during calls.');
  await inspect('equipment-entry',page.getByLabel('Request title'));
  const submitted=page.waitForResponse(r=>r.url().endsWith('/general-request')&&r.request().method()==='POST');
  await activate(button('Submit request'));
  const {run}=await (await submitted).json();
  assert.ok(run);
  await open('manager','Reports');
  await page.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Assignment queue'});
  const row=page.locator('article.row').filter({has:page.getByRole('heading',{name:subject,exact:true})});
  await activate(button('Assign to team',row));
  await row.getByLabel('Receiving team').selectOption(team);
  await row.getByLabel('Handoff instructions').fill('Check the cable and confirm stable power.');
  await inspect('team-handoff',row.getByLabel('Receiving team'));
  await activate(button('Send to team queue',row));await button('Change team',row).waitFor();await page.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Capacity'});
  const capacity=page.getByRole('region',{name:'Capacity by team',exact:true});
  await capacity.focus();
  assert.ok(await capacity.evaluate(el=>el===document.activeElement));
  const teamRow=capacity.locator('tbody tr').first();
  await teamRow.waitFor();
  // SilicaUI stacks the six cells on a narrow screen. All values and
  // headers must remain available without a horizontal scroll gesture.
  assert.equal(await teamRow.locator('th,td').count(),6);
  assert.ok(await capacity.evaluate(el=>{
    const bounds=el.getBoundingClientRect();
    return [...el.querySelectorAll('tbody th,tbody td')].every(cell=>{
      const rect=cell.getBoundingClientRect();
      return rect.width>0&&rect.height>0&&rect.left>=bounds.left-1&&rect.right<=bounds.right+1;
    });
  }));
  assert.deepEqual(await teamRow.locator('td').evaluateAll(cells=>cells.map(c=>c.dataset.label)),
    ['Open tasks','Unclaimed','Provider allocations','Task slots','Load']);
  
  
  await page.getByRole('combobox',{name:/^(Work area|Report or queue)$/}).selectOption({label:'Assignment queue'});
  await page.getByLabel('Find assignment').fill('Reception');
  const views=page.locator('details.saved-views');
  await activate(views.locator('summary'));
  const name='Front desk equipment';
  await views.getByLabel('View name').fill(name);
  await activate(button('Save current view',views));
  await button(name,views).waitFor();
  await inspect('private-views',button(name,views));
  await page.reload();
  await activate(views.locator('summary'));
  await activate(button(name,views));
  assert.equal(await page.getByLabel('Find assignment').inputValue(),'Reception');
  const definition='Office checks',nodes=[{type:'start',id:'start'},
    {type:'humanTask',id:'check',assignment:'team',assignee:team,instructions:'Check the equipment.'},
    {type:'end',id:'end',outcome:'Equipment checked'}];
  await api(base+'drafts',{definition,revision:0,graph:{nodes,edges:[{from:'start',to:'check'},{from:'check',to:'end'}]}});
  await api(base+'publish',{definition,revision:1});
  const began=performance.now();
  for(let i=0;i<10;i++)await api(base+'start',{definition,version:1,key:randomUUID()});
  await open('provider','Team queue');
  const nav=page.getByRole('navigation',{name:'Team queue pages'});
  await button('Next',nav).waitFor();
  console.log('Passed ten workflow starts to paged team queue in '+Math.round(performance.now()-began)+' ms including navigation.');
  await activate(button('Next',nav));
  await nav.getByText(/11.11 of 11/).waitFor();
  assert.ok(await button('Next',nav).isDisabled());
  await activate(button('Previous',nav));
  await page.getByLabel('Search team queue').fill(run.slice(0,8));
  const queue=page.getByRole('region',{name:'Team queue'});
  await queue.getByText('1 of 11 unclaimed tasks',{exact:true}).waitFor();
  await inspect('filtered-queue',queue.getByLabel('Search team queue'));
  await activate(button('Claim task',queue));
  const detail=page.getByRole('region',{name:'Task details'});
  await detail.getByRole('heading',{name:subject,exact:true}).waitFor();
  await activate(button('View handoff',detail));
  const note=detail.getByText('Check the cable and confirm stable power.',{exact:true});
  await note.waitFor();
  await inspect('claimed-task',note);
  await activate(button('Complete task',detail));
  await page.getByText('Task completed.',{exact:true}).waitFor();
  await open('initiator','My requests',{request:run});
  await page.getByText('Request fulfilled',{exact:true}).first().waitFor();
  assert.ok(!(await page.locator('body').innerText()).includes('Check the cable and confirm stable power.'));
  assert.deepEqual(faults,[]);
  console.log('Passed keyboard activation, equipment entry, saved filters after reload, real queue paging, private handoff and requester closure.');
}finally{await browser.close();}
