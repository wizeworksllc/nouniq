import {Button,Card,CardBody,Input,NativeSelect,Textarea} from '@wizeworks/silicaui-react';
import {ChevronDown} from 'lucide-react';
import {useState} from 'react';
import {votingRules} from '../definition.ts';
import type {Answer} from '../intake.ts';
import {api,useAction,type Run} from './common.tsx';
import {Attachments} from './files.tsx';
import {changed} from './give.tsx';
import {exact,firstName,isLate,Pic,sinceDay,when} from './parts.tsx';
import {To} from './task-sheet.tsx';

// Say yes or no. The card on "Blocked requests" and the page of one request use the same parts.
export type Choice=Run&{requester?:string|null;requester_id?:string|null};
const said=(a:Answer)=>{const text=a.display??a.value,[code,...rest]=text.split(' \u00b7 ');return a.display&&rest.length?rest.join(' \u00b7 '):code&&text;};
// The longest sentence that the person wrote is the quote. Short answers are facts.
// With a text from the support page, that text is the quote: the request holds only its words without marks.
export function inTheirWords(answers?:Answer[]|null,rich=false){
  const all=(answers??[]).filter(a=>said(a).trim()&&!(rich&&a.value.startsWith('Support / '))),quote=all.filter(a=>!a.display&&said(a).length>28).sort((a,b)=>said(b).length-said(a).length)[0];
  return {quote:quote&&said(quote),facts:all.filter(a=>a!==quote).map(a=>({id:a.id,label:a.label,value:said(a)}))};
}
export function Facts({facts}:{facts:{id:string;label:string;value:string}[]}){
  return facts.length?<dl className="m-0 grid gap-x-5 gap-y-2 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">{facts.map(f=><div key={f.id} className="min-w-0"><dt className="text-sm text-muted">{f.label}</dt><dd className="m-0 wrap-anywhere whitespace-pre-wrap">{f.value}</dd></div>)}</dl>:null;
}
const closed=(text:string)=>text.trim().replace(/[.!?]*$/,'')+'.';
export function whyYou(r:Choice){
  const why=r.coverage_id?'You decide this for another manager who is away.':r.group_name?'You get this because you are in '+r.group_name+'.':'You get this because your yes comes first.';
  const votes=r.voting?votingRules[r.voting].label+' must say yes. '+(r.cast_count?r.cast_count+(r.cast_count===1?' person':' people')+' answered already, '+r.yes_count+' with yes.':'You are the first one.'):'';
  const end=r.due_at?isLate(r.due_at)?'The answer is late.':'The answer must come before '+exact(r.due_at).replace('Tomorrow','tomorrow')+(r.auto_decline?', or the request stops by itself.':'.'):'';
  return [why,r.instructions&&!/^say yes or no/i.test(r.instructions)?closed(r.instructions):'',votes,'Waiting since '+sinceDay(r.opened_at??r.queued_at).replace('today',when(r.opened_at??r.queued_at))+'.',end].filter(Boolean).join(' ');
}

