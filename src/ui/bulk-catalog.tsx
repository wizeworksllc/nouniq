import { Fieldset, FieldsetLegend, Button, Checkbox, Collapse, CollapseContent, CollapseTitle, Input, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,useAction} from './common.tsx';

type Policy='retire'|'restore'|'review'|'audience';
type Preview={token:string;changes:{id:string;name:string;revision:number;open:number;before:string|boolean|null;after:string|boolean|null}[]};
type Item={id:string;definition:string;review_on:string|null;retired:boolean};
export function BulkCatalog({base,services,teams,refresh}:{base:string;services:Item[];teams:{id:string;name:string}[];refresh:()=>Promise<void>}){
  const [ids,setIds]=useState<string[]>([]),[policy,setPolicy]=useState<Policy>('retire'),[value,setValue]=useState('');
  const [preview,setPreview]=useState<Preview>(),[reason,setReason]=useState(''),a=useAction();
  const changed=preview?.changes.filter(c=>c.before!==c.after).length??0;
  function label(v:string|boolean|null){
    if(policy==='retire'||policy==='restore')return v?'Retired':'Available under current policy';
    if(policy==='audience')return v?teams.find(t=>t.id===v)?.name??'Workspace team':'All workspace requesters';
    return v||'No review date';
  }
  const body={ids,policy,value:value||null};
  return <Collapse><CollapseTitle>Update multiple services</CollapseTitle><CollapseContent><Fieldset><FieldsetLegend>Services to update</FieldsetLegend>
    {services.map(s=><label key={s.id}><Checkbox color="primary" checked={ids.includes(s.id)} disabled={a.busy||(!ids.includes(s.id)&&ids.length>=100)}
      onChange={e=>{setIds(e.target.checked?[...ids,s.id]:ids.filter(id=>id!==s.id));setPreview(undefined);}}/>{s.definition}{s.retired?' · Retired':''}{s.review_on?' · Review '+s.review_on:''}</label>)}</Fieldset>
    <label>Policy change<NativeSelect aria-label="Policy change" value={policy} disabled={a.busy} onChange={e=>{setPolicy(e.target.value as Policy);setValue('');setPreview(undefined);}}>
      <option value="retire">Retire services</option><option value="restore">Restore availability</option><option value="review">Set or clear review date</option>
      <option value="audience">Change requester audience</option></NativeSelect></label>
    {policy==='review'&&<label>New review date<Input type="date" disabled={a.busy} value={value} onChange={e=>{setValue(e.target.value);setPreview(undefined);}}/></label>}
    {policy==='audience'&&<label>New requester audience<NativeSelect aria-label="New requester audience" disabled={a.busy} value={value} onChange={e=>{setValue(e.target.value);setPreview(undefined);}}>
      <option value="">All workspace requesters</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></label>}
    <Button variant="outline" disabled={a.busy||!ids.length} onClick={()=>void a.act(async()=>{setPreview(await api<Preview>(base+'catalog/bulk-preview',body));})}>Preview service changes</Button>
    {preview&&<section aria-label="Service change preview"><h3>Service change preview</h3><ul>{preview.changes.map(c=><li key={c.id}><strong>{c.name}</strong>
      {' · '+label(c.before)+' → '+label(c.after)+' · '+c.open+' open workflows at preview'}</li>)}</ul>
      {changed>0?<><p>Availability changes apply to new starts, including calls from parent workflows. Existing runs retain their pinned definitions.</p>
        <label>Reason for service changes<Textarea maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <Button disabled={a.busy||!reason.trim()} onClick={()=>void a.act(async()=>{
          try{await api(base+'catalog/bulk-apply',{...body,token:preview.token,reason});}finally{setPreview(undefined);await refresh();}
          setReason('');setIds([]);return 'Updated '+changed+(changed===1?' service.':' services.');
        })}>Apply service changes</Button></>:<p>All selected services already have this setting.</p>}</section>}{a.notice}
  </CollapseContent></Collapse>;
}
