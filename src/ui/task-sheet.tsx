import {Button,Collapse,CollapseContent,CollapseTitle,Input,NativeSelect,Textarea} from '@wizeworks/silicaui-react';
import {ArrowLeft,Clock,FileText,Hash,MessageCircle,Paperclip} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import {accessOutcomes} from '../access-outcome.ts';
import {priorityNames} from '../priority.ts';
import {FollowQuestion,pendingQuestion} from './clarifications.tsx';
import {api,useAction,type Task} from './common.tsx';
import {EquipmentWork} from './equipment.tsx';
import {FileList} from './files.tsx';
import type {Go} from './frame.tsx';
import {SubmittedAnswers} from './intake.tsx';
import {RichView} from './rich-text.tsx';
import {dueWords,Face,firstName,isLate,onDay,Pair,Path,Pic,Tag,when} from './parts.tsx';
import {TaskTalk} from './task-talk.tsx';
import {FalseAlarm,ReportDisposition} from './withdrawals.tsx';

type Props={base:string;task:Task;me:string;reload:()=>Promise<void>;finish:(run:string,message:string)=>void;close:()=>void;go:Go};
export const askerOf=(t:Task)=>t.requester_id?firstName(t.requester):'the customer';
const nounViews={asset:'Things',place:'Places'} as const;
// On a phone these buttons stay at the bottom, where the thumb is. silica.css hides the menu under them.
const bar='task-bar max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:bg-base-200 max-md:px-page max-md:pt-3 max-md:pb-5';

