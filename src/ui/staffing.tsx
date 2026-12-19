import {useState} from 'react';
import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {deadlineZones,weekNames} from '../definition.ts';
import type {Roster} from '../staffing.ts';

export type Staff={actor:string;work_slots:number|null;staffing:Roster;skills:string[];today:string;on_shift:boolean};
export function status(until:string,today:string){
  if(until<today)return 'Too old';
  return Date.parse(until)-Date.parse(today)<=30*86400000?'Soon too old':'Good';
}
export function describe(s:Roster['shifts'][number]){
  return s.days.map(day=>weekNames[day].slice(0,3)).join(', ')+' / '+s.opens+' to '+s.closes+(s.opens>s.closes?' next day':'')+(s.weeks?' / Every '+s.weeks+' weeks from '+s.anchor:'');
}
export function StaffEditor({name,row,skills,plan,change}:{name:string;row:Staff;skills:string[];plan:Roster;change:(next:Roster)=>void}){
  const [off,setOff]=useState('');
  const patch=(i:number,fields:Partial<Roster['shifts'][number]>)=>change({...plan,shifts:plan.shifts.map((s,n)=>n===i?{...s,...fields}:s)});
  const expired=row.skills.filter(s=>Object.hasOwn(row.staffing.expires,s)&&row.staffing.expires[s]<row.today);
  return <Collapse ghost><CollapseTitle>Shifts and credentials for {name} / {row.on_shift?'On shift':'Off shift'}{expired.length?' / '+expired.length+' expired':''}</CollapseTitle>
    <CollapseContent><div className="intake-form">
      <label>Staffing time zone<NativeSelect value={plan.zone} onChange={e=>change({...plan,zone:e.target.value})}>
        {deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label>
      <h4>Credential expiration</h4>
      <p>Credentials remain valid through the selected date in this time zone. Leave blank for no expiration. Expired or removed required skills return unfinished tasks to the queue.</p>
      {!skills.length&&<small>Enter team skills to set expiration dates.</small>}
      {skills.map(s=>{
        const until=Object.hasOwn(plan.expires,s)?plan.expires[s]:'';
        return <label key={s}>Valid through for {s}<Input type="date" value={until} aria-label={'Valid through for '+s} onChange={e=>{
          const expires={...plan.expires,[s]:e.target.value};if(!e.target.value)delete expires[s];change({...plan,expires});
        }}/>{until&&plan.zone===row.staffing.zone&&<small>{status(until,row.today)}</small>}</label>;
      })}
      <h4>Weekly shifts</h4>
      <p>Without shifts this provider is available all day. Choose start days for each shift. An earlier end time means the next day.</p>
      {plan.shifts.map((s,i)=><Fieldset key={i}><FieldsetLegend>Shift {i+1}</FieldsetLegend>
        <div className="buttons">{weekNames.slice(1).map((day,j)=><label key={day}><Checkbox checked={s.days.includes(j+1)}
          onChange={e=>patch(i,{days:e.target.checked?[...s.days,j+1].sort():s.days.filter(d=>d!==j+1)})}/>{day}</label>)}</div>
        <label>Shift start<Input type="time" value={s.opens} onChange={e=>patch(i,{opens:e.target.value})}/></label>
        <label>Shift end<Input type="time" value={s.closes} onChange={e=>patch(i,{closes:e.target.value})}/></label>
        <label>Repeat shift<NativeSelect aria-label="Repeat shift" value={s.weeks??1} onChange={e=>{
          const weeks=Number(e.target.value);
          const monday=new Date(row.today);
          monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
          patch(i,weeks===1?{weeks:undefined,anchor:undefined}:{weeks,anchor:s.anchor||monday.toISOString().slice(0,10)});
        }}><option value={1}>Every week</option>{[2,3,4].map(n=><option key={n} value={n}>Every {n} weeks</option>)}</NativeSelect></label>
        {s.weeks&&<label>First Monday<Input type="date" required value={s.anchor??''} onChange={e=>patch(i,{anchor:e.target.value})}/>
          <small>Choose the Monday of the first working week. The shift stays inactive until then.</small></label>}
        <small>{describe(s)}</small>
        <Button type="button" variant="link" onClick={()=>change({...plan,shifts:plan.shifts.filter((_,n)=>n!==i)})}>Remove shift {i+1}</Button>
      </Fieldset>)}
      <Button type="button" disabled={plan.shifts.length>=14} variant="outline" onClick={()=>change({...plan,shifts:[...plan.shifts,{days:[1,2,3,4,5],opens:'09:00',closes:'17:00'}]})}>Add weekly shift</Button>
      <label>Day off<Input type="date" value={off} onChange={e=>setOff(e.target.value)}/></label>
      <Button type="button" variant="outline" disabled={!off||plan.off.includes(off)||plan.off.length>=100} onClick={()=>{change({...plan,off:[...plan.off,off].sort()});setOff('');}}>Add day off</Button>
      {plan.off.map(d=><Button key={d} type="button" variant="link" onClick={()=>change({...plan,off:plan.off.filter(x=>x!==d)})}>Remove day off {d}</Button>)}
    </div></CollapseContent>
  </Collapse>;
}
