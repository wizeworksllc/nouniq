import {shiftSummary,weekNames,comparisonNames,type AdditionalConditions} from './definition.ts';
import { validate, type Definition, type Step } from './definition.ts';

// A published version, with the person and the day it went live and the requests that still use it.
export type Publication={version:number;number:number;graph:Definition;published_at:string|null;publisher:string|null;open:number};
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:1).map(([k,x])=>[k,stable(x)])):v;
// The database can store the fields of a step in a different order. That is not a change.
export const sameSteps=(a:Step[],b:Step[])=>JSON.stringify(stable(a))===JSON.stringify(stable(b));

export const stepNames:Record<Step['type'],string> = {
  entraGroup:'Grant Entra group access',delay:'Wait for time',signal:'Wait for signal',children:'Run workflows',notify:'Notify requester',condition:'Condition',start:'Request received',humanTask:'Provider task',approval:'Manager approval',
  setValue:'Record a value',issueReceipt:'Issue receipt',end:'Outcome',
};

export function orderedSteps(definition:Definition, draft=false):Step[] {
  const graph=validate(definition,{draft});
  const steps:Step[]=[];
  let id:string|undefined=graph.start;
  while(id){
    steps.push(graph.nodes.get(id)!);
    id=graph.next.get(id);
  }
  return steps;
}

type Field={label:string;value:string};
function fields(step:Step):Map<string,Field> {
  const result=new Map<string,Field>();
  function add(label:string,value:string|undefined,key=label) {
    if(value) result.set(key,{label,value});
  }
  add('Step type',stepNames[step.type]);
  switch(step.type){
    case 'entraGroup': add('Group object ID',step.group);add('Fallback provider',step.fallback);break;
    case 'delay': add('Wait in minutes',String(step.minutes));break;
    case 'signal': add('Signal',step.name);break;
    case 'children':
      add('Child workflow versions',step.workflows.map(c=>c.definition+' v'+c.version).join(', '));
      for(const child of step.workflows) for(const field of child.inputs??[])add(child.definition+' · '+field.to,field.from??'No answer','child/'+child.definition+'/'+field.to);
      break;
    case 'notify': add('Requester update',step.message);break;
    case 'condition': add('Intake question',step.question);add('Comparison',comparisonNames[step.operator??'equals']);add('Matches',step.equals);add('Match destination',step.matchTarget);
      if(step.additional){
        add('Match policy',step.additional.mode==='all'?'All comparisons':'Any comparison');
        function describe(group:AdditionalConditions,prefix:string){
          group.rules.forEach((r,i)=>add(prefix+'Comparison '+(i+(prefix?1:2)),r.question+' · '+comparisonNames[r.operator??'equals']+' · '+r.equals));
          group.groups?.forEach((child,i)=>{
            const path=prefix+'Group '+(i+1);
            add(path,child.mode==='all'?'All comparisons':'Any comparison');describe(child,path+' / ');
          });
        }
        describe(step.additional,'');
      }
      break;
    case 'start':
      add('Owner team',step.ownerTeam);
      add('Service description',step.summary);
      add('Search phrases',step.searchPhrases);
      step.questions?.forEach((q,i)=>add('Intake question',(i+1)+'. '+q.label+(q.providerOnly?' (restricted)':'')+' ('+(q.required?'required':'optional')+')'+(q.kind?' · '+q.kind:'')+(q.options?' · '+q.options.join(', '):'')+(q.prefill?' · starting value '+q.prefill:'')+(q.when?' · when '+q.when.question+' = '+q.when.equals:''),'question/'+q.id));
      break;
    case 'approval':
    case 'humanTask':
      add('Assignment method',step.assignment);
      if(step.type==='humanTask'&&step.requiredSkills?.length)add('Required skills',step.requiredSkills.join(', '));
      if(step.type==='approval' && step.bypassWhen) add('Approval bypass condition',step.bypassWhen.question+' equals '+step.bypassWhen.equals);
      add('Assigned to',step.assignee);
      add('Instructions',step.instructions);
      if(step.deadline){
        add('Time allowed',step.deadline.minutes+' min');
        add('Work calendar',step.deadline.calendar==='weekdays'?'Weekdays':'Around the clock');
        add('Time zone',step.deadline.zone);
        if(step.deadline.calendar==='weekdays'){
          const p=step.deadline;
          add('Default hours',shiftSummary([{opens:p.opens??'09:00',closes:p.closes??'17:00'},...p.extraShifts??[]]));
          for(const [day,shifts] of Object.entries(p.hours??{}))add('Hours on '+(weekNames[Number(day)]??day),shiftSummary(shifts));
        }
        if(step.deadline.holidays?.length)add('Holidays',step.deadline.holidays.join(', '));
        if(step.deadline.onTimeout)add('Automatic decline at deadline',step.deadline.onTimeout);
        if(step.deadline.pauseOnReply)add('Pause deadline','While waiting for requester');
      }
      if(step.type==='approval') add('Outcome if declined',step.onReject);
      break;
    case 'setValue': add('Field',step.key);add('Value',step.value);break;
    case 'issueReceipt': add('Receiver behavior',step.scenario==='normal'?'Confirm receipt':'Recovery drill');break;
    case 'end': add('Successful outcome',step.outcome);break;
  }
  return result;
}

type FieldChange={key:string;label:string;before?:string;after?:string};
type StepChange={id:string;name:string;status:'Added'|'Removed'|'Changed';position:number;fields:FieldChange[]};

export function compareSteps(before:Step[],after:Step[]):StepChange[] {
  const previous=new Map(before.map((s,i)=>[s.id,{step:s,position:i+1}]));
  const next=new Map(after.map((s,i)=>[s.id,{step:s,position:i+1}]));
  // Compare the order of retained steps so inserting a new step doesn't flag every later step.
  const oldOrder=before.filter(s=>next.has(s.id)).map(s=>s.id);
  const newOrder=after.filter(s=>previous.has(s.id)).map(s=>s.id);
  const changes:StepChange[]=[];
  for(const id of new Set([...next.keys(),...previous.keys()])){
    const old=previous.get(id), current=next.get(id);
    const step=(current??old)!;
    const left=old?fields(old.step):new Map<string,Field>();
    const right=current?fields(current.step):new Map<string,Field>();
    const delta:FieldChange[]=[];
    if(old && current && old.position!==current.position && oldOrder.indexOf(id)!==newOrder.indexOf(id)){
      delta.push({key:'position',label:'Step position',before:String(old.position),after:String(current.position)});
    }
    for(const key of new Set([...left.keys(),...right.keys()])){
      const a=left.get(key),b=right.get(key);
      if(a?.value!==b?.value) delta.push({key,label:(b??a)!.label,before:a?.value,after:b?.value});
    }
    if(delta.length) changes.push({id,name:stepNames[step.step.type],status:!old?'Added':!current?'Removed':'Changed',position:step.position,fields:delta});
  }
  return changes;
}
