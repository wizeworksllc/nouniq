import assert from 'node:assert/strict';
import test from 'node:test';
import type {Step} from '../src/definition.ts';
import {allowedWords,decidingQuestions,pathOf,pathTime,sampleAnswers,timeWords} from '../src/workflow-path.ts';

const day=(n:number)=>({minutes:n*480,calendar:'weekdays' as const,zone:'UTC'});
const steps:Step[]=[
  {id:'start',type:'start',questions:[{id:'kind',label:'Which laptop?',required:true,kind:'choice',options:['Everyday','Power']},{id:'why',label:'Why?',required:false},{id:'app',label:'App',required:false}]},
  {id:'route',type:'condition',question:'app',equals:'None',matchTarget:'set'},
  {id:'yes',type:'approval',assignee:'',assignment:'requesterManager',instructions:'Is it needed?',onReject:'No',deadline:day(1),bypassWhen:{question:'kind',equals:'Everyday'}},
  {id:'set',type:'humanTask',assignee:'sam',instructions:'Set it up.',deadline:day(2)},
  {id:'end',type:'end',outcome:'Done'}];
const ids=(answers:Record<string,string>)=>pathOf(steps,Object.entries(answers).map(([id,value])=>({id,value}))).map(s=>s.id);
test('a path follows the rules of the workflow and nothing more',()=>{
  assert.deepEqual(decidingQuestions(steps).map(q=>q.id),['kind','app']);
  assert.deepEqual(ids({kind:'Power'}),['start','yes','set','end']);
  assert.deepEqual(ids({kind:'Everyday'}),['start','set','end']);
  assert.deepEqual(ids({kind:'Power',app:'None'}),['start','set','end']);
  assert.deepEqual(sampleAnswers(steps,{id:'app',label:'App',required:false}),['None']);
  // A rule that is not complete never sends the path back or into a loop.
  assert.deepEqual(pathOf([steps[0],{id:'x',type:'condition',question:'why',equals:'a',matchTarget:'start'},steps[4]],[{id:'why',value:'a'}]).map(s=>s.id),['start','end']);
});
test('time words are short, and a path without all limits has no time',()=>{
  assert.equal(timeWords(1),'1 minute');assert.equal(timeWords(240),'4 hours');assert.equal(timeWords(2880),'2 days');
  assert.equal(allowedWords(day(2)),'2 working days');assert.equal(allowedWords({minutes:240,calendar:'weekdays',zone:'UTC'}),'4 working hours');
  assert.equal(allowedWords({minutes:360,calendar:'weekdays',zone:'UTC',opens:'08:00',closes:'14:00'}),'1 working day');
  assert.equal(pathTime(steps),'3 working days');
  assert.equal(pathTime([steps[0],{id:'t',type:'humanTask',assignee:'sam',instructions:'x'},steps[3],steps[4]]),undefined);
  assert.equal(pathTime([steps[0],steps[4]]),undefined);
});
