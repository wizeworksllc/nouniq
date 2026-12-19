import { Fieldset, FieldsetLegend, Button, Checkbox, Collapse, CollapseContent, CollapseTitle, Input, NativeSelect } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,useAction,useResource} from './common.tsx';
const events={'run.cancelled':'Request closed after review','run.started':'Request submitted','run.completed':'Request completed','approval.approved':'Approved','approval.rejected':'Declined','approval.timed_out':'Approval deadline passed',
  'provisioning.unavailable':'Access unavailable','task.escalated':'Task overdue','children.declined':'Related work declined'};
type Sub={id:string;connection:string;definition:string;events:string[];enabled:boolean;revision:number};
type Delivery={id:string;connection:string;definition:string;event:string;state:string;attempts:number;problem:string|null};
export function Webhooks({base,workflows}:{base:string;workflows:{definition:string;published:number|null}[]}){
  const {data,error,reload}=useResource<{subscriptions:Sub[];deliveries:Delivery[]}>(base+'webhooks',true),action=useAction();
  const [connection,setConnection]=useState(''),[service,setService]=useState(''),[selected,setSelected]=useState(['run.completed']);
  return <Collapse><CollapseTitle>Outbound webhooks</CollapseTitle><CollapseContent><Feedback error={error}/>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      await api(base+'webhooks/subscribe',{connection,definition:service,events:selected});await reload();return 'Subscription created.';
    });}}><label>Webhook connection<Input aria-label="Webhook connection" required maxLength={48} value={connection} onChange={e=>setConnection(e.target.value)}/></label>
    <small>Use the connection name configured on the worker for this workspace.</small>
    <label>Workflow to monitor<NativeSelect aria-label="Workflow to monitor" value={service} onChange={e=>setService(e.target.value)}>
      <option value="">Choose a published workflow</option>{workflows.filter(w=>w.published).map(w=><option key={w.definition}>{w.definition}</option>)}</NativeSelect></label>
    <Fieldset><FieldsetLegend>Events to send</FieldsetLegend>{Object.entries(events).map(([id,label])=><label key={id}><Checkbox color="primary" checked={selected.includes(id)}
      onChange={e=>setSelected(e.target.checked?[...selected,id]:selected.filter(v=>v!==id))}/>{label}</label>)}</Fieldset>
    <Button type="submit" disabled={!connection||!service||!selected.length||action.busy}>Subscribe to events</Button></form>{action.notice}
    {data?.subscriptions.map(s=><article className="row" key={s.id}><div><h3>{s.connection}</h3><p>{s.definition} · {s.enabled?'Enabled':'Paused'}</p></div>
      <Button disabled={action.busy} onClick={()=>void action.act(async()=>{await api(base+'webhooks/change',{id:s.id,revision:s.revision,enabled:!s.enabled});await reload();})}>
      {s.enabled?'Pause webhook':'Enable webhook'}</Button></article>)}
    {!!data?.deliveries.length && <h3>Recent webhook deliveries</h3>}
    {data?.deliveries.map(d=><article className="row" key={d.id}><div>{d.definition} · {d.event}<p>{d.connection} · {d.state} · {d.attempts} attempts</p>
      {d.problem && <small>{d.problem}</small>}</div>{d.state==='blocked' && <Button disabled={action.busy} onClick={()=>void action.act(async()=>{
        await api(base+'webhooks/retry',{id:d.id,attempts:d.attempts});await reload();return 'Delivery queued.';
      })}>Retry webhook</Button>}</article>)}</CollapseContent></Collapse>;
}
