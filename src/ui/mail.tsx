import { Button, Collapse, CollapseContent, CollapseTitle, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import { mailSubjects } from '../mail-events.ts';
import { api, Empty, Feedback, time, useAction, useResource } from './common.tsx';
type Notice={reports:{source:string;status:string;code:string;received_at:string}[];gateway:null|string;id:string;event:string;definition:string;recipient:string|null;state:string;attempts:number;problem:string|null;created_at:string};
export function MailPreference({base,role}:{base:string;role:string}) {
  const path=base+'mail-preference/'+role;
  const {data,error,reload}=useResource<{enabled:boolean}>(path);
  const action=useAction();
  return <Collapse ghost className="mail-preference"><CollapseTitle>Email preferences</CollapseTitle><CollapseContent><Feedback error={error}/>
    {data && <><p>Workspace email is {data.enabled?'on':'off'}.</p>
      <Button size="sm" variant="outline" color="primary" disabled={action.busy} onClick={()=>void action.act(async()=>{
        await api(path,{enabled:!data.enabled});await reload();
      })}>{data.enabled?'Turn email off':'Turn email on'}</Button></>}{action.notice}</CollapseContent></Collapse>;
}
export function MailHistory({base}:{base:string}) {
  const [filter,setFilter]=useState('all'),[page,setPage]=useState(0);
  const {data,error,reload}=useResource<Notice[]>(base+'mail?'+new URLSearchParams({filter,page:String(page)}),true);
  const action=useAction();
  return <><MailReviews base={base}/><section><h2>Email delivery</h2><Feedback error={error}/>{action.notice}
    <label>Notification delivery outcome<NativeSelect value={filter} onChange={e=>{setFilter(e.target.value);setPage(0);}}>
      {Object.entries({all:'All notifications',blocked:'SMTP blocked',suppressed:'Suppressed',delivered:'Delivered',bounced:'Bounced',delayed:'Delayed',conflicting:'Conflicting reports'}).map(([value,label])=><option value={value} key={value}>{label}</option>)}</NativeSelect></label>
    {data?.length===0 && <Empty>No notifications match this page.</Empty>}
    {data?.map(m=><article className="row" key={m.id}><div><h3>{mailSubjects[m.event]}</h3>
      <p>{m.definition} · {m.recipient ?? 'Workspace member'}</p>
      <small>{time(m.created_at)} · {m.state==='sent'?'Accepted by SMTP':m.state} · {m.attempts} attempts</small>{m.gateway&&<p>{({bounced:'Gateway reported a bounce',delayed:'Gateway reported a delay',delivered:'Gateway confirmed delivery',conflicting:'Gateway reports disagree. Check the delivery history.'} as Record<string,string>)[m.gateway]}</p>}{m.reports?.length>0&&<Collapse ghost><CollapseTitle>Recent gateway reports</CollapseTitle><CollapseContent><ul>{m.reports.map((r,i)=><li key={i}>{time(r.received_at)} · {r.source} · {r.status} · {r.code}</li>)}</ul></CollapseContent></Collapse>}{m.problem && <p>{m.problem}</p>}</div>
      {m.state==='blocked' && <Button color="primary" disabled={action.busy} onClick={()=>void action.act(async()=>{
        const r=await api<{queued:boolean}>(base+'mail/retry',{id:m.id,attempts:m.attempts});await reload();
        return r.queued?'Email queued for retry.':'Delivery already changed.';
      })}>Retry email</Button>}</article>)}
    {(page>0||data?.length===100)&&<nav aria-label="Notification delivery pages"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
      <Button disabled={data?.length!==100} onClick={()=>setPage(page+1)}>Next</Button></nav>}
  </section></>;
}

type MailReview={id:string;source:string;message_key:string;reason:string;state:string;revision:number;updated_at:string};
function MailReviews({base}:{base:string}){
  const [state,setState]=useState('held'),[page,setPage]=useState(0),[notice,setNotice]=useState('');
  const list=useResource<{rows:MailReview[];more:boolean}>(base+'mail/reviews?'+new URLSearchParams({state,page:String(page)}),10000);
  return <section className="data-panel"><h2>Inbound email review</h2>
    <label>Delivery state<NativeSelect aria-label="Delivery state" value={state} onChange={e=>{setState(e.target.value);setPage(0);}}>
      <option value="held">Needs review</option><option value="retry">Retry requested</option>
      <option value="received">Received after review</option><option value="dismissed">Dismissed</option>
    </NativeSelect></label><Feedback error={list.error}/>{notice && <p role="status">{notice}</p>}
    {list.data?.rows.length===0 && <Empty>No messages in this view.</Empty>}
    {list.data?.rows.map(item=><MailReviewItem key={item.id+'/'+item.revision} item={item} save={async(action,note)=>{
      await api(base+'mail/reviews',{id:item.id,revision:item.revision,action,note});
      setNotice(action==='retry'?'Retry requested. The gateway can redeliver the corrected message.':'Message dismissed.');await list.reload();
    }}/>)}
    {(page>0||list.data?.more)&&<div className="buttons"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous messages</Button>
      <Button disabled={!list.data?.more} onClick={()=>setPage(page+1)}>Next messages</Button></div>}
  </section>;
}
function MailReviewItem({item,save}:{item:MailReview;save:(action:'retry'|'dismissed',note:string)=>Promise<void>}){
  const [note,setNote]=useState('');const action=useAction();
  return <Collapse ghost><CollapseTitle>{item.reason} · {item.source} · {time(item.updated_at)}</CollapseTitle><CollapseContent>
    <p>Gateway review ID <code>{item.id}</code></p><p>Message ID SHA-256 <code>{item.message_key}</code></p>
    {(item.state==='held'||item.state==='retry')&& <div className="intake-form">
      <label>Review reason<Textarea required value={note} maxLength={500} onChange={e=>setNote(e.target.value)}/></label>
      <div className="buttons">{item.state==='held'&& <Button disabled={action.busy||!note.trim()} onClick={()=>void action.act(()=>save('retry',note))}>Request gateway retry</Button>}
      <Button variant="outline" disabled={action.busy||!note.trim()} onClick={()=>void action.act(()=>save('dismissed',note))}>Dismiss message</Button></div>{action.notice}
    </div>}</CollapseContent></Collapse>;
}
