import { Button, Input, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,time,useAction,useResource} from './common.tsx';

type Period={id:string;name:string;active:boolean;outgoing:boolean;starts_at:string;ends_at:string;pending:number;reason:string|null};
type Coverage={managers:{actor:string;name:string}[];periods:Period[]};

export function ApprovalCoverage({base,reload}:{base:string;reload:()=>Promise<void>}){
  const [open,setOpen]=useState(false);
  const list=useResource<Coverage>(open?base+'approvals/coverage':null,10000);
  const [delegate,setDelegate]=useState(''),[start,setStart]=useState(''),[end,setEnd]=useState(''),[reason,setReason]=useState('');
  const [key,setKey]=useState(()=>crypto.randomUUID());
  const action=useAction();
  const refresh=async()=>{await Promise.all([list.reload(),reload()]);};
  return <section className="data-panel" aria-label="Approval coverage">
    <Button variant="outline" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Close approval coverage':'Manage approval coverage'}</Button>
    {open&&<>
      <h3>Approval coverage</h3>
      <p>Another manager can handle your pending and new approvals while you’re away. Unfinished decisions come back to you when coverage ends. Requests submitted by the covering manager stay with you.</p>
      <Feedback error={list.error}/>
      {list.data?.periods.map(p=><article className="row" key={p.id}>
        <div><h4>{p.outgoing?p.name+' covers you':'You cover '+p.name}</h4>
          <p>{p.active?'Active':'Scheduled'} · {time(p.starts_at)} – {time(p.ends_at)} · {p.pending} pending</p>
          {p.reason&&<small>{p.reason}</small>}
        </div>
        <Button variant="outline" disabled={action.busy} onClick={()=>void action.act(async()=>{
          await api(base+'approvals/end-coverage',{id:p.id});await refresh();return 'Approval coverage ended.';
        })}>{p.active?'End coverage':'Cancel coverage'}</Button>
      </article>)}
      {list.data&&(!list.data.managers.length?<p>Another workspace manager is needed to arrange coverage.</p>:
        <form className="intake-form" onChange={()=>setKey(crypto.randomUUID())} onSubmit={event=>{
          event.preventDefault();void action.act(async()=>{
            await api(base+'approvals/coverage',{id:key,delegate,startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString(),reason});
            setDelegate('');setStart('');setEnd('');setReason('');setKey(crypto.randomUUID());
            await refresh();return 'Approval coverage saved.';
          });
        }}>
          <label>Covering manager<NativeSelect aria-label="Covering manager" required value={delegate} onChange={e=>setDelegate(e.target.value)}>
            <option value="">Choose a manager</option>{list.data.managers.map(m=><option key={m.actor} value={m.actor}>{m.name}</option>)}
          </NativeSelect></label>
          <label>Coverage starts<Input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label>
          <label>Coverage ends<Input type="datetime-local" required value={end} onChange={e=>setEnd(e.target.value)}/></label>
          <small>Times use {Intl.DateTimeFormat().resolvedOptions().timeZone}.</small>
          <label>Reason for coverage<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
          <Button type="submit" disabled={action.busy||!reason.trim()||!delegate||!start||!end}>Save approval coverage</Button>
        </form>)}
      {action.notice}
    </>}
  </section>;
}