export function TaskSheet({base,task:t,me,reload,finish,close,go}:Props){
  const a=useAction(),[asking,setAsking]=useState(false),who=askerOf(t),late=isLate(t.due_at);
  const waiting=t.clarifications.find(pendingQuestion),last=t.clarifications.filter(c=>c.confirmation).at(-1);
  // Some jobs close only after the person who asked says that it works.
  const unproven=(t.confirmation_required||!!last)&&last?.verdict!=='confirmed';
  const stop=t.alert_review==='pending'?'A manager checks if this is a false alarm. Wait for the answer.':t.return_pending?'Write down that the thing came back. Then you can mark this done.':undefined;
  const complete=()=>void a.act(async()=>{
    await api(base+'tasks/'+t.run+'/'+encodeURIComponent(t.node)+'/complete',{revision:t.assignment_revision});finish(t.run,'Done. Good work.');await reload();
  });
  const release=()=>void a.act(async()=>{
    await api(base+'team-queue/release',{run:t.run,node:t.node,revision:t.assignment_revision});finish(t.run,'It is back in the team queue.');await reload();
  });
  const back=t.team&&<Button variant="ghost" color="primary" aria-label={'Give it back'+(t.team_name?' to '+t.team_name:'')} disabled={a.busy} onClick={release}>Give it back</Button>;
  const special=!!t.manual_access||!!t.reconciliation,simple=!special&&!waiting;
  const linked=(t.answers??[]).filter(x=>x.kind&&x.display);
  const due=t.due_at&&<span className={'font-semibold '+(late?'text-error':'text-muted')}>{dueWords(t.due_at)}</span>;
  return <article className="flex flex-col gap-7">
    <header className="flex flex-col gap-2"><div className="flex items-center justify-between gap-3 lg:hidden"><Button variant="ghost" className="btn-square -ml-3" aria-label="Back to your work" onClick={close}><ArrowLeft size={22}/></Button>{due}</div>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2"><h2 className="m-0 min-w-0 flex-[1_1_16rem] text-sheet font-bold text-balance wrap-anywhere">{t.subject||t.definition}</h2>
        <span className="flex flex-wrap items-center gap-3 lg:pt-1.5">{t.priority>=2&&<Tag tone={t.priority>2?'error':'warning'}>{priorityNames[t.priority]}</Tag>}<span className="max-lg:hidden">{due}</span></span></div>
      <p className="m-0 text-muted">For {t.requester_id?t.requester:'a customer'}{t.subject?'. '+t.definition+'.':''}{t.asked_by?(t.subject?' ':'. ')+t.asked_by+' asked.':''}</p></header>
    {t.requester_id&&<div className="rounded-2xl bg-base-100 p-2 md:hidden"><Pair shape={<Face name={t.requester}/>} label={<To onClick={()=>go({role:'provider',view:'People',query:t.requester_id!})}>{t.requester}</To>} value={'Asked '+onDay(t.queued_at)}/></div>}
    {!!t.path?.length&&<div className="max-md:hidden"><Path steps={t.path}/></div>}
    <div className="grid items-start gap-x-9 gap-y-7 xl:grid-cols-[minmax(0,1fr)_minmax(0,15rem)]"><div className="flex min-w-0 flex-col gap-6">
      <section className="m-0 flex flex-col gap-3 rounded-box md:bg-calm md:p-panel" aria-label="Do this now">
        <h3 className="m-0 text-section font-semibold wrap-anywhere">{waiting?waiting.confirmation?who+' checks if it works':'You wait for '+who:t.instructions}</h3>
        {waiting&&<><p className="m-0 wrap-anywhere">{waiting.question}</p><FollowQuestion key={waiting.id} entry={waiting} who={who} context={{base,run:t.run,node:t.node,revision:t.assignment_revision,reload}}/></>}
        {!waiting&&last?.verdict==='needs_work'&&<p className="m-0 wrap-anywhere"><strong>{who} says it does not work yet.</strong> {last.answer}</p>}
        {t.deadline_paused&&<p className="m-0">The clock stands still until {who} answers.</p>}
        {t.reconciliation&&<Verify task={t}/>}
        {(t.request_type==='asset'||t.reconciliation?.kind==='equipment loan')&&<EquipmentWork key={t.run+t.node} base={base} run={t.run} node={t.node} who={who} reloadTask={reload}/>}
        {t.alert_review&&!t.manual_access&&<FalseAlarm key={t.assignment_revision} base={base} run={t.run} node={t.node} revision={t.assignment_revision} state={t.alert_review} reload={reload}/>}
        {stop&&<p role="status" className="m-0">{stop}</p>}
        {simple&&unproven&&!asking&&<p className="m-0">It closes after {who} says it works.</p>}
        {t.manual_access?<ManualAccess key={t.assignment_revision} base={base} task={t} who={who} reload={reload} disabled={unproven||!!waiting} notify={m=>finish(t.run,m)}/>:
          t.reconciliation&&<ReportDisposition key={t.run+t.assignment_revision} revision={t.assignment_revision} equipment={t.reconciliation.kind==='equipment loan'} base={base} run={t.run} node={t.node} reload={async()=>{finish(t.run,'Done. The managers see what you found.');await reload();}}/>}
        {t.manual_access&&unproven&&!waiting&&!asking&&<Button variant="outline" className="self-start" onClick={()=>setAsking(true)}>Ask {who} if it works</Button>}
        {asking&&!waiting?<AskIfItWorks key={t.assignment_revision} base={base} task={t} who={who} reload={reload} close={()=>setAsking(false)}/>:
          simple?<div className={'flex flex-wrap items-center gap-2 '+bar}>
            <Button variant="outline" className="btn-square md:hidden" aria-label={'Write to '+who+' or your team'} onClick={()=>document.getElementById('task-talk')?.scrollIntoView({block:'start'})}><MessageCircle size={20}/></Button>
            {unproven?<Button color="primary" className="max-md:flex-1" disabled={a.busy} onClick={()=>setAsking(true)}>Ask {who} if it works</Button>:
              <Button color="primary" className="max-md:flex-1" disabled={a.busy||!!stop} onClick={complete}>Mark it done</Button>}
            {!unproven&&<Button variant="ghost" color="primary" className="max-md:hidden" disabled={a.busy} onClick={()=>setAsking(true)}>Ask {who} first</Button>}
            {back&&<span className="max-md:hidden">{back}</span>}</div>:
          back&&<div>{back}</div>}{a.notice}</section>
      {(!!t.answers?.length||!!t.description)&&<Collapse open ghost><CollapseTitle className="px-0"><span className="inline-flex items-center gap-2"><FileText size={18}/>What {t.requester_id?who:'they'} told us</span></CollapseTitle><CollapseContent className="flex flex-col gap-4 px-0">
        {t.description&&<RichView text={t.description} src={id=>base+'files/'+t.run+'/provider/'+id+'?view'}/>}<SubmittedAnswers answers={t.description?(t.answers??[]).filter(a=>!a.value.startsWith('Support / ')):t.answers??[]}/></CollapseContent></Collapse>}
      <div id="task-talk" className="scroll-mt-4"><TaskTalk key={t.run+t.node} base={base} task={t} who={who} me={me} reload={reload}/></div></div>
    <aside aria-label="About this job" className="flex min-w-0 flex-col gap-5">
      {t.requester_id&&<div className="max-md:hidden"><Pair shape={<Face name={t.requester} size="lg"/>} label={<To onClick={()=>go({role:'provider',view:'People',query:t.requester_id!})}>{t.requester}</To>} value={'Asked '+onDay(t.queued_at)}/></div>}
      {linked.map(x=>{
        const [code,...rest]=x.display!.split(' \u00b7 '),title=rest.join(' \u00b7 ')||code,view=x.kind&&x.kind!=='custom'?nounViews[x.kind]:undefined;
        return <Pair key={x.id} shape={<Pic text={title} kind={x.kind} size="lg"/>} label={view?<To onClick={()=>go({role:'provider',view,query:x.value})}>{title}</To>:title} value={'Number '+code}/>;
      })}
      <div className="flex flex-col border-t border-base-300 pt-2">
        <More icon={<Paperclip size={18}/>} title="Files"><div className="files m-0"><FileList base={base} run={t.run} role="provider"/></div></More>
        {t.team&&<More icon={<Clock size={18}/>} title={'Time you worked'+(t.effort?.minutes?', '+t.effort.minutes+' min':'')}><TimeWorked key={[t.assignment_revision,t.effort?.revision].join('/')} base={base} task={t} reload={reload}/></More>}
        <More icon={<Hash size={18}/>} title={'Number '+t.run.slice(0,8)}><p className="m-0 text-sm wrap-anywhere"><code>{t.run}</code><br/>{priorityNames[t.priority]} priority. Workflow {t.definition}, version {t.version}.{t.opened_at?' Your step opened '+when(t.opened_at,true)+'.':''}</p></More>
        {back&&simple&&<div className="pt-2 md:hidden">{back}</div>}</div></aside></div></article>;
}
export function To({children,onClick}:{children:ReactNode;onClick:()=>void}){
  return <Button variant="link" color="neutral" className="h-auto min-h-6 p-0 text-left leading-snug font-semibold whitespace-normal no-underline hover:underline" onClick={onClick}>{children}</Button>;
}
function More({icon,title,children}:{icon:ReactNode;title:string;children:ReactNode}){
  const [open,setOpen]=useState(false);
  return <Collapse ghost onToggle={e=>setOpen(e.currentTarget.open)}><CollapseTitle className="px-0"><span className="inline-flex items-center gap-2 text-primary">{icon}{title}</span></CollapseTitle><CollapseContent className="px-0">{open&&children}</CollapseContent></Collapse>;
}
function Verify({task:t}:{task:Task}){
  const r=t.reconciliation!,facts=[['Workflow',r.workflow+', '+r.node],['Request',r.run],['Delivery',r.delivery],['Receipt',r.receipt],['Directory group',r.group],['Directory member',r.member]].filter(f=>f[1]);
  return <section className="m-0" aria-label="What to check"><p className="m-0">Somebody cancelled this after work started. Look at what really happened.</p>
    <dl className="m-0 mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">{facts.map(([k,v])=><div key={k} className="contents"><dt>{k}</dt><dd className="m-0 wrap-anywhere">{v}</dd></div>)}</dl></section>;
}
function AskIfItWorks({base,task:t,who,reload,close}:{base:string;task:Task;who:string;reload:()=>Promise<void>;close:()=>void}){
  const [question,write]=useState(''),[id,setId]=useState(()=>crypto.randomUUID()),a=useAction();
  return <form className="m-0 flex flex-col gap-3" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'ask',{run:t.run,node:t.node,id,question,confirmation:true,revision:t.assignment_revision});await reload();close();});}}>
    <label>What did you do?<Textarea autoFocus required rows={2} maxLength={500} value={question} onChange={e=>{write(e.target.value);setId(crypto.randomUUID());}}/></label>
    <div className="flex flex-wrap items-center gap-2"><Button color="primary" type="submit" disabled={a.busy||!question.trim()}>Ask {who} if it works</Button><Button type="button" variant="ghost" disabled={a.busy} onClick={close}>Not now</Button></div>{a.notice}</form>;
}
function TimeWorked({base,task:t,reload}:{base:string;task:Task;reload:()=>Promise<void>}){
  const [minutes,edit]=useState(t.effort?.minutes.toString()??''),a=useAction();
  return <form className="m-0 flex flex-col gap-2" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'team-queue/effort',{run:t.run,node:t.node,assignment:t.assignment_revision,revision:t.effort?.revision??0,minutes:+minutes});await reload();});}}>
    <p className="m-0 text-sm text-muted">Write your total minutes for this job. Managers see the totals of finished jobs.</p>
    <div className="flex items-end gap-2"><label className="m-0 min-w-0 flex-1">Minutes<Input type="number" required min={0} max={100000} value={minutes} onChange={e=>edit(e.target.value)}/></label>
      <Button type="submit" variant="outline" disabled={a.busy||!minutes||+minutes===(t.effort?.minutes??0)}>Save</Button></div>{a.notice}</form>;
}
function ManualAccess({base,task,who,reload,disabled,notify}:{base:string;task:Task;who:string;reload:()=>Promise<void>;disabled:boolean;notify:(text:string)=>void}){
  const [reason,setReason]=useState(''),a=useAction(),no=!!reason&&reason!=='verified';
  return <section className="m-0 flex flex-col items-start gap-3" aria-label="Check the access">
    <label className="w-full max-w-md">Does {who} have the access now?<NativeSelect value={reason} disabled={disabled||a.busy} onChange={e=>setReason(e.target.value)}>
      <option value="">Pick what you found</option><option value="verified">Yes, the access works</option><option value="license">No, there is no free license</option>
      <option value="budget">No, there is no money for it</option><option value="eligibility">No, this account may not have it</option><option value="unavailable">No, the service does not work</option></NativeSelect></label>
    {no&&<p className="m-0">We tell {who}: {accessOutcomes[reason as keyof typeof accessOutcomes]}</p>}
    <Button color="primary" disabled={disabled||!reason||a.busy} onClick={()=>void a.act(async()=>{
      if(no)await api(base+'provisioning/unavailable',{run:task.run,node:task.node,revision:task.assignment_revision,reason});
      else await api(base+'tasks/'+task.run+'/'+encodeURIComponent(task.node)+'/complete',{revision:task.assignment_revision});
      notify(no?'Closed. Nobody got access.':'Done. The access works.');await reload();
    })}>{no?'Close it without access':'Mark it done'}</Button>{a.notice}</section>;
}
