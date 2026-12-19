import assert from 'node:assert/strict';
import test from 'node:test';
import { compareSteps, orderedSteps } from '../src/version-comparison.ts';
import type { Step } from '../src/definition.ts';

const start:Step={id:'start',type:'start'};
const task:Step={id:'assign',type:'humanTask',assignee:'provider',instructions:'Prepare equipment'};
const approval:Step={id:'review',type:'approval',assignee:'manager',instructions:'Review',onReject:'Declined'};
const end:Step={id:'end',type:'end',outcome:'Ready'};

test('version comparison follows published edges and compares settings by value',()=>{
  const from=orderedSteps({nodes:[end,task,start],edges:[{from:task.id,to:end.id},{from:start.id,to:task.id}]});
  assert.deepEqual(compareSteps(from,[{...start,questions:[],summary:''},{...task},end]),[]);
  const after:Step[]=[{...start,questions:[{id:'q',required:false,label:'Location'}]},
    {...task,deadline:{calendar:'weekdays',minutes:120,zone:'UTC'},assignee:'another'},end];
  const changes=compareSteps(from,after);
  assert.deepEqual(changes.map(c=>c.id),['start','assign']);
  assert.equal(changes[0].fields[0].after,'1. Location (optional)');
  assert.deepEqual(changes[1].fields.map(f=>f.key),['Assigned to','Time allowed','Work calendar','Time zone','Default hours']);
  assert.equal(changes[1].fields[4].after,'09:00 to 17:00');
  const updated:Step={...task,assignee:'another',deadline:{calendar:'weekdays',minutes:120,zone:'UTC',
    hours:{'6':[{opens:'08:00',closes:'12:00'}],'2027-03-13':[]}}};
  const [calendar]=compareSteps(after,[after[0],updated,end]);
  assert.deepEqual(calendar.fields.map(f=>[f.key,f.after]),[['Hours on Saturday','08:00 to 12:00'],['Hours on 2027-03-13','Closed']]);
});

test('insertions and removals preserve retained order while an actual reorder is reported',()=>{
  const original=[start,task,approval,end];
  const receipt:Step={type:'issueReceipt',id:'receipt',scenario:'normal'};
  const changes=compareSteps(original,[start,receipt,task,end]);
  assert.deepEqual(changes.map(c=>[c.id,c.status]),[['receipt','Added'],['review','Removed']]);
  const swapped=compareSteps(original,[start,approval,task,end]);
  assert.deepEqual(swapped.map(c=>[c.id,c.fields[0].before,c.fields[0].after]),[['review','3','2'],['assign','2','3']]);
});
