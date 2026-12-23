import {Button,Checkbox,Fieldset,FieldsetLegend,FileInput,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {Definition} from '../definition.ts';
import type {MergeChoice,UpdateItem} from '../package-update.ts';
import {compareSteps,orderedSteps} from '../version-comparison.ts';
import {importedChildName,packageReferences,readTransferFile,type SignedWorkflowFile,type WorkflowPackage} from '../workflow-package.ts';
import type {StudioData} from './builder.tsx';
import {api,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import type {Organization} from './organization.tsx';
import {BackLink,field,Heading,listOf,Sheet,tick} from './parts.tsx';
import {shortStep,type Names} from './steps.tsx';
import {Differences} from './version-history.tsx';

export async function saveCopy(base:string,definition:string,version:number){
  const value=await api<WorkflowPackage|SignedWorkflowFile>(base+'workflows/export',{definition,version}),url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='nouniq-workflow-v'+version+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  return 'The file is in your downloads. Another NounIQ workspace can bring it in.';
}

type Comparison={revision:number;from:number;to:number;ready:boolean;token:string;items:UpdateItem[];retained:string[];bindings:{id:string;source:string;version:number;options:{name:string;version:number}[]}[]};
type Checked={data:Comparison;file:SignedWorkflowFile;name:string;mappings:Record<string,string>;choices:Record<string,MergeChoice>;bindings:Record<string,string|null>};
const kinds:Record<string,string>={approvalGroup:'Group that decides',team:'Team',provider:'Person who does the work',manager:'Manager',group:'Microsoft group'};
// Bring in a workflow from another workspace. People and teams have different names there, so you pick who is who.
export function WorkflowTransfer({base,go}:{base:string;go:Go}){
  const studio=useResource<StudioData>(base+'studio'),organization=useResource<Organization>(base+'organization'),a=useAction(),people=studio.data?.people??[];
  const [file,setFile]=useState<WorkflowPackage>(),[signature,setSignature]=useState<SignedWorkflowFile>(),[name,setName]=useState(''),[mappings,setMappings]=useState<Record<string,string>>({});
  const [bindings,setBindings]=useState<Record<string,string|null>>({}),[choices,setChoices]=useState<Record<string,MergeChoice>>({}),[publish,setPublish]=useState(false),[checked,setChecked]=useState<Checked>(),[done,setDone]=useState<string[]>([]);
  const refs=file?.format==='nouniq.workflow.v2'?packageReferences(file):[],updating=!!signature&&file?.format==='nouniq.workflow.v2'&&!!studio.data?.drafts.some(d=>d.definition===name);
  const preview=checked&&checked.file===signature&&checked.name===name&&checked.mappings===mappings?checked.data:undefined,look=!preview||checked?.choices!==choices||checked?.bindings!==bindings;
  const names:Names={people,teams:organization.data?.teams??[],groups:organization.data?.approvalGroups??[]};
  const again=()=>{setChoices({});setBindings({});setChecked(undefined);setPublish(false);};
  const options=(kind:string)=>kind==='approvalGroup'?(organization.data?.approvalGroups??[]).filter(g=>!g.retired):kind==='team'?names.teams:people.filter(p=>p.roles.some(r=>r===kind)).map(p=>({id:p.actor,name:p.name}));
  // A person or a team that is here too is picked already. Everybody else has only a number in the file, so we show the step.
  const known=(r:{kind:string;source:string})=>r.kind==='group'?undefined:options(r.kind).find(o=>o.id===r.source);
  const stepOf=(source:string)=>{const all=file?[file,...(file.format==='nouniq.workflow.v2'?file.dependencies:[])].flatMap(e=>e.graph.nodes):[],s=all.find(n=>JSON.stringify(n).includes(JSON.stringify(source)));return s?shortStep(s):'a step';};
  function pick(picked?:File){
    setFile(undefined);setSignature(undefined);setName('');setMappings({});setDone([]);again();
    if(picked)void a.act(async()=>{
      if(picked.size>1048576)throw Error('This file is too big. The limit is 1 MB.');
      const read=readTransferFile(JSON.parse(await picked.text()));setFile(read.workflow);if(read.workflow.format==='nouniq.workflow.v2')setMappings(Object.fromEntries(packageReferences(read.workflow).filter(known).map(r=>[r.key,r.source])));setSignature(read.signed);setName(read.workflow.name.slice(0,93)+' (copy)');
    });
  }
  async function send(){
    if(updating&&signature){
      if(look||!preview){
        const data=await api<Comparison>(base+'workflows/package-preview',{name,package:signature,mappings,choices,bindings});
        setChecked({data,file:signature,name,mappings,choices,bindings});return;
      }
      try{await api(base+'workflows/package-update',{name,package:signature,mappings,revision:preview.revision,token:preview.token,choices,bindings,publish});}catch(e){setChecked(undefined);throw e;}
      setDone(publish?[]:preview.items.filter(i=>!i.published).map(i=>i.name));
    }else{
      await api(base+'workflows/import',{name,package:signature??file,mappings});
      setDone(file?.format==='nouniq.workflow.v2'?[...file.dependencies.map((e,i)=>importedChildName(name,e.name,i)),name]:[name]);
    }
    const live=updating&&publish;changed();await studio.reload();setFile(undefined);setSignature(undefined);setName('');again();
    return live?'The new version is live.':'It is here. Nobody sees it before you publish.';
  }
  return <div className="flex flex-col gap-stack"><BackLink onClick={()=>go({role:'designer',view:'Workflows'})}>Processes</BackLink><Heading title="Bring a workflow in." lead="Use a file from another NounIQ workspace. To make such a file, open a workflow and tap “Versions”."/><Feedback error={studio.error||organization.error}/>
    <Sheet label="The file"><form className="m-0 flex flex-col gap-5" onSubmit={e=>{e.preventDefault();void a.act(send);}}>
      <label className={field}>The file<FileInput accept=".json,application/json" disabled={a.busy||!studio.data||!organization.data} onChange={e=>{const picked=e.currentTarget.files?.[0];e.currentTarget.value='';pick(picked);}}/></label>
      {file&&<><p className="m-0">“{file.name}”, version {file.version}, {file.graph.nodes.length} steps.{file.format==='nouniq.workflow.v2'&&file.dependencies.length>0&&' It also brings '+listOf(file.dependencies.map(d=>'“'+d.name+'”'))+'.'}{signature&&' The file has a signature. We check it when you bring it in.'}</p>
        <label className={field}>Its name here<Input maxLength={100} required value={name} onChange={e=>{setName(e.target.value);again();}}/>{signature&&<small>Use the name of a workflow that you have, and this file changes that one.</small>}</label>
        {refs.length>0&&<div className="grid gap-4 sm:grid-cols-2">{refs.map(r=>{const map=(value:string)=>{setMappings({...mappings,[r.key]:value});again();};return <label key={r.key} className={field}>{kinds[r.kind]??r.kind} for {stepOf(r.source)}{r.kind==='group'?<Input required maxLength={36} value={mappings[r.key]??''} onChange={e=>map(e.target.value)}/>:
          <NativeSelect required value={mappings[r.key]??''} onChange={e=>map(e.target.value)}><option value="">Pick one</option>{options(r.kind).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</NativeSelect>}</label>;})}</div>}
        {updating&&preview&&<section aria-label="What changes" className="m-0 flex flex-col gap-4"><h2 className="m-0 text-section font-semibold">From version {preview.from} to version {preview.to}</h2>
          {preview.bindings.map(b=><label key={b.id} className={field}>“{b.source}”, version {b.version}, is here<NativeSelect value={JSON.stringify(bindings[b.id])??''} onChange={e=>{setBindings({...bindings,[b.id]:JSON.parse(e.target.value)});setChoices({});setPublish(false);}}><option value="" disabled>Pick one</option><option value="null">A new workflow</option>
            {b.options.map(o=><option key={o.name} value={JSON.stringify(o.name)}>{o.name}</option>)}</NativeSelect></label>)}
          {preview.items.map(item=><section key={item.name} aria-label={'Changes in '+item.name} className="m-0 flex flex-col gap-3"><h3 className="m-0 font-semibold">{item.name}</h3>{item.edited&&<p className="m-0 text-muted">Somebody changed it here too.</p>}
            {item.before?<FileChanges before={item.before} after={item.after} names={names}/>:<p className="m-0">This one is new here.</p>}
            {item.conflicts.map(c=><Fieldset key={c.id} className="m-0 flex flex-col gap-2"><FieldsetLegend>{c.field}</FieldsetLegend><p className="m-0 wrap-anywhere">Here: {JSON.stringify(c.local)??'nothing'}. In the file: {JSON.stringify(c.incoming)??'nothing'}.</p>
              <label className={field}>Which one do you keep?<NativeSelect aria-label={'Which one do you keep for '+c.field} value={choices[c.id]??''} onChange={e=>{setChoices({...choices,[c.id]:e.target.value as MergeChoice});setPublish(false);}}><option value="" disabled>Pick one</option><option value="local">The one from here</option><option value="incoming">The one from the file</option></NativeSelect></label></Fieldset>)}
            {item.issue&&<p role="alert" className="m-0 text-error">{item.issue}</p>}</section>)}
          {preview.retained.length>0&&<p className="m-0 text-muted">These stay in your workspace: {preview.retained.join(', ')}.</p>}
          {!look&&preview.ready&&<label className={tick}><Checkbox color="primary" checked={publish} onChange={e=>setPublish(e.target.checked)}/>Make all of it live now</label>}</section>}
        <Button type="submit" color="primary" className="self-start" disabled={!name.trim()||a.busy||refs.some(r=>!mappings[r.key])||updating&&!look&&!preview?.ready}>{updating?look?'Show me what changes':publish?'Change it and make it live':'Change it':'Bring it in'}</Button></>}</form>{a.notice}
      {done.length>0&&<div className="flex flex-col items-start gap-2"><p className="m-0 font-semibold">{done.length===1?'Look at it, then publish it:':'Look at them and publish them, in this order:'}</p>{done.map((n,i)=><Button key={n} variant="link" color="primary" className="p-0" onClick={()=>go({role:'designer',view:'Build',query:n})}>{done.length>1&&i+1+'. '}{n}</Button>)}</div>}</Sheet></div>;
}
function FileChanges({before,after,names}:{before:Definition;after:Definition;names:Names}){
  let changes;
  try{changes=compareSteps(orderedSteps(before,true),orderedSteps(after));}catch{return <p className="m-0">The workflow here has steps that do not fit together. Open it first and repair it.</p>;}
  return <Differences changes={changes} names={names} before="Here" after="In the file"/>;
}
