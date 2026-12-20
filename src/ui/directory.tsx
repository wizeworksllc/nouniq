import {Badge,Button,Input,NativeSelect,SearchInput,Textarea} from '@wizeworks/silicaui-react';
import {Guidance,type Feed} from './advisories.tsx';
import {findServices,type CatalogEntry} from '../catalog.ts';
import {Collection} from './collection.tsx';
import {field,Heading,Pic,RowItem,Rows,Shape,Sheet,type Noun} from './parts.tsx';
import {ChevronRight,FileText,Layers3,MapPin,MessagesSquare,Package,type LucideIcon} from 'lucide-react';
import {NounDetails} from './noun-records.tsx';
import {SimilarRequests} from './similar-requests.tsx';
import {createElement,useEffect,useRef,useState} from 'react';
import { api, Feedback, useAction, useResource } from './common.tsx';
import type { DirectoryRecord } from '../intake.ts';
import { FilePicker, encodeFile, type PickedFile } from './files.tsx';

type Kind='asset'|'place';
export function RecordList({base,kind,request}:{base:string;kind:Kind;request:(id:string)=>void}){
  const {data,error}=useResource<DirectoryRecord[]>(base+'records/initiator',true);
  const records=data?.filter(r=>r.kind===kind);
  const equipment=kind==='asset';
  return <>
    <Collection title={equipment?'Things you can ask about':'Places'} label={equipment?'Thing':'Place'}
      column={equipment?'Can you get it?':'Number'} searchLabel={equipment?'Find a thing':'Find a place'} error={error}
      filter={equipment?{name:'Can you get it?',all:'All things',options:['Free','Somebody has it']}:undefined}
      empty={equipment?'There are no things to show.':'There are no places to show.'}
      rows={records?.map(r=>{
        const status=r.on_loan?'Somebody has it':'Free';
        return {id:r.id,name:r.title,icon:equipment?Package:MapPin,terms:r.reference,groups:equipment?[status]:[],
          detail:equipment?r.reference:undefined,
          value:equipment?<Badge variant="soft" color={r.on_loan?'neutral':'success'}>{status}</Badge>:r.reference,
          actions:<Button variant="outline" color="primary" aria-label={'Get help with '+r.title} onClick={()=>request(r.id)}>Get help</Button>};
      })}/>
  </>;
}
export function RequestEntry({base,initial,startService,serviceNotice,loading,submitted,onDirty,openDraft,catalog,feed}:{
  catalog:(CatalogEntry & {version:number;original:CatalogEntry})[];feed:Feed;openDraft:(id:string)=>void;base:string;initial:string;startService:(definition:string)=>void;serviceNotice:React.ReactNode;loading:boolean;submitted:(id:string)=>void;onDirty:(v:boolean)=>void}){
  const {data,error}=useResource<DirectoryRecord[]>(base+'records/initiator',10000);
  const [mode,setMode]=useState(initial?initial==='general'?'general':'record':''),[context,setContext]=useState(initial==='general'?'':initial);
  const [subject,setSubject]=useState(''),[details,setDetails]=useState(''),[files,setFiles]=useState<PickedFile[]>([]);
  const action=useAction(),key=useRef(crypto.randomUUID());
  const targets=useRef(new Map<string,string>());
  const matches=subject.trim().length>=3?findServices(catalog,subject).slice(0,3):[];
  function save(service?:CatalogEntry & {version:number}){
    void action.act(async()=>{
      const ref=JSON.stringify([service?.definition,service?.version]);
      const target=targets.current.get(ref)??crypto.randomUUID();
      targets.current.set(ref,target);
      const result=await api<{id:string}>(base+'general-draft',{id:key.current,category:category==='service'?(previous||'general'):category,answers:{subject,details,context},
        files:await Promise.all(files.map(encodeFile)),...(service?{target,definition:service.definition,version:service.version}:{})});
      openDraft(result.id);
    });
  }
  const [search,filter]=useState('');
  const [previous,remember]=useState('');
  const [limit,setLimit]=useState(5);
  const selected=data?.find(r=>r.id===context);
  useEffect(()=>{if(mode==='record' && selected)setMode(selected.kind);},[mode,selected]);
  const dirty=!!(subject||details||files.length||context!==''&&context!==initial);
  useEffect(()=>{onDirty(dirty);const guard=(e:BeforeUnloadEvent)=>{if(dirty)e.preventDefault();};window.addEventListener('beforeunload',guard);
    return ()=>{onDirty(false);window.removeEventListener('beforeunload',guard);};},[dirty,onDirty]);
  const category=mode==='record'?selected?.kind:mode;
  const choose=(value:string)=>{
    if(value===category)return;
    if(!value&&mode!=='service')remember(category||'');
    if(value&&value!=='service'&&previous!==value)setContext('');
    setMode(value);filter('');setLimit(5);
    if(value)requestAnimationFrame(()=>document.getElementById('request-kind')?.focus());
  };
  const types:[string,Noun,LucideIcon,string,string][]=[
    ['service','process',Layers3,'Something from the list','Find what others ask for'],
    ['asset','thing',Package,'A thing','Get help with a laptop, a phone or a tool'],
    ['place','place',MapPin,'A place','Tell us about a room or a building'],
    ...(data?.some(r=>r.kind==='custom')?[['custom','thing',FileText,'A record','Ask about a project or another record'] as [string,Noun,LucideIcon,string,string]]:[]),
    ['general','person',MessagesSquare,'Anything else','Say it in your own words']
  ];
  const term=search.trim().toLowerCase(),listed=data?.filter(r=>r.kind===category&&(r.title+' '+r.reference).toLowerCase().includes(term))??[];
  const results=findServices(catalog,search);
  const Picture=types.find(t=>t[0]===category);
  return <><Heading title="Tell us what you need" lead="A person reads it and finds the right team." shape={Picture&&<Shape noun={Picture[1]} size="lg">{createElement(Picture[2])}</Shape>}>{mode&&<Button variant="outline" className="bg-base-100" disabled={action.busy} onClick={()=>choose('')}>It is about something else</Button>}</Heading>
    {!mode?<Sheet label="What is it about?"><Rows>{types.map(([id,noun,Icon,name,tip])=><RowItem key={id} big shape={<Shape noun={noun}><Icon/></Shape>} title={name} detail={tip} label={name} open={()=>choose(id)}><ChevronRight size={20} aria-hidden="true"/></RowItem>)}</Rows></Sheet>:
    <div id="request-kind" tabIndex={-1} className="scroll-mt-4">{mode==='service'?<Sheet title="Something from the list" id="from-the-list">
      <SearchInput aria-label="Find in the list" placeholder="Find in the list" value={search} maxLength={160} onValueChange={v=>{filter(v);setLimit(5);}}/>{serviceNotice}
      {loading&&<p role="status" className="m-0">One moment…</p>}
      <Rows label="What you can ask for">{results.slice(0,limit).map(({service:s})=><RowItem key={s.definition} shape={<Pic text={s.definition}/>} title={s.definition} detail={s.original.summary}>
        <Button variant="outline" color="primary" disabled={action.busy||loading} aria-label={'Ask for '+s.definition} onClick={()=>dirty?save(s):startService(s.definition)}>Ask for it</Button></RowItem>)}</Rows>
      {results.length>limit&&<Button variant="outline" className="self-start" onClick={()=>setLimit(limit+5)}>Show more</Button>}
      {!loading&&!results.length&&<p className="m-0">Nothing in the list has these words. <Button variant="link" color="primary" className="p-0" onClick={()=>choose('general')}>Say it in your own words</Button></p>}
      {dirty&&<p className="m-0 text-sm text-muted">We keep what you wrote in Your requests, under Not sent.</p>}{action.notice}</Sheet>:
    <Sheet label="Your request"><Feedback error={error}/>{mode==='record'&&!data&&!error?<p role="status" className="m-0">One moment…</p>:<form className="m-0 flex max-w-200 flex-col gap-5" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      const result=await api<{run:string}>(base+'general-request',{key:key.current,subject,details,context,category,files:await Promise.all(files.map(encodeFile))});submitted(result.run);
    });}}>
      {(category==='asset'||category==='place'||category==='custom'||mode==='record')&&<div className="grid gap-4 sm:grid-cols-2">
        <label className={field}>Find it by name or number<SearchInput maxLength={160} value={search} onValueChange={filter}/></label>
        <label className={field}>{category==='place'?'Which place?':category==='custom'?'Which record?':'Which thing?'}<NativeSelect className="w-full" value={context} onChange={e=>setContext(e.target.value)}>
          <option value="">{category==='custom'?'Pick a record':'It is not in this list'}</option>{data?.filter(r=>r.kind===category&&(r.id===context||listed.includes(r))).map(r=><option key={r.id} value={r.id}>{r.title}, {r.reference}</option>)}</NativeSelect></label></div>}
      {search&&data&&!listed.length&&<p role="status" className="m-0">Nothing has this name or number. Try another one.</p>}
      {mode==='record'&&data&&!selected&&<p role="alert" className="m-0">You cannot ask about this one. Pick something else.</p>}
      {category==='custom'&&selected&&<NounDetails key={selected.id} base={base} id={selected.id}/>}
      <label className={field}>Say it in a few words<Input required maxLength={120} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
      <label className={field}>Tell us more<Textarea required rows={4} className="w-full" maxLength={1000} value={details} onChange={e=>setDetails(e.target.value)}/></label>
      {!!matches.length&&<section aria-label="These can be faster" className="flex flex-col gap-2 rounded-2xl border-2 border-primary px-5 py-4"><h2 className="m-0 text-section">These can be faster</h2><p className="m-0">Pick one, or go on here. We keep what you wrote in Your requests, under Not sent.</p>
        <Rows>{matches.map(({service:s,phrase})=><RowItem key={s.definition} shape={<Pic text={s.definition}/>} title={s.definition} detail={s.original.summary||phrase} below={<Guidance feed={feed} definition={s.definition}/>}>
          <Button type="button" color="primary" disabled={action.busy||!category} onClick={()=>save(s)} aria-label={'Ask for '+s.definition}>Use this one</Button></RowItem>)}</Rows></section>}
      <SimilarRequests base={base} subject={subject} context={context}/>
      <FilePicker multiple keepOnInvalid disabled={action.busy} change={setFiles}/>{action.notice}
      <div className="flex flex-wrap gap-2.5"><Button type="submit" size="lg" color="primary" disabled={action.busy||!subject.trim()||!details.trim()||(mode==='record'||category==='custom')&&!selected}>Send request</Button>
        <Button type="button" size="lg" variant="outline" disabled={action.busy||!dirty||!category} onClick={()=>save()}>Save for later</Button></div>
    </form>}</Sheet>}</div>}</>;
}
