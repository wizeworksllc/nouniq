import {useState} from 'react';
import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {deadlineZones,weekNames} from '../definition.ts';
import type {Roster} from '../staffing.ts';
import {Feedback,useResource} from './common.tsx';
import {ReportData} from './display.tsx';

export type Staff={actor:string;work_slots:number|null;staffing:Roster;skills:string[];today:string;on_shift:boolean};
function status(until:string,today:string){
  if(until<today)return 'Expired';
  return Date.parse(until)-Date.parse(today)<=30*86400000?'Expires within 30 days':'Valid';
}
function describe(s:Roster['shifts'][number]){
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

export function CoverageReport({base,teams}:{base:string;teams:{id:string;name:string}[]}){
  const [selected,choose]=useState(''),[open,toggle]=useState(false),team=selected||teams[0]?.id;
  const {data,error}=useResource<(Staff&{daily:number;occupied:number;concurrent:number|null;assigned:number;name:string})[]>(open&&team?base+'team-capacity/roster?team='+team:null,30000);
  return <Collapse onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>Shift coverage and credentials</CollapseTitle><CollapseContent>
    <label>Coverage team<NativeSelect aria-label="Coverage team" value={team} onChange={e=>choose(e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></label>
    <Feedback error={error}/>
    {!!data&&<><p>Providers on shift / {data.filter(s=>s.on_shift).length} of {data.length}</p><p>Available slots before matching skills / {data.reduce((n,s)=>n+(s.on_shift?Math.max(0,Math.min((s.work_slots??0)-s.assigned,(s.concurrent??Infinity)-s.occupied)):0),0)}</p>
    <div className="report-table" tabIndex={0} role="region" aria-label="Provider coverage"><ReportData columns={['Provider','Availability','Assigned / slots','Across teams','Credentials']}
      rows={data.map(s=>({key:s.actor,cells:[s.name,<>{s.on_shift?'On shift':'Off shift'}<small>{s.staffing.zone}</small>
        {s.staffing.shifts.map((shift,i)=><small key={i}>{describe(shift)}</small>)}{s.staffing.off.includes(s.today)&&<small>Day off</small>}</>,
        s.assigned+' / '+(s.work_slots??'Unset'),<>{s.occupied} / {s.concurrent??'Unlimited'}<small>{s.daily} min per day</small></>,s.skills.length?s.skills.map(skill=><div key={skill}>{skill}{Object.hasOwn(s.staffing.expires,skill)&&<small>{status(s.staffing.expires[skill],s.today)} / {s.staffing.expires[skill]}</small>}</div>):'None']}))}/>
    </div>
    {team&&<Plan key={team} team={team} base={base} skills={[...new Set(data.flatMap(s=>s.skills))].sort()}/>}</>}
  </CollapseContent></Collapse>;
}

type Check={day:string;instant:string;skipped:boolean;slots:number;names:string[]};
function Plan({team,base,skills}:{team:string;base:string;skills:string[]}){
  const [day,start]=useState(new Date().toISOString().slice(0,10)),[time,at]=useState('09:00'),[zone,choose]=useState('UTC');
  const [days,period]=useState('14'),[tags,match]=useState<string[]>([]),[min,target]=useState('1'),[gaps,filter]=useState(false);
  const [query,review]=useState('');
  const params=new URLSearchParams({team,day,time,zone,days});
  tags.forEach(s=>params.append('skill',s));
  const current=params.toString();
  const {data,error,reload}=useResource<Check[]>(query&&query===current?base+'team-capacity/plan?'+query:null);
  const ready=!!day&&!!time&&Number.isInteger(+min)&&+min>=1&&+min<=10000;
  const rows=data??[],short=rows.filter(r=>!r.skipped&&r.slots<+min);
  return <Collapse><CollapseTitle>Plan shift coverage</CollapseTitle><CollapseContent>
    <p>Check one local time each day. Slots show scheduled capacity before assignments. Providers must hold all selected skills on that date.</p>
    <div className="triage-controls">
      <label>Start date<Input type="date" aria-label="Coverage start date" value={day} onChange={e=>start(e.target.value)}/></label>
      <label>Check time<Input type="time" aria-label="Coverage check time" value={time} onChange={e=>at(e.target.value)}/></label>
      <label>Time zone<NativeSelect aria-label="Coverage time zone" value={zone} onChange={e=>choose(e.target.value)}>
        {deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label>
      <label>Period<NativeSelect aria-label="Coverage period" value={days} onChange={e=>period(e.target.value)}>
        {[7,14,28,90].map(n=><option key={n} value={n}>{n} days</option>)}</NativeSelect></label>
      <label>Minimum slots<Input type="number" min={1} max={10000} value={min} onChange={e=>target(e.target.value)}/></label>
    </div>
    {!!skills.length&&<Fieldset><FieldsetLegend>Required skills</FieldsetLegend><div className="buttons">{skills.map(s=>
      <label key={s}><Checkbox checked={tags.includes(s)} disabled={!tags.includes(s)&&tags.length>=16}
        onChange={e=>match(e.target.checked?[...tags,s]:tags.filter(t=>t!==s))}/>{s}</label>)}</div></Fieldset>}
    <Button disabled={!ready} onClick={()=>query===current?void reload():review(current)}>Check coverage</Button>
    <Feedback error={error}/>
    {ready&&query===current&&data&&<section aria-label="Scheduled coverage">
      <p role="status">Below minimum on {short.length} of {rows.filter(r=>!r.skipped).length} checks.</p>
      {rows.some(r=>r.skipped)&&<p>The selected time does not occur on some dates due to daylight saving. Those dates are excluded.</p>}
      <label><Checkbox checked={gaps} onChange={e=>filter(e.target.checked)}/>Only show gaps</label>
      {gaps&&!short.length?<p>All checked dates meet the minimum.</p>:<div role="region" className="report-table" aria-label="Coverage by date" tabIndex={0}>
        <ReportData columns={['Date','Scheduled providers','Slots','Coverage']} rows={(gaps?short:rows).map(r=>({key:r.day,
          cells:[r.day,r.names.join(', ')||'None',r.slots,r.skipped?'Skipped':r.slots<+min?'Short by '+(+min-r.slots):'Covered']}))}/>
      </div>}
    </section>}
  </CollapseContent></Collapse>;
}
