import { Fieldset, FieldsetLegend, Button, Checkbox, Collapse, CollapseContent, CollapseTitle, Input, NativeSelect } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,useResource,useAction,type Person} from './common.tsx';
import type {DirectoryRecord} from '../intake.ts';
import type {NounField} from '../noun-records.ts';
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

export function NounAdmin({base,people,records,refresh}:{base:string;people:Person[];records:DirectoryRecord[];refresh:()=>Promise<void>}){
  const schemas=useResource<Schema[]>(base+'noun-types');
  const [editingType,setEditingType]=useState(''),[editingRecord,setEditingRecord]=useState(''),[newType,setNewType]=useState('');
  const schema=schemas.data?.find(s=>s.id===editingType),existing=records.find(r=>r.id===editingRecord);
  const item=useResource<Item>(existing?base+'noun/designer/'+existing.id:null);
  const type=schemas.data?.find(s=>s.id===(existing?item.data?.type:newType));
  return <section className="data-panel"><h2>Workspace record types</h2><p>Define the fields and relationships for records your workspace uses in requests.</p>
    <Feedback error={schemas.error||item.error}/>{schemas.data&&<>
    <Collapse ghost><CollapseTitle>Manage record types</CollapseTitle><CollapseContent><label>Type to edit<NativeSelect aria-label="Type to edit" value={editingType} onChange={e=>setEditingType(e.target.value)}>
      <option value="">Create a type</option>{schemas.data.map(s=><option key={s.id} value={s.id}>{s.title} · Version {s.revision}</option>)}</NativeSelect></label>
      <TypeForm key={editingType+'/'+(schema?.revision??0)} base={base} schema={schema} saved={async id=>{await schemas.reload();setEditingType(id);setNewType(id);}}/></CollapseContent></Collapse>
    {schemas.data.length>0&&<Collapse ghost><CollapseTitle>Manage workspace records</CollapseTitle><CollapseContent>
      <label>Workspace record to edit<NativeSelect aria-label="Workspace record to edit" value={editingRecord} onChange={e=>setEditingRecord(e.target.value)}>
        <option value="">Create a record</option>{records.filter(r=>r.kind==='custom').map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}{r.archived?' · Archived':''}</option>)}</NativeSelect></label>
      {!existing&&<label>Record schema<NativeSelect aria-label="Record schema" value={newType} onChange={e=>setNewType(e.target.value)}>
        <option value="">Choose a type</option>{schemas.data.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</NativeSelect></label>}
      {type&&(!existing||item.data?.id===existing.id)&&<NounForm key={[type.id,type.revision,editingRecord,existing?.revision].join('/')} base={base} schema={type}
        item={existing?item.data:undefined} record={existing} records={records} people={people} saved={async id=>{await refresh();setEditingRecord(id);await item.reload();}}/>}</CollapseContent></Collapse>}</>}
  </section>;
}
function TypeForm({base,schema,saved}:{base:string;schema?:Schema;saved:(id:string)=>Promise<void>}){
  const [id]=useState(()=>schema?.id??crypto.randomUUID()),[title,setTitle]=useState(schema?.title??''),[fields,setFields]=useState<NounField[]>(schema?.fields??[]);
  const history=useResource<{version:number;title:string;fields:NounField[]}[]>(schema?base+'noun-types/'+schema.id:null);
  const action=useAction();
  function patch(key:string,settings:Partial<NounField>){setFields(fields.map(f=>f.key===key?{...f,...settings}:f));}
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
    await api(base+'noun-types/save',{id,revision:schema?.revision??0,title,fields});await saved(id);
  });}}><label>Type name<Input required maxLength={100} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    {schema&&<Collapse ghost><CollapseTitle>Schema versions</CollapseTitle><CollapseContent><Feedback error={history.error}/>{history.data?.map(v=><div key={v.version}>
      <h4>{v.title} · Version {v.version}</h4><ul>{v.fields.map(f=><li key={f.key}>{f.label} · {f.kind==='relation'?'Related '+f.target:f.kind} · {f.required?'Required':'Optional'}{f.restricted?' (administrators only)':''}</li>)}</ul>
    </div>)}</CollapseContent></Collapse>}
    {fields.map((f,i)=>{
      const old=schema?.fields.find(field=>field.key===f.key);
      return <Fieldset key={f.key}><FieldsetLegend>Field {i+1}</FieldsetLegend>
        <label>Field label<Input required maxLength={100} value={f.label} onChange={e=>patch(f.key,{label:e.target.value})}/></label>
        <label>Field type<NativeSelect aria-label="Field type" disabled={!!old} value={f.kind} onChange={e=>{
          const kind=e.target.value as NounField['kind'];patch(f.key,{kind,target:kind==='relation'?'asset':undefined});
        }}><option value="text">Text</option><option value="date">Date</option><option value="relation">Related record</option></NativeSelect></label>
        {f.kind==='relation'&&<label>Related category<NativeSelect aria-label="Related category" disabled={!!old} value={f.target} onChange={e=>patch(f.key,{target:e.target.value as NounField['target']})}>
          <option value="asset">Equipment</option><option value="place">Location</option><option value="custom">Workspace record</option></NativeSelect></label>}
        <label><Checkbox color="primary" disabled={!!schema&&!old?.required} checked={f.required} onChange={e=>patch(f.key,{required:e.target.checked})}/>Required field</label>
        <label><Checkbox color="primary" checked={!!f.restricted} disabled={!!old?.restricted}
          onChange={e=>patch(f.key,{restricted:e.target.checked})}/>Administrators only</label>
        {f.restricted&&<small>Hidden from requester search and details, including existing records. This restriction is permanent after publication.</small>}
        {!old&&<Button type="button" variant="ghost" onClick={()=>setFields(fields.filter(field=>field.key!==f.key))}>Remove field</Button>}
      </Fieldset>;
    })}
    <div className="buttons"><Button type="button" variant="outline" disabled={fields.length>=16} onClick={()=>{
      const n=Math.max(0,...fields.map(f=>Number(f.key.slice(1))))+1;
      setFields([...fields,{key:'f'+n,label:'',kind:'text',required:false}]);
    }}>Add record field</Button><Button type="submit" disabled={action.busy}>Publish record type</Button></div>{action.notice}
  </form>;
}
function NounForm({base,schema,item,record,records,people,saved}:{base:string;schema:Schema;item?:Item;record?:DirectoryRecord;records:DirectoryRecord[];people:Person[];saved:(id:string)=>Promise<void>}){
  const [id]=useState(()=>record?.id??crypto.randomUUID()),[reference,setRef]=useState(record?.reference??''),[title,setTitle]=useState(record?.title??'');
  const [custodian,setCustodian]=useState(record?.custodian??''),[archived,setArchived]=useState(record?.archived??false);
  const [values,setValues]=useState<Record<string,string>>({...item?.properties,...Object.fromEntries((item?.links??[]).map(l=>[l.field,l.id]))});
  const action=useAction();
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
    await api(base+'noun/save',{id,revision:record?.revision??0,type:schema.id,version:schema.revision,reference,title,custodian:custodian||null,archived,values});
    await saved(id);
  });}}><p>{schema.title} · {item&&item.version!==schema.revision?'Saving upgrades version '+item.version+' to '+schema.revision:'Version '+schema.revision}</p>
    <label>Workspace record reference<Input disabled={!!record} required maxLength={100} value={reference} onChange={e=>setRef(e.target.value)}/></label>
    <label>Workspace record name<Input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Visible to<NativeSelect aria-label="Visible to" value={custodian} onChange={e=>setCustodian(e.target.value)}><option value="">All workspace requesters</option>
      {people.filter(p=>p.roles.includes('initiator')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label>
    {schema.fields.map(f=><label key={f.key}>{f.label}{f.restricted?' (administrators only)':''}{f.required?'':' (optional)'}{f.kind==='relation'?
      <NativeSelect aria-label={f.label} required={f.required} value={values[f.key]??''} onChange={e=>setValues({...values,[f.key]:e.target.value})}><option value="">Choose a related record</option>
      {records.filter(r=>r.kind===f.target&&r.id!==id&&(!r.archived||r.id===values[f.key])).map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}</option>)}</NativeSelect>:
      <Input aria-label={f.label} required={f.required} type={f.kind==='date'?'date':'text'} maxLength={500} value={values[f.key]??''} onChange={e=>setValues({...values,[f.key]:e.target.value})}/>}</label>)}
    {record&&<label><Checkbox color="primary" checked={archived} onChange={e=>setArchived(e.target.checked)}/>Archive workspace record</label>}
    <Button type="submit" disabled={action.busy}>Save workspace record</Button>{action.notice}
  </form>;
}
