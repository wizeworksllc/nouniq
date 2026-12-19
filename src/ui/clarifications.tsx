import { Button, Textarea } from '@wizeworks/silicaui-react';
import {CircleCheck,Wrench} from 'lucide-react';
import { useState } from 'react';
import { api, time, useAction } from './common.tsx';

export type Clarification = { id:string; node?:string;asked_at?:string;reminded_at?:string|null;withdrawn_at?:string|null;confirmation?:boolean;verdict?:'confirmed'|'needs_work'|null; question:string; answer:string|null };
type Context = { base:string; run:string; reload:()=>Promise<void> };

type FollowContext=Context & {node:string;revision:number};
export const pendingQuestion=(entry:Clarification)=>entry.answer===null&&!entry.withdrawn_at;

export function Conversation({entries,reply,provider,closed}:{entries:Clarification[];reply?:Context;provider?:FollowContext;closed?:boolean}) {
  if (!entries.length) return null;
  return <section className="conversation"><h4>{reply?'A question for you':'Questions and answers'}</h4>{entries.map(c=>
    <div key={c.id}>
      {c.asked_at&&<small>{time(c.asked_at)}</small>}
      {c.confirmation&&<small>{c.verdict==='confirmed'?'Resolution confirmed':c.verdict==='needs_work'?'More work requested':closed?'Resolution unanswered':'Resolution awaiting confirmation'}</small>}
      <p><strong>{c.question}</strong></p>
      {c.reminded_at&&<small>Reminder requested · {time(c.reminded_at)}</small>}
      {c.withdrawn_at?<p>Question withdrawn. No reply needed.</p>:c.answer!==null?<p>{c.answer}</p>:closed?<small>Request closed.</small>:
        reply?<ReplyForm context={reply} entry={c}/>:provider?<FollowQuestion entry={c} context={provider}/>:null}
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

function ReplyForm({context,entry}:{context:Context;entry:Clarification}) {
  const [answer,setAnswer] = useState(''),[wrong,setWrong]=useState(false);
  const action = useAction();
  if(entry.confirmation){
    const decide=(verdict:'confirmed'|'needs_work')=>action.act(async()=>{
      await api(context.base+'reply',{run:context.run,node:entry.node,id:entry.id,verdict,answer:answer.trim()||'It works.'});
      await context.reload();
    });
    return <div className="flex flex-col gap-3">{wrong&&<label>What is wrong?<Textarea autoFocus value={answer} maxLength={1000} onChange={e=>setAnswer(e.target.value)}/></label>}
      <div className="flex flex-wrap gap-2">{!wrong&&<Button color="primary" disabled={action.busy} onClick={()=>void decide('confirmed')}><CircleCheck size={18}/>Yes, it works</Button>}
        <Button color={wrong?'primary':undefined} variant={wrong?'solid':'outline'} disabled={action.busy||wrong&&!answer.trim()} onClick={()=>{if(wrong)void decide('needs_work');else setWrong(true);}}><Wrench size={18}/>{wrong?'Send it back':'No, something is wrong'}</Button>
        {wrong&&<Button variant="ghost" disabled={action.busy} onClick={()=>setWrong(false)}>Go back</Button>}</div>{action.notice}</div>;
  }
  return <form onSubmit={e=>{ e.preventDefault(); void action.act(async()=>{
    await api(context.base+'reply',{run:context.run,node:entry.node,id:entry.id,answer});
    await context.reload();
  }); }}>
    <label>Your answer<Textarea maxLength={1000} required value={answer} onChange={e=>setAnswer(e.target.value)}/></label>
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
