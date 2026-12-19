import {DisplaySwitch,ReportData} from './display.tsx';
import { Button, Collapse, CollapseContent, CollapseTitle, NativeSelect } from '@wizeworks/silicaui-react';
import { useState } from 'react';
import type { Definition, Step } from '../definition.ts';
import { compareSteps, orderedSteps } from '../version-comparison.ts';
import { Feedback, useResource, type Person } from './common.tsx';

type Publication={version:number;graph:Definition};
type Props={
  base:string;title:string;published?:number|null;steps:Step[];people:Person[];
  restore:(steps:Step[])=>void;
};

export function VersionHistory({base,title,published,steps,people,restore}:Props) {
  const versions=useResource<Publication[]>(base+'versions?definition='+encodeURIComponent(title)+'&published='+(published??0));
  const [from,setFrom]=useState<number>(),[to,setTo]=useState('draft');
  const original=versions.data?.find(v=>v.version===from);
  const target=versions.data?.find(v=>String(v.version)===to);
  const changes=original && compareSteps(orderedSteps(original.graph),target?orderedSteps(target.graph):steps);
  const targetLabel=target?'Version '+target.version:'Current draft';
  return <Collapse ghost className="version-history"><CollapseTitle>Published versions</CollapseTitle><CollapseContent>
    <Feedback error={versions.error}/>
    {versions.data?.length===0 && <p>Publish the first version to start its history.</p>}
    {versions.data?.map(v=><div className="row" key={v.version}>
      <span>Version {v.version} · {v.graph.nodes.length} steps</span>
      <div className="buttons"><Button color="primary" variant="outline" aria-pressed={from===v.version}
        onClick={()=>{setFrom(v.version);setTo('draft');}}>Compare version {v.version}</Button>
        <Button color="primary" variant="outline" onClick={()=>restore(orderedSteps(v.graph))}>Use version {v.version} in draft</Button></div>
    </div>)}
    {original && changes && <section className="data-panel version-comparison" aria-label="Version comparison">
      <h2>Compare version {original.version}</h2>
      <label>Compare with<NativeSelect value={to} onChange={e=>setTo(e.target.value)}>
        <option value="draft">Current draft (including unsaved edits)</option>
        {versions.data?.filter(v=>v.version!==original.version).map(v=><option key={v.version} value={v.version}>Version {v.version}</option>)}
      </NativeSelect></label>
      <StepDifferences changes={changes} people={people} before={'Version '+original.version} after={targetLabel}/>
    </section>}
  </CollapseContent></Collapse>;
}

export function StepDifferences({changes,people,before,after}:{
  changes:ReturnType<typeof compareSteps>;people:Person[];before:string;after:string;
}) {
  function display(key:string,value?:string) {
    if(value===undefined) return '—';
    if(key!=='Assigned to') return value;
    const person=people.find(p=>p.actor===value);
    if(!person) return value;
    return people.some(p=>p.actor!==value && p.name===person.name)?person.name+' ('+value+')':person.name;
  }
  return <>
    <p role="status">{changes.length?changes.length+' '+(changes.length===1?'step differs':'steps differ'):'No differences'}</p>
    {changes.length>0&&<DisplaySwitch/>}
    {changes.map(s=><div className="step-comparison" key={s.id}><h3>{s.status} · Step {s.position} · {s.name}</h3>
      <ReportData columns={['Setting',before,after]} rows={s.fields.map(f=>({
        key:f.key,cells:[f.label,display(f.key,f.before),display(f.key,f.after)]}))}/>
    </div>)}
  </>;
}
