import assert from 'node:assert/strict';
import test from 'node:test';
import {checklist,fixture,startChecklist} from '../scripts/fixture.ts';

async function people(f:Awaited<ReturnType<typeof fixture>>){
  await f.owner.query(`INSERT INTO kernel.people(tenant,actor,name) SELECT $1,a,initcap(a) FROM unnest(ARRAY['designer','requester','technician','peer','local-worker']) a`,[f.tenant]);
}
test('the list of workflows says what is live, what waits, who owns it and how often people ask',async t=>{
  const f=await fixture();t.after(f.close);await people(f);
  const k=f.kernel,who=f.as('designer');
  await startChecklist(f);
  await k.saveDraft(who,'Parking',checklist);
  let rows=await k.workflowList(who);
  assert.deepEqual(rows.map(r=>[r.definition,r.version,r.draft,r.changed,r.asked,r.open]),[['handoff',1,1,false,1,1],['Parking',null,1,true,0,0]]);
  assert.equal(rows[0].owner,'Designer');
  assert.ok(rows[1].issues.some(i=>i.startsWith('Choose an owner')));
  const parking=rows[1];
  await assert.rejects(k.ownService(who,parking.id,parking.revision+1),/changed/);
  await k.ownService(who,parking.id,parking.revision);
  rows=await k.workflowList(who);
  assert.equal(rows[1].owner,'Designer');assert.ok(!rows[1].issues.some(i=>i.startsWith('Choose an owner')));
  assert.equal((await k.auditPage(who,'service.owner_changed',null)).rows.length,1);
  await k.saveDraft(who,'handoff',{...checklist,nodes:checklist.nodes.map(n=>n.type==='end'?{...n,outcome:'Done'}:n)},1);
  rows=await k.workflowList(who);assert.equal(rows[0].changed,true);
  // The live steps come back. The number of the draft is higher, but nothing waits.
  await k.saveDraft(who,'handoff',checklist,2);
  rows=await k.workflowList(who);assert.deepEqual([rows[0].changed,rows[0].draft,rows[0].version],[false,3,1]);
  for(const read of [()=>k.workflowList(f.as('requester')),()=>k.settingsPage(f.as('technician')),()=>k.adminNames(f.as('peer')),()=>k.accessPage(f.as('requester'),'',0),()=>k.ownService(f.as('technician'),parking.id,1)])await assert.rejects(read,/denied/);
});

test('versions say who made them live, when, and how many requests still use them',async t=>{
  const f=await fixture();t.after(f.close);await people(f);
  await startChecklist(f);
  const [v]=await f.kernel.versions(f.as('designer'),'handoff');
  assert.equal(v.publisher,'Designer');assert.equal(v.open,1);assert.ok(Math.abs(Date.now()-new Date(v.published_at).getTime())<600_000);
});

test('settings count only what is wrong, and the facts match the records',async t=>{
  const f=await fixture();t.after(f.close);await people(f);
  const k=f.kernel,who=f.as('designer');
  let s=await k.settingsPage(who);
  assert.deepEqual(s.asks,{approvals:0,held:0,mail:0,receipts:0,stopped:0,schedules:0,files:0,paused:false,webhooks:[],services:[],backup:'none'});
  assert.deepEqual([s.facts.people,s.facts.workers,s.facts.managers,s.facts.administrators,s.facts.live,s.facts.topics],[4,2,0,1,0,null]);
  await startChecklist(f);
  await k.subscribe(who,'door','handoff',['run.completed']);
  await f.owner.query(`INSERT INTO kernel.webhook_deliveries(tenant,subscription,seq,payload,state,attempts) SELECT tenant,id,1,'{}','blocked',3 FROM kernel.webhook_subscriptions WHERE tenant=$1`,[f.tenant]);
  await f.owner.query("UPDATE kernel.service_directory SET review_on=current_date-1 WHERE tenant=$1",[f.tenant]);
  await k.retention(who,{revision:0,file_days:null,draft_days:30,message_days:null,capture_hours:24});
  s=await k.settingsPage(who);
  assert.deepEqual(s.asks.webhooks,[{connection:'door',definition:'handoff',count:1}]);
  assert.deepEqual(s.asks.services.map(x=>[x.definition,x.issue]),[['handoff','Review due']]);
  assert.equal(s.asks.backup,'late');
  assert.deepEqual([s.facts.live,s.facts.connections,s.facts.keeps,s.facts.backupHours],[1,1,1,24]);
});

