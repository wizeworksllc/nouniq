import { Badge, Button, ChatBubble, ChatComposer, Textarea } from '@wizeworks/silicaui-react';
import {Paperclip} from 'lucide-react';
import {useRef,useState} from 'react';
import {api,Feedback,time,useAction,useResource} from './common.tsx';
import {exact,Face} from './parts.tsx';

type Target={node:string;revision:number};
type Update={id:string;role:string;sent_at:string;body:string;name:string|null;mine:boolean};
type Messages={target:Target|null;rows:Update[];more:boolean};

function useMessages(base:string,run:string,role:'provider'|'initiator'){
  const [page,setPage]=useState(0),path=base+'updates/'+role+'/'+run;
  const list=useResource<Messages>(path+'?page='+page,true,path),{data}=list;
  const [draft,setDraft]=useState<{target:Target;id:string;body:string}>(),action=useAction(),target=data?.target;
  const changed=!!draft&&(target?.node!==draft.target.node||target.revision!==draft.target.revision);
  const write=(body:string)=>{const previous=draft?.target??target;if(previous)setDraft(body?{body,target:previous,id:crypto.randomUUID()}:undefined);};
  const send=()=>{if(!draft||changed||!target)return;
    void action.act(async()=>{
      try{await api(path,{...draft.target,id:draft.id,body:draft.body});setDraft(undefined);setPage(0);return 'Sent.';}
      finally{await list.reload();}
    });};
  const retarget=()=>{if(draft&&target)setDraft({...draft,target,id:crypto.randomUUID()});};
  return {page,setPage,list,data,draft,target,changed,action,write,send,retarget,ready:!action.busy&&!!draft?.body.trim()&&!changed&&!!target};
}
type Mail=ReturnType<typeof useMessages>;
function Pages({m:{page,setPage,data,list}}:{m:Mail}){
  return data&&(page>0||data.more)?<nav className="buttons" aria-label="Message pages">
    <Button variant="link" disabled={!data.more||list.updating} onClick={()=>setPage(page+1)}>Older messages</Button>
    <Button variant="link" disabled={!page||list.updating} onClick={()=>setPage(page-1)}>Newer messages</Button></nav>:null;
}
function Moved({m}:{m:Mail}){
  return m.changed?<><p role="status">Somebody else has this now. Check before you send.</p>{m.target&&<Button variant="outline" onClick={m.retarget}>Send it to them</Button>}</>:null;
}

export type Moment={id:string;at:string;name:string;face?:string|null;text:string;body?:string|null};
export function RequestStory({base,run,moments,to,me,files,filesOpen}:{base:string;run:string;moments:Moment[];to?:string;me?:string|null;files:()=>void;filesOpen:boolean}){
  const m=useMessages(base,run,'initiator'),sent=useRef(false);
  const rows=[...moments,...(m.data?.rows??[]).map(x=>({id:x.id,at:x.sent_at,name:x.mine?'You':x.name||'The team',face:x.mine?me:x.name,text:'wrote',body:x.body}))].sort((a,b)=>b.at.localeCompare(a.at));
  return <><Feedback error={m.list.error}/><ol className="m-0 flex list-none flex-col gap-6 p-0" aria-label="What happened">{rows.map(x=><li key={x.id} className="flex gap-4"><Face name={x.face??x.name}/>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5 pt-0.5"><span><strong className="font-semibold">{x.name}</strong> <span className="text-muted">{x.text}, <time dateTime={x.at} title={new Date(x.at).toLocaleString()}>{exact(x.at)}</time></span></span>
        {x.body&&<ChatBubble color="shell" className="whitespace-pre-wrap wrap-anywhere">{x.body}</ChatBubble>}</div></li>)}</ol>
    <Pages m={m}/><Moved m={m}/>
    {/* ChatComposer clears its text when it sends. We keep the text until the server has it. */}
    {(m.target||m.draft)&&<ChatComposer className="items-center border-t-0 px-0 [&_textarea]:min-h-0 [&>button]:shrink-0" aria-label={'Write to '+(to??'the person who has it')} placeholder={'Write to '+(to??'the person who has it')}
      value={m.draft?.body??''} disabled={m.action.busy||m.changed} onSend={()=>{sent.current=true;m.send();}} onValueChange={v=>{if(sent.current)sent.current=false;else m.write(v.slice(0,1000));}}
      actions={<Button variant="ghost" className="btn-square" aria-label="Files" aria-expanded={filesOpen} onClick={files}><Paperclip size={20}/></Button>}/>}
    <span role="status" className="sr-only">{m.action.message&&!m.draft?m.action.message:''}</span><Feedback error={m.action.error}/></>;
}

export function RequestUpdates({base,run}:{base:string;run:string}){
  const m=useMessages(base,run,'provider'),{data,target,draft,action}=m,error=m.list.error;
  if(!error&&!target&&!data?.rows.length&&!draft&&!m.page)return null;
  return <section className="request-updates" aria-label="Messages">
    {!target&&<p>You cannot write here now.</p>}
    <Feedback error={error}/><Pages m={m}/>
    {data&&data.rows.length>0&&<ol>{data.rows.map(x=><li key={x.id}>
      <strong>{x.mine?'You':x.name||(x.role==='initiator'?'Requester':'Team member')}</strong> · {x.role==='provider'?'does the work':'asked for this'}
      <small>{time(x.sent_at)}</small><p>{x.body}</p>
    </li>)}</ol>}
    <Moved m={m}/>
    {(target||draft)&&<form onSubmit={e=>{e.preventDefault();m.send();}}>
      <label>Write to the person who asked<Textarea rows={2} maxLength={1000} required disabled={action.busy} value={draft?.body??''} onChange={e=>m.write(e.target.value)}/></label>
      <div className="buttons"><Button type="submit" disabled={!m.ready}>Send</Button>
        <span role="status">{action.message&&!draft&&<Badge variant="soft" color="success">{action.message}</Badge>}</span></div>
    </form>}
    <Feedback error={action.error}/>
  </section>;
}
