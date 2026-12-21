import {Button,DropdownMenu,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,DropdownMenuLabel,DropdownMenuTrigger,Progress} from '@wizeworks/silicaui-react';
import {ChevronDown,Users} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import type {LoadPerson,TeamLoad} from '../team-load.ts';
import {api,useResource} from './common.tsx';
import {Face,firstName} from './parts.tsx';

// Give one job, or many, to a person or a team. Every manager page uses this.
export type Job={run:string;node:string;title:string;kind:string|null;assignee:string|null;team:string|null;triage:boolean|null;assignment_revision:number|null;required_skills?:string[]};
export type Target={kind:'person'|'team';id:string;name:string};
export const useLoad=(base:string)=>useResource<TeamLoad>(base+'team-load',30000);
export const changed=()=>window.dispatchEvent(new Event('nouniq-changed'));
export const canGive=(j:Job)=>j.kind==='humanTask';

export async function give(base:string,j:Job,to:Target,note=''){
  const job={run:j.run,node:j.node,revision:j.assignment_revision},reason=note.trim()||'A manager gave you this job.';
  if(to.kind==='person')await api(base+'reassign',{...job,provider:to.id,reason});
  else await api(base+'route-team',{...job,team:to.id,reason,id:crypto.randomUUID()});
}
// Do the same thing for many requests. One problem does not stop the others, and the person reads what happened.
export async function each<T extends {title:string}>(jobs:T[],act:(job:T)=>Promise<unknown>,done:(n:number)=>string){
  const bad:string[]=[];
  for(const job of jobs)try{await act(job);}catch(e){bad.push('“'+job.title+'” did not change. '+(e as Error).message);}
  changed();
  if(bad.length===jobs.length)throw Error(bad.join(' '));
  return [done(jobs.length-bad.length),...bad].join(' ');
}
// The person with the most room who is at work now and in the team of the job.
export function suggest(load:TeamLoad|undefined,jobs:Job[]):Target|undefined{
  const fits=(p:LoadPerson)=>p.load==='room'&&jobs.every(j=>canGive(j)&&p.actor!==j.assignee&&(j.team?p.teams.includes(j.team):true));
  const p=load?.people.filter(fits).sort((a,b)=>a.open-b.open||a.name.localeCompare(b.name))[0];
  return p&&jobs.length?{kind:'person',id:p.actor,name:p.name}:undefined;
}
const half=(minutes:number)=>Math.round(minutes/30)/2;
export function loadWords(p:LoadPerson){
  if(p.day&&p.booked!==null)return (p.open?p.open+(p.open===1?' job. ':' jobs. '):'')+half(p.booked)+' of '+half(p.day)+' hours due today';
  if(p.slots!==null)return p.open+' of '+p.slots+(p.slots===1?' job':' jobs');
  return p.open+(p.open===1?' job':' jobs');
}
export function LoadBar({p}:{p:LoadPerson}){
  const hours=p.day&&p.booked!==null;
  return <Progress color={p.load==='full'?'warning':'primary'} aria-label={'Work of '+p.name+', '+loadWords(p)} max={hours?p.day!:p.slots??6} value={Math.min(hours?p.booked!:p.open,hours?p.day!:p.slots??6)}/>;
}
const about={full:'Too much work',room:'Has room',fine:'',off:'Not at work'};

// The server says who can do the job. The list adds how busy each person is.
export function GiveMenu({base,jobs,load,pick,children,disabled,variant='outline',color}:{base:string;jobs:Job[];load?:TeamLoad;pick:(to:Target)=>void;children:ReactNode;disabled?:boolean;variant?:'outline'|'solid'|'ghost';color?:'primary'|'neutral'}){
  const [open,setOpen]=useState(false),teams=new Set(jobs.map(j=>j.team??'')),team=teams.size===1?[...teams][0]:'',owners=new Set(jobs.map(j=>j.assignee));
  const skills=jobs.flatMap(j=>j.required_skills??[]);
  const list=useResource<{actor:string;name:string;skills?:string[]}[]>(open?base+'providers'+(team?'?team='+encodeURIComponent(team):''):null);
  const people=list.data?.filter(p=>!(owners.size===1&&owners.has(p.actor))&&skills.every(s=>p.skills?.includes(s)));
  const groups=jobs.every(j=>j.triage)?load?.teams.filter(t=>t.id!==team&&load.people.some(p=>p.teams.includes(t.id))):undefined;
  return <DropdownMenu open={open} onOpenChange={setOpen}><DropdownMenuTrigger><Button variant={variant} color={color} disabled={disabled}>{children}<ChevronDown size={16} aria-hidden="true"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
    <DropdownMenuGroup><DropdownMenuLabel>{list.error||(!people?'One moment':people.length?'People at work':'Nobody can take it now')}</DropdownMenuLabel>
      {people?.map(p=>{const busy=load?.people.find(l=>l.actor===p.actor);return <DropdownMenuItem key={p.actor} onClick={()=>pick({kind:'person',id:p.actor,name:p.name})}><Face name={p.name} size="xs"/>{p.name}
        {busy&&about[busy.load]&&<span className="ml-auto pl-4 text-sm text-muted">{about[busy.load]}</span>}</DropdownMenuItem>;})}</DropdownMenuGroup>
    {!!groups?.length&&<DropdownMenuGroup><DropdownMenuLabel>Teams</DropdownMenuLabel>{groups.map(t=><DropdownMenuItem key={t.id} onClick={()=>pick({kind:'team',id:t.id,name:t.name})}><Users size={18}/>{t.name}</DropdownMenuItem>)}</DropdownMenuGroup>}
  </DropdownMenuContent></DropdownMenu>;
}
export const gaveWords=(to:Target)=>to.kind==='team'?to.name+' has it now. The first free person takes it.':firstName(to.name)+' has it now.';
export const firstTarget=(to:Target)=>to.kind==='team'?to.name:firstName(to.name);
