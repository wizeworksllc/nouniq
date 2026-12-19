import {Button,Checkbox,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {deadlineZones,weekNames,type Deadline,type Shift} from '../definition.ts';
import type {ServiceClock} from '../service-targets.ts';
import {field,tick} from './parts.tsx';
import {Wait} from './sentence-fields.tsx';

const line='flex flex-wrap items-center gap-x-4 gap-y-1',row='flex flex-wrap items-end gap-3',hoursOf=(shifts:Shift[])=>shifts.length?shifts.map(s=>s.opens+' to '+s.closes).join(' and '):'closed';
// Other hours for one day of the week or one date, and more than one shift on a day.
function OtherHours({policy,change}:{policy:Deadline;change:(p:Deadline)=>void}){
  const [day,setDay]=useState('default'),[date,setDate]=useState(''),[opens,start]=useState('13:00'),[closes,end]=useState('17:00');
  const key=day==='date'?date:day,every=day==='default',hours=policy.hours??{},current=(every?policy.extraShifts:hours[key])??[];
  const after=current.at(-1)?.closes??(every?policy.closes??'17:00':''),free=!!policy.holidays?.includes(key),closed=!key||free,wrong=opens<after||closes<=opens;
  const save=(shifts:Shift[])=>change(every?{...policy,extraShifts:shifts}:{...policy,hours:{...hours,[key]:shifts}});
  return <div className="flex flex-col gap-3"><p className="m-0 font-semibold">Other hours</p>
    <div className={row}><label className={field}>When<NativeSelect aria-label="Day with other hours" value={day} onChange={e=>setDay(e.target.value)}><option value="default">Each working day</option>
        {weekNames.slice(1).map((label,i)=><option key={i} value={i+1}>{label}</option>)}<option value="date">One date</option></NativeSelect></label>
      {day==='date'&&<label className={field}>Date<Input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>}
      <label className={field}>From<Input type="time" value={opens} onChange={e=>start(e.target.value)}/></label>
      <label className={field}>To<Input type="time" value={closes} onChange={e=>end(e.target.value)}/></label>
      <Button type="button" variant="outline" disabled={closed||!opens||!closes||wrong||current.length>=(every?3:4)} onClick={()=>save([...current,{opens,closes}])}>Add these hours</Button>
      {!every&&<Button type="button" variant="outline" disabled={closed} onClick={()=>save([])}>Closed that day</Button>}</div>
    {free&&<small className="text-muted">This is a free day now. Take it out of the free days first.</small>}
    {wrong&&!closed&&<small className="text-muted">Start at {after||'00:00'} or later, and end after the start.</small>}
    {!!policy.extraShifts?.length&&<div className={line}>Each working day, also {hoursOf(policy.extraShifts)}<Button type="button" variant="link" color="primary" className="p-0" onClick={()=>change({...policy,extraShifts:policy.extraShifts!.slice(0,-1)})}>Take out the last one</Button></div>}
    {Object.entries(hours).map(([d,shifts])=>{const label=weekNames[Number(d)]??d;return <div key={d} className={line}>{label}: {hoursOf(shifts)}
      <Button type="button" variant="link" color="primary" className="p-0" aria-label={'Use the normal hours on '+label} onClick={()=>{const next={...hours};delete next[d];change({...policy,hours:next});}}>Use the normal hours</Button></div>;})}</div>;
}
function FreeDays({policy,change}:{policy:Deadline;change:(p:Deadline)=>void}){
  const [day,setDay]=useState(''),days=policy.holidays??[];
  return <div className="flex flex-col gap-3"><div className={row}><label className={field}>Free day<Input aria-label="Free day" type="date" value={day} onChange={e=>setDay(e.target.value)}/></label>
      <Button type="button" variant="outline" disabled={!day||!!policy.hours?.[day]||days.length>=50||days.includes(day)} onClick={()=>{change({...policy,holidays:[...days,day].sort()});setDay('');}}>Add a free day</Button></div>
    {days.length>0&&<div className={line}>{days.map(d=><Button type="button" key={d} size="sm" color="shell" aria-label={'Take out the free day '+d} onClick={()=>change({...policy,holidays:days.filter(v=>v!==d)})}>{d} ×</Button>)}</div>}</div>;
}

export function RegionalCalendars({policy,change,label}:{policy?:ServiceClock;change:(value:ServiceClock)=>void;label:string}){
  if(!policy||policy.calendar!=='weekdays')return null;
  const desks=policy.regions??[],free=deadlineZones.filter(z=>z!==policy.zone&&!desks.some(s=>s.zone===z)),update=(regions:Deadline[])=>change({...policy,regions});
  return <Fieldset className="m-0 flex flex-col gap-4"><FieldsetLegend>{label}: other places that help</FieldsetLegend>
    <p className="m-0 text-muted">Up to three more time zones. The clock runs when one of them is open. Each place has its own free days.</p>
    {desks.map((desk,i)=><div key={i} className="flex flex-col items-start gap-3"><DeadlineEditor policy={desk} service provider region={label+', place '+(i+1)} change={d=>{if(d)update(desks.map((s,n)=>n===i?d:s));}}/>
      <Button type="button" variant="ghost" color="error" size="sm" onClick={()=>update(desks.filter((_,n)=>i!==n))}>Take out place {i+1}</Button></div>)}
    {new Set([policy.zone,...desks.map(d=>d.zone)]).size<=desks.length&&<p role="alert" className="m-0 text-error">Each place needs its own time zone.</p>}
    <Button type="button" variant="outline" className="self-start" disabled={desks.length>=3} onClick={()=>update([...desks,{minutes:policy.minutes,zone:free[0],calendar:'weekdays'}])}>Add a place</Button></Fieldset>;
}

type Props={region?:string;response?:boolean;provider?:boolean;service?:boolean;exact?:boolean;policy?:Deadline;change:(value?:Deadline)=>void};
// The clock of a step or of a service. "exact" is the part in the builder: its sentence has the other choices.
export function DeadlineEditor({policy,change,provider,service=false,response=false,exact=false,region}:Props){
  function pick(calendar:string){
    if(calendar!=='elapsed'&&calendar!=='weekdays')return change(undefined);
    change({calendar,minutes:policy?.minutes??480,zone:policy?.zone??'UTC',...(policy?.onTimeout!==undefined?{onTimeout:policy.onTimeout}:{}),...(policy?.pauseOnReply?{pauseOnReply:true}:{}),...(calendar==='weekdays'&&policy?.holidays?{holidays:policy.holidays}:{})});
  }
  return <Fieldset className="m-0 flex flex-col gap-4"><FieldsetLegend>{region??(response?'Hours for the first answer':service?'When it must be done':'Exact time and working hours')}</FieldsetLegend>
    {!region&&<label className={field}>The clock runs<NativeSelect value={policy?.calendar??'none'} onChange={e=>pick(e.target.value)}>
      {!exact&&<option value="none">{response?'Same hours as “done”':'No limit'}</option>}<option value="elapsed">All day and night</option><option value="weekdays">Only in working hours</option></NativeSelect></label>}
    {policy&&!region&&!response&&<div role="group" aria-label="Time limit" className="flex flex-wrap items-center gap-2.5"><span className="font-semibold">At most</span><Wait label="Time limit" most={43200} minutes={policy.minutes||1} change={minutes=>change({...policy,minutes})}/></div>}
    {policy?.calendar==='weekdays'&&<><div className={row}>
        <label className={field}>The day starts<Input type="time" required value={policy.opens??'09:00'} onChange={e=>change({...policy,opens:e.target.value,closes:policy.closes??'17:00'})}/></label>
        <label className={field}>The day ends<Input type="time" required value={policy.closes??'17:00'} onChange={e=>change({...policy,opens:policy.opens??'09:00',closes:e.target.value})}/></label>
        <label className={field}>Time zone<NativeSelect value={policy.zone} onChange={e=>change({...policy,zone:e.target.value})}>{deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label></div>
      <OtherHours policy={policy} change={change}/><FreeDays policy={policy} change={change}/></>}
    {policy&&!region&&!response&&!exact&&(service||provider)&&<label className={tick}><Checkbox color="primary" checked={policy.pauseOnReply??false} onChange={e=>change({...policy,pauseOnReply:e.target.checked})}/>Stop the clock when we wait for an answer of the person who asked</label>}
    {policy&&response&&<p className="m-0 text-muted">This is only about the hours. The time for a first answer stays the same.</p>}</Fieldset>;
}
