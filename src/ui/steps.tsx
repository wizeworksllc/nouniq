import {CalendarClock,Check,CircleHelp,GitBranch,KeyRound,MessageCircle,PenLine,Radio,Send,Split,Wrench,type LucideIcon} from 'lucide-react';
import {comparisonNames,votingRules,type IntakePredicate,type Step} from '../definition.ts';
import {allowedWords,questionsOf,timeWords} from '../workflow-path.ts';
import type {Person} from './common.tsx';
import {listOf,Pic,Shape,type Noun,type Size} from './parts.tsx';
import {versionNumber} from './version-numbers.ts';

// Every page shows a step as one sentence. The words come from here, so the pages always agree.
export type Names={people:Pick<Person,'actor'|'name'>[];teams:{id:string;name:string}[];groups:{id:string;name:string}[]};
export type Part=string|{k:string;v:string};
export type Middle=Exclude<Step['type'],'start'|'end'>;
export const newSteps:{group:string;types:[Middle,string][]}[]=[
  {group:'People',types:[['humanTask','Somebody does a job'],['approval','Somebody says yes or no'],['notify','Tell the person who asked']]},
  {group:'The way it goes',types:[['condition','Go a different way'],['delay','Wait some time'],['signal','Wait for a signal'],['children','Start other workflows']]},
  {group:'By itself',types:[['setValue','Write something down'],['entraGroup','Add to a Microsoft group'],['issueReceipt','Wait for a receipt']]},
];
const looks:Record<Exclude<Step['type'],'start'>,[Noun,LucideIcon]>={humanTask:['process',Wrench],approval:['person',CircleHelp],notify:['person',MessageCircle],condition:['process',Split],delay:['process',CalendarClock],signal:['process',Radio],
  children:['process',GitBranch],setValue:['thing',PenLine],entraGroup:['person',KeyRound],issueReceipt:['process',Send],end:['thing',Check]};
