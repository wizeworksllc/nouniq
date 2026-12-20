import {Button,Checkbox,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {Plus,X} from 'lucide-react';
import {useState} from 'react';
import {deadlineZones,weekNames} from '../definition.ts';
import type {Roster} from '../staffing.ts';
import {field} from './parts.tsx';
import {row} from './setting-page.tsx';

export type Staff={actor:string;work_slots:number|null;staffing:Roster;skills:string[];today:string;on_shift:boolean};
export function status(until:string,today:string){
  if(until<today)return 'Too old';
  return Date.parse(until)-Date.parse(today)<=30*86400000?'Soon too old':'Good';
}
export function describe(s:Roster['shifts'][number]){
  return s.days.map(day=>weekNames[day].slice(0,3)).join(', ')+' / '+s.opens+' to '+s.closes+(s.opens>s.closes?' next day':'')+(s.weeks?' / Every '+s.weeks+' weeks from '+s.anchor:'');
}
const dayName=(d:string)=>new Date(d+'T12:00').toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'});
// When a person works, until when a certificate is good, and the days off.
export function StaffEditor({name,row:now,skills,plan,change}:{name:string;row:Staff;skills:string[];plan:Roster;change:(next:Roster)=>void}){
  const [off,setOff]=useState(''),patch=(i:number,fields:Partial<Roster['shifts'][number]>)=>change({...plan,shifts:plan.shifts.map((s,n)=>n===i?{...s,...fields}:s)});
  const monday=()=>{const d=new Date(now.today);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10);};
  return <div className="flex flex-col gap-5 pt-3"><label className={field+' self-start'}>Time zone<NativeSelect value={plan.zone} onChange={e=>change({...plan,zone:e.target.value})}>{deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label>
    <div className="flex flex-col gap-3"><p className="m-0 font-semibold">Work hours</p>{!plan.shifts.length&&<p className="m-0 text-muted">No hours yet. So {name} can get a job at any time.</p>}
      {plan.shifts.map((s,i)=><Fieldset key={i} className="m-0 flex flex-col gap-3 rounded-2xl border border-base-300 p-4"><FieldsetLegend className="sr-only">Work hours {i+1}</FieldsetLegend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">{weekNames.slice(1).map((day,j)=><label key={day} className="m-0 flex items-center gap-2 font-normal"><Checkbox color="primary" checked={s.days.includes(j+1)} onChange={e=>patch(i,{days:e.target.checked?[...s.days,j+1].sort():s.days.filter(d=>d!==j+1)})}/>{day}</label>)}</div>
        <div className={row}><label className={field}>From<Input type="time" value={s.opens} onChange={e=>patch(i,{opens:e.target.value})}/></label><label className={field}>To<Input type="time" value={s.closes} onChange={e=>patch(i,{closes:e.target.value})}/></label>
          <label className={field}>How often<NativeSelect value={s.weeks??1} onChange={e=>{const weeks=Number(e.target.value);patch(i,weeks===1?{weeks:undefined,anchor:undefined}:{weeks,anchor:s.anchor||monday()});}}><option value={1}>Every week</option>{[2,3,4].map(n=><option key={n} value={n}>Every {n} weeks</option>)}</NativeSelect></label>
          {s.weeks&&<label className={field}>The first Monday<Input type="date" required value={s.anchor??''} onChange={e=>patch(i,{anchor:e.target.value})}/></label>}
          <Button type="button" variant="ghost" size="sm" color="error" className="ml-auto" aria-label={'Take out work hours '+(i+1)} onClick={()=>change({...plan,shifts:plan.shifts.filter((_,n)=>n!==i)})}>Take it out</Button></div>{s.opens>s.closes&&<p className="m-0 text-sm text-muted">This ends on the next day.</p>}</Fieldset>)}
      <Button type="button" variant="link" color="primary" className="self-start p-0" disabled={plan.shifts.length>=14} onClick={()=>change({...plan,shifts:[...plan.shifts,{days:[1,2,3,4,5],opens:'09:00',closes:'17:00'}]})}><Plus size={18}/>Add work hours</Button></div>
    {skills.length>0&&<div className="flex flex-col gap-3"><p className="m-0 font-semibold">Until when a skill is good</p><p className="m-0 text-muted">Leave it empty when it has no end. After the date, jobs that need the skill go back to the team.</p>
      <div className={row}>{skills.map(s=>{const until=Object.hasOwn(plan.expires,s)?plan.expires[s]:'';return <label key={s} className={field}>{s}<Input type="date" aria-label={'“'+s+'” is good until'} value={until} onChange={e=>{const expires={...plan.expires,[s]:e.target.value};if(!e.target.value)delete expires[s];change({...plan,expires});}}/>{until&&plan.zone===now.staffing.zone&&<small>{status(until,now.today)}</small>}</label>;})}</div></div>}
    <div className="flex flex-col gap-3"><p className="m-0 font-semibold">Days off</p>{plan.off.length>0&&<div className="flex flex-wrap gap-2">{plan.off.map(d=><Button key={d} type="button" variant="outline" size="sm" aria-label={'Take out the day off '+dayName(d)} onClick={()=>change({...plan,off:plan.off.filter(x=>x!==d)})}>{dayName(d)}<X size={15}/></Button>)}</div>}
      <div className={row}><label className={field}>Day<Input type="date" value={off} onChange={e=>setOff(e.target.value)}/></label><Button type="button" variant="outline" disabled={!off||plan.off.includes(off)||plan.off.length>=100} onClick={()=>{change({...plan,off:[...plan.off,off].sort()});setOff('');}}>Add the day</Button></div></div></div>;
}
