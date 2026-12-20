import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {checklist,fixture} from '../scripts/fixture.ts';
import type {Definition} from '../src/definition.ts';
import {requestPath,type PathEvent,type PathRun,type PathTask} from '../src/request-path.ts';

const graph={nodes:[{id:'start',type:'start',questions:[{id:'size',label:'Which one?',required:true}]},
  {id:'yes',type:'approval',assignee:'elena',instructions:'SECRET budget note',onReject:'No.',bypassWhen:{question:'size',equals:'Small'}},
  {id:'work',type:'humanTask',assignee:'theo',instructions:'SECRET work note',requireConfirmation:true},{id:'end',type:'end',outcome:'Done'}],
  edges:[{from:'start',to:'yes'},{from:'yes',to:'work'},{from:'work',to:'end'}]} as unknown as Definition;
const names={people:new Map([['elena','Elena Brandt'],['theo','Theo Lindqvist']]),teams:new Map<string,string>()};
const maya={actor:'maya',requester:{id:'maya',name:'Maya Okafor'},staff:false};
const run=(x:Partial<PathRun>):PathRun=>({node:'yes',state:'waiting',queued_at:'2026-01-01T00:00:00Z',answers:[{id:'size',value:'Big'}],graph,...x});
const task=(x:Partial<PathTask>):PathTask=>({node:'yes',kind:'approval',assignee:'elena',assignee_name:'Elena Brandt',team_name:null,due_at:null,instructions:'SECRET',shared:false,...x});
const event=(node:string,name:string):PathEvent=>({node,event:name,occurred_at:'2026-01-02T00:00:00Z'});
const states=(steps:ReturnType<typeof requestPath>)=>steps.map(s=>s.id+':'+s.state).join(' ');

test('a path shows who had it, who has it now and who is next, without staff instructions',()=>{
  const started=[event('start','run.started'),event('start','step.started')];
  const first=requestPath(run({}),[task({})],started,names,maya);
  assert.equal(states(first),'start:done yes:now work:next work/confirm:next');
  assert.equal(first[1].who,'Elena Brandt');assert.equal(first[0].me,true);
  assert.ok(!JSON.stringify(first).includes('SECRET'));
  const work=task({node:'work',kind:'humanTask',assignee:'theo',assignee_name:'Theo Lindqvist'}),later=[...started,event('yes','approval.approved')];
  const confirm=requestPath(run({node:'work'}),[task({}),work],later,names,maya,{node:'work',pending:true,confirmed_at:null});
  assert.equal(states(confirm),'start:done yes:done work:done work/confirm:now');
});
test('a small request skips the decision, and a refused request stops its path',()=>{
  assert.equal(states(requestPath(run({node:'work',answers:[{id:'size',value:'Small'}]}),[],[],names,maya)),'start:next work:now work/confirm:next');
  const refused=requestPath(run({state:'rejected'}),[task({})],[event('start','step.started'),event('yes','approval.rejected')],names,maya);
  assert.equal(states(refused),'start:done yes:stopped');assert.equal(refused[1].result,'no');
});
test('a group decision does not show one voter to the requester',()=>{
  const step=requestPath(run({}),[task({shared:true})],[],names,maya)[1];
  assert.equal(step.who,null);assert.equal(step.me,false);
  assert.equal(requestPath(run({}),[task({shared:true})],[],names,{...maya,staff:true})[1].who,'Elena Brandt');
});
test('only the owner of a draft can see what happens after it is sent',async t=>{
  const f=await fixture();t.after(()=>f.close());
  await f.kernel.saveDraft(f.as('designer'),'Repair',checklist);await f.kernel.publish(f.as('designer'),'Repair',1);
  const who=f.as('requester'),id=randomUUID();await f.kernel.createRequestDraft(who,id,'Repair',1);
  const path=await f.kernel.requestDraftPath(who,id);
  assert.ok(path.length>0);assert.ok(path.every(s=>s.state==='next'&&s.type!=='start'&&s.text===undefined));
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'neighbor','initiator')",[f.tenant]);
  assert.deepEqual(await f.kernel.requestDraftPath(f.as('neighbor'),id),[]);
  await assert.rejects(f.kernel.requestDraftPath(f.as('technician'),id),/denied/);
  const other=await f.kernel.createWorkspace(who.actor,'Requester','Separate');
  assert.deepEqual(await f.kernel.requestDraftPath({actor:who.actor,tenant:other.tenant},id),[]);
});
