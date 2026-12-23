import {Button,Input} from '@wizeworks/silicaui-react';
import {ChevronRight,Settings as Gear} from 'lucide-react';
import {useEffect,useState} from 'react';
import type {Names} from '../admin-page.ts';
import {closureLabel} from '../closure.ts';
import {executionFilter} from '../execution-filter.ts';
import {api,Feedback,pageFrom,useAction,useResource,type Run} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {BackLink,Face,field,firstName,Heading,Pic,RowItem,Rows,Shape,Sheet,span,Strip,Tag,when,type Tone} from './parts.tsx';
import {SavedViews} from './saved-views.tsx';
import {row,SettingPage,wide} from './setting-page.tsx';
import {Filter,TableBox} from './table.tsx';
import {words} from './who-changed.tsx';
import {writeRoute} from './workspace-route.ts';

type Row=Run&{duration:number|null;parent:string|null};
const filters:[string,string][]=[['open','Open'],['processing','In progress'],['week','Closed this week'],['period-7','Closed in 7 days'],['period-14','Closed in 14 days'],['period-30','Closed in 30 days'],['period-90','Closed in 90 days'],['failed','Did not work'],['no_reply','Closed without an answer'],['false_alarm','False alarm']];
function state(r:Row):[string,Tone]{
  if(r.state==='waiting')return r.blocked_reason||r.delivery==='blocked'?['Stopped','error']:r.waiting_signal?['Waits for a signal','warning']:r.wake_at?['Waits for a time','neutral']:r.kind==='approval'?['Waits for a decision','neutral']:r.delivery?['Waits for a receipt','neutral']:['Open','neutral'];
  return r.state==='completed'?['Done','primary']:r.state==='rejected'?['A manager said no','neutral']:r.state==='cancelled'?[closureLabel(r.closure_kind),r.closure_kind==='failed'?'error':'neutral']:['Open','neutral'];
}
// Titles and answers are private. An administrator sees only the kind of request and its steps.
export function AllRequests({base,start,go}:{base:string;start:string;go:Go}){
  const known=executionFilter(start),run=known||!start?'':start,[filter,setFilter]=useState<string>(known?start:'all'),[page,setPage]=useState(0),[term,setTerm]=useState('');
  const list=useResource<{rows:Row[];matched:number;page:number}>(run?null:base+'executions?'+new URLSearchParams({filter,term,page:String(page)}),10000,base+'executions'),a=useAction();
  // The address keeps the list, so a link or a reload shows the same one.
  const choose=(v:string)=>{setFilter(v);setPage(0);const url=new URL(location.href);url.searchParams.set('q',v);writeRoute(url,true);};
  const show=(id:string)=>go({role:'designer',view:'Requests',query:id});
  if(run)return <OneRequest base={base} run={run} go={go}/>;
  return <SettingPage go={go} title="All requests" lead="You see each step, but not what people wrote. NounIQ writes down who looks."><SavedViews base={base} role="designer" filters={{filter}} apply={v=>choose(v.filter)}/>
    <Feedback error={list.error}/>{a.notice}<TableBox label="Requests" find="Search requests" term={term} search={v=>{setTerm(v);setPage(0);}} filtered={filter!=='all'} clear={()=>{setTerm('');choose('all');}} page={pageFrom(list.data?.page,page,list.updating)} size={20} matched={list.data?.matched} turn={setPage} loading={list.updating}
      filters={<Filter name="Status" value={filter==='all'?'':filter} change={v=>choose(v||'all')} options={filters}/>} empty={<p className="m-0 text-muted">There are no requests yet.</p>}><Rows>{list.data?.rows.map(r=>{const [label,tone]=state(r),stuck=!!r.node&&r.state==='waiting'&&(!!r.blocked_reason||r.delivery==='blocked');
      return <RowItem key={r.run} shape={<Pic text={r.definition}/>} title={r.definition} detail={['Number '+r.run.slice(0,8),when(r.queued_at,true),r.parent&&'a part of another request',r.duration!==null&&'done in '+span(r.duration/60).replace('Less','less')].filter(Boolean).join(', ')} open={()=>show(r.run)} label={'See each step of '+r.definition+', number '+r.run.slice(0,8)}
        below={stuck&&<div className="flex flex-col gap-3"><Strip tone="error">{r.blocked_reason??'The receipt service did not answer.'}</Strip><AskToStop base={base} run={r.run} node={r.node!} part={!!r.parent}/></div>}><Tag tone={tone}>{label}</Tag>
        {(r.waiting_signal||r.blocked_reason)&&<Button variant="outline" size="sm" disabled={a.busy} aria-label={(r.waiting_signal?'Go on with ':'Try again: ')+r.definition+', number '+r.run.slice(0,8)} onClick={()=>void a.act(async()=>{await api(base+'workflow/resume',{run:r.run,node:r.node,signal:r.waiting_signal??null});await list.reload();changed();return 'It goes on.';})}>{r.waiting_signal?'“'+r.waiting_signal+'” came':'Try again'}</Button>}<ChevronRight size={18} aria-hidden="true" className="max-sm:hidden"/></RowItem>;})}</Rows></TableBox></SettingPage>;
}
// A manager decides if a request that cannot go on must stop.
function AskToStop({base,run,node,part}:{base:string;run:string;node:string;part:boolean}){
  const [reason,setReason]=useState(''),[id]=useState(()=>crypto.randomUUID()),[open,setOpen]=useState(false),a=useAction();
  return open?<form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'workflow/recovery',{run,node,id,reason});changed();setOpen(false);return 'A manager decides now. It stays open until then.';});}}><label className={field+wide}>Why can it not go on?<Input autoFocus required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/><small>The manager and the person who asked can read this.{part?' The manager looks at the whole request, and all open parts stop with it.':''}</small></label>
    <Button type="submit" color="primary" disabled={a.busy||!reason.trim()}>Ask a manager</Button><Button variant="ghost" onClick={()=>setOpen(false)}>Cancel</Button>{a.notice}</form>:<div className="flex flex-wrap items-center gap-3"><Button variant="ghost" size="sm" onClick={()=>setOpen(true)}>It cannot go on</Button>{a.notice}</div>;
}
type Trace={definition:string;version:number;state:string;outcome:string|null;history:{seq:string;event:string;actor:string;authority?:string;node?:string|null;cause:string;occurred_at:string}[]};
function OneRequest({base,run,go}:{base:string;run:string;go:Go}){
  const {data:t,error}=useResource<Trace>(base+'history/'+run,10000),names=useResource<Names>(base+'admin-names'),[shown,setShown]=useState('');
  useEffect(()=>{document.getElementById('one-run')?.focus();},[run]);
  const name=(id:unknown)=>names.data?.people.find(p=>p.actor===id)?.name;
  return <div className="flex flex-col gap-stack"><BackLink onClick={()=>go({role:'designer',view:'Requests'})}>All requests</BackLink><Heading id="one-run" shape={t&&<Pic text={t.definition} size="lg"/>} title={t?.definition??'One request'} lead={t&&(t.outcome??(t.state==='waiting'||t.state==='ready'?'Open now':t.state))+'. Version '+t.version+', number '+run.slice(0,8)+'.'}>{t&&<Button variant="outline" onClick={()=>go({role:'designer',view:'Build',query:t.definition})}>Open the workflow</Button>}</Heading><Feedback error={error}/>
    {t&&<Sheet title="Each step" id="each-step"><Rows>{t.history.map(e=>{let c:Record<string,unknown>={};try{const v=JSON.parse(e.cause);if(v&&typeof v==='object')c=v;}catch{/* Many causes are one word. */}
      const who=name(e.actor),own=!who,say=words[e.event]?.({definition:t.definition,revision:t.version,event:e.event},c,id=>name(id)??'somebody')??e.event.replace(/[._]/g,' ')+'.';
      return <RowItem key={e.seq} shape={own?<Shape noun="process"><Gear/></Shape>:<Face name={who}/>} title={<span className="font-normal"><strong className="font-semibold">{own?'NounIQ':firstName(who)}</strong> {say}</span>} detail={typeof c.reason==='string'?c.reason:undefined} open={()=>setShown(shown===e.seq?'':e.seq)} label={'Details: '+(who??'NounIQ')+' '+say}
        below={shown===e.seq&&<dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-2xl bg-shell p-4 text-sm wrap-anywhere [&_dd]:m-0"><dt>Event</dt><dd>{e.event}</dd><dt>Person</dt><dd>{who??e.actor}</dd>{e.node&&<><dt>Step</dt><dd>{e.node}</dd></>}<dt>Cause</dt><dd>{e.cause}</dd><dt>Request</dt><dd>{run}</dd></dl>}><time dateTime={e.occurred_at} className="text-sm">{when(e.occurred_at,true)}</time></RowItem>;})}</Rows></Sheet>}</div>;
}
