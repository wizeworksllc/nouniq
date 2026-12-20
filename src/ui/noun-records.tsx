import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {Plus,Shapes} from 'lucide-react';
import {useState} from 'react';
import type {DirectoryRecord} from '../intake.ts';
import type {NounField} from '../noun-records.ts';
import {api,Feedback,useAction,useResource,type Person} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {field,listOf,RowItem,Rows,Shape,Sheet,Tag,tick} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {row,SettingPage,wide} from './setting-page.tsx';

type Schema={id:string;title:string;revision:number;fields:NounField[]};
type Item={id:string;type:string;version:number;type_title:string;fields:NounField[];properties:Record<string,string>;links:{field:string;id:string;reference:string;title:string}[]};

export function NounDetails({base,id}:{base:string;id:string}){
  const item=useResource<Item>(base+'noun/initiator/'+id,30000);
  return <div><Feedback error={item.error}/>{item.data && <Collapse ghost><CollapseTitle>{item.data.type_title} details</CollapseTitle><CollapseContent>
    <dl>{item.data.fields.map(field=>{
      const link=item.data?.links.find(l=>l.field===field.key);
      const value=link?link.reference+' · '+link.title:item.data?.properties[field.key];
      return value?<div key={field.key}><dt>{field.label}</dt><dd>{value}</dd></div>:null;
    })}</dl></CollapseContent></Collapse>}</div>;
}

