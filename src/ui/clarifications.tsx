import { Button, Textarea } from '@wizeworks/silicaui-react';
import {CircleCheck,Wrench,type LucideIcon} from 'lucide-react';
import { useState } from 'react';
import {api,useAction} from './common.tsx';
import {firstName,onDay} from './parts.tsx';

export type Clarification = { id:string; node?:string;asked_at?:string;answered_at?:string|null;asked_by?:string|null;answered_by?:string|null;reminded_at?:string|null;withdrawn_at?:string|null;confirmation?:boolean;verdict?:'confirmed'|'needs_work'|null; question:string; answer:string|null };
type Context = { base:string; run:string; reload:()=>Promise<void> };

type FollowContext=Context & {node:string;revision:number};
export const pendingQuestion=(entry:Clarification)=>entry.answer===null&&!entry.withdrawn_at;

export function FollowQuestion({entry,context,who='The person who asked'}:{entry:Clarification;context:FollowContext;who?:string}){
  const action=useAction();
  const [key]=useState(()=>crypto.randomUUID());
  const [confirm,setConfirm]=useState<'withdraw'|'remind'|'review'>();
  const submit=()=>action.act(async()=>{
    if(!confirm)return;
    const {base,run,node,revision,reload}=context;
    await api(base+'questions/'+confirm,{run,node,id:entry.id,revision,key});
    setConfirm(undefined);
    await reload();
    if(confirm==='review')return 'A manager looks at it now. An answer stops that.';
  });
  return <div className="flex flex-col gap-2">
    {entry.reminded_at&&<p className="m-0 text-sm">You reminded {who} {onDay(entry.reminded_at)}.</p>}
    {confirm?<div>
      <p>{confirm==='review'?'A manager can close this without an answer. It stays open until then.':confirm==='remind'?'We send '+who+' one reminder.':who+' does not need to answer anymore. The clock starts again.'}</p>
      <div className="buttons">
        <Button disabled={action.busy} onClick={()=>void submit()}>{confirm==='review'?'Ask a manager':confirm==='remind'?'Send the reminder':'Take the question back'}</Button>
        <Button variant="outline" disabled={action.busy} onClick={()=>setConfirm(undefined)}>Not now</Button>
      </div>
    </div>:<div className="buttons">
      {entry.reminded_at&&<Button variant="outline" disabled={action.busy} onClick={()=>setConfirm('review')}>No answer? Ask a manager</Button>}
      {!entry.reminded_at&&<Button variant="outline" disabled={action.busy} onClick={()=>setConfirm('remind')}>Remind {who}</Button>}
      {!entry.confirmation&&<Button variant="outline" disabled={action.busy} onClick={()=>setConfirm('withdraw')}>I do not need it anymore</Button>}
    </div>}
    {action.notice}
  </div>;
}

// A page without a workspace has its own way to send the answer.
type Reply={answer:string;verdict?:'confirmed'|'needs_work'};
export function ReplyForm({context,entry,by,send}:{entry:Clarification;by?:string|null}&({context:Context;send?:undefined}|{context?:undefined;send:(reply:Reply)=>Promise<void>})) {
  const give=async(reply:Reply)=>{
    if(send)return send(reply);
    await api(context.base+'reply',{run:context.run,node:entry.node,id:entry.id,...reply});await context.reload();
  };
  const [answer,setAnswer] = useState(''),[wrong,setWrong]=useState(false);
  const action = useAction(),who=by?firstName(by):undefined;
  if(entry.confirmation){
    const decide=(verdict:'confirmed'|'needs_work')=>action.act(async()=>{
      await give({verdict,answer:answer.trim()||'It works.'});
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
    await give({answer});
  }); }}>
    <Textarea aria-label="Your answer" placeholder="Your answer" rows={2} className="w-full" maxLength={1000} required value={answer} onChange={e=>setAnswer(e.target.value)}/>
    <Button color="primary" type="submit" disabled={action.busy || !answer.trim()}>Send</Button>{action.notice}
  </form>;
}
