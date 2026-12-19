import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,checklist} from '../scripts/fixture.ts';
test('dashboard totals and UTC activity are scoped to the workspace and reporting role',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const {kernel:k,as}=f;
  await k.saveDraft(as('designer'),'Equipment',checklist);await k.publish(as('designer'),'Equipment',1);
  const run=await k.start(as('requester'),'Equipment',1,'first');
  while (await k.advance(as('local-worker'))) {}
  const active=await k.insights(as('designer'),'designer',7);
  assert.equal(active.summary.processing,1);
  for(const filter of ['open','processing'] as const)assert.deepEqual((await k.executionPage(as('designer'),filter,0)).rows.map(r=>r.run),[run]);
  assert.equal((await k.executionPage(as('designer'),'week',0)).rows.length,0);
  await assert.rejects(k.executionPage(as('requester'),'open',0),/denied/);
  await k.complete(as('technician'),run,'verify');while (await k.advance(as('local-worker'))) {}
  const result=await k.insights(as('designer'),'designer',7);
  assert.equal(result.daily.length,7);
  assert.equal(result.daily.reduce((n,d)=>n+d.created,0),1);
  assert.equal(result.daily.reduce((n,d)=>n+d.completed,0),1);
  assert.deepEqual(result.services,[{definition:'Equipment',total:1,open:0}]);
  assert.ok(result.averageSeconds>=0);
  assert.deepEqual((await k.executionPage(as('designer'),'processing',0)).rows,[]);
  for(const filter of ['week','period-7','period-14','period-30','period-90'] as const){
    const [item]=(await k.executionPage(as('designer'),filter,0)).rows;assert.equal(item.run,run);assert.ok(item.duration>=0);
  }
  assert.equal(result.summary.weekly,1);assert.equal(result.summary.processing,0);
  assert.equal(result.daily.reduce((n,d)=>n+d.processing,0),1);
  await assert.rejects(k.insights(as('requester'),'manager',14),/denied/);
  const other=await k.createWorkspace('designer','Designer','Other workspace');
  const empty=await k.insights({actor:'designer',tenant:other.tenant},'manager',30);
  assert.equal(empty.daily.length,30);assert.deepEqual(empty.services,[]);assert.equal(empty.averageSeconds,null);
});

test('quarterly activity, service mix and resolution history use the same inclusive UTC days',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const {kernel:k,as}=f;
  await k.saveDraft(as('designer'),'Equipment',checklist);await k.publish(as('designer'),'Equipment',1);
  const runs=[];
  for(const age of [90,89,31]){
    const run=await k.start(as('requester'),'Equipment',1,'aged-'+age);
    runs.push(run);
    while(await k.advance(as('local-worker'))) {}
    if(age!==31){
      await k.complete(as('technician'),run,'verify');
      while(await k.advance(as('local-worker'))) {}
    }
    await f.owner.query(`UPDATE kernel.events SET occurred_at=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
      - $3::int * interval '1 day' + CASE WHEN event='run.completed' THEN interval '2 hours' ELSE interval '0' END
      WHERE tenant=$1 AND run=$2`,[f.tenant,run,age]);
  }
  await f.owner.query("INSERT INTO kernel.memberships(tenant,actor,role) VALUES($1,'manager','manager')",[f.tenant]);
  const month=await k.insights(as('manager'),'manager',30);
  assert.deepEqual(await k.performance(as('manager'),30),[]);
  assert.equal((await k.performance(as('manager'),90))[0].completed,1);
  assert.deepEqual(month.services,[{definition:'Equipment',total:0,open:1}]);
  assert.equal(month.averageSeconds,null);
  assert.deepEqual((await k.executionPage(as('designer'),'period-30',0)).rows,[]);
  const quarter=await k.insights(as('designer'),'designer',90);
  assert.equal(quarter.daily.length,90);
  assert.equal(quarter.daily[0].completed,1);
  assert.equal(quarter.daily.reduce((n,d)=>n+d.created,0),2);
  assert.deepEqual(quarter.services,[{definition:'Equipment',total:2,open:1}]);
  assert.equal(quarter.averageSeconds,7200);
  assert.deepEqual((await k.executionPage(as('designer'),'period-90',0)).rows.map(r=>r.run),[runs[1]]);
});
