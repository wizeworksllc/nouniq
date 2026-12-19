import test from 'node:test';
import assert from 'node:assert/strict';
import type { Step } from '../src/definition.ts';
import { simulate,type TestChoice } from '../src/simulation.ts';

const steps:Step[]=[
  {type:'start',id:'start'},
  {type:'approval',id:'review',assignee:'manager',instructions:'Review request',onReject:'Access declined'},
  {type:'humanTask',id:'grant',assignee:'technician',instructions:'Grant access',deadline:{minutes:60,calendar:'elapsed',zone:'UTC'}},
  {type:'setValue',id:'record',key:'access',value:'granted'},
  {type:'issueReceipt',id:'receipt',scenario:'recovery-drill'},
  {type:'end',id:'end',outcome:'Access confirmed'},
];

test('a test decision applies only at its own step and a decline ends the simulation',()=>{
  const choices=new Map<string,TestChoice>([['grant',{action:'complete'}]]);
  assert.equal(simulate(steps,choices).current.id,'review');
  choices.set('review',{action:'decline'});
  const result=simulate(steps,choices);
  assert.equal(result.status,'declined');
  assert.equal(result.outcome,'Access declined');
  assert.deepEqual(result.trace.map(e=>e.node),['start','review','review']);
  assert.equal(result.facts.size,0);
});

test('a missed deadline keeps the assignment and a blocked receipt waits for a simulated retry',()=>{
  const choices=new Map<string,TestChoice>([['review',{action:'approve'}],['grant',{deadlinePassed:true}]]);
  const waiting=simulate(steps,choices);
  assert.equal(waiting.status,'waiting');
  assert.equal(waiting.current.id,'grant');
  assert.equal(waiting.trace.at(-1)?.label,'Deadline escalated');
  choices.set('grant',{deadlinePassed:true,action:'complete'});
  const blocked=simulate(steps,choices);
  assert.equal(blocked.status,'blocked');
  assert.equal(blocked.facts.get('access'),'granted');
  assert.equal(blocked.outcome,undefined);
  choices.set('receipt',{action:'retry'});
  const finished=simulate(steps,choices);
  assert.equal(finished.status,'completed');
  assert.equal(finished.outcome,'Access confirmed');
  assert.equal(finished.trace.filter(e=>e.label==='Receipt confirmed').length,1);
  assert.equal(simulate(steps,new Map()).facts.size,0);
});

test('an automatic-only path confirms normal receipts and retains the most recent recorded value',()=>{
  const result=simulate([steps[0],{type:'setValue',id:'a',key:'state',value:'planned'},
    {type:'issueReceipt',id:'send',scenario:'normal'},{type:'setValue',id:'b',key:'state',value:'done'},steps[5]],new Map());
  assert.equal(result.status,'completed');
  assert.deepEqual([...result.facts],[['state','done']]);
  assert.equal(result.trace.length,5);
});

test('manual directory verification, child launch recovery and declined child outcomes follow the runtime model',()=>{
  const branch:Step={type:'children',id:'fan',workflows:[{definition:'IT',version:1}]};
  const graph:Step[]=[steps[0],{type:'entraGroup',id:'directory',group:'software',fallback:'it'},branch,steps[5]];
  const c=new Map<string,TestChoice>([['directory',{external:'manual'}],['fan',{external:'launch-blocked'}]]);
  assert.equal(simulate(graph,c).current.id,'directory');
  c.set('directory',{external:'manual',action:'complete'});
  assert.equal(simulate(graph,c).status,'blocked');
  c.set('fan',{external:'launch-blocked',action:'retry'});
  assert.equal(simulate(graph,c).status,'waiting');
  c.set('fan',{external:'launch-blocked',action:'retry',resumed:true});
  assert.equal(simulate(graph,c).status,'completed');
  c.set('fan',{declinedChild:'IT',action:'complete'});
  assert.equal(simulate(graph,c).outcome,'Declined in IT');
  c.set('directory',{external:'retry-confirmed'});
  assert.ok(simulate(graph,c).trace.some(e=>e.label==='Directory retry'));
});

test('a paused directory waits for resumption and each failed verification requires a provider',()=>{
  const graph:Step[]=[steps[0],{id:'group',type:'entraGroup',group:'engineering',fallback:'tech'},steps[5]];
  for(const external of ['missing-identity','access-denied','unconfirmed'] as const){
    const c=new Map<string,TestChoice>([['group',{external}]]);
    assert.equal(simulate(graph,c).status,'waiting');
    c.set('group',{external,action:'complete'});
    const result=simulate(graph,c);
    assert.equal(result.status,'completed');
    assert.ok(result.trace.some(e=>e.label==='Manual verification completed'));
    assert.ok(!result.trace.some(e=>e.label==='Group membership verified'));
  }
  const c=new Map<string,TestChoice>([['group',{external:'dispatch-paused'}]]);
  assert.equal(simulate(graph,c).current.id,'group');
  c.set('group',{external:'dispatch-paused',resumed:true});
  assert.equal(simulate(graph,c).status,'completed');
});
