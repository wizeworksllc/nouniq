import {Fieldset,FieldsetLegend,NativeSelect} from '@wizeworks/silicaui-react';
import {sourceQuestion,type InputMapping} from '../child-inputs.ts';
import type {ChildRef,Definition} from '../definition.ts';
import type {Question} from '../intake.ts';
import {Feedback,useResource} from './common.tsx';

export function ChildInputs({base,child,parent,change}:{base:string;child:ChildRef;parent:Question[];change:(inputs:InputMapping[])=>void}){
  const versions=useResource<{version:number;graph:Definition}[]>(base+'versions?definition='+encodeURIComponent(child.definition)+'&published='+child.version);
  const start=versions.data?.find(v=>v.version===child.version)?.graph.nodes.find(n=>n.type==='start');
  if(versions.error)return <Feedback error={versions.error}/>;
  if(!start?.questions?.length)return null;
  return <Fieldset><FieldsetLegend>{child.definition} inputs</FieldsetLegend>
    {start.questions.map(q=>{
      const mapped=sourceQuestion(q.id,child.inputs),valid=parent.some(p=>p.id===mapped);
      return <label key={q.id}>{q.label}{q.required?' (required)':''}<NativeSelect aria-label={'Parent answer for '+q.label} value={valid?mapped!:''} onChange={e=>{
        const others=(child.inputs??[]).filter(m=>m.to!==q.id);
        change(e.target.value===q.id?others:[...others,{to:q.id,from:e.target.value||null}]);
      }}><option value="">{q.required?'Choose a parent answer':'No answer'}</option>
        {parent.filter(p=>!p.providerOnly||q.providerOnly).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</NativeSelect></label>;
    })}</Fieldset>;
}
