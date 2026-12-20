import {Button,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {CheckCheck,SlidersHorizontal} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {pendingQuestion} from './clarifications.tsx';
import {Feedback,pageFrom,useResource,type Task} from './common.tsx';
import type {Go} from './frame.tsx';
import {dueWords,isLate,Pic,Shape,useTwoSides,when} from './parts.tsx';
import {SavedViews} from './saved-views.tsx';
import {askerOf,TaskSheet} from './task-sheet.tsx';
import {writeRoute} from './workspace-route.ts';

type Page={rows:Task[];matched:number;page:number;total:number;now:number;waiting:number;services:string[]};
const plain={filter:'All work',order:'Do first',term:'',service:''};
const filters={'All work':'Everything','Due today':'Due today','Overdue':'Late','Awaiting reply':'Waiting for an answer','High or urgent':'High or urgent'};
const orders={'Do first':'What to do first','Highest priority':'Most important first','Due soonest':'First due date','Oldest step':'Oldest first','Service name':'Kind of job'};
const waits=(t:Task)=>t.clarifications.some(pendingQuestion);
const today=(t:Task)=>!!t.due_at&&(isLate(t.due_at)||new Date(t.due_at).toDateString()===new Date().toDateString());
const toList=()=>document.getElementById('my-work')?.focus();

export function MyWork({base,initial,me,go}:{base:string;initial:string;me:string;go:Go}){
  const [view,setView]=useState(plain),[index,setIndex]=useState(0),[selection,setSelection]=useState(initial),[anchor,setAnchor]=useState(initial);
  const [finished,setFinished]=useState(''),[sorting,setSorting]=useState(false),focus=useRef(initial),active=useRef('');
  const params=new URLSearchParams({...view,selected:anchor,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,page:String(index)});
  const {data,error,reload,updating}=useResource<Page>(base+'task-page?'+params,true,base),rows=data?.rows??[],page=data?.page??index,at=pageFrom(data?.page,index,updating);
  const found=rows.find(t=>t.run===selection),gone=!!selection&&!!data&&!found,t=found??(selection||finished?undefined:rows[0]);
  // A phone shows the list or one job. A wide screen shows both.
  const two=useTwoSides(),reading=!!selection||!!finished,filtered=view.filter!==plain.filter||!!view.term||!!view.service;
  useEffect(()=>{active.current=t?.run??selection;return ()=>{active.current='';};},[t?.run,selection]);
  useEffect(()=>{
    if(!focus.current||!data||focus.current!==selection)return;
    if(!matchMedia('(min-width:64rem)').matches)scrollTo(0,0);
    document.getElementById('task-details')?.focus({preventScroll:true});focus.current='';
  },[data,selection]);
  useEffect(()=>{if(finished)document.getElementById('task-details')?.focus();},[finished]);
  function choose(run:string){
    setFinished('');focus.current=run;
    const url=new URL(location.href);url.searchParams.set('workspace',base.split('/')[3]);url.searchParams.set('role','provider');
    if(run)url.searchParams.set('q',run);else url.searchParams.delete('q');
    writeRoute(url,!run||!!selection);setSelection(run);setAnchor(run);
  }
  const change=(patch:Partial<typeof plain>)=>{setView({...view,...patch});setIndex(0);choose('');};
  const turn=(to:number)=>{choose('');setIndex(to);toList();};
  function finish(run:string,message:string){
    window.dispatchEvent(new Event('nouniq-changed'));
    // A slow answer must not close another job that the person opened meanwhile.
    if(active.current!==run)return;
    choose('');setFinished(message);
  }
  const groups:[string,Task[]][]=view.order==='Do first'?[['Do today',rows.filter(r=>!waits(r)&&today(r))],['Later',rows.filter(r=>!waits(r)&&!today(r))],['Waiting for someone else',rows.filter(waits)]]:[['',rows]];
  const lead=!data?'':data.now?data.now+(data.now===1?' thing':' things')+' to do today':data.total?'Nothing more for today':'You have no open jobs';
  return <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[minmax(17rem,21.25rem)_minmax(0,1fr)]">
    <section aria-label="Your jobs" className={'m-0 flex flex-col gap-4 px-page pt-6 pb-28 md:pb-10 lg:sticky lg:top-0 lg:max-h-dvh lg:self-start lg:overflow-y-auto lg:px-3.5 '+(reading?'max-lg:hidden':'')}>
      <header className="flex items-start justify-between gap-2 lg:pl-3"><div><h1 id="my-work" tabIndex={-1} className="m-0 text-sheet font-bold">My work</h1><p className="mt-1 mb-0 text-muted">{lead}</p></div>
        <Button variant={filtered?'solid':'ghost'} color={filtered?'sand':undefined} className="btn-square" aria-label={'Find and sort'+(filtered?', a filter is on':'')} aria-expanded={sorting} onClick={()=>setSorting(!sorting)}><SlidersHorizontal size={20}/></Button></header>
      {(sorting||filtered)&&<div role="group" aria-label="Find and sort" className="flex flex-col gap-3 lg:px-3"><SearchInput maxLength={256} aria-label="Find in your work" placeholder="Find in your work" value={view.term} onValueChange={term=>change({term})}/>
        {sorting&&<><label>Show<NativeSelect value={view.filter} onChange={e=>change({filter:e.target.value})}>{Object.entries(filters).map(([k,v])=><option key={k} value={k}>{v}</option>)}</NativeSelect></label>
          <label>Kind of job<NativeSelect value={view.service} onChange={e=>change({service:e.target.value})}><option value="">Every kind</option>{[...new Set([...(data?.services??[]),...(view.service?[view.service]:[])])].map(s=><option key={s}>{s}</option>)}</NativeSelect></label>
          <label>Order<NativeSelect value={view.order} onChange={e=>change({order:e.target.value})}>{Object.entries(orders).map(([k,v])=><option key={k} value={k}>{v}</option>)}</NativeSelect></label>
          <SavedViews base={base} role="provider" filters={view} apply={v=>change(v)}/></>}
        {filtered&&<Button variant="ghost" color="primary" className="self-start" onClick={()=>change(plain)}>Show everything</Button>}</div>}
      <Feedback error={error}/>
      {data&&!rows.length&&<p className="m-0 text-muted lg:px-3">{data.total?'No job matches.':'New jobs show up here by themselves.'}</p>}
      {groups.map(([name,list])=>list.length>0&&<div key={name} className="flex flex-col gap-1">{name&&<h2 className="m-0 text-sm font-semibold text-muted lg:px-3">{name}</h2>}
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{list.map(r=><li key={r.run}><Row t={r} current={r.run===(two?t?.run:selection)} open={()=>r.run===selection?document.getElementById('task-details')?.focus():choose(r.run)}/></li>)}</ul></div>)}
      {!!data&&data.matched>10&&<nav className="flex flex-wrap items-center gap-2 lg:px-3" aria-label="More of your work"><Button variant="outline" disabled={!at} onClick={()=>turn(at-1)}>Back</Button>
        <Button variant="outline" disabled={(at+1)*10>=data.matched} onClick={()=>turn(at+1)}>More</Button><span className="text-sm text-muted">{page*10+1} to {page*10+rows.length} of {data.matched}</span></nav>}
    </section>
    <section id="task-details" tabIndex={-1} aria-label="This job" className={'m-0 min-w-0 outline-none max-lg:px-page max-lg:pt-4 max-lg:pb-32 md:max-lg:m-3 md:max-lg:rounded-box md:max-lg:bg-base-100 lg:my-3 lg:mr-3 lg:rounded-box lg:bg-base-100 lg:px-8 lg:py-7 '+(reading?'task-open':'max-lg:hidden')}>
      {t?<TaskSheet key={t.run+t.node} base={base} task={t} me={me} reload={reload} finish={finish} close={()=>{choose('');requestAnimationFrame(toList);}} go={go}/>:
        data&&<div className="flex flex-col items-start gap-4 pt-4"><Shape noun="place" size="xl"><CheckCheck/></Shape><div role="status"><h2 className="m-0 text-sheet font-bold">{finished||(gone?'You do not have this job now.':data.total?'No job matches.':'You have no open jobs.')}</h2></div>
          {gone&&!finished&&<p className="m-0 text-muted">Somebody else has it, or it is done.</p>}
          <div className="flex flex-wrap gap-2">{data.total>0&&<Button color="primary" onClick={()=>{change(plain);requestAnimationFrame(toList);}}>See your work</Button>}<Button variant="outline" onClick={()=>go({role:'provider',view:'Team queue'})}>See the team queue</Button></div></div>}
    </section></div>;
}
function Row({t,current,open}:{t:Task;current:boolean;open:()=>void}){
  const late=isLate(t.due_at),waiting=waits(t),soon=!late&&!waiting&&today(t);
  return <Button variant={current?'solid':'ghost'} color={current?'paper':undefined} aria-current={current?'true':undefined} onClick={open}
    className="h-auto w-full items-center justify-start gap-3 rounded-2xl px-3 py-3 text-left leading-snug font-normal whitespace-normal"><Pic text={t.subject||t.definition} kind={t.request_type}/>
    <span className="min-w-0 flex-1"><span className="flex items-baseline justify-between gap-2"><span className="min-w-0 font-semibold wrap-anywhere">{t.subject||t.definition}</span>
      {t.due_at&&<span className={'flex-none text-sm font-semibold '+(late?'text-error':soon?'text-note-content':'text-muted')}><span aria-hidden="true">{late?'Late':when(t.due_at)}</span><span className="sr-only">{dueWords(t.due_at)}</span></span>}</span>
      <span className="line-clamp-2 text-sm text-muted">{waiting?'Waiting for '+askerOf(t)+' to answer':t.instructions}</span></span></Button>;
}
