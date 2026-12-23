import {Button,Collapse,CollapseContent,CollapseTitle,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {CalendarClock,Copy,Hash,Paperclip,TriangleAlert} from 'lucide-react';
import {useEffect,useState,type ReactNode} from 'react';
import {priorityNames} from '../priority.ts';
import type {PathStep} from '../request-path.ts';
import type {StuckReason} from '../stuck.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {Decide,Facts,inTheirWords,whyYou,type Choice} from './decide.tsx';
import {FileList} from './files.tsx';
import type {Frame} from './frame.tsx';
import {changed,gaveWords,give,GiveMenu,useLoad,type Job} from './give.tsx';
import {BackLink,exact,Face,firstName,Heading,onDay,Path,Pic,Sheet,sides,Strip,Tag,when} from './parts.tsx';
import {RichView} from './rich-text.tsx';
import {RescheduleTimer} from './schedules.tsx';
import {howLong,whyStuck} from './stuck.tsx';
import {LeadTalk,TeamNotes} from './task-talk.tsx';
import {Withdrawals} from './withdrawals.tsx';

type One=Choice&{asked_by?:string|null;description:string|null;request_type:string|null;started:string|null;primary_run:string|null;primary_title:string|null;others:number;reason:StuckReason|null;since:string|null;question:string|null;problem:string|null;path:PathStep[]};
// On a phone the answer buttons stay at the bottom, where the thumb is.
const bar='task-bar max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:bg-base-200 max-md:px-page max-md:pt-3 max-md:pb-5';
const ended:Record<string,string>={completed:'It is done.',rejected:'A manager said no.',cancelled:'It stopped.'};

export function OneRequest({base,run,stop,go,me=''}:{base:string;run:string;stop:boolean;go:Frame['go'];me?:string}){
  const one=useResource<One>(base+'open-work/'+run,10000),load=useLoad(base),[notice,notify]=useState(''),r=one.data,back=()=>go({role:'manager',view:r?.reason?'Stuck':''});
  useEffect(()=>{if(r)document.getElementById('one-request')?.focus({preventScroll:true});},[!!r]);
  if(!r)return <div className="flex flex-col gap-stack"><BackLink onClick={()=>go({role:'manager',view:''})}>All open work</BackLink>{one.error?<Heading title="We cannot find this request." lead="It is gone, or it is in another workspace."/>:<p role="status" className="m-0">One moment…</p>}</div>;
  const customer=!r.requester_id&&r.requester==='A customer';
  const title=r.subject||r.definition,yours=r.reason==='decide',who=r.requester_id?firstName(r.requester):'The customer',{quote,facts}=inTheirWords(r.answers,!!r.description),open=r.state==='ready'||r.state==='waiting';
  const told=r.description?<RichView text={r.description} src={id=>base+'files/'+run+'/manager/'+id+'?view'} className="text-lg leading-snug"/>:quote&&<p className="m-0 text-lg leading-snug wrap-anywhere whitespace-pre-wrap">“{quote}”</p>;
  const reload=async()=>{await Promise.all([one.reload(),load.reload()]);},job:Job={run,node:r.node??'',title,kind:r.kind??null,assignee:r.unassigned?null:r.assignee_id??null,team:r.team??null,triage:r.triage??null,assignment_revision:r.assignment_revision??null,required_skills:r.required_skills};
  const row={...r,title,requester_id:r.requester_id??null,assignee_name:r.assignee,team_name:r.assignee} as unknown as Parameters<typeof whyStuck>[0];
  return <div className={'flex flex-col gap-stack '+(yours?'task-open max-md:pb-16':'')}><BackLink onClick={back}>{r.reason?'Blocked requests':'All open work'}</BackLink>
    <Heading id="one-request" shape={<Pic text={title} kind={r.request_type} size="xl"/>} title={yours?(r.requester?(r.asked_by?firstName(r.asked_by)+' asks for '+who:who+' asks')+': ':'')+title:title+(r.requester?' for '+(r.requester_id?r.requester:'a customer'):'')} lead={(r.subject?r.definition+'. ':'')+'Asked '+onDay(r.started??r.queued_at)+'.'+(open?'':' '+[r.state==='completed'&&r.outcome?'':ended[r.state],r.state==='cancelled'?'':r.outcome?.replace(/[.]?$/,'.')].filter(Boolean).join(' '))}>
      {(r.priority??1)>=2&&<Tag tone={r.priority===3?'error':'warning'}>{priorityNames[r.priority!]}</Tag>}</Heading>
    <Feedback error={one.error} message={notice}/><Withdrawals base={base} target={run} say={stop} reload={reload}/>
    {yours&&<Sheet label="You decide">{told}<Facts facts={facts}/><p className="m-0 max-w-prose text-muted">{whyYou(r)}</p>
      <Decide key={r.node+'/'+r.assignment_revision} base={base} run={r} reload={reload} notify={notify} bar={bar}/></Sheet>}
    {r.reason&&!yours&&<Strip icon={TriangleAlert}><p className="m-0"><strong>{whyStuck(row)}</strong> It waits for {howLong(r.since!)}.{r.question&&' The question: “'+r.question+'”'}{r.reason==='blocked'&&' An administrator can look at it in Audit log.'}</p></Strip>}
    {open&&!r.kind&&!r.reason&&<Strip icon={CalendarClock} tone="primary"><p className="m-0">{r.wake_at?'It goes on by itself '+onDay(r.wake_at)+'.':r.waiting_children?'It waits for related work to finish.':r.waiting_signal?'It waits for '+r.waiting_signal+'.':r.directory_waiting?'The connection to your directory is off. It waits until an administrator turns it on.':r.verifying_access?'We check the access now.':'It goes on by itself.'}</p><RescheduleTimer base={base} run={r} reload={reload}/></Strip>}
    <div className={sides}><div className="flex min-w-0 flex-col gap-4">
        {r.path.length>0&&<Sheet title="How far it is" id="how-far"><Path steps={r.path}/></Sheet>}
        {!yours&&(facts.length>0||quote||r.description?<Sheet title={'What '+(r.requester_id?who:'they')+' told us'} id="told-us">{told}<Facts facts={facts}/></Sheet>:open&&<p className="m-0 text-muted max-md:px-1">Only the person who does the job reads the answers.</p>)}
        {customer?<Sheet title="Talk with the customer" id="team-notes"><LeadTalk key={r.node+'/'+(r.kind??'')} base={base} run={run} node={r.kind==='humanTask'?r.node:undefined} revision={r.assignment_revision} who="the customer" me={me} open={open}/></Sheet>:
        <Sheet title="Notes of the team" id="team-notes"><TeamNotes key={r.node+'/'+(r.kind??'')} base={base} run={run} node={r.kind==='humanTask'?r.node:undefined} revision={r.assignment_revision}/></Sheet>}</div>
      <Sheet label="About this request">
        {open&&r.kind&&<div className="flex items-center gap-4">{r.unassigned&&!r.team?<Face name="?"/>:<Face name={r.assignee}/>}<div className="min-w-0"><span className="block font-semibold wrap-anywhere">{r.unassigned&&!r.team?'Nobody has it':r.assignee}</span><span className="block text-sm text-muted">{r.kind==='approval'?'Decides':r.unassigned?r.team?'Nobody took it yet':'Pick a person or a team':'Has it now'}{r.due_at?', due '+exact(r.due_at):''}</span></div></div>}
        {open&&r.kind==='humanTask'&&r.mine&&<div className="flex flex-col items-start gap-2"><p className="m-0">You have this job. Mark it done or ask a question in My work.</p>
          <Button color="primary" onClick={()=>go({role:'provider',view:'',query:run})}>Open my job</Button></div>}
        {open&&r.kind==='humanTask'&&<GiveIt base={base} job={job} load={load.data} reload={reload}/>}
        {open&&<Matters key={r.priority_revision} base={base} r={r} reload={reload}/>}
        <div className="flex flex-col border-t border-base-300 pt-1">
          <Fold icon={<Copy size={18}/>} title={r.primary_run?'Joined with another request':r.others?r.others+(r.others===1?' request joined it':' requests joined it'):'Same as another request?'}><div className="flex flex-col items-start gap-2">{r.primary_run&&<p className="m-0">It is the same as “{r.primary_title}”.</p>}
            <Button variant="outline" onClick={()=>go({role:'manager',view:'Same',query:run})}>{r.primary_run||r.others?'See them':'Join it with another one'}</Button></div></Fold>
          <Fold icon={<Paperclip size={18}/>} title="Files">{customer||yours?<div className="files m-0"><FileList base={base} run={run} role="manager" closed={!open}/></div>:<p className="m-0 text-muted">Only the person who does the job sees the files.</p>}</Fold>
          <Fold icon={<Hash size={18}/>} title={'Number '+run.slice(0,8)}><p className="m-0 text-sm wrap-anywhere"><code>{run}</code><br/>Workflow {r.definition}, version {r.version}.{r.opened_at?' This step opened '+when(r.opened_at,true)+'.':''}</p></Fold></div></Sheet></div></div>;
}
function Fold({icon,title,children}:{icon:ReactNode;title:string;children:ReactNode}){
  const [open,setOpen]=useState(false);
  return <Collapse ghost onToggle={e=>setOpen(e.currentTarget.open)}><CollapseTitle className="px-0"><span className="inline-flex items-center gap-2 text-primary">{icon}{title}</span></CollapseTitle><CollapseContent className="px-0">{open&&children}</CollapseContent></Collapse>;
}
function GiveIt({base,job,load,reload}:{base:string;job:Job;load:Parameters<typeof GiveMenu>[0]['load'];reload:()=>Promise<void>}){
  const [note,write]=useState(''),a=useAction();
  return <div className="flex flex-col gap-2.5"><label className="m-0">What must they know?<Input maxLength={256} placeholder="Only your team reads this" value={note} onChange={e=>write(e.target.value)}/></label>
    <div><GiveMenu base={base} jobs={[job]} load={load} disabled={a.busy} color={job.assignee||job.team?undefined:'primary'} variant={job.assignee||job.team?'outline':'solid'} pick={to=>void a.act(async()=>{
      try{await give(base,job,to,note);write('');}finally{await reload();}changed();return gaveWords(to);})}>{job.assignee?'Move it to':'Give it to'}</GiveMenu></div>{a.notice}</div>;
}
function Matters({base,r,reload}:{base:string;r:One;reload:()=>Promise<void>}){
  const a=useAction();
  return <div><label className="m-0">How much does it matter?<NativeSelect disabled={a.busy} value={r.priority??1} onChange={e=>{const priority=Number(e.target.value);void a.act(async()=>{
    try{await api(base+'priority',{run:r.run,priority,revision:r.priority_revision});}finally{await reload();}});}}>{priorityNames.map((name,i)=><option key={name} value={i}>{name}</option>)}</NativeSelect></label>{a.notice}</div>;
}
