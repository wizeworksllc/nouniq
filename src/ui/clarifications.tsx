import { Button, Textarea } from '@wizeworks/silicaui-react';
import {CircleCheck,Wrench,type LucideIcon} from 'lucide-react';
import { useState } from 'react';
import { api, time, useAction } from './common.tsx';
import {firstName} from './parts.tsx';

export type Clarification = { id:string; node?:string;asked_at?:string;answered_at?:string|null;asked_by?:string|null;reminded_at?:string|null;withdrawn_at?:string|null;confirmation?:boolean;verdict?:'confirmed'|'needs_work'|null; question:string; answer:string|null };
type Context = { base:string; run:string; reload:()=>Promise<void> };

type FollowContext=Context & {node:string;revision:number};
export const pendingQuestion=(entry:Clarification)=>entry.answer===null&&!entry.withdrawn_at;

export function Conversation({entries,provider,closed}:{entries:Clarification[];provider?:FollowContext;closed?:boolean}) {
  if (!entries.length) return null;
  return <section className="conversation"><h4>Questions and answers</h4>{entries.map(c=>
    <div key={c.id}>
      {c.asked_at&&<small>{time(c.asked_at)}</small>}
      {c.confirmation&&<small>{c.verdict==='confirmed'?'Resolution confirmed':c.verdict==='needs_work'?'More work requested':closed?'Resolution unanswered':'Resolution awaiting confirmation'}</small>}
      <p><strong>{c.question}</strong></p>
      {c.reminded_at&&<small>Reminder requested · {time(c.reminded_at)}</small>}
      {c.withdrawn_at?<p>Question withdrawn. No reply needed.</p>:c.answer!==null?<p>{c.answer}</p>:closed?<small>Request closed.</small>:
        provider?<FollowQuestion entry={c} context={provider}/>:null}
    </div>)}</section>;
}

function FollowQuestion({entry,context}:{entry:Clarification;context:FollowContext}){
  const action=useAction();
  const [key]=useState(()=>crypto.randomUUID());
  const [confirm,setConfirm]=useState<'withdraw'|'remind'|'review'>();
  const submit=()=>action.act(async()=>{
    if(!confirm)return;
    const {base,run,node,revision,reload}=context;
    await api(base+'questions/'+confirm,{run,node,id:entry.id,revision,key});
    setConfirm(undefined);
    await reload();
    if(confirm==='review')return 'Manager review requested. A reply cancels this review.';
  });
  return <div>
    <small>Waiting for the requester to reply.</small>
    {confirm?<div>
      <p>{confirm==='review'?'Ask a manager to consider closing without a reply? The request stays open until reviewed.':confirm==='remind'?'Send one reminder about this question to the requester?':'The requester will no longer need to reply. Any paused deadline will resume.'}</p>
      <div className="buttons">
        <Button disabled={action.busy} onClick={()=>void submit()}>{confirm==='review'?'Request closure review':confirm==='remind'?'Send reminder':'Confirm withdrawal of question'}</Button>
        <Button variant="outline" disabled={action.busy} onClick={()=>setConfirm(undefined)}>Cancel</Button>
      </div>
    </div>:<div className="buttons">
      {entry.reminded_at&&<Button variant="outline" disabled={action.busy} onClick={()=>setConfirm('review')}>Review no response</Button>}
      {!entry.reminded_at&&<Button variant="outline" disabled={action.busy} onClick={()=>setConfirm('remind')}>Remind requester</Button>}
      {!entry.confirmation&&<Button variant="outline" disabled={action.busy} onClick={()=>setConfirm('withdraw')}>Withdraw question</Button>}
    </div>}
    {action.notice}
  </div>;
}

export function ReplyForm({context,entry,by}:{context:Context;entry:Clarification;by?:string|null}) {
  const [answer,setAnswer] = useState(''),[wrong,setWrong]=useState(false);
  const action = useAction(),who=by?firstName(by):undefined;
  if(entry.confirmation){
    const decide=(verdict:'confirmed'|'needs_work')=>action.act(async()=>{
      await api(context.base+'reply',{run:context.run,node:entry.node,id:entry.id,verdict,answer:answer.trim()||'It works.'});
      await context.reload();
    });
    if(wrong)return <form className="m-0 flex max-w-3xl flex-col gap-4" onSubmit={e=>{e.preventDefault();void decide('needs_work');}}>
      <label>What is wrong?<Textarea autoFocus required rows={3} value={answer} maxLength={1000} onChange={e=>setAnswer(e.target.value)}/></label>
      <div className="flex flex-wrap gap-2"><Button type="submit" color="primary" disabled={action.busy||!answer.trim()}>Send it back{who?' to '+who:''}</Button>
        <Button variant="ghost" disabled={action.busy} onClick={()=>setWrong(false)}>Go back</Button></div>{action.notice}</form>;
    const choice=(Icon:LucideIcon,tone:string,title:string,detail:string,act:()=>void)=><Button color="paper" aria-label={title} disabled={action.busy} onClick={act}
      className="h-auto flex-[1_1_16rem] justify-start gap-4 rounded-box p-panel text-left font-normal whitespace-normal"><Icon className={'size-8 flex-none '+tone}/><span><span className="block text-section font-semibold">{title}</span><span className="block text-muted">{detail}</span></span></Button>;
    return <><div className="flex flex-wrap gap-4">{choice(CircleCheck,'text-primary','Yes, it works','We close the request',()=>void decide('confirmed'))}
      {choice(Wrench,'text-note-content','No, something is wrong','It goes back to '+(who??'the team'),()=>setWrong(true))}</div>{action.notice}</>;
  }
  return <form className="m-0 flex flex-col items-start gap-3" onSubmit={e=>{ e.preventDefault(); void action.act(async()=>{
    await api(context.base+'reply',{run:context.run,node:entry.node,id:entry.id,answer});
    await context.reload();
  }); }}>
    <Textarea aria-label="Your answer" placeholder="Your answer" rows={2} className="w-full" maxLength={1000} required value={answer} onChange={e=>setAnswer(e.target.value)}/>
    <Button color="primary" type="submit" disabled={action.busy || !answer.trim()}>Send</Button>{action.notice}
  </form>;
}

export function AskRequester({base,run,node,reload,confirmation=false,revision}:Context & {revision:number;node:string;confirmation?:boolean}) {
  const [open,setOpen] = useState(false), [question,setQuestion] = useState('');
  const [id,setId] = useState(()=>crypto.randomUUID());
  const action = useAction();
  const [expected,setExpected]=useState(revision);
  if (!open) return <Button color="primary" variant="outline" onClick={()=>{setExpected(revision);setOpen(true);}}>{confirmation?'Request resolution confirmation':'Ask requester'}</Button>;
  return <form onSubmit={e=>{e.preventDefault(); void action.act(async()=>{
    await api(base+'ask',{run,node,id,question,confirmation,revision:expected});
    await reload();
    setQuestion(''); setId(crypto.randomUUID()); setOpen(false);
  });}}>
    {expected!==revision&&<p role="status">This assignment changed. Review the current task, then close and reopen this form.</p>}
    <label>{confirmation?'Proposed resolution':'Question for the requester'}<Textarea required maxLength={500} value={question} onChange={e=>setQuestion(e.target.value)}/></label>
    <div className="buttons"><Button color="primary" type="submit" disabled={action.busy || expected!==revision || !question.trim()}>{confirmation?'Send resolution for confirmation':'Send question'}</Button>
    <Button color="primary" variant="outline" disabled={action.busy} onClick={()=>setOpen(false)}>Cancel</Button></div>{action.notice}
  </form>;
}
