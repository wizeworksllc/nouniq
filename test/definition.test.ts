import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '../src/definition.ts';

test('an incomplete draft can be reopened but cannot be published', () => {
  const draft = {nodes:[{id:'s',type:'start'},{id:'a',type:'approval',assignee:'',instructions:'Review',onReject:''},{id:'e',type:'end',outcome:'Done'}],
    edges:[{from:'s',to:'a'},{from:'a',to:'e'}]};
  assert.equal(validate(draft,{draft:true}).nodes.size,3);
  assert.throws(()=>validate(draft),/assignee/);
});
import { checklist } from '../scripts/fixture.ts';

test('validates a connected workflow independently of array order', () => {
  assert.equal(validate({ ...checklist, nodes: [...checklist.nodes].reverse() }).start, 'start');
});
const invalid: [string, unknown][] = [
  ['missing assignee', { ...checklist, nodes: checklist.nodes.map(n => n.type === 'humanTask' ? {...n, assignee:''} : n) }],
  ['duplicate ID', { ...checklist, nodes: [...checklist.nodes, checklist.nodes[0]] }],
  ['unknown node type', { ...checklist, nodes: checklist.nodes.map(n => n.type === 'setValue' ? {...n, type:'script'} : n) }],
  ['unimplemented edge condition', { ...checklist, edges: checklist.edges.map(e => ({...e, when:'failure'})) }],
  ['dangling edge', { ...checklist, edges: [{from:'start',to:'absent'}, ...checklist.edges.slice(1)] }],
  ['cycle', { ...checklist, edges: [...checklist.edges.slice(0,2), {from:'verify',to:'prepare'}] }],
  ['unreachable component', { ...checklist, edges: [{from:'start',to:'finish'},{from:'verify',to:'prepare'},{from:'prepare',to:'verify'}] }]
];
for (const [name, graph] of invalid) test('rejects ' + name, () => assert.throws(() => validate(graph)));
