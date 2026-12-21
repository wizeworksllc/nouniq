import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../scripts/fixture.ts';
import { validate, type Definition } from '../src/definition.ts';
import { simulate } from '../src/simulation.ts';
import { templates, templateSteps } from '../src/ui/templates.ts';

const software=templates.find(t=>t.name==='Routed software access')!;
function graph(team:string):Definition {
  const nodes=templateSteps(software,'');
  for(const n of nodes) if(n.type==='humanTask') n.assignee=team;
  return {nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
}

test('the builder template and simulator use the same exact match and reject missing or backward destinations',()=>{
  const g=graph(randomUUID());
  validate(g);
  const preview=(value:string)=>simulate(g.nodes,new Map(),[{id:'q1',value}]);
  assert.equal(preview('Standard bundle').current.id,'task1');
  assert.equal(preview('Another application').current.id,'review');
  const condition=g.nodes[1];
  assert.equal(condition.type,'condition');
  if(condition.type==='condition'){
    condition.matchTarget='start';
    assert.throws(()=>validate(g),/destination/);
    condition.matchTarget='task1';condition.question='removed';
    assert.throws(()=>validate(g),/question/);
  }
});

test('compound routing validates each comparison and supports all or any across missing answers',()=>{
  const g=graph(randomUUID()),s=g.nodes[0],c=g.nodes[1];
  if(s.type!=='start'||c.type!=='condition')throw Error('Expected routing graph');
  s.questions=[...(s.questions??[]),{id:'startDate',label:'Start date',required:false,kind:'date'}];
  c.additional={mode:'all',rules:[{question:'startDate',operator:'after',equals:'2027-01-01'}]};
  validate(g);
  const route=(answer:string,date?:string)=>simulate(g.nodes,new Map(),[{id:'q1',value:answer},...(date?[{id:'startDate',value:date}]:[])]).current.id;
  assert.equal(route(c.equals,'2027-01-02'),'task1');assert.equal(route(c.equals),'review');
  c.additional.mode='any';assert.equal(route(c.equals),'task1');assert.equal(route('Restricted','2027-01-02'),'task1');
  assert.equal(route('Restricted','2026-12-01'),'review');
  c.additional.rules[0].operator='contains';assert.throws(()=>validate(g),/supported by the intake/);
});

test('nested groups preserve Boolean precedence, compare missing values and reject oversized conditions',()=>{
  const g=graph(randomUUID()),s=g.nodes[0],c=g.nodes[1];
  if(s.type!=='start'||c.type!=='condition')throw Error('Expected routing graph');
  s.questions=[...(s.questions??[]),{id:'office',label:'Office',required:false},{id:'remote',label:'Remote',required:false}];
  const group={mode:'any' as const,rules:[{question:'office',equals:'North'},{question:'remote',equals:'Approved'}]};
  c.additional={mode:'all',rules:[],groups:[group]};
  validate(g);
  const route=(answer:string,office:string,remote:string)=>simulate(g.nodes,new Map(),[
    {id:'q1',value:answer},{id:'office',value:office},{id:'remote',value:remote}]).current.id;
  assert.equal(route(c.equals,'North',''),'task1');assert.equal(route(c.equals,'South','Approved'),'task1');
  assert.equal(route('Other','North','Approved'),'review');assert.equal(route(c.equals,'South',''),'review');
  c.additional.groups=[{...group,groups:[{...group,groups:[group]}]}];assert.throws(()=>validate(g),/three levels/);
  c.additional.groups=[{...group,rules:Array(7).fill(group.rules[0])},{...group,rules:Array(7).fill(group.rules[0])},group];
  assert.throws(()=>validate(g),/sixteen comparisons/);
  c.additional.groups=[{mode:'any',rules:[]}];assert.throws(()=>validate(g),/Add a comparison/);
});

test('date rules validate before publication and only match supplied calendar dates',()=>{
  const g=graph(randomUUID()),start=g.nodes[0],condition=g.nodes[1];
  if(start.type!=='start'||condition.type!=='condition')throw Error('Expected routed template');
  start.questions=[{id:'q1',label:'Delivery date',kind:'date',required:false}];
  condition.equals='2028-02-29';
  const route=(value?:string)=>simulate(g.nodes,new Map(),value?[{id:'q1',value}]:[]).current.id;
  condition.operator='before';validate(g);
  assert.equal(route('2028-02-28'),'task1');
  assert.equal(route('2028-02-29'),'review');
  condition.operator='after';validate(g);
  assert.equal(route('2028-03-01'),'task1');
  condition.operator='different';validate(g);
  assert.equal(route(),'review');
  condition.operator='after';condition.equals='2027-02-29';
  assert.throws(()=>validate(g),/comparison date/);
  condition.operator='contains';
  assert.throws(()=>validate(g),/supported by the intake/);
});

test('two-tenant team routing, claim races, membership revocation, manager recovery and rejection',async t=>{
  const f=await fixture(), k=f.kernel;
  t.after(()=>f.close());
  const tenant=(await k.createWorkspace('root','Administrator','Routing test')).tenant;
  const who=(actor:string)=>({tenant,actor}), admin=who('root'), worker=who('local-worker');
  async function join(actor:string,role:'initiator'|'provider'|'manager'){
    await k.join(actor,actor,(await k.invite(admin,role)).code);
    return who(actor);
  }
  const requester=await join('employee','initiator'), manager=await join('supervisor','manager');
  const one=await join('provider-one','provider'),two=await join('provider-two','provider'),outsider=await join('unrelated','provider');
  const department=await k.createUnit(admin,'department','Technology');
  const team=await k.createUnit(admin,'team','IT',department.id);
  await k.setTeamMember(admin,team.id,one.actor,true);
  await k.setTeamMember(admin,team.id,two.actor,true);
  await assert.rejects(k.setManager(one,requester.actor,manager.actor),/denied/);
  const other=(await k.createWorkspace('root','Administrator','Other workspace')).tenant;
  const elsewhere={...admin,tenant:other};
  assert.equal((await k.organization(elsewhere)).teams.length,0);
  await assert.rejects(k.setTeamMember(elsewhere,team.id,admin.actor,true),/workspace team/);
  const g=graph(team.id);
  if(g.nodes[0].type==='start') g.nodes[0].ownerTeam=team.id;
  await k.saveDraft(elsewhere,'Routed software',g);
  await assert.rejects(k.publish(elsewhere,'Routed software',1),/workspace team/);
  await k.saveDraft(admin,'Routed software',g);await k.publish(admin,'Routed software',1);
  async function drain(){while(await k.advance(worker)){}}
  async function start(value:string){const run=await k.start(requester,'Routed software',1,randomUUID(),{q1:value});await drain();return run;}
  const run=await start('Standard bundle');
  await assert.rejects(k.routeTeam(manager,run,'task1',1,team.id,randomUUID(),'Override a published team'),/triage/);
  const allocations=(await k.organization(admin)).staffing;
  const allocation=(actor:string)=>allocations.find(x=>x.actor===actor)!;
  assert.equal((await k.teamCapacity(manager))[0].configured,0);
  await assert.rejects(k.setTeamCapacity(one,team.id,one.actor,1,allocation(one.actor).allocation_revision),/denied/);
  await assert.rejects(k.setTeamCapacity(elsewhere,team.id,one.actor,1,allocation(one.actor).allocation_revision),/Staffing changed/);
  await k.setTeamCapacity(admin,team.id,one.actor,0,allocation(one.actor).allocation_revision);
  await assert.rejects(k.setTeamCapacity(admin,team.id,one.actor,2,allocation(one.actor).allocation_revision),/Staffing changed/);
  await k.setTeamCapacity(admin,team.id,two.actor,2,allocation(two.actor).allocation_revision);
  assert.deepEqual((await k.teamCapacity(manager))[0],{id:team.id,name:'IT',providers:2,configured:2,slots:2,tasks:1,unclaimed:1});
  assert.equal((await k.teamQueue(one))[0].run,run);
  assert.deepEqual(await k.teamQueue(outsider),[]);
  const history=await k.allocationHistory(manager,team.id,0,30);
  assert.ok(history.rows.some(r=>r.event==='team.capacity_changed'&&r.slots==='0'));assert.ok(history.rows.some(r=>r.event==='team.member_added'));
  await assert.rejects(k.allocationHistory(one,team.id,0,30),/denied/);
  assert.deepEqual((await k.allocationHistory(elsewhere,team.id,0,30)).rows,[]);
  assert.deepEqual((await k.providers(manager,team.id)).map(p=>p.actor).sort(),[one.actor,two.actor]);
  await assert.rejects(k.reassignTask(manager,run,'task1',1,outsider.actor,'Assign coverage'),/assigned team/);
  await assert.rejects(k.takeTeamTask(outsider,run,'task1',1,true),/unavailable/);
  const results=await Promise.allSettled([one,two].map(p=>k.takeTeamTask(p,run,'task1',1,true)));
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  const winner=results[0].status==='fulfilled'?one:two,peer=winner===one?two:one;
  await k.addHandoffNote(winner,'provider',run,'task1',2,randomUUID(),'Access verification pending');
  await k.takeTeamTask(winner,run,'task1',2,false);
  await k.takeTeamTask(winner,run,'task1',3,true);
  assert.equal((await k.teamCapacity(manager))[0].unclaimed,0);
  await k.setTeamMember(admin,team.id,winner.actor,false);
  assert.equal((await k.teamCapacity(manager))[0].providers,1);
  assert.equal((await k.teamCapacity(manager))[0].unclaimed,1);
  assert.deepEqual(await k.assigned(winner),[]);
  await assert.rejects(k.handoff(winner,'provider',run),/unavailable/);
  await assert.rejects(k.complete(winner,run,'task1'),/unavailable/);
  await k.takeTeamTask(peer,run,'task1',5,true);
  assert.ok((await k.handoff(peer,'provider',run)).some(n=>n.body==='Access verification pending'));
  await k.complete(peer,run,'task1');await drain();
  assert.equal((await k.inspect(admin,run)).outcome,'Software access verified');
  assert.ok((await k.inspect(admin,run)).history.some(e=>e.event==='condition.matched' && e.cause==='route/task1'));
  const restricted=await start('Restricted app');
  const blocked=(await k.operations(manager)).find(r=>r.run===restricted);
  assert.equal(blocked.assignee,'Reporting manager needed');
  await assert.rejects(k.complete(manager,restricted,'review','approved'),/unavailable/);
  await k.setManager(admin,requester.actor,manager.actor);
  assert.ok((await k.operations(manager)).some(r=>r.run===restricted && r.mine));
  await k.setManager(admin,requester.actor,admin.actor);
  await assert.rejects(k.complete(manager,restricted,'review','approved'),/unavailable/);
  await k.setManager(admin,requester.actor,manager.actor);
  await k.complete(manager,restricted,'review','rejected');
  assert.equal((await k.inspect(admin,restricted)).outcome,'Application access declined by manager');
  const approved=await start('Other app');
  await k.complete(manager,approved,'review','approved');await drain();
  assert.equal((await k.teamQueue(peer))[0].run,approved);
  const flow=await k.flowReport(manager,90);
  assert.equal(flow.teams.find(t=>t.id===team.id).completed,1);
  assert.deepEqual(flow.routes,[{definition:'Routed software',version:1,number:1,node:'route',matched:1,otherwise:2}]);
  await assert.rejects(k.flowReport(peer,90),/denied/);
  await assert.rejects(k.flowReport(manager,91),/reporting period/);
  await assert.rejects(k.setManager(admin,manager.actor,manager.actor),/cycle/);
  assert.ok(!(await k.requestDetail(requester,run)).progress.some(e=>e.event==='task.note_added'));
});
