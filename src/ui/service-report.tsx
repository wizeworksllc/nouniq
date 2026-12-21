import {Button,Collapse,CollapseContent,CollapseTitle} from '@wizeworks/silicaui-react';
import {useState,type ReactNode} from 'react';
import {shiftSummary,weekNames} from '../definition.ts';
import {priorityNames} from '../priority.ts';
import type {Targets} from '../service-targets.ts';
import {dayName,LineChart} from './charts.tsx';
import {Feedback,time,useResource} from './common.tsx';
import {DisplaySwitch,Numbers,ReportData} from './display.tsx';
import {Section,span} from './parts.tsx';

type Props={base:string;days:string;inspect:(run:string)=>void};
const took=(seconds:number)=>seconds<60?Math.round(seconds)+' sec':span(seconds/60);
const number=(run:string)=>run.slice(0,8);
// The exact numbers behind the page. Each list loads only when somebody opens it.
export function MoreNumbers({section,...p}:Props&{section:string}){
  const [first]=useState(section);
  return <section aria-labelledby="more-numbers" className="m-0 flex flex-col gap-3"><Section id="more-numbers" title="More numbers" actions={<DisplaySwitch/>}/><div className="flex flex-col gap-2">
    <Fold title="How many requests came in" start={first==='Overview'}><Volume {...p}/></Fold><Fold title="How each kind of request ended" start={first==='Service outcomes'}><Outcomes {...p}/></Fold>
    <Fold title="How long each step takes" start={first==='Step performance'}><Steps {...p}/></Fold><Fold title="Did we keep our promises" start={first==='Step performance'}><Promises {...p}/></Fold>
    <Fold title="How fast people answer us" start={first==='Replies'}><Replies {...p}/></Fold><Fold title="What each team did" start={first==='Team activity'}><TeamActivity {...p}/></Fold></div></section>;
}
export function Fold({title,children,start=false}:{title:ReactNode;children:ReactNode;start?:boolean}){
  const [open,setOpen]=useState(start);
  return <Collapse open={start} onToggle={e=>{if(e.target===e.currentTarget)setOpen(e.currentTarget.open);}}><CollapseTitle>{title}</CollapseTitle><CollapseContent>{open&&<div className="flex flex-col gap-5">{children}</div>}</CollapseContent></Collapse>;
}
const Nothing=({children='Nothing to show for these days.'}:{children?:ReactNode})=><p className="m-0 text-muted">{children}</p>;

