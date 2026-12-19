import {Button,Checkbox,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,useAction} from './common.tsx';
import {field,tick,when} from './parts.tsx';
import {row,wide} from './setting-page.tsx';

type Policy='retire'|'restore'|'review'|'audience';
type Preview={token:string;changes:{id:string;name:string;revision:number;open:number;before:string|boolean|null;after:string|boolean|null}[]};
type Item={id:string;definition:string;review_on:string|null;retired:boolean};
// Change one setting for many workflows. First you see what changes, then you say yes.
export function BulkCatalog({base,services,teams,refresh}:{base:string;services:Item[];teams:{id:string;name:string}[];refresh:()=>Promise<void>}){
  const [ids,setIds]=useState<string[]>([]),[policy,setPolicy]=useState<Policy>('review'),[value,setValue]=useState(''),[plan,setPlan]=useState<Preview>(),[reason,setReason]=useState(''),a=useAction();
  const n=plan?.changes.filter(c=>c.before!==c.after).length??0,body={ids,policy,value:value||null};
  const say=(v:string|boolean|null)=>policy==='retire'||policy==='restore'?v?'not used':'people can ask':policy==='audience'?v?teams.find(t=>t.id===v)?.name??'one team':'everybody':v?when(v+'T12:00'):'no date';
  return <div className="flex flex-col gap-5 pt-3"><Fieldset className="m-0 flex flex-col gap-2.5"><FieldsetLegend>Which ones</FieldsetLegend><div className="grid max-h-80 gap-2.5 overflow-y-auto p-1 sm:grid-cols-2">{services.map(s=><label key={s.id} className={tick}><Checkbox color="primary" checked={ids.includes(s.id)} disabled={a.busy||!ids.includes(s.id)&&ids.length>=100} onChange={e=>{setIds(e.target.checked?[...ids,s.id]:ids.filter(id=>id!==s.id));setPlan(undefined);}}/>{s.definition}{s.retired?' (not used)':''}</label>)}</div></Fieldset>
    <div className={row}><label className={field+wide}>What changes<NativeSelect value={policy} disabled={a.busy} onChange={e=>{setPolicy(e.target.value as Policy);setValue('');setPlan(undefined);}}><option value="review">The day to check it again</option><option value="audience">Who can ask</option><option value="retire">Nobody uses them anymore</option><option value="restore">People can ask for them again</option></NativeSelect></label>
      {policy==='review'&&<label className={field}>Day<Input type="date" disabled={a.busy} value={value} onChange={e=>{setValue(e.target.value);setPlan(undefined);}}/></label>}
      {policy==='audience'&&<label className={field+wide}>Who can ask<NativeSelect disabled={a.busy} value={value} onChange={e=>{setValue(e.target.value);setPlan(undefined);}}><option value="">Everybody here</option>{teams.map(t=><option key={t.id} value={t.id}>Only {t.name}</option>)}</NativeSelect></label>}
      <Button variant="outline" disabled={a.busy||!ids.length} onClick={()=>void a.act(async()=>{setPlan(await api<Preview>(base+'catalog/bulk-preview',body));})}>Show me what changes</Button></div>
    {plan&&<section aria-label="What changes" className="m-0 flex flex-col gap-4 rounded-2xl bg-shell p-4"><ul className="m-0 flex flex-col gap-1 pl-5">{plan.changes.map(c=><li key={c.id}><strong>{c.name}</strong>: {c.before===c.after?'already '+say(c.after):say(c.before)+' → '+say(c.after)}{c.open?'. '+c.open+' open now':''}</li>)}</ul>
      {n>0?<><p className="m-0 text-muted">Open requests go on like before.</p><form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();void a.act(async()=>{try{await api(base+'catalog/bulk-apply',{...body,token:plan.token,reason});}finally{setPlan(undefined);await refresh();}setReason('');setIds([]);return n===1?'We changed one.':'We changed '+n+'.';});}}>
        <label className={field+wide}>Why?<Input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label><Button type="submit" color="primary" disabled={a.busy||!reason.trim()}>Change {n===1?'it':'these '+n}</Button></form></>:<p className="m-0">Nothing changes.</p>}</section>}{a.notice}</div>;
}
