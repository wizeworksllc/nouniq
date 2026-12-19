import {HandlingTime} from './workload.tsx';
import {votingRules} from '../definition.ts';
import { Button, Input, NativeSelect, Progress, SearchInput, Textarea } from '@wizeworks/silicaui-react';
import {DisplaySwitch,useCards} from './display.tsx';
import {Collection} from './collection.tsx';
import {RequestUpdates} from './request-updates.tsx';
import {SavedViews} from './saved-views.tsx';
import {accessOutcomes} from '../access-outcome.ts';
import {ApprovalCoverage} from './approval-coverage.tsx';
import {RescheduleTimer} from './schedules.tsx';
import {EquipmentWork,LoanReview,BorrowerReminders} from './equipment.tsx';
import {DuplicateReview} from './duplicate-review.tsx';
import {FalseAlarm,Withdrawals,ReportDisposition,FollowupHistory} from './withdrawals.tsx';
import {priorityNames} from '../priority.ts';
import {RequestPriority} from './request-priority.tsx';
import {writeRoute} from './workspace-route.ts';
import {ServiceBoard,Following,Guidance} from './advisories.tsx';
import type {Notice} from '../advisories.ts';
import { RequestEntry, RecordList } from './directory.tsx';
import { Attachments } from './files.tsx';
import { RequestDraft } from './request-draft.tsx';
import { Due } from './deadline.tsx';
import { AskRequester, Conversation, pendingQuestion } from './clarifications.tsx';
import { RequestDetail } from './request-detail.tsx';
import { Reassign } from './reassign.tsx';
import { Handoff } from './handoff.tsx';
import { ServiceReport,TeamCapacityReport } from './service-report.tsx';
import { SubmittedAnswers } from './intake.tsx';
import type { Question } from '../intake.ts';
import { TeamQueue } from './organization.tsx';
import { findServices, type CatalogEntry } from '../catalog.ts';
import { ArrowRight, CheckCheck, ChevronRight, CircleAlert, ClipboardList, Clock3, FilePenLine, Inbox, Layers3, MessagesSquare, UserRound, type LucideIcon } from 'lucide-react';
import { greeting, Insights, Metrics, serviceIcon, Workload, type WorkloadOwner, type WorkloadWait } from './dashboards.tsx';
import { Fragment, useEffect, useRef, useState } from 'react';
import {
  api,
  Empty,
  Feedback,
  RequestReference,
  Status,
  time,
  useAction,
  useResource,
  type Run,
  type Task,
} from './common.tsx';

type Service = CatalogEntry & { hours?:string;version: number; questions: Question[] };

function SectionLinks({links}:{links:[string,string,LucideIcon][]}) {
  return <nav aria-label="On this page" className="section-links">
    {links.map(([id,label,Icon])=><a href={'#'+id} key={id}><Icon size={18} aria-hidden="true"/>{label}</a>)}
  </nav>;
}

