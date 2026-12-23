import {Button,Checkbox,FileInput,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {Names} from '../admin-page.ts';
import {directoryExample,readDirectoryFile,type DirectoryFile,type DirectoryReview} from '../directory-import.ts';
import type {DirectoryRecord} from '../intake.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {changed} from './give.tsx';
import {field,tick} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {SidePanel} from './table.tsx';

type Kind='asset'|'place';
// An administrator adds a place or a thing, or changes one. The number stays the same for good.
export function RecordPanel({base,id,kind,open,close,done}:{base:string;id?:string;kind:Kind;open:boolean;close:()=>void;done:(id:string)=>void}){
  const list=useResource<DirectoryRecord[]>(open&&id?base+'records/designer':null),names=useResource<Names>(open?base+'admin-names':null),now=list.data?.find(r=>r.id===id);
  return <RecordForm key={(open?'open':'shut')+(now?.revision??0)} base={base} kind={kind} now={now} change={!!id} people={names.data?.people??[]} error={list.error||names.error} open={open} close={close} done={done}/>;
}
function RecordForm({base,kind,now,change,people,error,open,close,done}:{base:string;kind:Kind;now?:DirectoryRecord;change:boolean;people:Names['people'];error:string;open:boolean;close:()=>void;done:(id:string)=>void}){
  const first={reference:now?.reference??'',title:now?.title??'',custodian:now?.custodian??'',archived:now?.archived??false};
  const [id]=useState(()=>now?.id??crypto.randomUUID()),[v,set]=useState(first),a=useAction(),place=kind==='place',dirty=JSON.stringify(v)!==JSON.stringify(first),put=(patch:Partial<typeof first>)=>set({...v,...patch});
  return <SidePanel title={change?'Edit '+(now?.title??(place?'place':'thing')):place?'Add place':'Add thing'} open={open} close={close} dirty={dirty&&!a.busy} footer={<><Button type="submit" form="record-form" color="primary" disabled={a.busy||!v.title.trim()||!v.reference.trim()||change&&!dirty}>{change?'Save changes':place?'Add place':'Add thing'}</Button><Button variant="outline" onClick={close}>Cancel</Button></>}>
    <Feedback error={error}/>{(!change||now)&&<form id="record-form" className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'records/save',{id,revision:now?.revision??0,kind,reference:v.reference,title:v.title,custodian:v.custodian||null,archived:v.archived});changed();done(id);});}}>
      <label className={field}>Name<Input autoFocus required maxLength={160} placeholder={place?'Room 4, Berlin':'Laptop for guests'} value={v.title} onChange={e=>put({title:e.target.value})}/></label>
      <label className={field}>Number<Input required maxLength={100} disabled={change} placeholder={place?'RM-104':'LT-001'} value={v.reference} onChange={e=>put({reference:e.target.value})}/></label>
      <label className={field}>Who can see it<NativeSelect value={v.custodian} onChange={e=>put({custodian:e.target.value})}><option value="">Everybody here</option>{people.map(p=><option key={p.actor} value={p.actor}>Only {p.name}</option>)}{v.custodian&&!people.some(p=>p.actor===v.custodian)&&<option value={v.custodian}>Only a person who left</option>}</NativeSelect></label>
      {change&&<label className={tick}><Checkbox color="primary" checked={v.archived} onChange={e=>put({archived:e.target.checked})}/>We do not use it anymore</label>}</form>}{a.notice}</SidePanel>;
}
// A file with many places and things. It only adds. It never changes one that is here already.
export function RecordsImport({base,open,close,done}:{base:string;open:boolean;close:()=>void;done:()=>void}){
  const [file,setFile]=useState<DirectoryFile>(),[plan,setPlan]=useState<DirectoryReview>(),names=useResource<Names>(open?base+'admin-names':null),a=useAction();
  return <SidePanel title="Import places and things" open={open} close={close} footer={<><Button type="submit" form="records-form" color="primary" disabled={a.busy||!plan?.created}>{plan?.created?'Add '+plan.created:'Add them'}</Button><Button variant="outline" onClick={close}>Cancel</Button></>}>
    <p className="m-0">One file can have up to 200 places and things. <a className="font-semibold text-primary" download="nouniq-directory-example.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(directoryExample,null,2))}>Get an example file</a></p>
    <form id="records-form" className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();if(file)void a.act(async()=>{await api(base+'records/import',{package:file});changed();done();});}}>
      <label className={field}>File<FileInput accept=".json,application/json" disabled={a.busy} onChange={e=>{const picked=e.currentTarget.files?.[0];setFile(undefined);setPlan(undefined);if(!picked)return;void a.act(async()=>{
        if(picked.size>1048576)throw Error('Pick a file up to 1 MB.');let input:unknown;try{input=JSON.parse(await picked.text());}catch{throw Error('This file is not a JSON file.');}
        const next=readDirectoryFile(input);setPlan(await api<DirectoryReview>(base+'records/import-preview',{package:next}));setFile(next);});}}/></label></form>
    {plan&&<p role="status" className="m-0">{plan.created?'We add '+plan.created+'.':'There is nothing new in it.'}{plan.existing?' '+plan.existing+(plan.existing===1?' is':' are')+' here already.':''}</p>}
    <Fold title="Numbers of people"><p className="m-0 text-muted">Use a number in the file when only one person can see the thing.</p><dl className="m-0 grid gap-x-4 gap-y-1 text-sm wrap-anywhere sm:grid-cols-[auto_minmax(0,1fr)] [&_dd]:m-0">{names.data?.people.map(p=><div key={p.actor} className="contents"><dt>{p.name}</dt><dd>{p.actor}</dd></div>)}</dl></Fold>
    <Feedback error={names.error}/>{a.notice}</SidePanel>;
}