// Kinds of things that are only in this company, for example a project or a contract.
export function Records({base,people,go}:{base:string;people:Person[];go:Go}){
  const kinds=useResource<Schema[]>(base+'noun-types'),list=useResource<DirectoryRecord[]>(base+'records/designer'),[open,setOpen]=useState(''),[term,setTerm]=useState(''),all=list.data?.filter(r=>r.kind==='custom')??[],shown=all.filter(r=>(r.title+' '+r.reference).toLowerCase().includes(term.trim().toLowerCase()));
  const done=async()=>{await Promise.all([kinds.reload(),list.reload()]);changed();setOpen('');},toggle=(id:string)=>setOpen(open===id?'':id);
  return <SettingPage go={go} title="Other kinds of things" lead="A project, a contract, a customer: something that is not a place and not a thing you can hold." actions={open!=='kind/new'&&<Button color="primary" onClick={()=>setOpen('kind/new')}><Plus size={18}/>Make a kind</Button>}><Feedback error={kinds.error||list.error}/>
    {open==='kind/new'&&<Sheet title="A new kind" id="new-kind"><KindForm base={base} done={done} close={()=>setOpen('')}/></Sheet>}
    {kinds.data&&(kinds.data.length?<Sheet title="Kinds" id="kinds"><Rows>{kinds.data.map(k=><RowItem key={k.id} shape={<Shape noun="thing"><Shapes/></Shape>} title={k.title} detail={k.fields.length?listOf(k.fields.map(f=>f.label)):'Only a name and a number'} open={()=>toggle('kind/'+k.id)} label={'Change the kind '+k.title} below={open==='kind/'+k.id&&<div className="rounded-2xl bg-shell p-4"><KindForm key={k.revision} base={base} kind={k} done={done} close={()=>setOpen('')}/></div>}/>)}</Rows></Sheet>:
      open!=='kind/new'&&<Sheet><p className="m-0 text-muted">There are no other kinds yet. Places and things are in the menu at the side.</p></Sheet>)}
    {!!kinds.data?.length&&<Sheet title="The list" id="custom-records" actions={all.length>8&&<Input className="w-full sm:w-72" type="search" aria-label="Find one" placeholder="Find one" value={term} onChange={e=>setTerm(e.target.value)}/>}><Rows>{shown.slice(0,50).map(r=><RowItem key={r.id} title={r.title} detail={r.reference} open={()=>toggle(r.id)} label={'Change '+r.title} below={open===r.id&&<One key={r.revision} base={base} record={r} kinds={kinds.data!} records={list.data??[]} people={people} done={done} close={()=>setOpen('')}/>}>{r.archived&&<Tag>Not used anymore</Tag>}</RowItem>)}</Rows>
      {shown.length>50&&<p className="m-0 text-muted">There are {shown.length-50} more. Use the search.</p>}
      {open.startsWith('new/')?<One base={base} kind={kinds.data.find(k=>k.id===open.slice(4))} kinds={kinds.data} records={list.data??[]} people={people} done={done} close={()=>setOpen('')}/>:<div className="flex flex-wrap gap-2">{kinds.data.map(k=><Button key={k.id} variant="outline" onClick={()=>setOpen('new/'+k.id)}><Plus size={18}/>{k.title}</Button>)}</div>}</Sheet>}</SettingPage>;
}
const kindWords:Record<NounField['kind'],string>={text:'Words',date:'A day',relation:'A link'},links:Record<string,string>={asset:'a thing',place:'a place',custom:'something from this list'};
function KindForm({base,kind,done,close}:{base:string;kind?:Schema;done:()=>Promise<void>;close:()=>void}){
  const [id]=useState(()=>kind?.id??crypto.randomUUID()),[title,setTitle]=useState(kind?.title??''),[fields,setFields]=useState<NounField[]>(kind?.fields??[]),a=useAction();
  const patch=(key:string,next:Partial<NounField>)=>setFields(fields.map(f=>f.key===key?{...f,...next}:f));
  return <form className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'noun-types/save',{id,revision:kind?.revision??0,title,fields});await done();});}}><label className={field}>Name<Input autoFocus required maxLength={100} placeholder="Project" value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <p className="m-0 text-muted">Each one has a name and a number. What else do you want to write down?</p>
    {fields.map((f,i)=>{const old=kind?.fields.find(x=>x.key===f.key);return <Fieldset key={f.key} className="m-0 flex flex-col gap-3 rounded-2xl border border-base-300 p-4"><FieldsetLegend className="sr-only">Field {i+1}</FieldsetLegend><div className={row}><label className={field+wide}>Field {i+1}<Input required maxLength={100} value={f.label} onChange={e=>patch(f.key,{label:e.target.value})}/></label>
        <label className={field}>What it is<NativeSelect aria-label={'What field '+(i+1)+' is'} disabled={!!old} value={f.kind} onChange={e=>{const next=e.target.value as NounField['kind'];patch(f.key,{kind:next,target:next==='relation'?'asset':undefined});}}>{Object.entries(kindWords).map(([v,label])=><option key={v} value={v}>{label}</option>)}</NativeSelect></label>
        {f.kind==='relation'&&<label className={field}>To<NativeSelect aria-label={'What field '+(i+1)+' links to'} disabled={!!old} value={f.target} onChange={e=>patch(f.key,{target:e.target.value as NounField['target']})}>{Object.entries(links).map(([v,label])=><option key={v} value={v}>{label}</option>)}</NativeSelect></label>}</div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><label className={tick}><Checkbox color="primary" disabled={!!kind&&!old?.required} checked={f.required} onChange={e=>patch(f.key,{required:e.target.checked})}/>Must have an answer</label><label className={tick}><Checkbox color="primary" disabled={!!old?.restricted} checked={!!f.restricted} onChange={e=>patch(f.key,{restricted:e.target.checked})}/>Only administrators see it</label>
        {!old&&<Button type="button" variant="ghost" size="sm" color="error" className="ml-auto" aria-label={'Take out field '+(i+1)} onClick={()=>setFields(fields.filter(x=>x.key!==f.key))}>Take it out</Button>}</div>{f.restricted&&!old?.restricted&&<p className="m-0 text-sm text-muted">You cannot show it to everybody later.</p>}</Fieldset>;})}
    <Button type="button" variant="link" color="primary" className="self-start p-0" disabled={fields.length>=16} onClick={()=>setFields([...fields,{key:'f'+(Math.max(0,...fields.map(f=>Number(f.key.slice(1))))+1),label:'',kind:'text',required:false}])}><Plus size={18}/>Add a field</Button>
    {kind&&<Fold title="Older versions"><Versions base={base} id={kind.id}/></Fold>}<div className="flex gap-2"><Button type="submit" color="primary" disabled={a.busy||!title.trim()}>{kind?'Save it':'Make it'}</Button><Button variant="ghost" onClick={close}>Cancel</Button></div>{a.notice}</form>;
}
function Versions({base,id}:{base:string;id:string}){
  const {data,error}=useResource<{version:number;title:string;fields:NounField[]}[]>(base+'noun-types/'+id);
  return <><Feedback error={error}/><Rows>{data?.map(v=><RowItem key={v.version} title={'Version '+v.version+': '+v.title} detail={v.fields.map(f=>f.label+' ('+(f.kind==='relation'?'a link to '+links[f.target??'asset']:kindWords[f.kind].toLowerCase())+(f.required?', must':'')+(f.restricted?', only administrators':'')+')').join(', ')||'No fields'}/>)}</Rows></>;
}
type OneProps={base:string;record?:DirectoryRecord;kind?:Schema;kinds:Schema[];records:DirectoryRecord[];people:Person[];done:()=>Promise<void>;close:()=>void};
function One(p:OneProps){
  const item=useResource<Item>(p.record?p.base+'noun/designer/'+p.record.id:null),kind=p.kind??p.kinds.find(k=>k.id===item.data?.type);
  return <><Feedback error={item.error}/>{kind&&(!p.record||item.data)&&<OneForm {...p} kind={kind} item={item.data}/>}</>;
}
function OneForm({base,record,kind,item,records,people,done,close}:OneProps&{kind:Schema;item?:Item}){
  const [id]=useState(()=>record?.id??crypto.randomUUID()),[reference,setReference]=useState(record?.reference??''),[title,setTitle]=useState(record?.title??''),[custodian,setCustodian]=useState(record?.custodian??''),[archived,setArchived]=useState(record?.archived??false);
  const [values,setValues]=useState<Record<string,string>>({...item?.properties,...Object.fromEntries((item?.links??[]).map(l=>[l.field,l.id]))}),a=useAction();
  return <form className="m-0 flex flex-col gap-4 rounded-2xl bg-shell p-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'noun/save',{id,revision:record?.revision??0,type:kind.id,version:kind.revision,reference,title,custodian:custodian||null,archived,values});await done();});}}><div className={row}><label className={field+wide}>Name<Input autoFocus required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label><label className={field}>Number<Input disabled={!!record} required maxLength={100} value={reference} onChange={e=>setReference(e.target.value)}/></label>
      <label className={field+wide}>Who can pick it<NativeSelect value={custodian} onChange={e=>setCustodian(e.target.value)}><option value="">Everybody here</option>{people.filter(p=>p.roles.includes('initiator')).map(p=><option key={p.actor} value={p.actor}>Only {p.name}</option>)}</NativeSelect></label></div>
    {kind.fields.length>0&&<div className={row}>{kind.fields.map(f=><label key={f.key} className={field+wide}>{f.label}{f.restricted?' (only administrators)':''}{f.kind==='relation'?<NativeSelect required={f.required} value={values[f.key]??''} onChange={e=>setValues({...values,[f.key]:e.target.value})}><option value="">{f.required?'Pick one':'None'}</option>{records.filter(r=>r.kind===f.target&&r.id!==id&&(!r.archived||r.id===values[f.key])).map(r=><option key={r.id} value={r.id}>{r.title} · {r.reference}</option>)}</NativeSelect>:
      <Input required={f.required} type={f.kind==='date'?'date':'text'} maxLength={500} value={values[f.key]??''} onChange={e=>setValues({...values,[f.key]:e.target.value})}/>}</label>)}</div>}
    {record&&<label className={tick}><Checkbox color="primary" checked={archived} onChange={e=>setArchived(e.target.checked)}/>We do not use it anymore</label>}<div className="flex gap-2"><Button type="submit" color="primary" disabled={a.busy||!title.trim()||!reference.trim()}>{record?'Save it':'Add it'}</Button><Button variant="ghost" onClick={close}>Cancel</Button></div>{a.notice}</form>;
}