export function Provider({ base,initialSelection,teamRun,assignedFirst,changeView }: { changeView:(view:string)=>void;assignedFirst:boolean;base: string;initialSelection:string;teamRun?:string }) {
  const a=useAction();
  const cards=useCards();
  const [filter,setFilter]=useState('All work'),[selection,setSelection]=useState(initialSelection),[query,setQuery]=useState('');
  const [service,setService]=useState(''),[order,setOrder]=useState('Highest priority'),[requestedPage,setPage]=useState(0);
  const [anchor,setAnchor]=useState(initialSelection),[teamTarget,setTeamTarget]=useState(teamRun);
  const params=new URLSearchParams({term:query,service,selected:anchor,filter,order,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,page:String(requestedPage)});
  const {data,error,reload}=useResource<{rows:Task[];matched:number;page:number;total:number;today:number;waiting:number;overdue:number;services:string[]}>(base+'task-page?'+params,true);
  const visible=data?.rows??[],matched=data?.matched??0,page=data?.page??requestedPage;
  const waiting=(t:Task)=>t.clarifications.some(pendingQuestion);
  const overdue=(t:Task)=>!!t.due_at && Date.parse(t.due_at)<=Date.now();
  const found=visible.find(t=>t.run===selection),linkedUnavailable=!!selection && !found;
  const [finished,setFinished]=useState('');
  const [queueRevision,refreshQueue]=useState(0);
  const [claimed,setClaimed]=useState(''),[claiming,setClaiming]=useState(false);
  const activeTask=useRef('');
  const focusDetail=useRef(initialSelection);
  const t=found??(linkedUnavailable||finished?undefined:visible[0]);
  useEffect(()=>{
    activeTask.current=t?.run??'';
    return ()=>{activeTask.current='';};
  },[t?.run]);
  useEffect(()=>{
    if(!claiming && focusDetail.current && data && focusDetail.current===selection){
      document.getElementById('task-details')?.focus();
      focusDetail.current='';
    }
  },[data,selection,claiming]);
  useEffect(()=>{if(finished)document.getElementById('task-details')?.focus();},[finished]);
  const lastConfirmation=t?.clarifications.filter(c=>c.confirmation).at(-1);
  const awaitingConfirmation=!!t&&(t.confirmation_required||!!lastConfirmation)&&lastConfirmation?.verdict!=='confirmed';
  const services=[...new Set([...(data?.services??[]),...(service?[service]:[])])];
  function chooseTask(run:string){
    setClaimed('');setFinished('');focusDetail.current=run;
    const url=new URL(location.href);
    if(run){
      url.searchParams.set('workspace',base.split('/')[3]);
      url.searchParams.set('role','provider');url.searchParams.delete('view');url.searchParams.set('q',run);
      setTeamOpen(false);setTeamTarget(undefined);changeView('');
    }else if(teamTarget===undefined)url.searchParams.delete('q');
    writeRoute(url,true);setSelection(run);setAnchor(run);
  }
  function resetPage(){setPage(0);chooseTask('');}
  function finishTask(run:string,message:string){
    refreshQueue(v=>v+1);
    // A slow response must not replace a different task opened in the meantime.
    if(activeTask.current!==run)return;
    chooseTask('');
    setFinished(message);
  }
  const [teamOpen,setTeamOpen]=useState(teamRun!==undefined);
  function switchTeam(open:boolean) {
    const url=new URL(location.href);
    url.searchParams.set('workspace',base.split('/')[3]);
    url.searchParams.set('role','provider');
    if(open) url.searchParams.set('view','Team queue'); else url.searchParams.delete('view');
    const id=open?teamTarget:selection;
    if(id)url.searchParams.set('q',id);else url.searchParams.delete('q');
    writeRoute(url,true);setTeamOpen(open);changeView(open?'Team queue':'');
  }
  const teamQueue=<TeamQueue queueRevision={queueRevision} key="team" setClaiming={setClaiming} base={base} target={teamTarget} showAll={()=>{
    const url=new URL(location.href);url.searchParams.delete('q');writeRoute(url,true);setTeamTarget('');
  }} refresh={async run=>{
    setFilter('All work');setQuery('');setService('');setPage(0);chooseTask(run);setClaimed(run);
    await reload();
  }}/>;
  function filterFromTotal(label:string){
    setQuery('');setService('');resetPage();
    setFilter(label==='Assigned to me'?'All work':label);
    const url=new URL(location.href);
    if(url.searchParams.has('q')){url.searchParams.delete('q');writeRoute(url,true);}
    document.getElementById('assigned-tasks')?.focus();
  }
  return (
    <>
      <div className="page-heading"><div><h1>My work</h1><p>{assignedFirst?'Find an assignment, respond to a requester or complete a task.':'Your assigned tasks, deadlines and requester conversations.'}</p></div>{!teamOpen&&<DisplaySwitch/>}</div>
      <div className="buttons queue-switch" role="group" aria-label="Task queues">
        <Button disabled={claiming} color="primary" variant={!teamOpen?'solid':'outline'} aria-pressed={!teamOpen} onClick={()=>switchTeam(false)}>Assigned to me</Button>
        <Button disabled={claiming} color="primary" variant={teamOpen?'solid':'outline'} aria-pressed={teamOpen} onClick={()=>switchTeam(true)}>Team queue</Button>
      </div>
      {teamOpen&&teamQueue}
      {claiming&&<p role="status">Claiming task and opening the request...</p>}
      <div hidden={teamOpen} className={selection||finished?'provider-view reading':'provider-view'}>
      <Metrics filter={filterFromTotal} items={[{label:'Assigned to me',value:data?.total??'—',icon:UserRound},{label:'Due today',value:data?.today??'—',icon:Clock3},
        {label:'Awaiting reply',value:data?.waiting??'—',icon:MessagesSquare},{label:'Overdue',value:data?.overdue??'—',icon:CircleAlert}]}/>
      <Feedback error={error} />
      {a.notice}
      <div className="work-split" inert={claiming} aria-busy={claiming}><section className="data-panel queue-panel">
        <div className="panel-title"><h2 id="assigned-tasks" tabIndex={-1}>Assigned tasks</h2><NativeSelect aria-label="Task filter" value={filter} onChange={e=>{setFilter(e.target.value);resetPage();}}>
          {['All work','High or urgent','Due today','Awaiting reply','Overdue'].map(f=><option key={f}>{f}</option>)}</NativeSelect></div>
        <SavedViews base={base} role="provider" filters={{term:query,service,order,filter}} apply={v=>{
          setQuery(v.term);setService(v.service);setFilter(v.filter);setOrder(v.order);resetPage();
          const url=new URL(location.href);if(url.searchParams.has('q')){url.searchParams.delete('q');writeRoute(url,true);}
        }}/>
        <SearchInput maxLength={256} aria-label="Search assigned work" placeholder="Find assigned work" value={query} onValueChange={value=>{setQuery(value);resetPage();}}/>
        <div className="triage-controls">
          <label>Service<NativeSelect aria-label="Assigned service" value={service} onChange={e=>{setService(e.target.value);resetPage();}}>
            <option value="">All services</option>{services.map(name=><option key={name}>{name}</option>)}</NativeSelect></label>
          <label>Sort assigned work<NativeSelect aria-label="Sort assigned work" value={order} onChange={e=>setOrder(e.target.value)}>
            {['Highest priority','Due soonest','Oldest step','Service name'].map(value=><option key={value}>{value}</option>)}</NativeSelect></label>
          {(filter!=='All work' || query || service) && <Button variant="link" onClick={()=>{setFilter('All work');setQuery('');setService('');resetPage();}}>Clear filters</Button>}
        </div>
        {!visible?.length && data && <Empty>{data.total?'No tasks match these filters.':'You’re caught up. New assignments appear here automatically.'}</Empty>}
        {!cards&&!!visible?.length && <div className="queue-head" aria-hidden="true"><span>Request</span><span>Requester</span><span>Due</span></div>}
        <div className={cards?"record-grid queue-cards":undefined}>
        {visible?.map(task=><Button variant="ghost" className="queue-item" key={task.run} aria-pressed={task.run===t?.run} onClick={()=>{if(selection!==task.run)chooseTask(task.run);else document.getElementById('task-details')?.focus();}}>
          <span className="queue-name"><span className="icon-tile"><ClipboardList/></span><span><strong>{task.subject||task.definition}</strong><small>Request ID · {task.run.slice(0,8)}</small><small>{waiting(task)?'Awaiting requester':overdue(task)?'Overdue':'Provider task'} · {priorityNames[task.priority]} priority</small></span></span>
          <span>{cards&&"Requester · "}{task.requester??'—'}</span><span>{cards&&"Due · "}{task.due_at?time(task.due_at):'—'}</span>
          <ChevronRight size={16}/></Button>)}
        </div>
        {matched>10 && <nav className="buttons" aria-label="Assigned work pages">
          <Button variant="outline" disabled={page===0} onClick={()=>{chooseTask('');setPage(page-1);document.getElementById('assigned-tasks')?.focus();}}>Previous</Button>
          <span>{page*10+1}–{page*10+visible.length} of {matched}</span>
          <Button variant="outline" disabled={(page+1)*10>=matched} onClick={()=>{chooseTask('');setPage(page+1);document.getElementById('assigned-tasks')?.focus();}}>Next</Button>
        </nav>}
      </section>
      <section className="work-detail" id="task-details" tabIndex={-1} aria-label="Task details">
        {selection&&<Button variant="outline" className="back-to-tasks" onClick={()=>{chooseTask('');requestAnimationFrame(()=>document.getElementById('assigned-tasks')?.focus());}}>Back to assignments</Button>}
        {finished && <div className="detail-empty"><CheckCheck size={34} aria-hidden="true"/><div role="status"><h2>{finished}</h2></div>
          <Button variant="outline" onClick={()=>filterFromTotal('Assigned to me')}>Show current assignments</Button>
          {finished==='Returned to the team queue.' && <Button variant="link" onClick={()=>switchTeam(true)}>Go to team queue</Button>}
        </div>}
        {!t && !finished && <div className="detail-empty"><ClipboardList size={34}/><h2>Task details</h2><p>{linkedUnavailable && data?'This request has no task currently assigned to you.':'Select an assigned task to see its next action.'}</p>
          {linkedUnavailable&&data&&<Button variant="outline" onClick={()=>filterFromTotal('Assigned to me')}>Show current assignments</Button>}</div>}
        {t && (
          <article className="card task" key={t.run + t.node}>
            {claimed===t.run&&<Feedback message="Task claimed."/>}
            <div className="task-identity"><small>Workflow version {t.version}</small><h2>{t.subject||t.definition}</h2>
              {t.requester && <p><UserRound size={16} aria-hidden="true"/>Requested by {t.requester}</p>}</div>
            <p>{priorityNames[t.priority]} priority</p><RequestReference run={t.run}/>
            <div className="current-step"><small>Current step</small><h3>{t.instructions}</h3><Due task={t}/></div>
            {t.reconciliation&&<section aria-label="Work to verify"><h4>Work to verify</h4><p>{t.reconciliation.workflow} · {t.reconciliation.node}</p>
              <RequestReference run={t.reconciliation.run}/>
              {t.reconciliation.delivery&&<p>Delivery ID · {t.reconciliation.delivery}</p>}{t.reconciliation.receipt&&<p>Receipt ID · {t.reconciliation.receipt}</p>}
              {t.reconciliation.group&&<p>Directory group · {t.reconciliation.group}</p>}{t.reconciliation.member&&<p>Directory member · {t.reconciliation.member}</p>}</section>}
            {(t.request_type==='asset'||t.reconciliation?.kind==='equipment loan')&&<EquipmentWork key={t.run+t.node} base={base} run={t.run} node={t.node} reloadTask={reload}/>}
            <SubmittedAnswers answers={t.answers}/><Attachments base={base} run={t.run} role="provider"/>
            <Conversation key={t.run+t.node+t.assignment_revision} entries={t.clarifications} provider={{base,run:t.run,node:t.node,revision:t.assignment_revision,reload}}/>
            {t.alert_review&&!t.manual_access&&<FalseAlarm key={t.assignment_revision} base={base} run={t.run} node={t.node} revision={t.assignment_revision} state={t.alert_review} reload={reload}/>}
            {!t.reconciliation&&<RequestUpdates key={t.run} base={base} run={t.run} provider/>}
            <Handoff base={base} role="provider" run={t.run} node={t.node} revision={t.assignment_revision}/>
            {!t.reconciliation&&!t.clarifications.some(pendingQuestion) && <div className="buttons"><AskRequester revision={t.assignment_revision} base={base} run={t.run} node={t.node} reload={reload}/>
              <AskRequester revision={t.assignment_revision} confirmation base={base} run={t.run} node={t.node} reload={reload}/></div> }
            {t.team&&<HandlingTime base={base} task={t} key={[t.run,t.node,t.assignment_revision,t.effort?.revision].join('/')} reload={reload}/>}
            {t.return_pending&&<p>Record the equipment return before completing this task.</p>}
            {awaitingConfirmation&&<p>Requester confirmation is required before completion.</p>}
            <div className="actions">
              {t.team && <Button variant="outline" disabled={a.busy} onClick={()=>void a.act(async()=>{
                await api(base+'team-queue/release',{run:t.run,node:t.node,revision:t.assignment_revision});finishTask(t.run,'Returned to the team queue.');await reload();
              })}>Release to team</Button>}
              {t.opened_at && <span>Step opened {time(t.opened_at)}</span>}
              {t.manual_access?<ManualAccess notify={message=>finishTask(t.run,message)} key={t.assignment_revision} base={base} task={t} reload={reload}
                disabled={awaitingConfirmation||t.clarifications.some(pendingQuestion)}/>:t.reconciliation?<ReportDisposition revision={t.assignment_revision} key={t.run+t.assignment_revision} equipment={t.reconciliation.kind==='equipment loan'} base={base} run={t.run} node={t.node} reload={async()=>{finishTask(t.run,'Disposition recorded. Task completed.');await reload();}}/>:<Button color="primary"
                disabled={a.busy || t.alert_review==='pending' || t.return_pending || awaitingConfirmation || t.clarifications.some(pendingQuestion)}
                onClick={() =>
                  void a.act(async () => {
                    await api(
                      base + 'tasks/' + t.run + '/' + encodeURIComponent(t.node) + '/complete',
                      {revision:t.assignment_revision}
                    );
                    finishTask(t.run,'Task completed.');
                    await reload();
                  })
                }
              >
                Complete task
              </Button>}
            </div>
          </article>
        )}
      </section></div>
      </div>
    </>
  );
}
function ManualAccess({base,task,reload,disabled,notify}:{base:string;task:Task;reload:()=>Promise<void>;disabled:boolean;notify:(text:string)=>void}){
  const [reason,setReason]=useState(''),action=useAction();
  return <section aria-label="Manual access verification">
    <label>Access result<NativeSelect aria-label="Access result" value={reason} disabled={disabled||action.busy} onChange={e=>setReason(e.target.value)}>
      <option value="">Choose the verified result</option>
      <option value="verified">Access verified</option>
      <option value="license">No available license</option>
      <option value="budget">Funding unavailable</option>
      <option value="eligibility">Account ineligible</option>
      <option value="unavailable">Service unavailable</option>
    </NativeSelect></label>
    {reason&&reason!=='verified'&&<p>Message to requester · {accessOutcomes[reason as keyof typeof accessOutcomes]}</p>}
    <Button color="primary" disabled={disabled||!reason||action.busy} onClick={()=>void action.act(async()=>{
      if(reason==='verified')await api(base+'tasks/'+task.run+'/'+encodeURIComponent(task.node)+'/complete',{revision:task.assignment_revision});
      else await api(base+'provisioning/unavailable',{run:task.run,node:task.node,revision:task.assignment_revision,reason});
      notify(reason==='verified'?'Access verification recorded.':'Request closed without granting access.');
      await reload();
    })}>{reason&&reason!=='verified'?'Close without granting access':'Confirm verified access'}</Button>
    {action.notice}
  </section>;
}

