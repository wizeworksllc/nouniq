import {Button,Input} from '@wizeworks/silicaui-react';
import {Mail} from 'lucide-react';
import {useState} from 'react';
import {addressSubjects,mailSubjects} from '../mail-events.ts';
import {api,Feedback,pageFrom,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {field,RowItem,Rows,Section,Shape,Sheet,Tag,when,type Tone} from './parts.tsx';
import {Pick} from './sentence-fields.tsx';
import {row,SettingPage,Turns,wide} from './setting-page.tsx';
import {Filter,TableBox} from './table.tsx';

type Notice={reports:{source:string;status:string;code:string;received_at:string}[];gateway:null|string;id:string;event:string;definition:string;recipient:string|null;state:string;attempts:number;problem:string|null;created_at:string};
const gateway:Record<string,[string,Tone]>={bounced:['Came back','error'],delayed:['Late','warning'],delivered:['Arrived','primary'],conflicting:['Not sure','warning']},states:Record<string,[string,Tone]>={queued:['Waits','neutral'],sending:['On its way','neutral'],sent:['Sent','primary'],blocked:['Did not go out','error'],suppressed:['We do not send here','neutral']};
const filters:[string,string][]=[['delivered','Arrived'],['blocked','Did not go out'],['bounced','Came back'],['delayed','Late'],['conflicting','Not sure'],['suppressed','We do not send here']];
export function MailPage({base,go}:{base:string;go:Go}){
  const [filter,setFilter]=useState(''),[term,setTerm]=useState(''),[page,setPage]=useState(0),[open,setOpen]=useState(''),list=useResource<{rows:Notice[];matched:number;page:number}>(base+'mail?'+new URLSearchParams({filter:filter||'all',term,page:String(page)}),10000,base+'mail'),a=useAction();
  return <SettingPage go={go} title="Email" lead="What we sent, and what came in and needs a person."><Incoming base={base}/>
    <Feedback error={list.error}/>{a.notice}<Section title="Sent"/><TableBox label="Sent" find="Search emails" term={term} search={v=>{setTerm(v);setPage(0);}} filtered={!!filter} clear={()=>{setTerm('');setFilter('');setPage(0);}} page={pageFrom(list.data?.page,page,list.updating)} size={20} matched={list.data?.matched} turn={setPage} loading={list.updating}
      filters={<Filter name="Status" value={filter} change={v=>{setFilter(v);setPage(0);}} options={filters}/>} empty={<p className="m-0 text-muted">We did not send an email yet.</p>}><Rows>{list.data?.rows.map(m=>{
      const [label,tone]=m.gateway?gateway[m.gateway]??[m.gateway,'neutral']:states[m.state]??[m.state,'neutral'],more=m.reports?.length>0||!!m.problem;
      return <RowItem key={m.id} shape={<Shape noun="process"><Mail/></Shape>} title={mailSubjects[m.event]??addressSubjects[m.event]??m.event} detail={'To '+(m.recipient??'somebody here')+', about “'+m.definition+'”. '+when(m.created_at,true)+(m.attempts>1?', '+m.attempts+' tries':'')} open={more?()=>setOpen(open===m.id?'':m.id):undefined} label={more?'Details of the email to '+(m.recipient??'somebody')+', '+when(m.created_at,true):undefined}
        below={open===m.id&&<div className="rounded-2xl bg-shell p-4 text-sm wrap-anywhere">{m.problem&&<p className="m-0">{m.problem}</p>}{m.reports?.map((r,i)=><p key={i} className="m-0">{when(r.received_at,true)}: {r.source} says “{r.status}”, {r.code}</p>)}</div>}><Tag tone={tone}>{label}</Tag>
        {m.state==='blocked'&&<Button variant="outline" size="sm" disabled={a.busy} aria-label={'Send the email to '+(m.recipient??'somebody')+' again'} onClick={()=>void a.act(async()=>{const r=await api<{queued:boolean}>(base+'mail/retry',{id:m.id,attempts:m.attempts});await list.reload();changed();return r.queued?'We send it again.':'Somebody did this already.';})}>Send it again</Button>}</RowItem>;})}</Rows></TableBox></SettingPage>;
}

type Held={id:string;source:string;message_key:string;reason:string;state:string;revision:number;updated_at:string};
// Emails that came in, but do not fit to a request. We keep only the reason and a fingerprint, not the text.
function Incoming({base}:{base:string}){
  const [state,setState]=useState('held'),[page,setPage]=useState(0),list=useResource<{rows:Held[];more:boolean}>(base+'mail/reviews?'+new URLSearchParams({state,page:String(page)}),10000),[done,setDone]=useState('');
  return <Sheet title="Came in, and waits for you" id="held-emails" actions={<span className="flex items-center gap-2 text-base">Show <Pick label="Which incoming emails" value={state} change={v=>{setState(v);setPage(0);}}><option value="held">new ones</option><option value="retry">ones that come again</option><option value="received">ones that came in after all</option><option value="dismissed">ones you closed</option></Pick></span>}><Feedback error={list.error} message={done}/>
    {list.data?.rows.length===0&&<p className="m-0 text-muted">{state==='held'?'Nothing waits for you.':'There are no such emails.'}</p>}
    <Rows>{list.data?.rows.map(h=><OneHeld key={h.id+h.revision} h={h} save={async(action,note)=>{await api(base+'mail/reviews',{id:h.id,revision:h.revision,action,note});await list.reload();changed();setDone(action==='retry'?'The mail server can send it again now.':'Closed.');}}/>)}</Rows><Turns page={page} more={list.data?.more} turn={setPage} label="More incoming emails"/></Sheet>;
}
function OneHeld({h,save}:{h:Held;save:(action:'retry'|'dismissed',note:string)=>Promise<void>}){
  const [open,setOpen]=useState(false),[note,setNote]=useState(''),a=useAction(),waits=h.state==='held'||h.state==='retry';
  return <RowItem shape={<Shape noun="process"><Mail/></Shape>} title={h.reason} detail={'From '+h.source+', '+when(h.updated_at,true)} open={()=>setOpen(!open)} label={'Open the email: '+h.reason} below={open&&<div className="flex flex-col gap-3 rounded-2xl bg-shell p-4"><p className="m-0 text-sm wrap-anywhere">Number on the mail server: {h.id}. Fingerprint: {h.message_key}</p>
    {waits&&<form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();if(h.state==='held')void a.act(()=>save('retry',note));}}><label className={field+wide}>What did you find?<Input required maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>{h.state==='held'&&<Button type="submit" color="primary" disabled={a.busy||!note.trim()}>Let it come in again</Button>}
      <Button type="button" variant="outline" disabled={a.busy||!note.trim()} onClick={()=>void a.act(()=>save('dismissed',note))}>Close it</Button></form>}{a.notice}</div>}/>;
}
