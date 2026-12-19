import { Badge, Button, Textarea } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,time,useAction,useResource} from './common.tsx';

type Target={node:string;revision:number};
type Update={id:string;role:string;sent_at:string;body:string;name:string|null;mine:boolean};
type Messages={target:Target|null;rows:Update[];more:boolean};

export function RequestUpdates({base,run,provider=false}:{base:string;run:string;provider?:boolean}){
  const [page,setPage]=useState(0);
  const path=base+'updates/'+(provider?'provider':'initiator')+'/'+run;
  const list=useResource<Messages>(path+'?page='+page,true,path);
  const {data,error}=list;
  const [draft,setDraft]=useState<{target:Target;id:string;body:string}>();
  const action=useAction();
  if(!error&&!data?.target&&!data?.rows.length&&!draft&&!page)return null;
  const target=data?.target;
  const changed=draft&&(target?.node!==draft.target.node||target.revision!==draft.target.revision);
  return <section className="request-updates" aria-label="Shared messages">
    <h4>Shared messages</h4>
    <p>Visible to the requester and assigned providers. {target?'Use the follow-up form for required replies.':'This conversation is read-only.'}</p>
    <Feedback error={error}/>
    {data&&(page>0||data.more)&&<nav className="buttons" aria-label="Message pages">
      <Button variant="link" disabled={!data.more||list.updating} onClick={()=>setPage(page+1)}>Older messages</Button>
      <Button variant="link" disabled={!page||list.updating} onClick={()=>setPage(page-1)}>Newer messages</Button>
    </nav>}
    {data&&data.rows.length>0&&<ol>{data.rows.map(m=><li key={m.id}>
      <strong>{m.mine?'You':m.name||(m.role==='initiator'?'Requester':'Team member')}</strong> · {m.role==='provider'?'Provider':'Requester'}
      <small>{time(m.sent_at)}</small><p>{m.body}</p>
    </li>)}</ol>}
    {changed&&<p role="status">The assignment changed. Check the current step before sending.</p>}
    {target&&changed&&<Button variant="outline" onClick={()=>setDraft({...draft,target,id:crypto.randomUUID()})}>Use current assignment</Button>}
    {(target||draft)&&<form onSubmit={e=>{e.preventDefault();if(!draft||changed||!target)return;
      void action.act(async()=>{
        try{await api(path,{...draft.target,id:draft.id,body:draft.body});setDraft(undefined);setPage(0);return 'Message sent.';}
        finally{await list.reload();}
      });
    }}>
      <label>{provider?'Message to requester':'Message to provider'}<Textarea rows={2} maxLength={1000} required disabled={action.busy}
        value={draft?.body??''} onChange={e=>{const previous=draft?.target??target;if(previous)setDraft(e.target.value?{body:e.target.value,target:previous,id:crypto.randomUUID()}:undefined);}}/></label>
      <div className="buttons">
        <Button type="submit" disabled={action.busy||!draft?.body.trim()||!!changed||!target}>Send message</Button>
        <span role="status">{action.message&&!draft&&<Badge variant="soft" color="success">{action.message}</Badge>}</span>
      </div>
    </form>}
    <Feedback error={action.error}/>
  </section>;
}