function Decision({base,run,reload,notify}:{base:string;run:Run;reload:()=>Promise<void>;notify:(message:string)=>void}){
  const [message,setMessage]=useState('');
  const action=useAction();
  return <>
    {run.group_name&&<p>Approval group / {run.group_name}</p>}
    {run.voting?<><p>{votingRules[run.voting].label} / {run.cast_count} {run.cast_count===1?'vote':'votes'} cast / {run.yes_count} in favor</p>
      <small>Each manager can vote once. Another manager receives the request if the outcome is still open.</small></>:<label>Explanation for the requester (optional)<Textarea maxLength={500} value={message} disabled={action.busy} onChange={e=>setMessage(e.target.value)}/></label>}
    <div className="buttons">{(['approved','rejected'] as const).map(decision=>
      <Button color="primary" key={decision} variant={decision==='rejected'?'outline':'solid'} disabled={action.busy}
        onClick={()=>void action.act(async()=>{
          notify('');
          await api(base+'decisions',{run:run.run,node:run.node,revision:run.assignment_revision,decision,message});
          notify(run.voting?'Vote recorded.':decision==='approved'?'Request approved.':'Request declined.');await reload();
        })}>{run.voting?(decision==='approved'?'Vote to approve':'Vote to decline'):decision==='approved'?'Approve':'Decline'}</Button>)}</div>
    {action.notice}
  </>;
}

