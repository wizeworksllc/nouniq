import { Badge, Button, Input } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Empty,Feedback,time,useAction,useResource} from './common.tsx';

type Delivery = {
  id:string; run:string; definition:string; version:number; state:'queued'|'sending'|'retrying'|'blocked'|'confirmed';
  attempts:number; problem:string|null; receipt:string|null; changed_at:string; due_at:string;
};
const status = {queued:'Queued',sending:'Awaiting confirmation',retrying:'Retry scheduled',blocked:'Needs attention',confirmed:'Confirmed'};

function DeliveryRow({delivery:d, base, reload}:{delivery:Delivery,base:string,reload:()=>Promise<void>}) {
  const [reason,setReason]=useState('');
  const action=useAction();
  return <article className="card task"><div className="actions"><h3>{d.definition}</h3><Badge variant="soft" color={d.state==='confirmed'?'success':'warning'}>{status[d.state]}</Badge></div>
    <p>Version {d.version} · {d.attempts} {d.attempts===1?'attempt':'attempts'} · {time(d.changed_at)}</p>
    {d.state!=='confirmed' && d.problem && <p>{d.problem}</p>}
    {d.state==='retrying' && <small>Next attempt {new Date(d.due_at).toLocaleTimeString()}.</small>}
    {d.receipt && <p>Receipt <code>{d.receipt}</code></p>}
    {d.state==='blocked' && <form onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      const result=await api<{queued:boolean}>(base+'deliveries/retry',{id:d.id,attempts:d.attempts,reason});
      await reload();return result.queued?'Retry queued.':'This delivery has already changed.';
    });}}><label>Reason for retry<Input required maxLength={256} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <Button color="primary" type="submit" disabled={!reason.trim() || action.busy}>Retry delivery</Button></form>}{action.notice}</article>;
}
export function Deliveries({base}:{base:string}) {
  const {data,error,reload}=useResource<Delivery[]>(base+'deliveries',true);
  return <section><h2>Receipt deliveries</h2><Feedback error={error}/>
    {data?.length===0 && <Empty>Workflows that issue a local receipt will appear here.</Empty>}
    {data?.map(d=><DeliveryRow key={d.id} delivery={d} base={base} reload={reload}/>)}</section>;
}
