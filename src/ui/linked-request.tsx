import {Button} from '@wizeworks/silicaui-react';
import {MailCheck,MailX} from 'lucide-react';
import {useEffect,useState} from 'react';
import type {LinkedRequest} from '../for-others.ts';
import {ReplyForm} from './clarifications.tsx';
import {api,useAction} from './common.tsx';
import {firstName,Heading,Path,Sheet,when} from './parts.tsx';

// The page behind the button in an email to a person without an account (ADR-042). The key stays after the "#", so no server log has it.
export function LinkedRequestPage(){
  const [key,setKey]=useState(()=>location.hash.slice(1)),[r,show]=useState<LinkedRequest>(),[gone,lose]=useState(false),a=useAction();
  const load=()=>a.act(async()=>{try{show(await api<LinkedRequest>('/api/request/open',{key}));}catch(e){if((e as {status?:number}).status!==404)throw e;lose(true);}});
  useEffect(()=>{void load();},[key]);
  useEffect(()=>{const next=()=>{lose(false);show(undefined);setKey(location.hash.slice(1));};addEventListener('hashchange',next);return ()=>removeEventListener('hashchange',next);},[]);
  useEffect(()=>{document.title=(r?.title??'Your request')+' · NounIQ';},[r]);
  const open=r?.state==='ready'||r?.state==='waiting',q=r?.question,by=q?.by?firstName(q.by):'The team';
  return <main className="mx-auto flex min-h-dvh w-full max-w-170 flex-col gap-7 px-page py-8 md:py-12"><img className="h-9 self-start" src="/branding/nouniq-horizontal-color.svg" alt="NounIQ"/>
    {gone?<Heading big title="This link does not work now" lead="It is too old, or the request is not for you anymore. Look for a newer email, or ask the person who asked for you."/>:!r?a.notice??<p role="status" className="m-0">We open your request…</p>:<>
      <Heading big title={q?.confirmation?'Does it work?':r.title} lead={(q?.confirmation?r.title+'. ':'')+(r.asked_by??'Somebody')+' at '+r.workspace+' asked for this for you. Asked '+when(r.queued_at)+'.'}/>
      {q&&(q.confirmation?<><p className="m-0">{q.question}</p><Answer key={q.id} k={key} q={q} show={show}/></>:<section aria-label="A question for you" className="m-0 flex flex-col gap-4 rounded-box bg-note p-panel"><div><h2 className="m-0 text-section font-semibold wrap-anywhere">{q.question}</h2><p className="mt-1 mb-0">{by} asked this. The work waits for your answer.</p></div><Answer key={q.id} k={key} q={q} show={show}/></section>)}
      <Sheet title={open?'What happens now':'What happened'} id="what-happens">{!open&&r.outcome&&<p className="m-0">{r.outcome}</p>}<Path steps={r.path}/></Sheet>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted"><span>{r.mail?'We send you an email when something changes.':'You get no more emails about your requests.'}</span>
        <Button variant="link" className="px-0" disabled={a.busy} onClick={()=>void a.act(async()=>{show(await api<LinkedRequest>('/api/request/mail',{key,mail:!r.mail}));})}>{r.mail?<MailX size={16}/>:<MailCheck size={16}/>}{r.mail?'Stop emails':'Send emails again'}</Button></div>{a.notice}</>}</main>;
}
function Answer({k,q,show}:{k:string;q:NonNullable<LinkedRequest['question']>;show:(r:LinkedRequest)=>void}){
  return <ReplyForm entry={{...q,answer:null}} by={q.by} send={async body=>show(await api<LinkedRequest>('/api/request/answer',{key:k,node:q.node,id:q.id,...body}))}/>;
}
