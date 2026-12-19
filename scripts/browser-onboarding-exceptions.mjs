import assert from 'node:assert/strict';

// Run with browser-test.mjs --onboarding-only --onboarding-exceptions in a fresh synthetic workspace.
export async function onboardingExceptions({requester,provider,manager,workspace,base,service,employee,api,button,origin,accessibility}){
  const visit=(role,params={})=>origin+'/workspace?'+new URLSearchParams({workspace:workspace.tenant,role,...params});
  const open=run=>requester.goto(visit('initiator',{view:'My requests',request:run}));
  async function submit(prior){
    await requester.goto(visit('initiator',{view:'Services'}));
    await button(requester,'Request '+service).click();
    await requester.getByLabel('Employee name').fill(employee);
    await requester.getByLabel('Start date').fill('2028-07-01');
    if(prior){
      const link=requester.getByRole('region',{name:'Similar open requests'}).getByRole('link',{name:service});
      await link.waitFor();assert.equal(new URL(await link.getAttribute('href')).searchParams.get('request'),prior);
    }
    await button(requester,'Review request').click();
    await button(requester.getByRole('region',{name:'Review your request'}),'Submit request').click();
    await requester.getByText('0 of 3 finished',{exact:true}).waitFor();
    const run=new URL(requester.url()).searchParams.get('request');assert.ok(run);
    const children=(await api(requester,base+'request-detail/'+run)).data.children;
    assert.equal(children.length,3);return {run,children};
  }
  const hire=await submit(),duplicate=await submit(hire.run);
  assert.notEqual(hire.run,duplicate.run);
  await manager.goto(visit('manager'));
  await manager.getByRole('combobox',{name:'Work area'}).selectOption('Duplicates');
  await button(manager,'Review duplicate requests').click();
  const panel=manager.getByRole('region',{name:'Duplicate requests',exact:true});
  async function choose(label,id){
    const search=panel.getByRole('region',{name:label,exact:true});
    await search.getByRole('searchbox').fill(id);await button(search,'Search requests').click();
    await button(search,service+' · '+id.slice(0,8)).click();
  }
  await choose('Find request to review',duplicate.run);await button(panel,'Mark as duplicate').click();
  await choose('Find primary request',hire.run);
  await panel.getByLabel('Review reason').fill('Department confirmed same hire.');
  await button(panel,'Save duplicate review').click();await panel.getByText('Duplicate review saved.').waitFor();
  async function cancel(candidate,reason){
    await open(candidate.run);
    await requester.getByText('Request withdrawal',{exact:true}).click();
    await requester.getByLabel('Reason for withdrawal').fill(reason);
    await button(requester,'Send withdrawal request').click();
    await requester.getByText('Withdrawal under review',{exact:true}).waitFor();
    await manager.goto(visit('manager'));
    await manager.getByRole('combobox',{name:'Work area'}).selectOption('Withdrawals');
    const review=manager.getByRole('region',{name:'Withdrawal reviews'}).locator('article').filter({hasText:reason});
    await button(review,'Review withdrawal').click();
    await review.getByText(/4 open workflows will close/).waitFor();
    await review.getByLabel('Decision shared with requester').fill('Department leads notified.');
    await button(review,'Accept withdrawal and close').click();await review.waitFor({state:'hidden'});
    await requester.getByText('Withdrawal approved',{exact:true}).waitFor();
    const detail=(await api(requester,base+'request-detail/'+candidate.run)).data;
    assert.ok(detail.children.every(c=>c.state==='cancelled'));
    assert.ok(!JSON.stringify(detail).includes('Department confirmed same hire.'));
  }
  await cancel(duplicate,'Duplicate hire submission.');
  const it=hire.children.find(c=>c.definition===service+' · IT');
  await provider.goto(visit('provider',{q:it.run}));
  const detail=provider.getByRole('region',{name:'Task details'});
  await button(detail,'Ask requester').click();
  await detail.getByLabel('Question for the requester').fill('Laptop is out of stock. Can we issue a loaner?');
  await button(detail,'Send question').click();
  await button(detail,'Remind requester').waitFor();
  assert.ok(await button(detail,'Complete task').isDisabled());
  await accessibility(provider,'Open question on departmental work');
  await requester.goto(visit('initiator',{view:'My requests'}));
  await requester.getByLabel('Request status').selectOption('Waiting for me');
  await requester.getByText(/A related team needs your reply/).waitFor();
  await button(requester,'View question').click();
  await requester.getByText('Reply needed',{exact:true}).waitFor();
  await button(requester,it.definition).click();
  await requester.getByLabel('Your reply').waitFor();
  await requester.reload();await requester.getByLabel('Your reply').waitFor();
  await accessibility(requester,'Reply to departmental question');
  await requester.setViewportSize({width:320,height:740});
  await requester.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});
  assert.ok(await requester.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await requester.getByLabel('Your reply').fill('Use a temporary laptop.');
  await button(requester,'Send reply').press('Enter');
  await detail.getByText('Use a temporary laptop.',{exact:true}).waitFor();
  await requester.setViewportSize({width:1536,height:900});
  await requester.emulateMedia({forcedColors:null,reducedMotion:null});
  await cancel(hire,'Employee start postponed indefinitely.');
  await provider.reload();await detail.getByText('This request has no task currently assigned to you.').waitFor();
  const response=await api(manager,base+'operations-page');
  assert.equal(response.status,200);
  const {queues}=response.data;
  for(const key of ['approvals','assignments','systems'])assert.equal(queues[key].total,0);
  assert.equal(queues.outcomes.rows.find(r=>r.run===hire.run).state,'cancelled');
  console.log('Passed duplicate hire warning and manager review, separate cancellation, missing equipment, child question and keyboard reply at 320px, and cancellation of all active branches.');
}