type Insight={daily:{day:string;created:number;completed:number}[];services:{definition:string;total:number;open:number}[];averageSeconds:number|null};
function Volume({base,days}:Props){
  const {data:d,error}=useResource<Insight>(base+'insights/manager?days='+days,30000);
  if(!d)return <Feedback error={error}/>;
  const asked=d.daily.reduce((n,x)=>n+x.created,0),done=d.daily.reduce((n,x)=>n+x.completed,0),services=d.services.filter(s=>s.total>0);
  return <><p className="m-0 text-lg">People asked <strong className="font-semibold">{asked}</strong> times. We finished <strong className="font-semibold">{done}</strong>{d.averageSeconds===null?'.':', in '+took(d.averageSeconds)+' on average.'}</p>
    <LineChart days={d.daily.map(x=>({day:x.day,first:x.created,second:x.completed}))} labels={['Asked','Done']} summary={asked+' asked and '+done+' done in '+d.daily.length+' days'}/>
    {services.length>0&&<Numbers title="By kind"><ReportData columns={['Service','Asked','Open now']} rows={services.map(s=>({key:s.definition,cells:[s.definition,s.total,s.open]}))}/></Numbers>}
    <Collapse ghost><CollapseTitle>Every day</CollapseTitle><CollapseContent><ReportData columns={['Day','Asked','Done']} rows={d.daily.map(x=>({key:x.day,cells:[dayName(x.day),x.created,x.completed]}))}/></CollapseContent></Collapse></>;
}
type Outcome={definition:string;total:number;open:number;completed:number;declined:number;withdrawn:number;failed:number;no_reply:number;false_alarm:number;other_closed:number};
function Outcomes({base}:Props){
  const {data,error}=useResource<Outcome[]>(base+'service-report',30000);
  return <><Feedback error={error}/>{data&&(data.length?<><p className="m-0 text-muted">All requests since the start, also the ones that other requests started.</p><ReportData columns={['Service','All','Open','Done','A no','Stopped','Did not work','No answer','False alarm','Other']}
    rows={data.map(r=>({key:r.definition,cells:[r.definition,r.total,r.open,r.completed,r.declined,r.withdrawn,r.failed,r.no_reply,r.false_alarm,r.other_closed]}))}/></>:<Nothing/>)}</>;
}
type Step={definition:string;node:string;instructions:string;completed:number;timed:number;met:number;median:number;p90:number;reply_seconds:number};
function Steps({base,days}:Props){
  const {data,error}=useResource<Step[]>(base+'performance/'+days);
  return <><Feedback error={error}/>{data&&(data.length?<><p className="m-0 text-muted">From the moment a person got the step until it was closed.</p><ReportData columns={['Service and step','Closed','Half of them in','Nine of ten in','Waited for an answer','On time']}
    rows={data.map(r=>({key:JSON.stringify([r.definition,r.node,r.instructions]),cells:[<>{r.definition}<span className="block text-sm font-normal text-muted">{r.instructions}</span></>,r.completed,took(r.median),took(r.p90),took(r.reply_seconds),r.timed?r.met+' of '+r.timed:'No due time']}))}/></>:<Nothing/>)}</>;
}
type Target={definition:string;targets:Targets&{revision:number};total:number;median:number|null;late_response:number;late_resolution:number;waiting:number;
  upcoming:{run:string;priority:number;responded:boolean;resolution_first:boolean;due:string|null}[]|null;
  misses:{run:string;state:string;priority:number;response_priority:number;respond_by:string;resolve_by:string|null;response:string|null;resolution:string|null}[]|null};