export function Decide({base,run:r,reload,notify,bar='',card=false,passing,pass}:{base:string;run:Choice;reload:()=>Promise<void>;notify:(message:string)=>void;bar?:string;card?:boolean;passing?:boolean;pass?:(on:boolean)=>void}){
  const [picked,setPicked]=useState<'no'|'words'|'other'>(),mode=passing?'other':picked,setMode=(m?:'no'|'words'|'other')=>{setPicked(m);if(m!=='other')pass?.(false);},[message,setMessage]=useState(''),a=useAction(),who=r.requester&&r.requester_id?firstName(r.requester):'The person';
  const send=(decision:'approved'|'rejected')=>void a.act(async()=>{
    notify('');
    await api(base+'decisions',{run:r.run,node:r.node,revision:r.assignment_revision,decision,message});
    notify(r.voting?'We counted your vote.':decision==='approved'?'You said yes. The work goes on.':'You said no. '+who+' knows it now.');changed();await reload();
  });
  return <div className="flex flex-col gap-3">
    {(mode==='no'||mode==='words')&&!r.voting&&<label className="m-0">{mode==='no'?'Why not?':'What do you want to say?'} {who} reads this.<Textarea autoFocus rows={2} maxLength={500} value={message} disabled={a.busy} onChange={e=>setMessage(e.target.value)}/></label>}
    {mode==='other'&&<PassOn base={base} run={r} notify={notify} reload={reload} close={()=>setMode(undefined)}/>}
    {mode!=='other'&&<div className={'flex flex-wrap items-center gap-2.5 '+bar}>
      {mode==='no'?<><Button color="primary" disabled={a.busy} onClick={()=>send('rejected')}>Say no</Button><Button variant="outline" disabled={a.busy} onClick={()=>{setMode(undefined);setMessage('');}}>Go back</Button></>:
        <><Button color="primary" className={bar&&'max-md:w-full'} disabled={a.busy} onClick={()=>send('approved')}>Yes, go ahead</Button>
          <Button variant="outline" className={bar&&'max-md:flex-1'} disabled={a.busy} onClick={()=>r.voting||mode==='words'?send('rejected'):setMode('no')}>No</Button>
          {!r.voting&&mode!=='words'&&<Button variant="ghost" color="primary" disabled={a.busy} onClick={()=>setMode('words')}>Say something</Button>}
          {!r.coverage_id&&!card&&<Button variant="ghost" color="primary" disabled={a.busy} onClick={()=>setMode('other')}>Not for me</Button>}</>}</div>}{a.notice}</div>;
}
// Give the decision to another manager. The server lists who can take it.
function PassOn({base,run:r,reload,notify,close}:{base:string;run:Choice;reload:()=>Promise<void>;notify:(message:string)=>void;close:()=>void}){
  const [choices,setChoices]=useState<{actor:string;name:string}[]>(),[target,setTarget]=useState(''),[reason,setReason]=useState(''),a=useAction(),job={run:r.run,node:r.node};
  const look=()=>void a.act(async()=>{setChoices(await api(base+'approvals/delegates',job));});
  return <form className="m-0 flex flex-col gap-3" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'approvals/delegate',{...job,target,reason,revision:r.assignment_revision});notify(firstName(choices?.find(c=>c.actor===target)?.name)+' decides now.');changed();await reload();});}}>
    {!choices?<p className="m-0">Another manager can decide. You do not see this request then.</p>:!choices.length?<p className="m-0">No other manager can decide this one.</p>:<div className="grid gap-3 sm:grid-cols-2">
      <label className="m-0">Who must decide?<NativeSelect autoFocus required value={target} onChange={e=>setTarget(e.target.value)}><option value="">Pick a manager</option>{choices.map(c=><option key={c.actor} value={c.actor}>{c.name}</option>)}</NativeSelect></label>
      <label className="m-0">Why?<Input required maxLength={256} value={reason} onChange={e=>setReason(e.target.value)}/></label></div>}
    <div className="flex flex-wrap gap-2.5">{!choices?<Button type="button" color="primary" disabled={a.busy} onClick={look}>Pick somebody else</Button>:choices.length>0&&<Button type="submit" color="primary" disabled={a.busy||!target||!reason.trim()}>Give it away</Button>}
      <Button type="button" variant="outline" disabled={a.busy} onClick={close}>Go back</Button></div>{a.notice}</form>;
}

export function DecisionCard({base,run:r,reload,notify,open}:{base:string;run:Choice;reload:()=>Promise<void>;notify:(message:string)=>void;open:()=>void}){
  const [all,setAll]=useState(false),[passing,pass]=useState(false),{quote,facts}=inTheirWords(r.answers),title=r.subject||r.definition,first=facts.slice(0,2);
  return <Card role="article" aria-label={title+(r.requester?' for '+r.requester:'')} className="border-0"><CardBody className="gap-4 p-panel">
    <div className="flex items-center gap-4"><Pic text={title} size="lg"/><div className="min-w-0"><h2 className="m-0 text-section font-semibold text-balance wrap-anywhere [&_.btn]:text-[length:inherit]"><To onClick={open}>{title}{r.requester?' for '+r.requester:''}</To></h2>
      {!!first.length&&<p className="m-0 text-muted wrap-anywhere">{first.map(f=>f.value).join(', ')}</p>}</div></div>
    {quote&&<p className="m-0 text-lg leading-snug wrap-anywhere whitespace-pre-wrap">“{quote}”</p>}
    <p className="m-0 text-muted">{whyYou(r)}</p>
    {all&&<div className="flex flex-col gap-3"><Facts facts={facts}/><Attachments base={base} run={r.run} role="manager"/></div>}
    <Decide key={r.node+'/'+r.assignment_revision} base={base} run={r} reload={reload} notify={notify} card passing={passing} pass={pass}/>
    <div className="-my-2 -ml-3 flex flex-wrap"><Button variant="ghost" size="sm" aria-expanded={all} onClick={()=>setAll(!all)}><ChevronDown size={16} aria-hidden="true" className={all?'rotate-180':''}/>{all?'Less':'Answers and files'}</Button>{!r.coverage_id&&!passing&&<Button variant="ghost" size="sm" onClick={()=>pass(true)}>Not for me</Button>}</div>
  </CardBody></Card>;
}
