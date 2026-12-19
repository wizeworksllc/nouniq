import { Fieldset, FieldsetLegend, Button, Checkbox, Input, NativeSelect } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import { deadlineZones,weekNames,shiftSummary,type Shift,type Deadline } from '../definition.ts';
import type {ServiceClock} from '../service-targets.ts';
import { time } from './common.tsx';

function CalendarHours({policy,change}:{policy:Deadline;change:(p:Deadline)=>void}){
  const [day,setDay]=useState('default'),[date,setDate]=useState(''),[opens,start]=useState('13:00'),[closes,end]=useState('17:00');
  const key=day==='date'?date:day,defaults=day==='default',hours=policy.hours??{};
  const current=(defaults?policy.extraShifts:hours[key])??[];
  const after=current.at(-1)?.closes??(defaults?policy.closes??'17:00':'');
  const blocked=!key||!!policy.holidays?.includes(key);
  const overlaps=opens<after||closes<=opens;
  const save=(shifts:Shift[])=>change(defaults?{...policy,extraShifts:shifts}:{...policy,hours:{...hours,[key]:shifts}});
  return <Fieldset><FieldsetLegend>Split shifts and exceptions</FieldsetLegend>
    <p>Additional weekday shifts follow the main shift. A day override replaces all regular hours. A date takes precedence over a recurring day.</p>
    <label>Hours for<NativeSelect aria-label="Hours for" value={day} onChange={e=>setDay(e.target.value)}>
      <option value="default">All weekdays</option>
      {weekNames.slice(1).map((label,i)=><option key={i} value={i+1}>{label}</option>)}
      <option value="date">Specific date</option>
    </NativeSelect></label>
    {day==='date'&&<label>Override date<Input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label>}
    <label>Additional opening time<Input type="time" value={opens} onChange={e=>start(e.target.value)}/></label>
    <label>Additional closing time<Input type="time" value={closes} onChange={e=>end(e.target.value)}/></label>
    {key&&blocked&&<small>Remove the holiday first to schedule work on this date.</small>}
    {overlaps&&<small>Choose a start at or after {after||'00:00'} and a later end on the same day.</small>}
    <div className="buttons">
      <Button type="button" variant="outline" disabled={blocked||!opens||!closes||overlaps||current.length>=(defaults?3:4)}
        onClick={()=>save([...current,{opens,closes}])}>Add shift</Button>
      {!defaults&&<Button type="button" variant="outline" disabled={blocked} onClick={()=>save([])}>Mark closed</Button>}
    </div>
    {policy.extraShifts?.map((s,i)=><div key={i}>Weekdays / {shiftSummary([s])}
      <Button type="button" variant="link" onClick={()=>change({...policy,extraShifts:policy.extraShifts?.filter((_,n)=>n!==i)})}>Remove shift {i+2}</Button></div>)}
    {Object.entries(hours).map(([d,shifts])=>{
      const label=weekNames[Number(d)]??d;
      return <div key={d}>{label} / {shiftSummary(shifts)}
        <Button type="button" variant="link" onClick={()=>{const next={...hours};delete next[d];change({...policy,hours:next});}}>Reset {label}</Button></div>;
    })}
  </Fieldset>;
}

export function RegionalCalendars({policy,change,label}:{policy?:ServiceClock;change:(value:ServiceClock)=>void;label:string}){
  if(!policy||policy.calendar!=='weekdays')return null;
  const desks=policy.regions??[];
  const update=(regions:Deadline[])=>change({...policy,regions});
  const available=deadlineZones.filter(z=>z!==policy.zone&&!desks.some(s=>s.zone===z));
  return <Fieldset><FieldsetLegend>{label} coverage</FieldsetLegend>
    <small>Add up to three time zones. A minute counts once whenever any desk is open. Each desk follows its own holidays.</small>
    {desks.map((desk,i)=><div key={i}>
      <DeadlineEditor policy={desk} service provider region={label+' region '+(i+1)} change={d=>{
        if(d)update(desks.map((s,n)=>n===i?d:s));
      }}/>
      <Button type="button" variant="link" onClick={()=>update(desks.filter((_,n)=>i!==n))}>Remove {label.toLowerCase()} region {i+1}</Button>
    </div>)}
    {available.length>deadlineZones.length-1-desks.length&&<p role="alert">Select a different time zone for each desk.</p>}
    <Button type="button" variant="outline" disabled={desks.length>=3} onClick={()=>update([...desks,
      {minutes:policy.minutes,zone:available[0],calendar:'weekdays'}])}>Add {label.toLowerCase()} region</Button>
  </Fieldset>;
}

