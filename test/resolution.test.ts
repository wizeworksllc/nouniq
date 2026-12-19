import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';
import {templates,templateSteps} from '../src/ui/templates.ts';
import {simulate} from '../src/simulation.ts';

test('issue resolution requires the requester decision on the latest proposal and preserves rework and closure history',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel,a=f.as('designer'),p=f.as('technician'),r=f.as('requester'),w=f.as('local-worker');
  const nodes=templateSteps(templates.find(t=>t.name==='Report an issue')!,'technician');
  const graph={nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
  assert.equal(simulate(nodes,new Map([['task1',{action:'complete',confirmation:'needs_work'}]])).status,'waiting');
  assert.equal(simulate(nodes,new Map([['task1',{action:'complete',confirmation:'confirmed'}]])).status,'completed');
  await k.saveDraft(a,'Repair',graph);await k.publish(a,'Repair',1);
  const run=await k.start(r,'Repair',1,'issue',{q1:'Blank display',q2:'Meeting room'});
  while(await k.advance(w)){}
  assert.equal((await k.assigned(p))[0].confirmation_required,true);
  await assert.rejects(k.complete(p,run,'task1'),/confirmation/);
  const id=randomUUID();await k.ask(p,run,'task1',id,'The display cable was replaced.',true);
  assert.equal(await k.ask(p,run,'task1',id,'The display cable was replaced.',true),false);
  await assert.rejects(k.ask(p,run,'task1',id,'The display cable was replaced.'),/changed/);
  await assert.rejects(k.reply(r,run,'task1',id,'It works'),/requester portal/);
  const answers=await Promise.all([k.reply(r,run,'task1',id,'Still flickers','needs_work'),k.reply(r,run,'task1',id,'Still flickers','needs_work')]);
  assert.deepEqual(answers.sort(),[false,true]);
  await assert.rejects(k.reply(r,run,'task1',id,'Still flickers','confirmed'),/already recorded/);
  await assert.rejects(k.complete(p,run,'task1'),/confirmation/);
  const next=randomUUID();await k.ask(p,run,'task1',next,'New display tested in the room.',true);
  await assert.rejects(k.reply(p,run,'task1',next,'Working','confirmed'),/denied/);
  await k.reply(r,run,'task1',next,'Working','confirmed');await k.complete(p,run,'task1');while(await k.advance(w)){}
  const detail=await k.requestDetail(r,run);
  assert.deepEqual(detail.clarifications.map(x=>x.verdict),['needs_work','confirmed']);
  assert.deepEqual(detail.progress.filter(e=>e.event.startsWith('resolution.')).map(x=>x.event),['resolution.proposed','resolution.needs_work','resolution.proposed','resolution.confirmed']);
  assert.equal((await k.inspect(a,run)).outcome,'Issue resolved');
});
