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

type DraftSummary={id:string;definition:string;version:number;updated_at:string;subject:string|null;request_type:string|null;inactive:boolean};
export function Requests({ base,tenant,name,onDirty,initialSearch,section,navigate,changeView,manageDirectory }: { manageDirectory?:()=>void;changeView:(view:string)=>void; navigate:(view:string,query?:string)=>void; base:string;tenant:string;name:string;initialSearch:string;section:string;onDirty:(v:boolean)=>void }) {
  const { data, error, reload } = useResource<{
    services: Service[];
    drafts: DraftSummary[];
  }>(base + 'request-catalog', true);
  const cards=useCards();
  const [search, setSearch] = useState(section==='New Request'?'':initialSearch),
    a = useAction();
  const keys = useRef(new Map<string, string>());
  const [draft,setDraft]=useState(()=>{
    const params=new URLSearchParams(location.search);
    return params.get('workspace')===tenant ? params.get('draft') ?? '' : '';
  });
  const [notice,setNotice]=useState('');
  const [showAll,setShowAll]=useState(section==='Services'),[statusFilter,setStatusFilter]=useState('All requests');
  const [expanded,setExpanded] = useState(()=>new URLSearchParams(location.search).get('request') ?? '');
  const [focusRun,setFocusRun]=useState(expanded);
  const [requestPage,setRequestPage]=useState(0),[requestTerm,setRequestTerm]=useState('');
  const status=statusFilter==='Waiting for me'?'reply':statusFilter==='Open requests'?'open':statusFilter==='Closed requests'?'closed':
    statusFilter==='Failed fulfillment'?'failed':statusFilter==='Closed without reply'?'no_reply':statusFilter==='Withdrawn requests'?'withdrawn':'all';
  const catalogView=['Assets','Places','Services'].includes(section);
  const listVisible=!draft&&(!catalogView&&section!=='New Request'||!!expanded);
  const requestPath=base+'request-page?'+new URLSearchParams({page:String(requestPage),term:requestTerm,status,anchor:expanded});
  const history=useResource<{runs:Run[];matched:number;page:number;open:number;total:number;awaiting_reply:number}>(listVisible?requestPath:null,true,base+'request-page');
  function clearSelection(){
    if(expanded){const url=new URL(location.href);url.searchParams.delete('request');writeRoute(url,true);}
    setExpanded('');setFocusRun('');
  }
  function changeStatus(value:string){setStatusFilter(value);clearSelection();setRequestPage(0);}
  function openStatus(value:string){setRequestTerm('');changeStatus(value);jump('my-requests');}
  useEffect(()=>{
    if (!focusRun) return;
    const title=document.getElementById('run-'+focusRun);
    if (title) {title.focus();setFocusRun('');}
  },[focusRun,history.data]);
  function openDraft(id:string) {
    const params=new URLSearchParams({workspace:tenant,role:'initiator',view:section,draft:id});
    writeRoute('/workspace?'+params,true);
    setNotice('');setDraft(id);
  }
  function closeDraft(message?:string,run?:string) {
    const destination=section==='New Request'||(run&&catalogView)?'My requests':section;
    const params=new URLSearchParams({workspace:tenant,role:'initiator',view:destination});
    changeView(destination);
    if (run) params.set('request',run);
    writeRoute('/workspace?'+params,true);
    setDraft('');setNotice(message ?? '');setExpanded(run ?? '');setFocusRun(run ?? '');setStatusFilter('All requests');setRequestPage(0);setRequestTerm('');void reload();
  }
  function begin(service: Service, form:boolean) {
    void a.act(async () => {
      const id = JSON.stringify([service.definition,service.version,form]);
      const key = keys.current.get(id) || crypto.randomUUID();
      keys.current.set(id,key);
      if (form) {
        await api(base+'intake/create',{id:key,definition:service.definition,version:service.version});
        openDraft(key);
      } else {
        const {run}=await api<{run:string}>(base+'start',{definition:service.definition,version:service.version,key});
        closeDraft('Request submitted.',run);
      }
      keys.current.delete(id);
      if (form) await reload();
    });
  }
  const updates=useResource<Notice[]>(base+'service-updates',15000);
  const feed={base,rows:updates.error?[]:updates.data??[],reload:updates.reload};
  const catalog=data?.services.map(s=>({...s,summary:[s.summary,...feed.rows.filter(p=>p.definition===s.definition)
    .map(p=>p.title+' '+p.body)].join(' '),original:s}));
  const category=section==='Assets'?/equipment|asset|laptop|hardware|monitor|device/i:section==='Places'?/facilit|repair|room|location|building|office move/i:undefined;
  const services = catalog && findServices(catalog.filter(s=>!category || s.questions.some(q=>q.kind===(section==='Assets'?'asset':'place')) ||
    category.test([s.definition,s.original.summary,s.searchPhrases].join(' '))),search).map(m=>({...m,service:m.service.original}));
  if (services && !search.trim()) services.sort((a,b)=>Number(!!b.service.summary)-Number(!!a.service.summary));
  const shownRuns=history.data?.runs;
  function showRelated(run:string){
    const url=new URL(location.href);url.searchParams.set('request',run);writeRoute(url);
    setStatusFilter('All requests');setRequestTerm('');setExpanded(run);setFocusRun(run);
  }

  const historyView=section==='My requests'||!!expanded && (catalogView||section==='New Request');
  const homeView=!catalogView&&!historyView;
  const jump=(id:string)=>document.getElementById(id)?.focus();
  if(section==='New Request' && !draft && !expanded) return <RequestEntry catalog={catalog??[]} feed={feed} openDraft={openDraft} base={base} loading={a.busy||(!data&&!error)} serviceNotice={<><Feedback error={error}/>{a.notice}</>}
    startService={definition=>{const service=data?.services.find(s=>s.definition===definition);if(service)begin(service,true);}} initial={initialSearch}
    onDirty={onDirty} submitted={run=>closeDraft('Request submitted for assignment.',run)}/>;
  if (draft) return <><h1>Request details</h1><RequestDraft feed={feed} key={draft} id={draft} base={base} services={data?.services} onDirty={onDirty} close={closeDraft}/></>;
  return (
    <>
      <div className="page-heading"><h1>{historyView?'My requests':catalogView?section:greeting(name)}</h1><p>{historyView?'Track submitted requests, answer questions and resume drafts.':section==='Assets'?'Request equipment and hardware services.':section==='Places'?'Request help with facilities and work locations.':section==='Services'?'Choose a published service to start a request.':'How can we help you today?'}</p></div>
      {manageDirectory&&(section==='Assets'||section==='Places')&&<Button variant="outline" onClick={manageDirectory}>Manage equipment and locations</Button>}
      <Feedback error={updates.error}/>
      {homeView&&<Following feed={feed}/>}
      {homeView&&<BorrowerReminders base={base} show={()=>navigate('Assets')}/>}
      {!historyView && (section==='Assets' || section==='Places') && <RecordList openRequest={run=>navigate('',run)} base={base} kind={section==='Assets'?'asset':'place'} request={id=>navigate('New Request',id)}/>}
      {homeView && <SectionLinks links={[[ 'my-requests','My requests',ClipboardList ],['available-services','Services',Layers3]]}/>}
      {homeView && <form className="catalog-search" onSubmit={e=>{
        e.preventDefault();
        if(!search.trim())setShowAll(true);
        jump('available-services');
      }}>
        <SearchInput
          aria-label="Find a service"
          placeholder="What do you need help with?"
          maxLength={240}
          value={search}
          onValueChange={setSearch}
        />
        <Button color="primary" type="submit">{search.trim()?'View results':'Browse services'}</Button>
      </form>}
      {(!catalogView||historyView)&&<Feedback error={error} />}
      {a.notice}
      <Feedback message={notice}/>
      <div className={homeView?"request-layout":undefined}><div className="request-main">
      {(homeView||historyView) && !!data?.drafts.length&&<div className="drafts-panel">
        <Collection showSwitch={false} title="Unfinished requests" headingId="unfinished-requests" label="Draft" column="Last saved"
          searchLabel="Find a draft" empty="No unfinished requests." filter={{name:'Draft status',all:'All drafts',options:['Inactive for 7 days','New version available','Unavailable']}}
          rows={data.drafts.map(d=>{
            const current=data.services.find(s=>s.definition===d.definition);
            const groups=[...(d.inactive?['Inactive for 7 days']:[]),...(!d.request_type&&!current?['Unavailable']:
              current&&current.version!==d.version?['New version available']:[])];
            const name=d.subject||d.definition;
            return {id:d.id,name,icon:FilePenLine,terms:d.definition,groups,value:time(d.updated_at),
              detail:<>{d.subject&&<small>{d.definition}</small>}<p>Version {d.version}{groups.map(g=>' / '+g)}</p></>,
              actions:<Button color="primary" variant="outline" disabled={a.busy} aria-label={'Resume '+name} onClick={()=>openDraft(d.id)}>Resume</Button>};
          })}/></div>}
      {catalogView&&!historyView&&<Collection showSwitch={section==='Services'} title={section==='Services'?'Available services':'Related services'} headingId="available-services"
        label="Service" column="Intake" searchLabel="Find a service" search={{value:search,change:setSearch}}
        empty={<>{search.trim()?'0 services match your search.':'No services available.'} <Button variant="link" color="primary" onClick={()=>navigate('New Request','general')}>Send a general request</Button></>}
        error={error}
        rows={services?.map(({service:s,phrase})=>({
          id:s.definition,name:s.definition,icon:serviceIcon(s.definition),
          detail:<><Guidance feed={feed} definition={s.definition}/>{s.summary&&<p>{s.summary}</p>}{s.hours&&<p>Service hours · {s.hours}</p>}{phrase&&<p>Matches “{phrase}”</p>}</>,
          value:s.questions.length?s.questions.length+(s.questions.length===1?' question':' questions'):'One click',
          actions:<>{!s.questions.length&&<Button variant="ghost" color="primary" disabled={!!draft||a.busy}
            onClick={()=>begin(s,true)}>Request with files</Button>}
            <Button color="primary" variant="outline" disabled={a.busy||!!draft} aria-label={'Request '+s.definition}
              onClick={()=>begin(s,!!s.questions.length)}>Request<ArrowRight size={15} aria-hidden="true"/></Button></>
        }))}/>}
      {homeView && <section>
        <div className="panel-title"><h2 id="available-services" tabIndex={-1}>{search.trim() ? 'Matching services' : 'Available services'}</h2>
          {!search.trim() && services && services.length>3 && <Button variant="link" color="primary" onClick={()=>setShowAll(!showAll)}>
            {showAll?'Show fewer services':'View all '+services.length+' services'}<ChevronRight size={16}/></Button>}</div>
        {services && search.trim() && <p role="status">{services.length} {services.length === 1 ? 'service matches' : 'services match'} your search.</p>}
        {search && <Button color="primary" variant="link" onClick={() => {setSearch('');setShowAll(true);}}>Show all services</Button>}
        {services?.length === 0 && (
          <Empty>
            {search.trim() ? 'Try another search or send a general request for assignment.' : 'Your available services will appear here.'}
          <Button variant="link" onClick={()=>navigate('New Request','general')}>Send a general request</Button></Empty>
        )}
        <div className="service-list">
          {services?.slice(0,showAll || search.trim()?undefined:3).map(({service: s, phrase},i) => {const Icon=serviceIcon(s.definition);return (
            <article className={'card service-card tone-'+i%3} key={s.definition}>
              <div>
                <span className="icon-tile"><Icon aria-hidden="true"/></span>
                <h3>{s.definition}</h3>
                <Guidance feed={feed} definition={s.definition}/>
                {s.summary && <p>{s.summary}</p>}{s.hours && <p>Service hours · {s.hours}</p>}
                {phrase && <p>Matches “{phrase}”</p>}
                {!s.summary && <p>{s.questions.length?s.questions.length+' intake questions':'Start this service in one click.'}</p>}
              </div>
              <Button color="primary"
                disabled={a.busy || !!draft}
                aria-label={'Request ' + s.definition}
                onClick={() => begin(s,!!s.questions.length)}
              >
                Request <ArrowRight size={15} aria-hidden="true"/>
              </Button>
              {!s.questions.length && <Button variant="link" color="primary" disabled={!!draft || a.busy}
                onClick={()=>begin(s,true)}>Request with files</Button>}
            </article>
          );})}
        </div>
      </section>}
      {(homeView||historyView) && <section className="request-history"><div className="panel-title">
        <h2 tabIndex={-1} id="my-requests">{historyView?'Submitted requests':'My requests'}</h2>
        <div className="buttons"><NativeSelect aria-label="Request status" value={statusFilter} onChange={e=>changeStatus(e.target.value)}>
          {['All requests','Waiting for me','Open requests','Closed requests','Failed fulfillment','Closed without reply','Withdrawn requests'].map(s=><option key={s}>{s}</option>)}</NativeSelect><DisplaySwitch/></div></div>
        <label>Find a submitted request<SearchInput maxLength={256} value={requestTerm} onValueChange={value=>{setRequestTerm(value);clearSelection();setRequestPage(0);}}/></label>
        <SavedViews base={base} role="initiator" filters={{term:requestTerm,status:statusFilter}} apply={v=>{setRequestTerm(v.term);changeStatus(v.status);}}/>
        <Feedback error={history.error}/>
        {history.data&&!history.updating&&expanded&&!shownRuns?.some(r=>r.run===expanded)&&<p role="status">This request is unavailable to your account.</p>}
        {history.data&&history.data.total===0&&!shownRuns?.length&&<Empty>Your requests and their progress will appear here.</Empty>}
        {!!history.data?.total&&!shownRuns?.length&&<Empty>No requests match this {requestTerm?'search':'status'}.</Empty>}
        {!cards&&!!shownRuns?.length && <div className="request-columns" aria-hidden="true"><span>Request</span><span>Status</span><span>Progress</span><span>Updated</span></div>}
        <div className={cards?"record-grid request-cards":undefined}>
        {shownRuns?.map((r) => (
          <article className={cards?"card":undefined} key={r.run}><div className={cards?"card-body":"row request-row"}>
            <div>
              <h3 id={'run-'+r.run} tabIndex={-1}>{r.subject||r.definition}</h3>
              {expanded!==r.run && <small>Request ID · {r.run.slice(0,8)}</small>}
              <p>
                {r.outcome ||
                  (r.needs_reply&&r.waiting_children?'A related team needs your reply. Open the request to see which one.':r.needs_reply?'Your provider needs a reply.':r.directory_waiting?'Waiting for directory verification to resume.':r.verifying_access?'Checking your directory access.':r.waiting_children?'Waiting for related workflows to finish.':r.wake_at?'The workflow resumes '+time(r.wake_at)+'.':r.waiting_signal?'Waiting for '+r.waiting_signal+'.':r.blocked_reason?'An administrator needs to review this workflow.':r.kind==='humanTask' && !r.queued_team && r.unassigned?'Waiting for a manager to assign a provider.':r.missing_manager?'An administrator needs to route your approval.':r.queued_team?'Waiting for a provider on the assigned team to claim your request.':r.delivery ? (r.delivery==='blocked'?'An administrator needs to retry the delivery.':'Waiting for the receipt service to confirm delivery.') : r.kind === 'approval'
                    ? 'Your request is with the approver.'
                    : r.kind === 'humanTask'
                      ? 'The assigned provider has the next action.'
                      : 'Your workflow is running.')}
              </p>
            </div>
            {r.parent && <Button variant="link" onClick={()=>showRelated(r.parent!)}>Back to parent request</Button>}<Status run={r} /><div className="step-progress"><Progress size="sm" color="primary" value={r.state==='completed'?r.total_steps:r.finished_steps} max={r.total_steps} aria-label="Workflow steps finished"/>
              <small>{r.state==='completed'?'Workflow complete':r.finished_steps+' steps finished'}</small></div><small>{time(r.updated_at??r.queued_at)}</small>
            <Button color="primary" variant="ghost" aria-expanded={expanded===r.run}
              aria-label={expanded===r.run ? 'Hide progress' : r.needs_reply ? 'View question' : 'View progress'}
              onClick={() => {if(expanded===r.run){setRequestPage(history.data?.page??0);clearSelection();}else{const url=new URL(location.href);url.searchParams.set('request',r.run);writeRoute(url,true);setExpanded(r.run);}}}><ChevronRight size={18} aria-hidden="true"/></Button>
            </div>{expanded===r.run && <><RequestReference run={r.run}/><Guidance feed={feed} definition={r.definition}/><RequestDetail key={r.run} run={r.run} base={base} showRelated={showRelated} isChild={!!r.parent} closed={r.state==='completed' || r.state==='rejected' || r.state==='cancelled'}/></>}
          </article>
        ))}
        </div>
        {history.data&&!shownRuns?.some(r=>r.parent)&&<QueuePages heading="my-requests" label="Submitted request pages"
          queue={{page:history.data.page,total:history.data.matched,rows:history.data.runs}}
          select={page=>{clearSelection();setRequestPage(page);}}/>}
      </section>}
      </div>{homeView && <section className="data-panel requester-links"><h2>Request center</h2>
        <Button variant="ghost" onClick={()=>openStatus('Open requests')}><Inbox/>Open requests <strong>{history.data?.open??'—'}</strong></Button>
        <Button variant="ghost" onClick={()=>openStatus('Waiting for me')}><MessagesSquare/>Waiting for me <strong>{history.data?.awaiting_reply??'—'}</strong></Button>
        <Button variant="ghost" onClick={()=>openStatus('Closed requests')}><CheckCheck/>Closed requests <strong>{history.data ? history.data.total-history.data.open:'—'}</strong></Button>
        {!!data?.drafts.length && <Button variant="ghost" onClick={()=>jump('unfinished-requests')}><FilePenLine/>Unfinished requests <strong>{data.drafts.length}</strong></Button>}
        {data && data.services.length>0 && <><h3>Service directory</h3>{data.services.map(s=><Button variant="ghost" key={s.definition} onClick={()=>{setSearch(s.definition);jump('available-services');}}>{s.definition}<ChevronRight/></Button>)}</>}
      </section>}</div>
    </>
  );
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