function Delegate({base,run,reload}:{base:string;run:Run;reload:()=>Promise<void>}){
  const [choices,setChoices]=useState<{actor:string;name:string}[]>(),[target,setTarget]=useState(''),[reason,setReason]=useState('');
  const action=useAction();
  const identity={run:run.run,node:run.node};
  return <div>{choices===undefined?<Button variant="link" disabled={action.busy} onClick={()=>void action.act(async()=>{
    setChoices(await api(base+'approvals/delegates',identity));})}>Delegate approval</Button>:
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      await api(base+'approvals/delegate',{...identity,target,reason,revision:run.assignment_revision});await reload();
    });}}>{choices.length?<><label>Delegate to<NativeSelect aria-label="Delegate to" value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose another manager</option>
      {choices.map(c=><option key={c.actor} value={c.actor}>{c.name}</option>)}</NativeSelect></label>
      <label>Reason for delegation<Input aria-label="Reason for delegation" maxLength={256} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <Button type="submit" disabled={action.busy||!target||!reason.trim()}>Transfer approval</Button></>:<p>No other eligible manager is available.</p>}
      <Button type="button" variant="link" onClick={()=>setChoices(undefined)}>Close delegation</Button></form>}{action.notice}</div>;
}

type OperationsQueue={page:number;total:number;rows:Run[]};
type OperationsReport={total:number;owners:WorkloadOwner[];services:string[];waits:WorkloadWait[];
  queues:Record<'assignments'|'approvals'|'systems'|'outcomes',OperationsQueue>};
