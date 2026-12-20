import type {Step} from '../definition.ts';
import type {compareSteps} from '../version-comparison.ts';
import {Tag} from './parts.tsx';
import {labelOf,type Names} from './steps.tsx';

export type Change=ReturnType<typeof compareSteps>[number];
type Field=Change['fields'][number];
const labels:Record<string,string>={'Step type':'Step','Group object ID':'Microsoft group','Fallback provider':'Who does it by hand','Wait in minutes':'Wait, in minutes','Child workflow versions':'Workflows','Requester update':'Message','Intake question':'Question','Matches':'Answer','Match destination':'Goes to',
  'Match policy':'How many rules must match','Owner team':'Who looks after it','Service description':'Short line','Search phrases':'Other words','Assignment method':'How we pick the person','Required skills':'Skills','Approval bypass condition':'Answer that skips it','Assigned to':'Who',
  'Instructions':'What to do','Time allowed':'Time','Work calendar':'The clock runs','Default hours':'Working hours','Holidays':'Free days','Automatic decline at deadline':'Text when nobody answers in time','Pause deadline':'The clock stops','Outcome if declined':'Text after a no','Receiver behavior':'Receipt service','Successful outcome':'Text at the end','Step position':'Place in the list'};
const values:Record<string,string>={team:'A team',triage:'A manager picks',requesterManager:'Their manager',approvalGroup:'A group',Weekdays:'Only in working hours','Around the clock':'All day and night','All comparisons':'All of them','Any comparison':'One of them','While waiting for requester':'When we wait for an answer'};
export const labelOfField=(f:Field)=>f.key.startsWith('child/')?'An answer for “'+f.key.split('/')[1]+'”':labels[f.label]??f.label.replace('Comparison ','Rule ').replace('Group ','Group ');
export function valueOfField(f:Field,value:string|undefined,names:Names,steps:Step[]=[]){
  if(value===undefined)return 'Nothing';
  if(f.key.startsWith('child/'))return value==='No answer'?value:labelOf(steps,value);
  return values[value]??names.people.find(p=>p.actor===value)?.name??names.teams.find(t=>t.id===value)?.name??names.groups.find(g=>g.id===value)?.name??value;
}
export const stateWords={Added:'New',Removed:'Taken out',Changed:'Changed'} as const;
// A short list of everything that is different. Used when two copies of one workflow are next to each other.
export function Differences({changes,names,before,after}:{changes:Change[];names:Names;before:string;after:string}){
  if(!changes.length)return <p role="status" className="m-0 text-muted">There is no difference.</p>;
  return <ul className="m-0 flex list-none flex-col gap-4 p-0" aria-label="What is different">{changes.map(c=><li key={c.id} className="flex flex-col gap-1.5 rounded-2xl border border-base-300 p-4 wrap-anywhere">
    <span className="flex flex-wrap items-center gap-3 font-semibold">Step {c.position}<Tag tone={c.status==='Added'?'primary':c.status==='Removed'?'error':'warning'}>{stateWords[c.status]}</Tag></span>
    {c.fields.filter(f=>f.label!=='Step type').map(f=><span key={f.key} className="block"><span className="text-muted">{labelOfField(f)}. </span>{c.status==='Changed'&&<>{before}: {valueOfField(f,f.before,names).replace(/\.$/,'')}. {after}: </>}{valueOfField(f,c.status==='Removed'?f.before:f.after,names)}</span>)}</li>)}</ul>;
}
