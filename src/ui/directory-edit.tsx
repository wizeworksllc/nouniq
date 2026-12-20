import {Button,Checkbox,FileInput,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {Names} from '../admin-page.ts';
import {directoryExample,readDirectoryFile,type DirectoryFile,type DirectoryReview} from '../directory-import.ts';
import type {DirectoryRecord} from '../intake.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {changed} from './give.tsx';
import {field,Sheet,tick} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {row,wide} from './setting-page.tsx';

type Kind='asset'|'place';
// An administrator adds a place or a thing, or changes one. The number stays the same for good.
export function EditRecord({base,id,kind,close,done}:{base:string;id?:string;kind:Kind;close:()=>void;done:(id:string)=>void}){
  const list=useResource<DirectoryRecord[]>(id?base+'records/designer':null),names=useResource<Names>(base+'admin-names'),now=list.data?.find(r=>r.id===id);
  return <><Feedback error={list.error||names.error}/>{(!id||now)&&<RecordForm key={now?.revision??0} base={base} kind={kind} now={now} people={names.data?.people??[]} close={close} done={done}/>}</>;
}
function RecordForm({base,kind,now,people,close,done}:{base:string;kind:Kind;now?:DirectoryRecord;people:Names['people'];close:()=>void;done:(id:string)=>void}){
  const [id]=useState(()=>now?.id??crypto.randomUUID()),[reference,setReference]=useState(now?.reference??''),[title,setTitle]=useState(now?.title??''),[custodian,setCustodian]=useState(now?.custodian??''),[archived,setArchived]=useState(now?.archived??false),a=useAction(),place=kind==='place';
  return <form className="m-0 flex flex-col gap-4 rounded-2xl bg-shell p-4" aria-label={now?'Change '+now.title:place?'Add a place':'Add a thing'} onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'records/save',{id,revision:now?.revision??0,kind,reference,title,custodian:custodian||null,archived});changed();done(id);});}}>
    <div className={row}><label className={field+wide}>Name<Input autoFocus required maxLength={160} placeholder={place?'Room 4, Berlin':'Laptop for guests'} value={title} onChange={e=>setTitle(e.target.value)}/></label><label className={field}>Number<Input required maxLength={100} disabled={!!now} placeholder={place?'RM-104':'LT-001'} value={reference} onChange={e=>setReference(e.target.value)}/></label>
      <label className={field+wide}>Who can see it<NativeSelect value={custodian} onChange={e=>setCustodian(e.target.value)}><option value="">Everybody here</option>{people.map(p=><option key={p.actor} value={p.actor}>Only {p.name}</option>)}{custodian&&!people.some(p=>p.actor===custodian)&&<option value={custodian}>Only a person who left</option>}</NativeSelect></label></div>
    {now&&<label className={tick}><Checkbox color="primary" checked={archived} onChange={e=>setArchived(e.target.checked)}/>We do not use it anymore</label>}<div className="flex gap-2"><Button type="submit" color="primary" disabled={a.busy||!title.trim()||!reference.trim()}>{now?'Save it':'Add it'}</Button><Button variant="ghost" onClick={close}>Cancel</Button></div>{a.notice}</form>;
}
// A file with many places and things. It only adds. It never changes one that is here already.
export function ManyRecords({base,close,done}:{base:string;close:()=>void;done:()=>void}){
  const [file,setFile]=useState<DirectoryFile>(),[plan,setPlan]=useState<DirectoryReview>(),names=useResource<Names>(base+'admin-names'),a=useAction();
  return <Sheet title="Add many from a file" id="many-records" lead="One file can have up to 200 places and things."><form className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();if(file)void a.act(async()=>{await api(base+'records/import',{package:file});changed();done();});}}>
    <p className="m-0"><a className="font-semibold text-primary" download="nouniq-directory-example.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(directoryExample,null,2))}>Get an example file</a></p>
    <label className={field}>File<FileInput className="w-full sm:w-96" accept=".json,application/json" disabled={a.busy} onChange={e=>{const picked=e.currentTarget.files?.[0];setFile(undefined);setPlan(undefined);if(!picked)return;void a.act(async()=>{
      if(picked.size>1048576)throw Error('Pick a file up to 1 MB.');let input:unknown;try{input=JSON.parse(await picked.text());}catch{throw Error('This file is not a JSON file.');}
      const next=readDirectoryFile(input);setPlan(await api<DirectoryReview>(base+'records/import-preview',{package:next}));setFile(next);});}}/></label>
    <Fold title="Numbers of people"><p className="m-0 text-muted">Use a number in the file when only one person can see the thing.</p><dl className="m-0 grid gap-x-4 gap-y-1 text-sm wrap-anywhere sm:grid-cols-[auto_minmax(0,1fr)] [&_dd]:m-0">{names.data?.people.map(p=><div key={p.actor} className="contents"><dt>{p.name}</dt><dd>{p.actor}</dd></div>)}</dl></Fold>
    {plan&&<p role="status" className="m-0">{plan.created?'We add '+plan.created+'.':'There is nothing new in it.'}{plan.existing?' '+plan.existing+(plan.existing===1?' is':' are')+' here already.':''}</p>}
    <div className="flex gap-2"><Button type="submit" color="primary" disabled={a.busy||!plan?.created}>Add them</Button><Button variant="ghost" onClick={close}>Cancel</Button></div>{a.notice}</form></Sheet>;
}
