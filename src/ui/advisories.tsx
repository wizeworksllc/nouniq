import {Button,Collapse,CollapseContent,CollapseTitle,Input,NativeSelect,Textarea} from '@wizeworks/silicaui-react';
import {BookOpen,CalendarClock,TriangleAlert} from 'lucide-react';
import {useRef,useState} from 'react';
import type {AdvisoryEdit,Board,Notice} from '../advisories.ts';
import {api,Feedback,time,useAction,useResource} from './common.tsx';
import {Collection} from './collection.tsx';
import {Strip,Tag} from './parts.tsx';

const names={incident:'Incident',guide:'Guide',maintenance:'Maintenance'};
const icons={incident:TriangleAlert,guide:BookOpen,maintenance:CalendarClock};
function period(post:AdvisoryEdit){
  return post.starts_at&&post.ends_at?<p>{new Date(post.starts_at).toLocaleString()} to {new Date(post.ends_at).toLocaleString()} (your time)</p>:null;
}
function label(p:Notice|Board['rows'][number]){
  return names[p.kind]+(p.phase==='guide'?'':' / '+p.phase);
}

export function ServiceBoard({base}:{base:string}){
  const [open,setOpen]=useState(false);
  const board=useResource<Board>(open?base+'service-board':null,30000);
  const [edit,setEdit]=useState<AdvisoryEdit>(),action=useAction();
  const editor=useRef<HTMLHeadingElement>(null);
  function select(post?:AdvisoryEdit){
    setEdit(post);
    if(post)requestAnimationFrame(()=>editor.current?.focus());
  }
  return <section className="data-panel" id="service-board" tabIndex={-1}>
    <Collapse onToggle={e=>setOpen(e.currentTarget.open)}><CollapseTitle>Service updates and guides</CollapseTitle>
      <CollapseContent>{open&&<>
        <p>Share incidents, planned maintenance and guides with workspace requesters who have access to the service.</p>
        <Feedback error={board.error}/>{action.notice}
        {board.data&&<><h3 ref={editor} tabIndex={-1}>{edit?.revision?'Edit service update':'Publish a service update'}</h3>
          {edit?<NoticeEditor key={edit.id+'/'+edit.revision} post={edit} services={board.data.services} cancel={()=>select()}
            busy={action.busy} save={value=>void action.act(async()=>{
              try{await api(base+'service-board',value);}
              finally{await board.reload();}
              select();
              return value.state==='withdrawn'?'Update withdrawn.':value.state==='resolved'?'Marked resolved.':'Service update published.';
            })}/>:
            board.data.services.length?<Button color="primary" onClick={()=>select({id:crypto.randomUUID(),revision:0,
              kind:'incident',state:'published',definition:'',title:'',body:'',starts_at:null,ends_at:null})}>New service update</Button>:
            <p>Publish a service to start sharing updates.</p>}
          <Collection title="Update history" searchLabel="Search updates" label="Update" column="Reader feedback"
            empty="No updates yet." filter={{name:'Update status',all:'All updates',options:['active','scheduled','ended','guide','resolved','withdrawn']}}
            rows={board.data.rows.map(p=>({id:p.id,name:p.title,icon:icons[p.kind],terms:p.definition+' '+p.body+' '+p.kind,groups:[p.phase],
              detail:<><p>{p.definition} / {label(p)}</p>{period(p)}
                <Collapse ghost><CollapseTitle>Revision history ({p.revision})</CollapseTitle><CollapseContent>
                  {p.history.map(h=><div key={h.revision}><strong>v{h.revision} / {h.state} / {h.title}</strong>
                    <p>{h.name} / {time(h.created_at)}</p>{period(h)}<p>{h.body}</p></div>)}
                </CollapseContent></Collapse></>,
              value:<>{p.followers} following<p>v{p.revision} / {p.helpful} helpful / {p.negative} unhelpful</p></>,
              actions:p.state==='withdrawn'?'Archived':<Button variant="outline" disabled={!!edit} aria-label={'Edit '+p.title}
                onClick={()=>select(p)}>Edit</Button>
            }))}/></>}
      </>}</CollapseContent>
    </Collapse>
  </section>;
}

function NoticeEditor({post,services,save,busy,cancel}:{post:AdvisoryEdit;services:string[];save:(p:AdvisoryEdit)=>void;busy:boolean;cancel:()=>void}){
  const [value,set]=useState(post);
  const change=(patch:Partial<AdvisoryEdit>)=>set({...value,...patch});
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();save(value);}}>
    <label>Affected service<NativeSelect required value={value.definition} disabled={!!post.revision} onChange={e=>change({definition:e.target.value})}>
      <option value="">Choose a service</option>{Array.from(new Set([...services,...(post.definition?[post.definition]:[])])).map(s=><option key={s}>{s}</option>)}
    </NativeSelect></label>
    <label>Update type<NativeSelect value={value.kind} disabled={!!post.revision} onChange={e=>change({kind:e.target.value as AdvisoryEdit['kind'],starts_at:null,ends_at:null})}>
      {Object.entries(names).map(([key,name])=><option value={key} key={key}>{name}</option>)}
    </NativeSelect></label>
    <label>Update title<Input required maxLength={120} value={value.title} onChange={e=>change({title:e.target.value})}/></label>
    <label>Guidance for requesters<Textarea required maxLength={2000} value={value.body} onChange={e=>change({body:e.target.value})}/></label>
    {value.kind==='maintenance'&&<>{(['starts_at','ends_at'] as const).map(key=>
      <label key={key}>{key==='starts_at'?'Starts (UTC)':'Ends (UTC)'}<Input required type="datetime-local"
        value={value[key]?.slice(0,16)??''} onChange={e=>change({[key]:e.target.value?e.target.value+':00.000Z':null})}/></label>)}
      <p>Scheduled work appears immediately. The notice expires at the end of the window.</p></>}
    {!!post.revision&&<label>Visibility<NativeSelect value={value.state} onChange={e=>change({state:e.target.value as AdvisoryEdit['state']})}>
      <option value="published">Published</option>{value.kind!=='guide'&&<option value="resolved">Resolved for seven days</option>}
      <option value="withdrawn">Withdraw permanently</option>
    </NativeSelect></label>}
    <div className="buttons"><Button type="submit" color="primary" disabled={busy||!value.title.trim()||!value.body.trim()}>
      {value.state==='withdrawn'?'Confirm withdrawal':value.state==='resolved'?'Publish resolution':'Publish update'}</Button>
      <Button type="button" variant="outline" disabled={busy} onClick={cancel}>Cancel edit</Button></div>
  </form>;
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