export function StepShape({step,title,size}:{step:Step;title:string;size?:Size}){
  if(step.type==='start')return <Pic text={title} size={size}/>;
  const [noun,Icon]=looks[step.type];
  return <Shape noun={noun} size={size}><Icon/></Shape>;
}
const nameIn=(list:{id:string;name:string}[],id:string)=>list.find(x=>x.id===id)?.name;
export function whoWords(step:Step,names:Names):string{
  if(step.type==='approval'){
    if(step.assignment==='requesterManager')return 'their manager';
    if(step.assignment==='approvalGroup')return nameIn(names.groups,step.assignee)??'a group';
  }
  if(step.type==='humanTask'&&step.assignment==='triage')return 'somebody that a manager picks';
  if(step.type==='humanTask'&&step.assignment==='team')return nameIn(names.teams,step.assignee)??(step.assignee?'a team':'nobody yet');
  if(step.type==='humanTask'||step.type==='approval')return names.people.find(p=>p.actor===step.assignee)?.name??'nobody yet';
  if(step.type==='entraGroup')return names.people.find(p=>p.actor===step.fallback)?.name??'nobody yet';
  return '';
}
export const votingWords:Record<keyof typeof votingRules,string>={both:'Two managers. Both must say yes',majority:'Three managers. Two must say yes',unanimous:'Three managers. All must say yes'};
export const compareWords:Record<keyof typeof comparisonNames,string>={equals:'is',different:'is not',contains:'has the words',before:'is before',after:'is after'};
export const labelOf=(steps:Step[],question:string)=>questionsOf(steps).find(q=>q.id===question)?.label||'a question';
const big=(text:string)=>text.charAt(0).toUpperCase()+text.slice(1),quote=(text:string)=>'“'+(text.trim().replace(/\.$/,'')||'…')+'”';
const rule=(steps:Step[],r:IntakePredicate,k:string):Part[]=>[{k:k+'question',v:quote(labelOf(steps,r.question))},' ',{k:k+'operator',v:compareWords[r.operator??'equals']},' ',{k:k+'equals',v:quote(r.equals)}];
export function shortStep(step:Step|undefined):string{
  if(!step)return 'another step';
  switch(step.type){
    case 'start':return 'the start';case 'end':return 'the end';
    case 'humanTask':case 'approval':return quote(step.instructions);case 'notify':return quote(step.message);
    default:return quote(newSteps.flatMap(g=>g.types).find(([t])=>t===step.type)![1]);
  }
}
// The words of one step, in parts. A part with a key can change, so the page of changes can show the old and the new words.
export function sentence(step:Step,steps:Step[],names:Names):Part[]{
  const who={k:'who',v:whoWords(step,names)};
  switch(step.type){
    case 'start':{
      const asks=step.questions??[];
      return asks.length?['Somebody asks for it. We ask: ',{k:'questions',v:asks.map(q=>q.label.trim()||'…').join(' ')}]:['Somebody asks for it.'];
    }
    case 'condition':return ['If ',...rule(steps,step,''),...(step.additional?[step.additional.mode==='all'?', and more rules match':', or another rule matches']:[]),', go to ',{k:'target',v:shortStep(steps.find(s=>s.id===step.matchTarget))},'. If not, go on.'];
    case 'approval':return [...(step.bypassWhen?['If ',{k:'skip',v:quote(labelOf(steps,step.bypassWhen.question))},' is not ',{k:'skipAnswer',v:quote(step.bypassWhen.equals)},', ']:[]),step.bypassWhen?who:{...who,v:big(who.v)},' says yes or no: ',{k:'instructions',v:quote(step.instructions)},
      ...(step.deadline?['. Without an answer in ',{k:'time',v:allowedWords(step.deadline)},', ',{k:'late',v:step.deadline.onTimeout===undefined?'the managers hear about it':'it stops'},'.']:['.'])];
    case 'humanTask':return [{...who,v:big(who.v)},' does this',...(step.deadline?[' in ',{k:'time',v:allowedWords(step.deadline)}]:[]),': ',{k:'instructions',v:quote(step.instructions)},'.',...(step.requireConfirmation?[' ',{k:'confirm',v:'The person who asked says if it works.'}]:[])];
    case 'delay':return ['We wait ',{k:'time',v:timeWords(step.minutes)},'.'];
    case 'signal':return ['We wait for the signal ',{k:'name',v:quote(step.name)},'.'];
    case 'notify':return ['We tell the person who asked: ',{k:'message',v:quote(step.message)},'.'];
    case 'children':return ['We start ',{k:'workflows',v:listOf(step.workflows.map(w=>quote(w.definition)+', version '+versionNumber(w.definition,w.version)))||'no workflow yet'},' and wait for the end.'];
    case 'setValue':return ['We write down that ',{k:'key',v:quote(step.key)},' is ',{k:'value',v:quote(step.value)},'.'];
    case 'entraGroup':return ['We add the person to a Microsoft group, ',{k:'group',v:step.group||'not picked yet'},'. If that does not work, ',who,' does it.'];
    case 'issueReceipt':return ['We ask the receipt service for a receipt and wait for it',...(step.scenario==='recovery-drill'?[', ',{k:'scenario',v:'as a practice with a problem'}]:[]),'.'];
    case 'end':return ['Done: ',{k:'outcome',v:quote(step.outcome)},'.'];
  }
}
export const plain=(parts:Part[])=>parts.map(p=>typeof p==='string'?p:p.v).join('');
// The short name of a step in the picture of the way.
export function boxWords(step:Step,names:Names,title:string):[string,string]{
  const time='deadline' in step&&step.deadline?', in '+allowedWords(step.deadline):'';
  switch(step.type){
    case 'start':return ['Somebody asks',title];
    case 'approval':return ['Yes or no?','Ask '+whoWords(step,names)];
    case 'humanTask':return [step.instructions||'A job','By '+whoWords(step,names)+time];
    case 'end':return [step.outcome||'The end','The request closes'];
    case 'notify':return ['Tell the person who asked',step.message];
    case 'delay':return ['Wait',timeWords(step.minutes)];
    case 'signal':return ['Wait for a signal',step.name];
    case 'children':return ['Other workflows',listOf(step.workflows.map(w=>w.definition))||'Nothing picked yet'];
    case 'setValue':return ['Write it down',step.key+' is '+step.value];
    case 'entraGroup':return ['Add to a Microsoft group','By itself'];
    case 'issueReceipt':return ['Wait for a receipt','By itself'];
    case 'condition':return ['Another way',''];
  }
}
