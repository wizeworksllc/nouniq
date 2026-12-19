import { Badge, SearchInput, Button, Card, CardBody, CardActions, Input, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {Guidance,type Feed} from './advisories.tsx';
import {findServices,type CatalogEntry} from '../catalog.ts';
import {Collection} from './collection.tsx';
import {Heading,Sheet} from './parts.tsx';
import {MapPin,Package,Layers3,FileText,MessagesSquare} from 'lucide-react';
import {NounDetails} from './noun-records.tsx';
import {SimilarRequests} from './similar-requests.tsx';
import { useEffect, useRef, useState } from 'react';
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
  const icons:Record<string,typeof Package>={asset:Package,place:MapPin,service:Layers3,general:MessagesSquare,custom:FileText};
  const types=[
    ['service','Something from the list','Find what others ask for'],
    ['asset','A thing','Get help with a laptop, a phone or a tool'],
    ['place','A place','Tell us about a room or a building'],
    ...(data?.some(r=>r.kind==='custom')?[['custom','A record','Ask about a project or another record']]:[]),
    ['general','Anything else','Say it in your own words']
  ];
  const results=findServices(catalog,search);
  return <><Heading title="Tell us what you need" lead="A person reads it and finds the right team.">{mode&&<Button variant="outline" disabled={action.busy} onClick={()=>choose('')}>It is about something else</Button>}</Heading>
    <Sheet>
    {!mode&&<div className="request-kinds" aria-label="Request type">{types.map(([id,label,tip])=>{const Icon=icons[id];return <Button key={id} variant="outline" aria-label={label} onClick={()=>choose(id)}><strong><Icon size={20} aria-hidden="true"/>{label}</strong><span>{tip}</span></Button>})}</div>}
    {mode&&<div id="request-kind" tabIndex={-1}>
    {mode==='service'?<>
      <h2>Request a service</h2>
      <label>Find a service<SearchInput value={search} maxLength={160} onValueChange={v=>{filter(v);setLimit(5)}}/></label>
      {serviceNotice}
      {loading&&<p role="status">Loading services…</p>}
      {results.slice(0,limit).map(({service:s})=><article key={s.definition} className="row"><div><h3>{s.definition}</h3><p>{s.original.summary}</p></div>
        <Button variant="outline" color="primary" disabled={action.busy||loading} aria-label={'Review '+s.definition}
          onClick={()=>dirty?save(s):startService(s.definition)}>{dirty?'Save draft and review':'Review'}</Button></article>)}
      {results.length>limit&&<Button variant="outline" onClick={()=>setLimit(limit+5)}>Show more services</Button>}
      {!loading&&!results.length&&<p>No matching services. <Button variant="link" onClick={()=>choose('general')}>Send a general request</Button></p>}
      <small>Review opens a saved draft. Submit when ready.</small>{action.notice}
    </>:<>
    <Feedback error={error}/>{mode==='record'&&!data&&!error?<p role="status">Loading the selected record…</p>:<form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      const result=await api<{run:string}>(base+'general-request',{key:key.current,subject,details,context,category,files:await Promise.all(files.map(encodeFile))});submitted(result.run);
    });}}><h2>{category==='asset'?'Which thing?':category==='place'?'Which place?':'Your request'}</h2>
      {(category==='asset'||category==='place'||category==='custom'||mode==='record') && <>
        <label>Find it by name or number<SearchInput maxLength={160} value={search} onValueChange={filter}/></label>
        <label>Pick it<NativeSelect aria-label="Pick it" value={context} onChange={e=>setContext(e.target.value)}>
        <option value="">{category==='custom'?'Pick a record':'It is not in this list'}</option>{data?.filter(r=>r.kind===category&&(r.id===context||(r.title+" "+r.reference).toLowerCase().includes(search.trim().toLowerCase()))).map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}</option>)}</NativeSelect></label>
        {selected&&<strong>{selected.title} · {selected.reference}</strong>}
        {search&&data&&!data.some(r=>r.kind===category&&(r.title+' '+r.reference).toLowerCase().includes(search.trim().toLowerCase()))&&<p role="status">No records match. Try another name or reference.</p>}
      </>}
      {mode==='record' && data && !selected && <p role="alert">This record is unavailable. Choose a request type above to continue.</p>}
      {category==='custom' && !selected && <p>Choose the item this request concerns, such as a project. Its reference will stay with the request.</p>}
      {category==='custom' && selected && <NounDetails key={selected.id} base={base} id={selected.id}/>}
      <label>Say it in a few words<Input required maxLength={120} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
      <label>Tell us more<Textarea required maxLength={1000} value={details} onChange={e=>setDetails(e.target.value)}/></label>
      {!!matches.length&&<section className="service-suggestions" aria-label="Suggested services"><h3>These can be faster</h3>
        <p>Pick one, or go on here. We keep what you wrote in Your requests, under Not sent.</p>
        {matches.map(({service:s,phrase})=><Card key={s.definition}><CardBody><h4>{s.definition}</h4>
          {s.original.summary&&<p>{s.original.summary}</p>}{phrase&&<p>Matches your title / {phrase}</p>}
          <Guidance feed={feed} definition={s.definition}/>
          <CardActions><Button type="button" variant="outline" disabled={action.busy||!category} onClick={()=>save(s)}
            aria-label={'Ask for '+s.definition}>Use this one</Button></CardActions>
        </CardBody></Card>)}</section>}
      <SimilarRequests base={base} subject={subject} context={context}/>
      <FilePicker multiple keepOnInvalid disabled={action.busy} change={setFiles}/>
      {action.notice}
      <div className="buttons"><Button type="button" variant="outline" disabled={action.busy||!dirty||!category} onClick={()=>save()}>Save for later</Button>
      <Button type="submit" color="primary"  disabled={action.busy || !subject.trim() || !details.trim() || (mode==='record'||category==='custom') && !selected}>Send request</Button></div>
    </form>}</>}</div>}</Sheet></>;
}
