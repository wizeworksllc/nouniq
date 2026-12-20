import assert from 'node:assert/strict';

// Run with browser-test.mjs --onboarding-only --onboarding-exceptions in a fresh synthetic workspace.
export async function onboardingExceptions({requester,provider,manager,workspace,base,service,employee,api,button,origin,accessibility,askToCancel,pageUrl,row}){
  const visit=(role,params={},view='')=>pageUrl(origin,workspace.tenant,role,view,params);
  const open=run=>requester.goto(visit('initiator',{request:run},'My requests'));
  async function submit(prior){
    await requester.goto(visit('initiator',{},'Services'));
    await button(requester,'Ask for '+service).click();
    await requester.getByRole('textbox',{name:'Employee name'}).fill(employee);
    await requester.getByLabel('Start date').fill('2028-07-01');
    if(prior){
      const link=requester.getByRole('region',{name:'Similar open requests'}).getByRole('link',{name:service});
      await link.waitFor();assert.equal(new URL(await link.getAttribute('href')).searchParams.get('request'),prior);
    }
    await button(requester,'Send request').click();
    await requester.getByText('0 of 3 finished',{exact:true}).waitFor();
    const run=new URL(requester.url()).searchParams.get('request');assert.ok(run);
    const children=(await api(requester,base+'request-detail/'+run)).data.children;
    assert.equal(children.length,3);return {run,children};
  }
  const hire=await submit(),duplicate=await submit(hire.run);
  assert.notEqual(hire.run,duplicate.run);
  await manager.goto(visit('manager',{q:duplicate.run},'Same'));
  const main=manager.getByRole('main');
  await main.getByRole('searchbox',{name:'Title or number of a request'}).fill(hire.run);await button(main,'Find it').click();
  await row(main.getByRole('list',{name:'Requests that match'}),service).click();
  await main.getByLabel('Why?').fill('Department confirmed same hire.');
  await button(main,'Make it one job').click();await main.getByText('Joined. It is one job now.').waitFor();
  async function cancel(candidate,reason){
    await open(candidate.run);
    await askToCancel(requester,reason);
    await manager.goto(visit('manager',{},'Stuck'));
    const review=manager.getByRole('region',{name:'Stop these requests?'}).getByRole('listitem').filter({hasText:reason}).first();
    await button(review,'Look at '+service).click();
    await review.getByText(/If you close it, 4 parts stop\./).waitFor();
    await review.getByLabel('What do you tell Riley?').fill('Department leads notified.');
    await button(review,'Yes, close it').click();await review.waitFor({state:'detached'});
    await requester.getByRole('complementary',{name:'Details'}).getByText('Cancelled',{exact:true}).waitFor();
    const detail=(await api(requester,base+'request-detail/'+candidate.run)).data;
    assert.ok(detail.children.every(c=>c.state==='cancelled'));
    assert.ok(!JSON.stringify(detail).includes('Department confirmed same hire.'));
  }
  await cancel(duplicate,'Duplicate hire submission.');
  const it=hire.children.find(c=>c.definition===service+' · IT');
  await provider.goto(visit('provider',{q:it.run}));
  const detail=provider.getByRole('region',{name:'This job'});
  await detail.getByRole('tab',{name:'Ask and wait'}).click();
  await detail.getByLabel('What must Riley tell you?').fill('Laptop is out of stock. Can we issue a loaner?');
  await button(detail,'Ask').click();
  await button(detail,'Remind Riley').waitFor();
  assert.equal(await button(detail,'Mark it done').count(),0);
  await accessibility(provider,'Open question on departmental work');
  // The question belongs to a part of the request. The person finds it from the request that they know.
  await requester.goto(visit('initiator',{},'My requests'));
  await requester.getByText(/A related team needs your answer\./).waitFor();
  await button(requester,'Answer').click();
  await requester.getByText('Needs your answer',{exact:true}).waitFor();
  await row(requester.getByRole('main'),it.definition).click();
  await requester.getByLabel('Your answer').waitFor();
  await requester.reload();await requester.getByLabel('Your answer').waitFor();
  await accessibility(requester,'Reply to departmental question');
  await requester.setViewportSize({width:320,height:740});
  await requester.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
  assert.ok(await requester.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await requester.getByLabel('Your answer').fill('Use a temporary laptop.');
  await button(requester,'Send').first().press('Enter');
  await detail.getByText('Use a temporary laptop.',{exact:true}).waitFor();
  await requester.setViewportSize({width:1536,height:900});
  await requester.emulateMedia({forcedColors:null,reducedMotion:null});
  await cancel(hire,'Employee start postponed indefinitely.');
  await provider.reload();await provider.getByRole('heading',{name:/no open jobs|You do not have this job now/}).first().waitFor();
  const response=await api(manager,base+'operations-page');
  assert.equal(response.status,200);
  const {queues}=response.data;
  for(const key of ['approvals','assignments','systems'])assert.equal(queues[key].total,0);
  assert.equal(queues.outcomes.rows.find(r=>r.run===hire.run).state,'cancelled');
  console.log('Passed duplicate hire warning and manager review, separate cancellation, missing equipment, child question and keyboard reply at 320px, and cancellation of all active branches.');
}
