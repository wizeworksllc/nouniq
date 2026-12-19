import {shiftSummary,weekNames} from '../definition.ts';
import {ExperienceReport} from './experience-report.tsx';
import {DemandForecast} from './demand-forecast.tsx';
import {CoverageReport} from './staffing.tsx';
import {priorityNames} from '../priority.ts';
import type {Targets} from '../service-targets.ts';
import {ReportData} from './display.tsx';
import { Button, Checkbox, Collapse, CollapseContent, CollapseTitle, NativeSelect } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {DispatchPlan} from "../team-dispatch.ts";
import { api,useAction,Empty, Feedback,time, useResource } from './common.tsx';

type Row = { definition: string; total: number; open: number; completed: number; declined: number; withdrawn: number;failed:number;no_reply:number;false_alarm:number;other_closed:number };
type TeamCapacity={id:string;name:string;providers:number;configured:number;slots:number|null;tasks:number;unclaimed:number};
type AllocationChange={skills?:string[];seq:string;occurred_at:string;event:string;member:string;editor:string;slots:string|null};
function AllocationHistory({base,teams}:{base:string;teams:TeamCapacity[]}){
  const [open,setOpen]=useState(false),[selected,setTeam]=useState(''),[days,setDays]=useState('30'),[page,setPage]=useState(0);
  const team=selected||teams[0]?.id;
  const changes=useResource<{rows:AllocationChange[];more:boolean}>(open&&team?base+'team-capacity/history?'+new URLSearchParams({team,days,page:String(page)}):null);
  return <Collapse ghost onToggle={e=>setOpen(e.currentTarget.open)}><CollapseTitle>Capacity allocation history</CollapseTitle><CollapseContent>{open&&<>
    <label>Allocation team<NativeSelect value={team} onChange={e=>{setTeam(e.target.value);setPage(0);}}>
      {teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></label>
    <label>Allocation history period<NativeSelect value={days} onChange={e=>{setDays(e.target.value);setPage(0);}}>
      {['7','30','90'].map(n=><option key={n} value={n}>Last {n} days</option>)}</NativeSelect></label>
    <Feedback error={changes.error}/>{changes.data?.rows.length===0&&<p>No recorded allocation or membership changes in this period.</p>}
    {!!changes.data?.rows.length&&<div className="report-table" tabIndex={0} role="region" aria-label="Allocation changes">
      <ReportData columns={['Recorded','Team member','Change','Skills','Changed by']}
        rows={changes.data.rows.map(r=>({key:r.seq,cells:[time(r.occurred_at),r.member,r.event==='team.capacity_changed'?(r.slots===null?'Allocation unset':r.slots+' task slots'):r.event==='team.member_added'?'Joined team':r.event==='team.member_removed'?'Left team':'Provider role removed',r.skills?(r.skills.join(', ')||'None'):'',r.editor]}))}/></div>}
    {(page>0||changes.data?.more)&&<nav aria-label="Allocation history pages"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
      <Button disabled={!changes.data?.more} onClick={()=>setPage(page+1)}>Next</Button></nav>}</>}</CollapseContent></Collapse>;
}

function Dispatch({base,teams}:{base:string;teams:TeamCapacity[]}){
  const [selected,choose]=useState(''),[preview,setPreview]=useState<DispatchPlan>();
  const [omitted,omit]=useState<string[]>([]);
  const chosen=preview?.changes.filter(t=>!omitted.includes(t.run))??[];
  function after(item:DispatchPlan['changes'][number]){
    const prior=preview!.changes.slice(0,preview!.changes.indexOf(item));
    const removed=prior.filter(t=>t.provider===item.provider&&omitted.includes(t.run)).length;
    return omitted.includes(item.run)?'Hold':(item.after-removed)+' of '+item.slots;
  }
  const {act,busy,notice}=useAction();
  const team=selected||teams[0]?.id;
  return <Collapse ghost><CollapseTitle>Distribute unclaimed tasks</CollapseTitle><CollapseContent>
    <p>Propose up to 50 assignments from the first 500 tasks in priority, deadline and queue order. The planner favors the lowest share of occupied slots and can move a proposal to keep a specialist free. It respects current skills, shifts, team slots and shared limits. Clear any task to leave it queued.</p>
    <label>Dispatch team<NativeSelect disabled={busy} value={team} onChange={e=>{choose(e.target.value);setPreview(undefined);}}>
      {teams.map(t=><option key={t.id} value={t.id}>{t.name} ({t.unclaimed} unclaimed)</option>)}</NativeSelect></label>
    <Button disabled={busy} onClick={()=>act(async()=>{
      omit([]);setPreview(undefined);setPreview(await api<DispatchPlan>(base+'team/dispatch-preview',{team}));
    })}>Preview assignments</Button>
    {notice}
    {preview&&!!(preview.blocked.shared+preview.blocked.skills+preview.blocked.full)&&<p role="status">
      Skipped during review / No eligible staff {preview.blocked.skills} · Shared limit {preview.blocked.shared} · Team slots full {preview.blocked.full}
    </p>}
    {preview?.unmatched.map(skills=><p key={skills}>No on-shift allocated provider matches all current skills / {skills}</p>)}
    {preview&&(!preview.changes.length?<p>{preview.more?'No matching allocated slots are available.':'No tasks are waiting for assignment.'}</p>:<>
      <div className="buttons">
        <label><Checkbox disabled={busy} checked={!omitted.length} onChange={e=>omit(e.target.checked?[]:preview.changes.map(t=>t.run))}/>Select all proposed tasks</label>
        <span role="status">{chosen.length} of {preview.changes.length} selected</span>
      </div>
      <div className="report-table" tabIndex={0} role="region" aria-label="Proposed assignments">
        <ReportData columns={['Assign','Service and request','Priority','Provider','Slots after assignment']}
          rows={preview.changes.map(item=>({key:item.run,cells:[
            <Checkbox aria-label={'Assign '+item.definition+' '+item.run} checked={!omitted.includes(item.run)} disabled={busy}
              onChange={e=>omit(e.target.checked?omitted.filter(id=>id!==item.run):[...omitted,item.run])}/>,<>{item.definition}<small>{item.run}</small>{!!item.required_skills.length&&<small>Skills / {item.required_skills.join(', ')}</small>}</>,priorityNames[item.priority],item.name,after(item)]}))}/>
      </div>
      {preview.more&&<p>Additional tasks will stay in the team queue.</p>}
      <Button color="primary" disabled={busy||!chosen.length} onClick={()=>act(async()=>{
        try{
          await api(base+'team/dispatch-apply',{team,token:preview.token,selected:chosen.map(t=>t.run)});
          return chosen.length===1?'One task assigned.':chosen.length+' tasks assigned.';
        }finally{setPreview(undefined);}
      })}>Apply assignments</Button>
    </>)}
  </CollapseContent></Collapse>;
}

export function TeamCapacityReport({base}:{base:string}){
  const {data,error}=useResource<TeamCapacity[]>(base+'team-capacity',true);
  if(!error&&!data?.length)return <section className="data-panel"><h2 id="team-capacity" tabIndex={-1}>Team capacity</h2><p>{data?'No teams have been set up in this workspace.':'Loading team capacity…'}</p></section>;
  return <section className="data-panel" aria-label="Team capacity"><h2 id="team-capacity" tabIndex={-1}>Team capacity</h2>
    <p>Open team tasks include claimed and unclaimed work. Capacity is the sum of each provider’s concurrent task allocation for that team.</p>
    <Feedback error={error}/>{!!data?.length&&<div className="report-table" tabIndex={0} role="region" aria-label="Capacity by team">
      <ReportData columns={['Team','Open tasks','Unclaimed','Provider allocations','Task slots','Load']}
        rows={data.map(r=>({key:r.id,cells:[r.name,r.tasks,r.unclaimed,<>{r.configured} of {r.providers}</>,r.configured===r.providers?r.slots??0:'Incomplete',r.providers===0?'Unstaffed':r.configured<r.providers?'Awaiting allocation':r.slots?Math.round(r.tasks*100/r.slots)+'%':'No capacity']}))}/></div>}{!!data?.length&&<><CoverageReport base={base} teams={data}/><DemandForecast base={base} teams={data}/><Dispatch base={base} teams={data}/><AllocationHistory base={base} teams={data}/></>}</section>;
}

export function ServiceReport({ base,onInspect,section }: { section:string;base:string;onInspect:(run:string)=>void }) {
  const { data, error } = useResource<Row[]>(base + 'service-report', true);
  const [days,setDays]=useState('30');
  const replies=useResource<{definition:string;asked:number;answered:number;after_reminder:number;waiting:number;closed:number;other:number;
    pending:{run:string;asked:string;reminded:string|null}[]|null}[]>(base+'reply-report/'+days,30000);
  const targets=useResource<{definition:string;targets:Targets&{revision:number};total:number;median:number|null;late_response:number;late_resolution:number;
    waiting:number;upcoming:{run:string;priority:number;responded:boolean;resolution_first:boolean;due:string|null}[]|null;
    misses:{run:string;state:string;priority:number;response_priority:number;respond_by:string;resolve_by:string|null;response:string|null;resolution:string|null}[]|null}[]>(base+'service-targets/'+days);
  const report=useResource<{definition:string;node:string;instructions:string;completed:number;timed:number;met:number;median:number;p90:number;reply_seconds:number}[]>(base+'performance/'+days);
  const flow=useResource<{teams:{id:string;name:string;completed:number;previous:number;claims:number;transfers:number;releases:number}[];routes:{definition:string;version:number;node:string;matched:number;otherwise:number}[]}>(base+'flow-report/'+days);
  const duration=(seconds:number)=>seconds<60?Math.round(seconds)+' s':seconds<3600?Math.round(seconds/60)+' min':(seconds/3600).toFixed(1)+' h';
  if(section==="Service outcomes")return <section><h2>Outcomes by service</h2><Feedback error={error}/>
    {data?.length === 0 && <Empty>Service counts appear after the first request.</Empty>}
    {!!data?.length && <div className="report-table" tabIndex={0} role="region" aria-label="Service outcomes">
      <ReportData columns={['Service','Total','Open','Completed','Declined','Withdrawn','Failed','No reply','False alarm','Other closed']} caption={<>All runs in this workspace. Other closed includes related work stopped by a parent decision and earlier closures without a linked decision.</>}
        rows={data.map(r=>({key:r.definition,cells:[r.definition,r.total,r.open,r.completed,r.declined,r.withdrawn,r.failed,r.no_reply,r.false_alarm,r.other_closed]}))}/></div>}
  </section>;
  return <section><h2>{section}</h2><label>Performance period<NativeSelect aria-label="Performance period" value={days} onChange={e=>setDays(e.target.value)}>
      {['7','14','30','90'].map(n=><option key={n} value={n}>Last {n} days</option>)}</NativeSelect></label>
    {section==="Experience"&&<ExperienceReport base={base} days={days} inspect={onInspect}/>}
    {section==="Step performance"&&<>
    <Feedback error={targets.error}/>
    {!!targets.data?.length&&<section className="data-panel" aria-label="Service targets"><h3>Service targets</h3>
      <p>Requests started in the last {days} days, excluding cancellations and declines. First response counts a provider message, question, completed task or resolution. Medians use elapsed time.</p>
      <ReportData caption={<>Deadlines use the calendars saved when work started. Expand missed targets for the latest 25 affected requests per policy.</>}
        columns={['Service','Requests','Median response','Late response','Late resolution']}
        rows={targets.data.map(r=>({key:r.definition+'/'+r.targets.revision,cells:[<>{r.definition}<small>Policy {r.targets.revision}</small></>,
          r.total,r.median===null?'Pending':duration(r.median),r.late_response,r.late_resolution]}))}/>
      {targets.data.map(({definition,targets:t,misses,waiting,upcoming})=><Collapse ghost key={definition+'/'+t.revision}>
        <CollapseTitle>{definition} - policy {t.revision}</CollapseTitle><CollapseContent>
          <p>Respond in {t.response} min. Resolve in {t.clock.minutes} min. {t.clock.calendar==='elapsed'?'Around the clock':
            'Weekdays '+(t.clock.opens??'09:00')+' to '+(t.clock.closes??'17:00')+' '+t.clock.zone}</p>
          {t.responseClock?<div><p>First response calendar / {t.responseClock.calendar==='elapsed'?'Around the clock':
            shiftSummary([{opens:t.responseClock.opens??'09:00',closes:t.responseClock.closes??'17:00'},...t.responseClock.extraShifts??[]])+' '+t.responseClock.zone}</p>
            {Object.entries(t.responseClock.hours??{}).map(([day,shifts])=><p key={day}>{weekNames[Number(day)]??day} / {shiftSummary(shifts)}</p>)}
            {!!t.responseClock.holidays?.length&&<p>Response exclusions - {t.responseClock.holidays.join(', ')}</p>}</div>:<p>First response uses the resolution calendar.</p>}
          {([['Resolution',t.clock],['Response',t.responseClock]] as const).map(([label,clock])=>clock?.regions?.map(d=>
            <div key={label+d.zone}><p>{label} coverage / {d.zone} / {shiftSummary([{opens:d.opens??'09:00',closes:d.closes??'17:00'},...d.extraShifts??[]])}</p>
              {Object.entries(d.hours??{}).map(([day,shifts])=><p key={day}>{weekNames[Number(day)]??day} / {shiftSummary(shifts)}</p>)}
              {!!d.holidays?.length&&<p>Excluded dates / {d.holidays.join(', ')}</p>}</div>))}
          {Object.entries(t.byPriority??{}).map(([level,o])=><p key={level}>{priorityNames[Number(level)]} priority / Respond in {o.response} min. Resolve in {o.resolution} min.{o.alwaysOn&&' 24-hour coverage.'}</p>)}
           {t.clock.pauseOnReply&&<p>Resolution pauses for requester replies on the main request.</p>}
          {!!t.clock.extraShifts?.length&&<p>Additional weekday hours / {shiftSummary(t.clock.extraShifts)}</p>}
          {Object.entries(t.clock.hours??{}).map(([day,shifts])=><p key={day}>{weekNames[Number(day)]??day} / {shiftSummary(shifts)}</p>)}
          {!!t.clock.holidays?.length&&<p>Excluded dates - {t.clock.holidays.join(', ')}</p>}
          {upcoming&&<div className="report-table" tabIndex={0} role="region" aria-label="Upcoming service deadlines">
            <ReportData caption={<>Showing {upcoming.length} of {waiting} waiting requests, earliest deadline first. Includes overdue work.</>}
              columns={['Request','Priority','Next target','Deadline','Action']}
              rows={upcoming.map(m=>({key:m.run,cells:[m.run.slice(0,8),priorityNames[m.priority],m.resolution_first?'Resolution':'First response',m.due?time(m.due):'Paused for reply',
                <Button variant="outline" onClick={()=>onInspect(m.run)}>View in queue</Button>]}))}/>
          </div>}
          {!misses?<p>No missed targets.</p>:misses.map(m=><div key={m.run}><strong>{m.run.slice(0,8)} - {m.state}</strong>
            {t.byPriority&&<p>Response priority {priorityNames[m.response_priority]} / Resolution priority {priorityNames[m.priority]}</p>}
            <p>Response due {time(m.respond_by)} / {m.response?time(m.response):'Pending'}</p>
            <p>Resolution due {m.resolve_by?time(m.resolve_by):'Paused for reply'} / {m.resolution?time(m.resolution):'Pending'}</p>
            {m.state==='waiting'&&<Button variant="outline" onClick={()=>onInspect(m.run)}>Review missed request</Button>}</div>)}
        </CollapseContent></Collapse>)}</section>}
    <Feedback error={report.error}/>{report.data?.length===0 && <Empty>No closed human steps in this period.</Empty>}
    {!!report.data?.length && <div className="report-table" tabIndex={0} role="region" aria-label="Closed step performance">
      <ReportData columns={['Service and step','Closed','Median','90th percentile','Average waiting for reply','Met deadline']} caption={<>Time from assignment to closure, including automatic declines. Deadline attainment includes steps with a deadline.</>}
        rows={report.data.map(r=>({key:JSON.stringify([r.definition,r.node,r.instructions]),cells:[<>{r.definition}<small>{r.instructions}</small></>,r.completed,duration(r.median),duration(r.p90),duration(r.reply_seconds),r.timed?r.met+' of '+r.timed:'No deadline']}))}/></div>}
    </>}
    {section==="Replies"&&<><Feedback error={replies.error}/>{replies.data?.length===0&&<Empty>No requester replies in this period.</Empty>}
    {!!replies.data?.length&&<section className="data-panel" aria-label="Requester replies"><h3>Requester replies</h3>
      <p>Questions and confirmations sent in the last {days} days. Replies after reminders are included in answered. Other includes withdrawn questions and work that ended for another reason.</p>
      <div className="report-table" tabIndex={0} role="region" aria-label="Replies by service">
        <ReportData columns={['Service','Asked','Answered','After reminder','Waiting','Closed without reply','Other']}
          rows={replies.data.map(r=>({key:r.definition,cells:[r.definition,r.asked,r.answered,r.after_reminder,r.waiting,r.closed,r.other]}))}/>
      </div>
      {replies.data.map(r=>r.pending&&<Collapse ghost key={r.definition}><CollapseTitle>{r.definition} / Waiting for a reply ({r.waiting})</CollapseTitle>
        <CollapseContent><div className="report-table" tabIndex={0} role="region" aria-label="Pending replies">
          <ReportData columns={['Request','Asked','Reminder','Action']} caption={<>Oldest 25 outstanding questions per service in this period.</>}
            rows={r.pending.map(p=>({key:p.run,cells:[p.run.slice(0,8),time(p.asked),p.reminded?time(p.reminded):'None',
              <Button variant="outline" onClick={()=>onInspect(p.run)}>Review waiting task</Button>]}))}/>
        </div></CollapseContent></Collapse>)}
    </section>}
    </>}
    {section==="Team activity"&&<><Feedback error={flow.error}/>{flow.data&&!flow.data.teams.length&&!flow.data.routes.length&&<Empty>No team activity or recorded routes in this period.</Empty>}
    {!!flow.data?.teams.length&&<div className="report-table" tabIndex={0} role="region" aria-label="Team activity"><h2>Work by team</h2>
      <ReportData columns={['Team','Completed','Previous period','Claims','Transfers','Releases']} caption={<>Completed team tasks in the selected {days} days and preceding {days} days. Claims and releases count where they happened. Transfers include reassignment within the team and moves out to another team during the selected period.</>}
        rows={flow.data.teams.map(t=>({key:t.id,cells:[t.name,t.completed,t.previous,t.claims,t.transfers,t.releases]}))}/></div>}
    {!!flow.data?.routes.length&&<div className="report-table" tabIndex={0} role="region" aria-label="Recorded routes"><h2>Routing decisions</h2>
      <ReportData columns={['Workflow','Condition step','Matched','Otherwise']} caption={<>Recorded branches by published workflow version over the selected {days} days.</>}
        rows={flow.data.routes.map(r=>({key:JSON.stringify([r.definition,r.version,r.node]),cells:[<>{r.definition} · Version {r.version}</>,r.node,r.matched,r.otherwise]}))}/></div>}
    </>}
  </section>;
}
