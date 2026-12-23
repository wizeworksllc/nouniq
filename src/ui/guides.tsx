import {Button,Collapse,CollapseContent,CollapseTitle,Input,NativeSelect,Textarea,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {ArrowLeft,BookOpen,CalendarClock,ChevronRight,Megaphone,Plus} from 'lucide-react';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {AdvisoryEdit,Board,Guide} from '../advisories.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {Face,Heading,Pic,RowItem,Rows,Sheet,Strip,Tag,when} from './parts.tsx';
import {cut,Filter,TableBox,useAddress} from './table.tsx';
import {To} from './task-sheet.tsx';
import {writeRoute} from './workspace-route.ts';

type Post=Guide & {history?:Board['rows'][number]['history']};
type Kind=AdvisoryEdit['kind'];
const kinds:Record<Kind,{name:string;title:string;body:string}>={
  incident:{name:'Something is broken',title:'What happens?',body:'What must people do?'},
  maintenance:{name:'We plan work',title:'What do you plan?',body:'What must people know?'},
  guide:{name:'How to do it',title:'What does it explain?',body:'Write the steps'},
};
const phases:Record<string,string>={active:'Now',scheduled:'Planned',resolved:'Fixed',ended:'Over',withdrawn:'Taken away',guide:'Guide'};
const blank=(kind:Kind):AdvisoryEdit=>({id:crypto.randomUUID(),revision:0,kind,state:'published',definition:'',title:'',body:'',starts_at:null,ends_at:null});
const period=(p:{starts_at:string|null;ends_at:string|null})=>p.starts_at&&p.ends_at?'From '+when(p.starts_at,true)+' to '+when(p.ends_at,true):'';
function Helped({p,fix}:{p:Post;fix?:boolean}){
  if(!p.helpful&&!p.negative)return <span className="text-muted">No answers yet</span>;
  return <span className="inline-flex flex-wrap items-center gap-2"><Tag tone={p.helpful>p.negative?'primary':'warning'}>{p.helpful>p.negative?'Yes, for most':'Often not'+(fix?'. Fix it':'')}</Tag><span className="text-sm text-muted">{p.helpful} of {p.helpful+p.negative}</span></span>;
}
function News({p}:{p:Pick<AdvisoryEdit,'kind'|'title'|'body'|'starts_at'|'ends_at'>}){
  return <Strip icon={p.kind==='guide'?BookOpen:p.kind==='maintenance'?CalendarClock:Megaphone} tone={p.kind==='guide'?'primary':'warning'}><p className="m-0 wrap-anywhere whitespace-pre-wrap"><strong className="block">{p.title||'Your words show up here'}</strong>{p.body}</p>{period(p)&&<p className="m-0 text-sm">{period(p)}</p>}</Strip>;
}

// Everybody who does work can read this. Only a manager writes. That rule did not change.
export function Guides({base,initial,canWrite}:{base:string;initial:string;canWrite:boolean}){
  const board=useResource<Board>(canWrite?base+'service-board':null,30000),library=useResource<Guide[]>(canWrite?null:base+'guides',30000);
  const rows:Post[]|undefined=canWrite?board.data?.rows.map(r=>({...r,author:r.history[0]?.name??''})):library.data,error=board.error||library.error;
  const [id,setId]=useState(initial),[edit,setEdit]=useState<AdvisoryEdit>(()=>blank('incident')),[shown,setShown]=useState(edit),form=useRef<HTMLDivElement>(null),[turn,setTurn]=useState(0),[f,set]=useAddress({find:'',about:'',at:'0'}),a=useAction();
  const open=(next:string)=>{const url=new URL(location.href);if(next)url.searchParams.set('q',next);else url.searchParams.delete('q');writeRoute(url);setId(next);};
  // The cursor goes to the title together with the new form. A later jump could take the words of a fast writer to the wrong box.
  useLayoutEffect(()=>{if(!turn)return;form.current?.scrollIntoView({block:'nearest'});form.current?.querySelector<HTMLElement>('input')?.focus();},[turn]);
  const write=(post:AdvisoryEdit)=>{if(id)open('');setEdit(post);setShown(post);setTurn(n=>n+1);};
  const save=(value:AdvisoryEdit)=>void a.act(async()=>{
    try{await api(base+'service-board',value);}finally{await board.reload();}
    write(blank(value.kind));return value.state==='withdrawn'?'It is gone now.':value.state==='resolved'?'People see that it is fixed.':'People see it now.';
  });
  const one=rows?.find(p=>p.id===id);
  useEffect(()=>{if(id&&one)document.getElementById('one-guide')?.focus();},[id,!!one]);
  if(id)return <div className="flex flex-col gap-stack"><Button variant="ghost" color="primary" className="-mb-3 -ml-3 self-start" onClick={()=>open('')}><ArrowLeft size={18}/>All guides and news</Button><Feedback error={error}/>
    {!one?rows&&<p role="status" className="m-0 text-muted">This guide is gone, or it is only for some people.</p>:<><Heading id="one-guide" shape={<Pic text={one.title} size="xl"/>} title={one.title} lead={one.author+' wrote it, '+when(one.created_at)+'. For people who can use '+one.definition+'.'}>
      {one.kind!=='guide'&&<Tag tone={one.phase==='active'?'warning':'neutral'}>{phases[one.phase]??one.phase}</Tag>}{canWrite&&one.state!=='withdrawn'&&<Button variant="outline" onClick={()=>write(one)}>Change it</Button>}</Heading>
      <Sheet label="What it says"><p className="m-0 max-w-prose text-lg wrap-anywhere whitespace-pre-wrap">{one.body}</p>{period(one)&&<p className="m-0 text-muted">{period(one)}</p>}</Sheet>
      <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-2">Did it help? <Helped p={one}/>{one.followers>0&&<span className="text-muted">{one.followers} {one.followers===1?'person follows':'people follow'} this.</span>}</p>
      {one.history&&<Collapse><CollapseTitle>Older versions, {one.history.length}</CollapseTitle><CollapseContent><ol className="m-0 flex list-none flex-col gap-4 p-0">{one.history.map(h=><li key={h.revision}><strong>{h.title}</strong><span className="block text-sm text-muted">{h.name}, {when(h.created_at,true)}{h.state==='published'?'':'. '+phases[h.state]}</span><p className="m-0 wrap-anywhere whitespace-pre-wrap">{h.body}</p></li>)}</ol></CollapseContent></Collapse>}</>}</div>;
  const news=rows?.filter(p=>p.kind!=='guide')??[],guides=rows?.filter(p=>p.kind==='guide')??[],find=f.find.trim().toLowerCase();
  const fit=guides.filter(p=>(!f.about||p.definition===f.about)&&(!find||[p.title,p.body,p.author,p.definition].join(' ').toLowerCase().includes(find))),part=cut(fit,Math.max(0,parseInt(f.at)||0),12);
  return <div className="flex flex-col gap-stack"><Heading title="Guides" lead={canWrite?'Guides and news show up while people type their request.':'People see these while they type their request. A manager writes them.'}>{canWrite&&<Button color="primary" disabled={!board.data?.services.length} onClick={()=>write(blank('guide'))}><Plus size={18}/>Write a guide</Button>}</Heading>
    <Feedback error={error}/>{a.notice}
    {canWrite&&board.data&&(board.data.services.length?<div ref={form} className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]"><Sheet title={edit.revision?'Change it':'Tell people something'} id="tell-people" lead={edit.revision?undefined:'Use this when something is broken, or when you plan work.'}>
        <Editor key={edit.id+edit.revision} post={edit} services={board.data.services} busy={a.busy} change={setShown} save={save} cancel={edit.revision?()=>write(blank('incident')):undefined}/></Sheet>
      <Sheet title="This is what they see" id="what-they-see"><News p={shown}/><p className="m-0 text-muted">{shown.kind==='guide'?'People can say if it helped them.':'Say it when it is fixed. People who tapped “Tell me” see that on their first page.'}</p></Sheet></div>:
      <Sheet><p className="m-0 text-muted">There is nothing to ask for yet. Publish a workflow first. Then you can write about it.</p></Sheet>)}
    {news.length>0&&<Sheet title="News" id="news"><Rows>{news.map(p=><RowItem key={p.id} shape={<Pic text={p.title}/>} title={p.title} detail={p.definition+(period(p)?'. '+period(p):'')} open={()=>open(p.id)}>
      <Tag tone={p.phase==='active'?'warning':p.phase==='resolved'?'primary':'neutral'}>{phases[p.phase]??p.phase}</Tag><span className="text-sm">{p.author}, {when(p.created_at)}</span><ChevronRight size={18} aria-hidden="true" className="max-md:hidden"/></RowItem>)}</Rows></Sheet>}
    {rows&&<TableBox label="Guides" find="Search guides" term={f.find} search={find=>set({find,at:'0'})} filtered={!!f.about} clear={()=>set({find:'',about:'',at:'0'})} page={part.page} size={12} matched={fit.length} turn={n=>set({at:String(n)})}
      filters={<Filter name="Workflow" value={f.about} change={about=>set({about,at:'0'})} options={[...new Set(guides.map(p=>p.definition))].sort().map(d=>[d,d] as const)}/>}
      empty={<p className="m-0 text-muted">{canWrite?'You have no guides yet. Start with the question you hear most.':'There are no guides yet. Tell a manager which question you hear most.'}</p>} head={<><th scope="col">Guide</th><th scope="col">Workflow</th><th scope="col">Author</th><th scope="col">Did it help?</th></>}>
      {part.rows.map(p=><tr key={p.id}><th scope="row"><span className="flex items-center gap-2.5"><Pic text={p.title} size="xs"/><span className="min-w-0 wrap-anywhere"><To onClick={()=>open(p.id)}>{p.title}</To>{p.state==='withdrawn'&&<span className="block text-sm font-normal text-muted">Taken away</span>}</span></span></th>
        <td data-label="Workflow">{p.definition}</td><td data-label="Author"><span className="inline-flex items-center gap-2.5"><Face name={p.author} size="xs"/>{p.author}</span></td><td data-label="Did it help?"><Helped p={p} fix={canWrite}/></td></tr>)}</TableBox>}</div>;
}
// The screen shows the time of the person. The server keeps one world time.
const pad=(n:number)=>String(n).padStart(2,'0');
function local(iso:string|null){if(!iso)return '';const d=new Date(iso);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());}
const world=(value:string)=>value?new Date(value).toISOString():null;
function Editor({post,services,busy,change,save,cancel}:{post:AdvisoryEdit;services:string[];busy:boolean;change:(p:AdvisoryEdit)=>void;save:(p:AdvisoryEdit)=>void;cancel?:()=>void}){
  const {id,revision,definition,kind,state,title,body,starts_at,ends_at}=post,[value,set]=useState<AdvisoryEdit>({id,revision,definition,kind,state,title,body,starts_at,ends_at});
  const put=(patch:Partial<AdvisoryEdit>)=>{const next={...value,...patch};set(next);change(next);},names=kinds[value.kind];
  const pick=[...new Set([...services,...(definition?[definition]:[])])];
  return <form className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();save(value);}}>
    {!revision&&<ToggleGroup color="neutral" className="flex-wrap self-start" aria-label="What kind of news" value={[value.kind]} onValueChange={([k])=>{if(k)put({kind:k as Kind,starts_at:null,ends_at:null});}}>{Object.entries(kinds).map(([k,v])=><ToggleGroupItem key={k} value={k}>{v.name}</ToggleGroupItem>)}</ToggleGroup>}
    <label>{names.title}<Input required maxLength={120} value={value.title} onChange={e=>put({title:e.target.value})}/></label>
    <label>{names.body}<Textarea required rows={value.kind==='guide'?6:2} maxLength={2000} value={value.body} onChange={e=>put({body:e.target.value})}/></label>
    <label>Who sees it?<NativeSelect required disabled={!!revision} value={value.definition} onChange={e=>put({definition:e.target.value})}><option value="">Pick what it is about</option>{pick.map(s=><option key={s} value={s}>People who can use {s}</option>)}</NativeSelect></label>
    {value.kind==='maintenance'&&<div className="grid gap-4 sm:grid-cols-2"><label>It starts<Input required type="datetime-local" value={local(value.starts_at)} onChange={e=>put({starts_at:world(e.target.value)})}/></label>
      <label>It ends<Input required type="datetime-local" value={local(value.ends_at)} onChange={e=>put({ends_at:world(e.target.value)})}/></label></div>}
    {!!revision&&<label>What now?<NativeSelect value={value.state} onChange={e=>put({state:e.target.value as AdvisoryEdit['state']})}><option value="published">Keep showing it</option>{value.kind!=='guide'&&<option value="resolved">It is fixed. Say so for 7 days</option>}<option value="withdrawn">Take it away for good</option></NativeSelect></label>}
    <div className="flex flex-wrap gap-2"><Button type="submit" color="primary" disabled={busy||!value.title.trim()||!value.body.trim()||!value.definition}>{value.state==='withdrawn'?'Take it away':value.state==='resolved'?'Say it is fixed':revision?'Save the change':'Show it now'}</Button>
      {cancel&&<Button type="button" variant="ghost" disabled={busy} onClick={cancel}>Not now</Button>}</div></form>;
}