function QueuePages({label,heading,queue,select}:{label:string;heading:string;queue:OperationsQueue;select:(page:number)=>void}){
  function move(page:number){
    select(page);
    document.getElementById(heading)?.focus();
  }
  if(queue.total<=10)return null;
  return <nav className="buttons" aria-label={label}>
    <Button variant="outline" disabled={!queue.page} onClick={()=>move(queue.page-1)}>Previous</Button>
    <span>{queue.page*10+1}–{queue.page*10+queue.rows.length} of {queue.total}</span>
    <Button variant="outline" disabled={(queue.page+1)*10>=queue.total} onClick={()=>move(queue.page+1)}>Next</Button>
  </nav>;
}

export function Operations({ base,selection,withdrawalRun,showReport }: { showReport:boolean;base:string;selection:string;withdrawalRun?:string }) {
  const [decisionNotice,setDecisionNotice]=useState('');
  const [report,setReport]=useState(true);
  const queues=['Approvals','Assignment queue','System waits','Withdrawals','Capacity','Equipment','Service updates','Duplicates','Recent outcomes','Team workload'];
  const reports=['Overview','Service outcomes','Step performance','Experience','Replies','Team activity','Team workload'];
  const choices=showReport?[...reports,...queues.filter(q=>!reports.includes(q))]:[...queues,'Overview'];
  const initial=new URLSearchParams(location.search).get('section')||'';
  const [section,setSection]=useState(withdrawalRun!==undefined?'Withdrawals':choices.includes(initial)?initial:showReport?'Overview':'Approvals');
  function openSection(next:string){
    requestFocus(false);
    const url=new URL(location.href);
    url.searchParams.set('section',next);
    if(url.searchParams.get('view')==='Withdrawal review'){
      url.searchParams.set('view','Overview');url.searchParams.delete('q');
    }
    writeRoute(url,true);
    setSection(next);
  }
  const [owner,setOwner]=useState(''),[service,setService]=useState(''),[state,setState]=useState('');
  const [find,setFind]=useState(selection),[assignmentPage,setAssignmentPage]=useState(0);
  const [approvalPage,setApprovalPage]=useState(0),[systemPage,setSystemPage]=useState(0);
  const [approvalTerm,setApprovalTerm]=useState(selection),[systemTerm,setSystemTerm]=useState(selection);
  const params=new URLSearchParams({term:find,owner,service,state,approvalTerm,systemTerm,assignmentPage:String(assignmentPage),approvalPage:String(approvalPage),systemPage:String(systemPage)});
  const {data,error,reload,updating}=useResource<OperationsReport>(base+'operations-page?'+params,true,base+'operations-page');
  const assignments=data?.queues.assignments,approvals=data?.queues.approvals,systems=data?.queues.systems;
  const outcomes=data?.queues.outcomes.rows;
  const [linked,setLinked]=useState(!!selection),[focusQueue,requestFocus]=useState(!!selection && !choices.includes(initial));
  useEffect(()=>{
    if(focusQueue&&data&&!updating){
      // A just-submitted request may still be waiting for its first worker pass.
      // Keep listening until it has a queue or the manager explicitly chooses one.
      if(!approvals?.rows.length&&!systems?.rows.length&&!assignments?.rows.length){
        if(outcomes?.some(row=>row.run===find))openSection('Recent outcomes');
        return;
      }
      const next=approvals?.rows.length?'Approvals':systems?.rows.length?'System waits':'Assignment queue';
      openSection(next);
      requestAnimationFrame(()=>document.getElementById(next==='Approvals'?'decisions':next==='System waits'?'system-waits':'assignment-queue')?.focus());
    }
  },[focusQueue,data,updating]);
  function inspectRequest(run:string){
    const url=new URL(location.href);
    if(run)url.searchParams.set('q',run);else url.searchParams.delete('q');
    writeRoute(url,true);
    setLinked(!!run);requestFocus(!!run);
    setFind(run);setApprovalTerm(run);setSystemTerm(run);setAssignmentPage(0);setApprovalPage(0);setSystemPage(0);
    setOwner('');setService('');setState('');
  }
  function drill(owner:string,service:string) {
    if(linked)inspectRequest('');
    setFind('');setOwner(owner);setService(service);setState('');setAssignmentPage(0);
    openSection('Assignment queue');
    requestAnimationFrame(()=>document.getElementById('assignment-queue')?.focus());
  }
  const serviceReport=<div className="service-summary" id="service-report" tabIndex={-1}><Button color="primary" variant="outline" aria-expanded={report} onClick={() => setReport(!report)}>
        {report ? 'Hide service report' : 'View service report'}</Button>
      {report && <ServiceReport section={section} base={base} onInspect={inspectRequest}/>}</div>;
  return (
    <>
      <div className="page-heading"><div><h1>{showReport?'Reports':'Operations overview'}</h1>
        <p>{showReport?'Explore performance by service, team or workflow step.':'Review decisions, assign work and resolve delays.'}</p></div>{(section==='Capacity'||reports.slice(1,-1).includes(section))&&<DisplaySwitch/>}</div>
      <div className="section-picker">
        <label>{showReport?'Report or queue':'Work area'}<NativeSelect value={section} onChange={e=>openSection(e.target.value)}>
          {showReport?<><optgroup label="Reports">{reports.map(q=><option key={q}>{q}</option>)}</optgroup>
            <optgroup label="Open a work queue">{queues.filter(q=>!reports.includes(q)).map(q=><option key={q}>{q}</option>)}</optgroup></>:choices.map(q=><option key={q}>{q}</option>)}
        </NativeSelect></label>
        <div className="buttons">{(showReport?['Overview','Service outcomes','Step performance']:queues.slice(0,3)).map((q,i)=>
          <Button key={q} color="primary" aria-pressed={section===q} variant={section===q?'solid':'outline'} onClick={()=>openSection(q)}>
            {q}{!showReport&&data?' · '+[approvals?.total,assignments?.total,systems?.total][i]:''}</Button>)}</div>
      </div>
      {linked&&<div className="buttons"><Button variant="outline" onClick={()=>inspectRequest('')}>Show all work</Button>
        {focusQueue&&data&&<span role="status">No matching work yet. Checking for updates…</span>}</div>}
      <Feedback error={error} />
      <Feedback message={decisionNotice}/>
      {section==='Overview'&&<Insights base={base} role="manager"/>}
      {showReport&&reports.slice(1,-1).includes(section)&&serviceReport}
      {section==='Withdrawals'&&<><Withdrawals base={base} reload={reload} target={withdrawalRun}/><FollowupHistory base={base}/></>}
      {section==='Team workload'&&data&&<Workload workload={data.owners} oldest={data.waits} drill={drill}/>}
      {section==='Capacity'&&<TeamCapacityReport base={base}/>}
      {section==='Equipment'&&<LoanReview base={base}/>}
      {section==='Service updates'&&<ServiceBoard base={base}/>}
      {section==='Assignment queue'&&      <section className="data-panel" aria-busy={updating}><h2 id="assignment-queue" tabIndex={-1}>Assignment queue</h2>
        <div className="triage-controls">
          <label>Find assignment<SearchInput maxLength={256} aria-label="Find assignment" value={find} onValueChange={value=>{setFind(value);setAssignmentPage(0);}}/></label>
          <label>Assignment owner<NativeSelect aria-label="Assignment owner" value={owner} onChange={e=>{setOwner(e.target.value);setAssignmentPage(0);}}>
            <option value="">All owners</option>{owner && !data?.owners.some(p=>p.id===owner) && <option value={owner}>Previous owner</option>}
            {data?.owners.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</NativeSelect></label>
          <label>Service<NativeSelect aria-label="Manager service filter" value={service} onChange={e=>{setService(e.target.value);setAssignmentPage(0);}}>
            <option value="">All services</option>{service&&!data?.services.includes(service)&&<option>{service}</option>}{data?.services.map(s=><option key={s}>{s}</option>)}</NativeSelect></label>
          <label>Waiting state<NativeSelect aria-label="Waiting state" value={state} onChange={e=>{setState(e.target.value);setAssignmentPage(0);}}>
            <option value="">All open assignments</option><option value="reply">Awaiting requester</option>
            <option value="escalated">Escalated</option><option value="approval">Awaiting approval</option></NativeSelect></label>
          {(find || owner || service || state) && <Button variant="link" onClick={()=>drill('','')}>Clear assignment filters</Button>}
        </div>
        <SavedViews base={base} role="manager" filters={{term:find,owner,service,state,approvalTerm,systemTerm}} apply={v=>{
          setFind(v.term);setOwner(v.owner);setService(v.service);setState(v.state);
          setApprovalTerm(v.approvalTerm);setSystemTerm(v.systemTerm);setAssignmentPage(0);setApprovalPage(0);setSystemPage(0);
        }}/>
        {data && <small role="status">{data.queues.assignments.total} of {data.total} open assignments</small>}
        {data && data.queues.assignments.total===0 && <Empty>{data.total?'No assignments match these filters.':'No work is waiting on people.'}</Empty>}
        {assignments?.rows.map((r,i)=><Fragment key={r.run}>
          {i===0 && r.escalated_at && <h3>Overdue tasks</h3>}
          {!r.escalated_at && (i===0||assignments.rows[i-1].escalated_at) && <h3>Waiting on people</h3>}
          <article className="row"><div><h3>{r.subject||r.definition}</h3>
            <RequestPriority key={r.priority_revision} base={base} run={r} reload={reload}/><p>{r.assignee} · {r.instructions}</p>{r.subject && r.answers && <SubmittedAnswers answers={r.answers}/>}
            {r.voting&&<p>{votingRules[r.voting].label} / {r.cast_count} votes recorded</p>}
            {r.missing_manager&&r.voting&&<p>Route this decision in People to a manager who has not voted.</p>}
            {r.missing_manager&&!r.voting && <p>An administrator can route the approval in People or set the requester’s reporting manager.</p>}
            <RequestReference run={r.run}/>
            {r.opened_at && <small>Step opened {time(r.opened_at)}</small>}<Due task={r}/>
            <Handoff base={base} role="manager" run={r.run} node={r.kind==='humanTask'?r.node:undefined} revision={r.assignment_revision}/>
            {r.kind==='humanTask' && <Reassign key={r.node+'/'+r.assignment_revision} run={r} base={base} reload={reload}/>}
          </div><Status run={r}/></article>
        </Fragment>)}
        {assignments&&<QueuePages heading="assignment-queue" label="Assignment pages" queue={assignments} select={setAssignmentPage}/>}
      </section>}
      {section==='Duplicates'&&<DuplicateReview base={base}/>}
      {section==='Approvals'&&<section className="approval-queue">
        <h2 id="decisions" tabIndex={-1}>Decisions to make {approvals && <small>{approvals.total}</small>}</h2>
        <ApprovalCoverage base={base} reload={reload}/>
        <label>Find approval<SearchInput maxLength={256} value={approvalTerm} onValueChange={value=>{setApprovalTerm(value);setApprovalPage(0);}}/></label>
        {approvals?.total===0&&<Empty>{approvalTerm?'No approvals match your search.':'No approvals are waiting on you.'}</Empty>}
        <div className="decisions-grid">{approvals?.rows.map((r) => (
          <article className="card task" key={r.run}>
            <small>{r.subject||r.definition}</small><RequestReference run={r.run}/>
            <h3>{r.instructions}</h3><Due task={r}/>
            <SubmittedAnswers answers={r.answers}/><Attachments base={base} run={r.run} role="manager"/>{r.coverage_id?<p>Assigned to you for temporary approval coverage.</p>:<Delegate base={base} run={r} reload={reload}/>}
            <Decision notify={setDecisionNotice} key={r.node+'/'+r.assignment_revision} base={base} run={r} reload={reload}/>
          </article>
        ))}
        </div>{approvals&&<QueuePages heading="decisions" label="Approval pages" queue={approvals} select={setApprovalPage}/>}
      </section>}
      {section==='System waits'&&<section className="data-panel" aria-label="Waiting on systems"><h2 id="system-waits" tabIndex={-1}>Waiting on systems</h2>
          <label>Find system wait<SearchInput maxLength={256} value={systemTerm} onValueChange={value=>{setSystemTerm(value);setSystemPage(0);}}/></label>
          {systems?.total===0&&<Empty>{systemTerm?'No system waits match your search.':'No work is waiting on a system.'}</Empty>}
          {systems?.rows.map(r=><article className="row" key={r.run}><div>
          <h3>{r.subject||r.definition}</h3><p>{r.blocked_reason?'A workspace administrator can review and retry related work in workflow history.':r.waiting_children?'Waiting for the related workflows to finish.':r.wake_at?'Scheduled to resume '+time(r.wake_at)+'.':r.waiting_signal?'Awaiting confirmation of '+r.waiting_signal+'.':r.needs_reply?'Your provider needs a reply.':r.directory_waiting?'Directory dispatch is paused in Administration.':r.verifying_access?'The directory service is verifying access.':r.delivery==='blocked'?'An administrator can review the failed delivery in Administration.':'Waiting for the external service to confirm delivery.'}</p>
          <RescheduleTimer base={base} run={r} reload={reload}/><RequestReference run={r.run}/><RequestPriority key={r.priority_revision} base={base} run={r} reload={reload}/>
        </div><Status run={r}/></article>)}{systems&&<QueuePages heading="system-waits" label="System wait pages" queue={systems} select={setSystemPage}/>}</section>}
      {section==='Recent outcomes'&&<section className="data-panel">
        <h2 id="outcomes" tabIndex={-1}>Recent outcomes</h2>
        {outcomes?.length===0 && (
          <Empty>Completed and declined requests will appear here.</Empty>
        )}
        {outcomes?.map((r) => (
            <article className="row" key={r.run}>
              <div>
                <h3>{r.subject||r.definition}</h3>
                <p>{r.outcome}</p><RequestReference run={r.run}/>
                <Handoff base={base} role="manager" run={r.run}/>
              </div>
              <Status run={r} />
            </article>
          ))}
      </section>}
    </>
  );
}
