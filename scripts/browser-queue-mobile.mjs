// A fresh workspace owner can exercise every step with the roles granted at creation.
import {submitSignup} from './browser-signup.mjs';
import {launchBrowser} from './browser-launch.mjs';
import {createWorkspace} from './browser-parts.mjs';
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
    // The app brings its own font, so a page has the same width on each computer.
    assert.ok(await page.evaluate(()=>[...document.fonts].some(f=>f.family==='Inter'&&f.status==='loaded')),name+' has no Inter font');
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
  await activate(button('I am new here'));
  await page.getByLabel('Your name',{exact:true}).fill('Jordan Lane');
  await page.getByRole('textbox',{name:'Work email',exact:true}).fill('queue-'+randomUUID()+'@example.test');
  await page.getByLabel('Password',{exact:true}).fill(randomBytes(26).toString('hex'));
  await submitSignup(page);
  await createWorkspace(page,'Queue walkthrough');
  const {tenant:workspace}=(await api('/api/workspaces'))[0],base='/api/tenants/'+workspace+'/';
  const open=(role,view='',params={})=>page.goto(origin+'/workspace?'+new URLSearchParams({workspace,role,view,...params}));
  const {id:team}=await api(base+'organization/team',{name:'Workplace support'});
  const [{actor}]=await api(base+'providers');
  await api(base+'organization/member',{team,actor,enabled:true});
  await open('initiator','New Request');
  await activate(button('A thing'));
  const subject='Reception display';
  await page.getByLabel('Say it in a few words').fill(subject);
  await page.getByLabel('Tell us more').fill('The monitor loses power during calls.');
  await inspect('equipment-entry',page.getByLabel('Say it in a few words'));
  const submitted=page.waitForResponse(r=>r.url().endsWith('/general-request')&&r.request().method()==='POST');
  await activate(button('Send request'));
  const {run}=await (await submitted).json();
  assert.ok(run);
  await open('manager');
  await activate(button(subject));
  const about=page.getByRole('region',{name:'About this request'});
  await about.getByLabel('What must they know?').fill('Check the cable and confirm stable power.');
  await activate(about.getByRole('button',{name:/^(Give|Move) it to$/}));
  const target=page.getByRole('menuitem',{name:/Workplace support/});
  await target.waitFor();
  await inspect('team-handoff',about.getByLabel('What must they know?'));
  await activate(target);
  await page.getByText('Workplace support has it now. The first free person takes it.').waitFor();
  await open('manager','Team');
  // How full each team is, on a narrow screen: every value keeps its name and fits without a sideways scroll.
  await activate(page.locator('summary').filter({hasText:'How full each team is'}));
  const capacity=page.getByRole('region',{name:'More about your team'});
  const teamRow=capacity.locator('tbody tr').first();
  await teamRow.waitFor();
  assert.ok(await capacity.evaluate(el=>{
    const bounds=el.getBoundingClientRect();
    return [...el.querySelectorAll('tbody th,tbody td')].every(cell=>{
      const rect=cell.getBoundingClientRect();
      return rect.width>0&&rect.height>0&&rect.left>=bounds.left-1&&rect.right<=bounds.right+1;
    });
  }));
  assert.deepEqual(await teamRow.locator('td').evaluateAll(cells=>cells.map(c=>c.dataset.label)),
    ['Open jobs','Nobody took','People','Room for jobs','How full']);
  await inspect('team-capacity',teamRow);

  await open('manager');
  const find=page.getByLabel('Find a request, person or thing');
  await find.fill('Reception');
  await activate(button('More filters').or(page.getByRole('button',{name:/^(More|Fewer) filters/})).first());
  const views=page.locator('details').filter({hasText:'Your saved filters'});
  await activate(views.locator('summary'));
  const name='Front desk equipment';
  await views.getByLabel('Name').fill(name);
  await activate(button('Save this filter',views));
  await button(name,views).waitFor();
  await inspect('private-views',button(name,views));
  await page.reload();
  await activate(page.getByRole('button',{name:/^(More|Fewer) filters/}));
  await activate(views.locator('summary'));
  await activate(button(name,views));
  assert.equal(await find.inputValue(),'Reception');
  const definition='Office checks',nodes=[{type:'start',id:'start'},
    {type:'humanTask',id:'check',assignment:'team',assignee:team,instructions:'Check the equipment.'},
    {type:'end',id:'end',outcome:'Equipment checked'}];
  await api(base+'drafts',{definition,revision:0,graph:{nodes,edges:[{from:'start',to:'check'},{from:'check',to:'end'}]}});
  await api(base+'publish',{definition,revision:1});
  const began=performance.now();
  for(let i=0;i<10;i++)await api(base+'start',{definition,version:1,key:randomUUID()});
  await open('provider','Team queue');
  const nav=page.getByRole('navigation',{name:'Pages of team queue'});
  const next=nav.getByRole('button',{name:/next/i});await page.getByText('1–10 of 11').waitFor({timeout:30000});
  console.log('Passed ten workflow starts to paged team queue in '+Math.round(performance.now()-began)+' ms including navigation.');
  await activate(next);
  await page.getByText('11–11 of 11').waitFor();
  assert.ok(await next.isDisabled());
  await activate(nav.getByRole('button',{name:/previous/i}));
  await page.getByLabel('Search jobs').fill(run.slice(0,8));
  const take=page.getByRole('button',{name:new RegExp('^Take .*number '+run.slice(0,8))});
  await take.waitFor();
  // The job can be on the first page already, so it says nothing about the search. Wait until the other jobs are gone.
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].filter(b=>/^Take /.test(b.getAttribute('aria-label')??b.textContent)).length===1);
  assert.equal(await page.getByRole('button',{name:/^Take /}).count(),1);
  await inspect('filtered-queue',page.getByLabel('Search jobs'));
  await activate(take);
  await page.waitForURL('**q='+run);
  const detail=page.getByRole('region',{name:'This job'});
  await detail.getByRole('heading',{name:subject,exact:true}).waitFor();
  const note=detail.getByText('Check the cable and confirm stable power.').first();
  await note.waitFor();
  await inspect('claimed-task',note);
  await activate(button('Mark it done',detail));
  await page.getByText('Done. Good work.').first().waitFor();
  await open('initiator','My requests',{request:run});
  await page.getByRole('main').getByText(/^Request fulfilled/).first().waitFor();
  assert.ok(!(await page.locator('body').innerText()).includes('Check the cable and confirm stable power.'));
  assert.deepEqual(faults,[]);
  console.log('Passed keyboard activation, equipment entry, saved filters after reload, real queue paging, private handoff and requester closure.');
}finally{await browser.close();}
