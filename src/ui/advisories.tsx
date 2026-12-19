import {Button,Collapse,CollapseContent,CollapseTitle} from '@wizeworks/silicaui-react';
import {CalendarClock,TriangleAlert} from 'lucide-react';
import type {AdvisoryEdit,Notice} from '../advisories.ts';
import {api,time,useAction} from './common.tsx';
import {Strip,Tag} from './parts.tsx';

function period(post:AdvisoryEdit){
  return post.starts_at&&post.ends_at?<p>{new Date(post.starts_at).toLocaleString()} to {new Date(post.ends_at).toLocaleString()} (your time)</p>:null;
}
export type Feed={base:string;rows:Notice[];reload:()=>Promise<void>};
export function Guidance({feed,definition}:{feed:Feed;definition:string}){
  return <>{feed.rows.filter(p=>p.definition===definition).map(p=><Reader key={p.id} post={p} feed={feed}/>)}</>;
}
// Say the news in one strip. The person can read it without a click.
export function NewsStrip({post:p,feed}:{post:Notice;feed:Feed}){
  const a=useAction();
  return <Strip icon={p.kind==='maintenance'?CalendarClock:TriangleAlert} actions={<Button variant="outline" disabled={a.busy} onClick={()=>void a.act(async()=>{
      try{await api(feed.base+'service-updates',{id:p.id,revision:p.revision,sequence:p.sequence,following:!p.following,helpful:p.helpful});}
      finally{await feed.reload();}
    })}>{p.following?'Stop telling me':p.phase==='active'&&p.kind==='incident'?'Tell me when it is fixed':'Tell me when it changes'}</Button>}>
    <p className="m-0 wrap-anywhere whitespace-pre-wrap"><strong>{p.title.replace(/\.$/,'')}.</strong> {p.phase==='resolved'&&'It is fixed. '}{p.body}</p>{period(p)}{a.notice}</Strip>;
}
// People read about 200 words in a minute.
const reading=(body:string)=>{const n=Math.max(1,Math.round(body.trim().split(/\s+/).length/200));return 'About '+n+(n===1?' minute':' minutes')+' to read';};
function Reader({post:p,feed}:{post:Notice;feed:Feed}){
  const a=useAction();
  function respond(following:boolean,helpful:boolean|null){
    void a.act(async()=>{
      try{await api(feed.base+'service-updates',{id:p.id,revision:p.revision,sequence:p.sequence,following,helpful});}
      finally{await feed.reload();}
      return 'Saved.';
    });
  }
  return <Collapse ghost><CollapseTitle><span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-snug">{p.title}{p.kind!=='guide'&&<Tag tone={p.phase==='resolved'?'primary':'warning'}>{({active:'Now',scheduled:'Planned',resolved:'Fixed',ended:'Over'} as Record<string,string>)[p.phase]??p.phase}</Tag>}{p.unread&&<Tag tone="primary">New</Tag>}{p.kind==='guide'&&<small className="block w-full font-normal text-muted">{reading(p.body)}</small>}</span></CollapseTitle>
    <CollapseContent>{period(p)}<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{p.body}</p><small>Updated {time(p.created_at)}</small>
      <div className="buttons">
        <Button type="button" variant="outline" disabled={a.busy} onClick={()=>respond(!p.following,p.helpful)}>{p.following?'Stop telling me':'Tell me when it changes'}</Button>
        {p.unread&&<Button type="button" variant="outline" disabled={a.busy} onClick={()=>respond(true,p.helpful)}>I have seen this</Button>}
        {[true,false].map(v=><Button key={String(v)} type="button" color="primary" variant={p.helpful===v?'solid':'outline'}
          aria-pressed={p.helpful===v} disabled={a.busy} onClick={()=>respond(p.following,p.helpful===v?null:v)}>{v?'This helped':'This did not help'}</Button>)}
      </div>{a.notice}
    </CollapseContent></Collapse>;
}
export function Following({feed}:{feed:Feed}){
  const rows=feed.rows.filter(p=>p.following||p.kind!=='guide');
  if(!rows.length)return null;
  return <section className="data-panel" aria-label="Service alerts"><h2>Service alerts</h2>
    {rows.map(p=><div key={p.id}><strong>{p.definition}{p.following?' / Following':''}</strong><Reader post={p} feed={feed}/></div>)}</section>;
}
