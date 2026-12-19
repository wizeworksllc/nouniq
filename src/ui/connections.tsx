import {Button,Card,CardBody,Checkbox,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {KeyRound,Mail,Plug,Plus,ReceiptText} from 'lucide-react';
import {useState} from 'react';
import type {Names,Settings} from '../admin-page.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {field,numberWords,RowItem,Rows,Shape,Sheet,Tag,tick,when} from './parts.tsx';
import {row,SettingPage,wide} from './setting-page.tsx';

const events:Record<string,string>={'run.started':'Somebody asks for it','approval.approved':'A manager says yes','approval.rejected':'A manager says no','approval.timed_out':'Nobody decides in time','task.escalated':'A job is late','provisioning.unavailable':'The access did not work','children.declined':'A workflow behind it stops','run.completed':'It is done','run.cancelled':'It is stopped'};
type Sub={id:string;connection:string;definition:string;events:string[];enabled:boolean;revision:number};
type Message={id:string;connection:string;definition:string;event:string;state:string;attempts:number;problem:string|null};
type Receipt={id:string;run:string;definition:string;version:number;state:'queued'|'sending'|'retrying'|'blocked'|'confirmed';attempts:number;problem:string|null;receipt:string|null;changed_at:string;due_at:string};
const receiptWords={queued:'Waits',sending:'Waits for an answer',retrying:'Tries again',blocked:'Did not come',confirmed:'Came'},messageWords:Record<string,string>={queued:'Waits',sending:'On its way',blocked:'Did not arrive',sent:'Arrived',confirmed:'Arrived'};
const tries=(n:number)=>n+(n===1?' try':' tries');

export function Connections({base,go}:{base:string;go:Go}){
  const hooks=useResource<{subscriptions:Sub[];deliveries:Message[]}>(base+'webhooks',10000),receipts=useResource<Receipt[]>(base+'deliveries',10000),facts=useResource<Settings>(base+'settings',30000),[adding,setAdding]=useState(false),[all,setAll]=useState(false),a=useAction();
  const lost=hooks.data?.deliveries.filter(d=>d.state==='blocked')??[],missing=receipts.data?.filter(r=>r.state==='blocked')??[],bad=lost.length+missing.length,subs=hooks.data?.subscriptions??[],f=facts.data?.facts;
  const groups=[...new Map(lost.map(m=>[m.connection+'\0'+m.definition,m])).values()].map(m=>({m,list:lost.filter(x=>x.connection===m.connection&&x.definition===m.definition)}));
  const again=(list:Message[])=>void a.act(async()=>{for(const m of list)await api(base+'webhooks/retry',{id:m.id,attempts:m.attempts});await hooks.reload();changed();return 'We send '+(list.length===1?'it':'them')+' again.';});
  const ready=hooks.data&&receipts.data,recent=hooks.data?.deliveries.filter(d=>d.state!=='blocked')??[];
  return <SettingPage go={go} title={!ready?'Connected systems':bad?numberWords(bad)+(bad===1?' thing does not arrive.':' things do not arrive.'):'Everything arrives.'} lead={bad?'Everything else works.':'NounIQ tells other systems when something happens.'} actions={!adding&&<Button color="primary" onClick={()=>setAdding(true)}><Plus size={18}/>Connect something</Button>}>
    <Feedback error={hooks.error||receipts.error}/>{a.notice}
    {groups.map(({m,list})=><Card key={m.id} className="border-0 bg-alarm"><CardBody className="flex-row flex-wrap items-center gap-x-5 gap-y-3 p-panel"><Shape noun="process"><Plug/></Shape><div className="min-w-0 flex-[1_1_14rem] wrap-anywhere"><h2 className="m-0 text-section font-semibold">{m.connection} gets no messages about “{m.definition}”</h2>
      <p className="m-0">{list.length===1?'One message did':list.length+' messages did'} not arrive after {tries(m.attempts)}. {m.problem}</p><p className="m-0 text-sm">Is the address wrong? A person who runs the NounIQ worker can change it there.</p></div><Button color="primary" disabled={a.busy} onClick={()=>again(list)}>Try again</Button></CardBody></Card>)}
    {missing.map(r=><MissingReceipt key={r.id+r.attempts} base={base} r={r} reload={receipts.reload}/>)}
    {adding&&<Connect base={base} close={()=>setAdding(false)} reload={hooks.reload}/>}
    <Sheet title="Connected" id="connected"><Rows>
      {subs.map(s=>{const broken=lost.some(m=>m.connection===s.connection&&m.definition===s.definition);return <RowItem key={s.id} shape={<Shape noun="process"><Plug/></Shape>} title={s.connection} detail={'“'+s.definition+'”: '+s.events.map(e=>(events[e]??e).toLowerCase()).join(', ')+'.'}><Tag tone={!s.enabled?'neutral':broken?'error':'primary'}>{!s.enabled?'Off':broken?'Does not arrive':'Works'}</Tag>
        <Button variant="outline" size="sm" disabled={a.busy} aria-label={'Turn '+s.connection+' for '+s.definition+(s.enabled?' off':' on')} onClick={()=>void a.act(async()=>{await api(base+'webhooks/change',{id:s.id,revision:s.revision,enabled:!s.enabled});await hooks.reload();})}>{s.enabled?'Turn it off':'Turn it on'}</Button></RowItem>;})}
      <RowItem shape={<Shape noun="process"><Mail/></Shape>} title="Email" detail={f?.mail?f.mail+(f.mail===1?' email':' emails')+' sent this week.':'Nothing sent this week.'} open={()=>go({role:'designer',view:'Email'})}><Tag tone={facts.data?.asks.mail?'error':'primary'}>{facts.data?.asks.mail?facts.data.asks.mail+' did not go out':'Works'}</Tag></RowItem>
      <RowItem shape={<Shape noun="person"><KeyRound/></Shape>} title="Microsoft accounts" detail={f?.mapped?f.mapped+(f.mapped===1?' person':' people')+' connected.':'Nobody is connected yet.'} open={()=>go({role:'designer',view:'Administration',query:'Identities'})}><Tag tone={facts.data?.asks.paused?'warning':f?.mapped?'primary':'neutral'}>{facts.data?.asks.paused?'Off':f?.mapped?'On':'Not used'}</Tag></RowItem></Rows></Sheet>
    {recent.length>0&&<Sheet title="Sent messages" id="sent-messages"><Rows>{(all?recent:recent.slice(0,5)).map(m=><RowItem key={m.id} title={events[m.event]??m.event} detail={'“'+m.definition+'”, to '+m.connection+'. '+tries(m.attempts)+'.'}><Tag tone={['sent','confirmed'].includes(m.state)?'primary':'neutral'}>{messageWords[m.state]??m.state}</Tag></RowItem>)}</Rows>{recent.length>5&&!all&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>setAll(true)}>Show {recent.length-5} more</Button>}</Sheet>}
    {receipts.data&&receipts.data.length>missing.length&&<Sheet title="Receipts" id="receipts"><Rows>{receipts.data.filter(r=>r.state!=='blocked').map(r=><RowItem key={r.id} title={r.definition} detail={(r.receipt?'Number '+r.receipt+'. ':r.problem?r.problem+' ':'')+tries(r.attempts)+', '+when(r.changed_at,true)+'.'+(r.state==='retrying'?' The next try is at '+when(r.due_at)+'.':'')} open={()=>go({role:'designer',view:'Requests',query:r.run})}><Tag tone={r.state==='confirmed'?'primary':'neutral'}>{receiptWords[r.state]}</Tag></RowItem>)}</Rows></Sheet>}</SettingPage>;
}
function MissingReceipt({base,r,reload}:{base:string;r:Receipt;reload:()=>Promise<void>}){
  const [why,setWhy]=useState(''),a=useAction();
  return <Card className="border-0 bg-alarm"><CardBody className="flex-row flex-wrap items-center gap-x-5 gap-y-3 p-panel"><Shape noun="process"><ReceiptText/></Shape><div className="min-w-0 flex-[1_1_14rem] wrap-anywhere"><h2 className="m-0 text-section font-semibold">No receipt for “{r.definition}”</h2><p className="m-0">We tried {r.attempts} times. {r.problem}</p></div>
    <form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();void a.act(async()=>{const x=await api<{queued:boolean}>(base+'deliveries/retry',{id:r.id,attempts:r.attempts,reason:why});await reload();changed();return x.queued?'We try again.':'Somebody did this already.';});}}><label className={field}>What did you repair?<Input required maxLength={256} value={why} onChange={e=>setWhy(e.target.value)}/></label><Button type="submit" color="primary" disabled={!why.trim()||a.busy}>Save and try again</Button></form>{a.notice}</CardBody></Card>;
}
function Connect({base,close,reload}:{base:string;close:()=>void;reload:()=>Promise<void>}){
  const names=useResource<Names>(base+'admin-names'),[connection,setConnection]=useState(''),[service,setService]=useState(''),[picked,setPicked]=useState(['run.completed']),a=useAction();
  return <Sheet title="Connect something" id="connect-something" lead="We send a small message to the other system each time. It has no private answers in it."><form className="m-0 flex flex-col gap-5" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'webhooks/subscribe',{connection:connection.trim(),definition:service,events:picked});await reload();changed();close();});}}>
    <div className={row}><label className={field+wide}>Name of the connection<Input autoFocus required maxLength={48} placeholder="chat" value={connection} onChange={e=>setConnection(e.target.value)}/></label><label className={field+wide}>Workflow<NativeSelect required value={service} onChange={e=>setService(e.target.value)}><option value="">Pick one</option>{names.data?.services.map(s=><option key={s}>{s}</option>)}</NativeSelect></label></div>
    <p className="m-0 text-sm text-muted">The address and the key of the other system are on the NounIQ worker, not here. Use the same name as there.</p>
    <Fieldset className="m-0 grid gap-2.5 sm:grid-cols-2"><FieldsetLegend>Tell it when</FieldsetLegend>{Object.entries(events).map(([id,label])=><label key={id} className={tick}><Checkbox color="primary" checked={picked.includes(id)} onChange={e=>setPicked(e.target.checked?[...picked,id]:picked.filter(v=>v!==id))}/>{label}</label>)}</Fieldset>
    <div className="flex flex-wrap gap-2"><Button type="submit" color="primary" disabled={!connection.trim()||!service||!picked.length||a.busy}>Connect it</Button><Button variant="ghost" onClick={close}>Cancel</Button></div><Feedback error={names.error}/>{a.notice}</form></Sheet>;
}