type Clock=NonNullable<Targets['responseClock']>;
function Hours({name,clock}:{name:string;clock:Clock}){
  if(clock.calendar==='elapsed')return <p className="m-0">{name}: every hour counts, also at night.</p>;
  const days=(c:Pick<Clock,'hours'|'holidays'>)=><>{Object.entries(c.hours??{}).map(([day,shifts])=><span key={day} className="block">{weekNames[Number(day)]??day}: {shiftSummary(shifts)}</span>)}{!!c.holidays?.length&&<span className="block">Not on {c.holidays.join(', ')}</span>}</>;
  return <div><p className="m-0">{name}: {shiftSummary([{opens:clock.opens??'09:00',closes:clock.closes??'17:00'},...clock.extraShifts??[]])}, {clock.zone}{days(clock)}</p>
    {clock.regions?.map(r=><p key={r.zone} className="m-0">Also {shiftSummary([{opens:r.opens??'09:00',closes:r.closes??'17:00'},...r.extraShifts??[]])}, {r.zone}{days(r)}</p>)}</div>;
}
function Promises({base,days,inspect}:Props){
  const {data,error}=useResource<Target[]>(base+'service-targets/'+days),look=(run:string)=><Button size="sm" variant="outline" onClick={()=>inspect(run)}>Look at it</Button>;
  if(!data)return <Feedback error={error}/>;
  if(!data.length)return <Nothing>No service has a promise about time yet. An administrator can add one in a workflow.</Nothing>;
  return <><p className="m-0 text-muted">Requests from the last {days} days. Stopped requests and a no do not count.</p><ReportData columns={['Service','Requests','Half get an answer in','First answer too late','Done too late']} rows={data.map(r=>({key:r.definition+'/'+r.targets.revision,cells:[r.definition+(data.filter(x=>x.definition===r.definition).length>1?', rule '+r.targets.revision:''),r.total,r.median===null?'No answer yet':took(r.median),r.late_response,r.late_resolution]}))}/>
    {data.map(({definition,targets:t,misses,waiting,upcoming})=><Collapse ghost key={definition+'/'+t.revision}><CollapseTitle>{definition}, rule {t.revision}</CollapseTitle><CollapseContent><div className="flex flex-col gap-4">
      <p className="m-0">We answer in {span(t.response)}. We are done in {span(t.clock.minutes)}.{t.clock.pauseOnReply?' The clock stands still while the person answers.':''}</p><Hours name="The clock for the work" clock={t.clock}/>{t.responseClock&&<Hours name="The clock for the first answer" clock={t.responseClock}/>}
      {Object.entries(t.byPriority??{}).map(([level,o])=><p key={level} className="m-0">{priorityNames[Number(level)]}: an answer in {span(o.response)}, done in {span(o.resolution)}.{o.alwaysOn?' Every hour counts.':''}</p>)}
      {upcoming&&<Numbers title="Next ones" lead={upcoming.length+' of '+waiting+' that are open.'}><ReportData columns={['Request','How much it matters','Next','Before','Do something']} rows={upcoming.map(m=>({key:m.run,cells:['Number '+number(m.run),priorityNames[m.priority],m.resolution_first?'Be done':'First answer',m.due?time(m.due):'Waits for an answer',look(m.run)]}))}/></Numbers>}
      {misses?<Numbers title="Too late"><ReportData columns={['Request','First answer before','First answer','Done before','Done','Do something']} rows={misses.map(m=>({key:m.run,cells:['Number '+number(m.run),time(m.respond_by),m.response?time(m.response):'Not yet',m.resolve_by?time(m.resolve_by):'Waits for an answer',m.resolution?time(m.resolution):'Not yet',look(m.run)]}))}/></Numbers>:<p className="m-0">We kept every promise.</p>}</div></CollapseContent></Collapse>)}</>;
}
type Reply={definition:string;asked:number;answered:number;after_reminder:number;waiting:number;closed:number;other:number;pending:{run:string;asked:string;reminded:string|null}[]|null};
function Replies({base,days,inspect}:Props){
  const {data,error}=useResource<Reply[]>(base+'reply-report/'+days,30000);
  return <><Feedback error={error}/>{data&&(data.length?<><p className="m-0 text-muted">Questions that your team sent to the person who asked.</p><ReportData columns={['Service','Questions','Answered','After a reminder','Wait now','Closed without an answer','Other']} rows={data.map(r=>({key:r.definition,cells:[r.definition,r.asked,r.answered,r.after_reminder,r.waiting,r.closed,r.other]}))}/>
    {data.map(r=>r.pending&&<Numbers key={r.definition} title={r.definition+': '+r.waiting+(r.waiting===1?' waits':' wait')} lead={r.waiting>r.pending.length?'These are the '+r.pending.length+' oldest.':undefined}><ReportData columns={['Request','Asked','Reminder','Do something']} rows={r.pending.map(p=>({key:p.run,cells:['Number '+number(p.run),time(p.asked),p.reminded?time(p.reminded):'Not yet',<Button size="sm" variant="outline" onClick={()=>inspect(p.run)}>Look at it</Button>]}))}/></Numbers>)}</>:<Nothing/>)}</>;
}
type Flow={teams:{id:string;name:string;completed:number;previous:number;claims:number;transfers:number;releases:number}[];routes:{definition:string;version:number;number:number|null;node:string;matched:number;otherwise:number}[]};
function TeamActivity({base,days}:Props){
  const {data:d,error}=useResource<Flow>(base+'flow-report/'+days);
  return <><Feedback error={error}/>{d&&!d.teams.length&&!d.routes.length&&<Nothing/>}
    {!!d?.teams.length&&<Numbers title="Teams"><ReportData columns={['Team','Done','Done in the '+days+' days before','Taken','Moved','Given back']} rows={d.teams.map(t=>({key:t.id,cells:[t.name,t.completed,t.previous,t.claims,t.transfers,t.releases]}))}/></Numbers>}
    {!!d?.routes.length&&<Numbers title="Which way requests went" lead="A workflow can ask a question by itself and pick a way."><ReportData columns={['Workflow','Question','Yes','No']} rows={d.routes.map(r=>({key:JSON.stringify([r.definition,r.version,r.node]),cells:[r.definition+', version '+(r.number??r.version),r.node,r.matched,r.otherwise]}))}/></Numbers>}</>;
}
