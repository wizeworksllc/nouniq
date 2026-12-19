import assert from 'node:assert/strict';
import test from 'node:test';
import { collectAnswers, parseQuestions } from '../src/intake.ts';
import { validate } from '../src/definition.ts';
import { templates, templateSteps } from '../src/ui/templates.ts';
import { checklist, fixture } from '../scripts/fixture.ts';

const question = { id:'use', label:'Business need', required:true };
test('published forms reject duplicate IDs, blank labels, missing, unknown and oversized answers', () => {
  assert.throws(() => parseQuestions([question,question], false));
  assert.throws(() => parseQuestions([{ ...question,label:' ' }], false));
  assert.throws(() => parseQuestions(Array(13).fill(question), false));
  for (const input of [{}, {use:' '}, {use:3}, {use:'a'.repeat(1001)}, {use:'ok',other:'x'}])
    assert.throws(() => collectAnswers([question],input));
  assert.deepEqual(collectAnswers([{ ...question,required:false }],{}),[]);
  assert.throws(() => collectAnswers([{ ...question,required:false }],{ use:null }));
});

test('all service templates create independent editable paths with questions and explicit owners', () => {
  assert.equal(templates.length,7);
  for (const template of templates) {
    const nodes = templateSteps(template,'technician');
    const edges = nodes.slice(1).map((n,i) => ({from:nodes[i].id,to:n.id}));
    validate({nodes,edges},{draft:true});
    for (const n of nodes) {
      if(n.type==='approval' && !n.assignment) n.assignee='reviewer';
      if(n.type==='humanTask' && n.assignment==='team') n.assignee='90b486d2-e19d-4c7e-aed7-7d8254788d88';
    }
    assert.equal(validate({nodes,edges}).nodes.size,nodes.length);
  }
});

test('submission, handoff, progress and reporting respect the pinned form, role and requester', async t => {
  const f=await fixture(), k=f.kernel, as=f.as;
  t.after(() => f.close());
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'second','initiator'),($1,'reviewer','manager')",[f.tenant]);
  const graph={ ...checklist,nodes:checklist.nodes.map(n => n.type==='start' ? {...n,questions:[question]} : n) };
  await k.saveDraft(as('designer'),'Access',graph);
  await k.publish(as('designer'),'Access',1);
  const catalog=await k.requests(as('requester'));
  assert.deepEqual(catalog.services[0].questions,[question]);
  await assert.rejects(k.start(as('requester'),'Access',1,'test'),/required question/);
  const runs=await Promise.all([1,2].map(() => k.start(as('requester'),'Access',1,'test',{use:'  Design reviews  '})));
  assert.equal(runs[0],runs[1]);
  await assert.rejects(k.start(as('requester'),'Access',1,'test',{use:'Other'}),/conflicts/);
  await k.saveDraft(as('designer'),'Access',checklist,1);
  await k.publish(as('designer'),'Access',2);
  assert.deepEqual((await k.requests(as('requester'))).services[0].questions,[]);
  while (await k.advance(as('local-worker'))) {}
  const answers=[{id:'use',label:'Business need',value:'Design reviews'}];
  assert.deepEqual((await k.assigned(as('technician')))[0].answers,answers);
  assert.deepEqual(await k.assigned(as('peer')),[]);
  assert.equal((await k.operations(as('reviewer')))[0].answers,null);
  await assert.rejects(k.requestDetail(as('second'),runs[0]),/unavailable/);
  await assert.rejects(k.serviceReport(as('requester')),/denied/);
  const other=await k.createWorkspace('requester','Other','Separate');
  await assert.rejects(k.requestDetail({tenant:other.tenant,actor:'requester'},runs[0]),/unavailable/);
  assert.deepEqual(await k.serviceReport({tenant:other.tenant,actor:'requester'}),[]);
  await k.complete(as('technician'),runs[0],'verify');
  while (await k.advance(as('local-worker'))) {}
  const detail=await k.requestDetail(as('requester'),runs[0]);
  assert.deepEqual(detail.answers,answers);
  assert.equal(detail.version,1);
  assert.deepEqual(detail.progress.map(p=>p.event),['run.started','task.opened','task.completed','run.completed']);
  assert.equal(JSON.stringify((await k.inspect(as('designer'),runs[0])).history).includes('Design reviews'),false);
  assert.deepEqual(await k.serviceReport(as('reviewer')),[{definition:'Access',total:1,open:0,completed:1,declined:0,withdrawn:0,failed:0,no_reply:0,false_alarm:0,other_closed:0}]);
});

test('catalog exposes only eligible latest publications and keeps drafts and other workspaces private', async t => {
  const f = await fixture(), k = f.kernel, as = f.as;
  t.after(() => f.close());
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'requester','manager'),($1,'second','initiator')",[f.tenant]);
  const service = (summary: string, approval: boolean) => ({...checklist, nodes: checklist.nodes.map(n =>
    n.type === 'start' ? {...n, summary, searchPhrases: 'new laptop'} :
    n.type === 'humanTask' && approval ? {id:n.id,type:'approval',assignee:'requester',instructions:'Review',onReject:'Declined'} : n)});
  await k.saveDraft(as('designer'),'Equipment',service('Original',false));
  await k.publish(as('designer'),'Equipment',1);
  await k.saveDraft(as('designer'),'Equipment',service('Revised',true),1);
  assert.equal((await k.requests(as('requester'))).services[0].summary,'Original');
  await k.publish(as('designer'),'Equipment',2);
  assert.deepEqual((await k.requests(as('requester'))).services,[]);
  assert.deepEqual((await k.requests(as('second'))).services,[{definition:'Equipment',version:2,hours:'Intake anytime. Fulfillment by arrangement.',summary:'Revised',searchPhrases:'new laptop',questions:[]}]);
  const other = await k.createWorkspace('second','Other catalog','catalog-isolation');
  assert.deepEqual((await k.requests({tenant:other.tenant,actor:'second'})).services,[]);
  await assert.rejects(k.start(as('requester'),'Equipment',2,'direct'),/different person/);
});
