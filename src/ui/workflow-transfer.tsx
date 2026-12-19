import { Fieldset, FieldsetLegend, Button, Checkbox, Collapse, CollapseContent, CollapseTitle, FileInput, Input, NativeSelect } from '@wizeworks/silicaui-react';
import {StepDifferences} from './version-history.tsx';
import {orderedSteps,compareSteps} from '../version-comparison.ts';
import type {MergeChoice,UpdateItem} from '../package-update.ts';
import type {Definition} from '../definition.ts';
import {useState} from 'react';
import {api,useAction,useResource,Feedback,type Person} from './common.tsx';
import {readTransferFile,type SignedWorkflowFile,packageReferences,importedChildName,type WorkflowPackage} from '../workflow-package.ts';
export function WorkflowTransfer({base,workflows,people,reload}:{people:Person[];base:string;workflows:{definition:string;published:number|null}[];reload:()=>Promise<void>}){
  const [selected,setSelected]=useState(''),[file,setFile]=useState<WorkflowPackage>(),[name,setName]=useState('');
  type Comparison={revision:number;from:number;to:number;ready:boolean;token:string;items:UpdateItem[];retained:string[];bindings:{id:string;source:string;version:number;options:{name:string;version:number}[]}[]};
  const [bindings,setBindings]=useState<Record<string,string|null>>({});
  const [choices,setChoices]=useState<Record<string,MergeChoice>>({}),[publish,setPublish]=useState(false);
  const [review,setReview]=useState<{data:Comparison;file:SignedWorkflowFile;name:string;mappings:Record<string,string>;choices:Record<string,MergeChoice>;bindings:Record<string,string|null>}>();
  const [signature,setSignature]=useState<SignedWorkflowFile>();
  const [mappings,setMappings]=useState<Record<string,string>>({}),[imported,setImported]=useState<string[]>([]);
  const organization=useResource<{approvalGroups:{id:string;name:string;retired:boolean}[];teams:{id:string;name:string}[]}>(base+'organization');
  const teams=organization.data?.teams??[];
  const refs=file?.format==='nouniq.workflow.v2'?packageReferences(file):[];
  const updating=!!signature&&file?.format==='nouniq.workflow.v2'&&workflows.some(w=>w.definition===name);
  const preview=review&&review.file===signature&&review.name===name&&review.mappings===mappings?review.data:undefined;
  const needsReview=!preview||review?.choices!==choices||review?.bindings!==bindings;
  const action=useAction(),workflow=workflows.find(w=>w.definition===selected);
  function mapReference(key:string,value:string){
    setMappings({...mappings,[key]:value});setChoices({});setBindings({});setReview(undefined);setPublish(false);
  }
  return <Collapse><CollapseTitle>Import or export a workflow</CollapseTitle><CollapseContent>
    <label>Published workflow<NativeSelect aria-label="Published workflow" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a workflow</option>
    {workflows.filter(w=>w.published).map(w=><option key={w.definition} value={w.definition}>{w.definition} · version {w.published}</option>)}</NativeSelect></label>
    <Button disabled={action.busy||!workflow?.published} onClick={()=>void action.act(async()=>{
      const value=await api<WorkflowPackage|SignedWorkflowFile>(base+'workflows/export',{definition:selected,version:workflow!.published});
      const url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='nouniq-workflow-v'+workflow!.published+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    })}>Export workflow</Button>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      if(updating&&signature){
        if(needsReview||!preview){
          const data=await api<Comparison>(base+'workflows/package-preview',{name,package:signature,mappings,choices,bindings});
          setReview({data,file:signature,name,mappings,choices,bindings});return;
        }
        try{await api(base+'workflows/package-update',{name,package:signature,mappings,revision:preview.revision,token:preview.token,choices,bindings,publish});}
        catch(error){setReview(undefined);throw error;}
        setImported(publish?[]:preview.items.filter(i=>!i.published).map(i=>i.name));
        await reload();setReview(undefined);setFile(undefined);setSignature(undefined);setName('');
        return publish?'Package update published.':preview.items.length>1?'Package drafts updated.':'Draft updated. Review and publish it when ready.';
      }
      await api(base+'workflows/import',{name,package:signature??file,mappings});
      setImported(file?.format==='nouniq.workflow.v2'?[...file.dependencies.map((e,i)=>importedChildName(name,e.name,i)),name]:[]);await reload();setFile(undefined);setName('');
      return 'Imported as a draft. Review assignments and linked workflows before publishing.';
    });}}><label>Workflow package<FileInput aria-label="Workflow package" accept=".json,application/json" disabled={action.busy} onChange={e=>{
      const picked=e.currentTarget.files?.[0];e.currentTarget.value='';setFile(undefined);setName('');setMappings({});setImported([]);setSignature(undefined);setChoices({});setBindings({});setReview(undefined);setPublish(false);
      if(picked)void action.act(async()=>{if(picked.size>1048576)throw Error('Choose a workflow package up to 1 MiB.');
        const parsed=readTransferFile(JSON.parse(await picked.text()));setFile(parsed.workflow);setSignature(parsed.signed);setName(parsed.workflow.name.slice(0,93)+' (copy)');});
    }}/></label>
    {file && <><p>{file.name} · Published version {file.version} · {file.graph.nodes.length} steps</p>
    {signature && <p>Signed package · Key {signature.keyId}. The workspace verifies the publisher when you import.</p>}
    <label>Imported workflow name<Input aria-label="Imported workflow name" maxLength={100} required value={name} onChange={e=>{setName(e.target.value);setChoices({});setBindings({});setPublish(false);setReview(undefined);}}/></label>
    {file.format==='nouniq.workflow.v2' && <><Feedback error={organization.error}/>{file.dependencies.length>0 && <><h3>Included workflows</h3><ul>{file.dependencies.map(d=><li key={JSON.stringify([d.name,d.version])}>{d.name} · version {d.version}</li>)}</ul></>}
      {refs.map(r=><label key={r.key}>Destination {r.kind==='approvalGroup'?'approval group':r.kind} for {r.source}
        {r.kind==='group'?<Input required maxLength={36} value={mappings[r.key]??''} onChange={e=>mapReference(r.key,e.target.value)}/>:
        <NativeSelect required value={mappings[r.key]??''} onChange={e=>mapReference(r.key,e.target.value)}><option value="">Choose a destination</option>
          {(r.kind==='approvalGroup'?organization.data?.approvalGroups.filter(g=>!g.retired)??[]:r.kind==='team'?teams:people.filter(p=>p.roles.some(role=>role===r.kind)).map(p=>({id:p.actor,name:p.name}))).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
        </NativeSelect>}</label>)}</>}
    {updating&&preview&&<section aria-label="Package update comparison"><h3>Source version {preview.from} to {preview.to}</h3>
      {preview.bindings.map(binding=><label key={binding.id}>Destination for {binding.source} · source version {binding.version}
        <NativeSelect value={JSON.stringify(bindings[binding.id])??''} onChange={e=>{
          setBindings({...bindings,[binding.id]:JSON.parse(e.target.value)});setChoices({});setPublish(false);
        }}><option value="" disabled>Choose a destination</option><option value="null">Create a separate child workflow</option>
          {binding.options.map(o=><option key={o.name} value={JSON.stringify(o.name)}>{o.name} · previously source version {o.version}</option>)}
        </NativeSelect></label>)}
      {preview.items.map(item=><section key={item.name} aria-label={item.name+' changes'}>
        <h4>{item.name} · destination revision {item.nextRevision}</h4>
        {item.edited&&<p>This draft includes local edits.</p>}
        {item.before?<PackageDifferences before={item.before} after={item.after} people={people}/>:<p>New child workflow</p>}
        {item.conflicts.map(c=><Fieldset key={c.id}><FieldsetLegend>{c.field}</FieldsetLegend>
          <p>Local value · {JSON.stringify(c.local)??'Removed'}</p><p>Incoming value · {JSON.stringify(c.incoming)??'Removed'}</p>
          <label>Resolution for {c.field}<NativeSelect value={choices[c.id]??''} onChange={e=>{setChoices({...choices,[c.id]:e.target.value as MergeChoice});setPublish(false);}}>
            <option value="" disabled>Choose a value</option><option value="local">Keep local value</option><option value="incoming">Use incoming value</option>
          </NativeSelect></label></Fieldset>)}
        {item.issue&&<p role="alert">{item.issue}</p>}
      </section>)}
      {preview.retained.length>0&&<p>Earlier dependencies kept in the workspace · {preview.retained.join(', ')}</p>}
      {!needsReview&&preview.ready&&<label><Checkbox color="primary" checked={publish} onChange={e=>setPublish(e.target.checked)}/>Publish the reviewed revisions together</label>}
      </section>}
    <Button type="submit" disabled={!name.trim()||action.busy||refs.some(r=>!mappings[r.key])||(updating&&!needsReview&&!preview?.ready)}>
      {updating?(needsReview?'Preview package update':publish?'Apply and publish update':preview?.items.length===1?'Apply update to draft':'Apply update to drafts'):'Import as draft'}</Button></>}</form>{action.notice}{imported.length>0 && <section><h3>Review and publish in this order</h3><ol>{imported.map(n=><li key={n}>{n}</li>)}</ol></section>}</CollapseContent></Collapse>;
}

function PackageDifferences({before,after,people}:{before:Definition;after:Definition;people:Person[]}){
  let changes;
  try{changes=compareSteps(orderedSteps(before,true),orderedSteps(after));}
  catch{return <p>The current draft has an invalid graph. Open it in the builder to review its steps.</p>;}
  return <StepDifferences changes={changes} people={people} before="Current draft" after="Incoming workflow"/>;
}