test('the access table shows everybody, protects administrators and records the read once',async t=>{
  const f=await fixture();t.after(f.close);await people(f);
  const k=f.kernel,who=f.as('designer');
  const {id}=await k.createUnit(who,'team','Service desk');
  await k.setTeamMember(who,id,'peer',true);
  const all=await k.accessPage(who,'',0);
  assert.equal(all.total,4);assert.deepEqual(all.rows.map(r=>r.actor),['designer','peer','requester','technician']);
  assert.deepEqual([all.rows[0].me,all.rows[0].protected,all.rows[1].protected],[true,true,false]);
  assert.equal(all.rows[2].last,null);assert.ok(all.rows[0].last);
  const found=await k.accessPage(who,'service DESK',9);
  assert.deepEqual([found.matched,found.page,found.rows[0].actor],[1,0,'peer']);
  await k.changeMemberAccess(who,'requester',true,0,'Left the company');
  assert.deepEqual((await k.accessPage(who,'requester',0)).rows.map(r=>[r.suspended,r.revision,r.roles]),[[true,1,[]]]);
  await k.accessPage(who,'',0);await k.accessPage(who,'',0);
  const views=(await k.auditPage(who,'audit.member_access_viewed',null)).rows;
  assert.equal(new Set(views.map(v=>v.cause)).size,views.length);
  await f.owner.query("INSERT INTO kernel.people(tenant,actor,name) SELECT $1,'p'||i,'Person '||lpad(i::text,3,'0') FROM generate_series(1,60) i",[f.tenant]);
  await f.owner.query("INSERT INTO kernel.memberships(tenant,actor,role) SELECT $1,'p'||i,'initiator' FROM generate_series(1,60) i",[f.tenant]);
  const last=await k.accessPage(who,'person',2);assert.deepEqual([last.matched,last.page,last.rows.length],[60,2,10]);
});

test('the list of changes filters by kind, person and days, and names the person who is changed',async t=>{
  const f=await fixture();t.after(f.close);await people(f);
  const k=f.kernel,who=f.as('designer');
  await startChecklist(f);
  while(await k.advance(f.as('local-worker'))){}
  await k.changeMemberRoles(who,'peer',0,['provider'],['manager','provider'],'New lead');
  const people_=(await k.auditPage(who,'',null,false,{kind:'people'})).rows;
  assert.deepEqual(people_.map(r=>[r.event,r.name,r.about]),[['membership.roles_changed','Designer','Peer']]);
  const flows=(await k.auditPage(who,'',null,false,{kind:'workflows'})).rows;
  assert.deepEqual(flows.map(r=>r.event),['version.published','draft.saved']);
  const changes=(await k.auditPage(who,'',null,false,{kind:'changes'})).rows;
  assert.ok(changes.some(r=>r.event==='run.started')&&changes.every(r=>r.authority!=='worker'&&!r.event.startsWith('audit.')));
  assert.ok((await k.auditPage(who,'',null,false,{kind:'looks'})).rows.every(r=>r.event.startsWith('audit.')));
  assert.deepEqual((await k.auditPage(who,'',null,false,{kind:'requests',person:'requester'})).rows.map(r=>r.event),['run.started']);
  assert.equal((await k.auditPage(who,'',null,false,{kind:'people',person:'requester'})).rows.length,0);
  await f.owner.query("UPDATE kernel.events SET occurred_at=now()-interval '9 days' WHERE tenant=$1 AND event='draft.saved'",[f.tenant]);
  assert.deepEqual((await k.auditPage(who,'',null,false,{kind:'workflows',days:7})).rows.map(r=>r.event),['version.published']);
});