export function DeadlineEditor({policy,change,provider,service=false,response=false,region}:{region?:string;response?:boolean;provider:boolean;service?:boolean;policy?:Deadline;change:(value?:Deadline)=>void}) {
  const [holiday,setHoliday]=useState('');
  return <Fieldset><FieldsetLegend>{region?region:response?'First response calendar':service?'Resolution target':'Deadline escalation'}</FieldsetLegend>
    {!region&&<label>Work calendar<NativeSelect value={policy?.calendar ?? 'none'} onChange={e=>{
      const calendar=e.target.value;
      if (calendar==='elapsed' || calendar==='weekdays') change({calendar,minutes:policy?.minutes ?? 60,zone:policy?.zone ?? 'UTC',
        ...(policy?.onTimeout!==undefined?{onTimeout:policy.onTimeout}:{}),...(policy?.pauseOnReply?{pauseOnReply:true}:{}),...(calendar==='weekdays' && policy?.holidays?{holidays:policy.holidays}:{})});
      else change(undefined);
    }}><option value="none">{response?'Use resolution calendar':'No deadline'}</option><option value="elapsed">Around the clock</option>
      <option value="weekdays">Weekdays, custom hours</option></NativeSelect></label>}
    {policy && <>{!region&&!response&&<label>Time allowed (minutes)<Input type="number" min={1} max={43200} value={policy.minutes || ''}
      onChange={e=>change({...policy,minutes:Number(e.target.value)})}/></label>}
      {policy.calendar==='weekdays' && <label>Calendar time zone<NativeSelect value={policy.zone} onChange={e=>change({...policy,zone:e.target.value})}>
        {deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label>}
      {policy.calendar==='weekdays' && <div>
        <label>Shift starts<Input type="time" required value={policy.opens??'09:00'} onChange={e=>change({...policy,opens:e.target.value,closes:policy.closes??'17:00'})}/></label>
        <label>Shift ends<Input type="time" required value={policy.closes??'17:00'} onChange={e=>change({...policy,opens:policy.opens??'09:00',closes:e.target.value})}/></label>
        <CalendarHours policy={policy} change={change}/>
        <label>Holiday date<Input aria-label="Holiday date" type="date" value={holiday} onChange={e=>setHoliday(e.target.value)}/></label>
        <Button type="button" variant="outline" disabled={!!policy.hours?.[holiday] || !holiday || (policy.holidays?.length??0)>=50 || policy.holidays?.includes(holiday)} onClick={()=>{
          change({...policy,holidays:[...(policy.holidays??[]),holiday].sort()});setHoliday('');
        }}>Exclude holiday</Button>{policy.holidays?.map(d=><Button type="button" key={d} variant="link" onClick={()=>change({...policy,holidays:policy.holidays?.filter(v=>v!==d)})}>Remove holiday {d}</Button>)}</div>}
      {!region&&!response&&(service||provider) && <label><Checkbox color="primary" checked={policy.pauseOnReply??false} onChange={e=>change({...policy,pauseOnReply:e.target.checked})}/>{service?'Pause resolution while waiting for the requester':'Pause deadline while waiting for the requester'}</label>}
      {!service&&!provider&&<label>When approval is overdue<NativeSelect value={policy.onTimeout===undefined?'notify':'decline'} onChange={e=>{
        const {onTimeout,...rest}=policy;
        change(e.target.value==='notify'?rest:{...rest,onTimeout:'The approval deadline passed. Submit a new request if you still need help.'});
      }}><option value="notify">Notify managers and keep waiting</option><option value="decline">Decline automatically</option></NativeSelect></label>}
      {region?null:response?<small>Counts from submission until the first response. Priority changes the allowance, not the calendar.</small>:service?<small>Only questions on the main request can pause resolution. First response and step deadlines run separately.</small>:policy.onTimeout!==undefined?<label>Outcome if approval expires<Input required maxLength={256} value={policy.onTimeout}
        onChange={e=>change({...policy,onTimeout:e.target.value})}/></label>:<p>When an open task passes its deadline, workspace managers are notified.</p>}</>}
  </Fieldset>;
}
export function Due({task}:{task:{auto_decline?:boolean;deadline_paused?:boolean;due_at?:string;escalated_at?:string}}) {
  return task.deadline_paused?<p>Deadline paused while waiting for the requester.</p>:task.due_at ? <p><strong>{task.auto_decline?'Automatic decline':task.escalated_at ? 'Escalated to managers' : 'Due'}</strong> · {time(task.due_at)}</p> : null;
}
