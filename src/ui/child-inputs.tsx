import {Fieldset,FieldsetLegend,NativeSelect} from '@wizeworks/silicaui-react';
import {sourceQuestion,type InputMapping} from '../child-inputs.ts';
import type {ChildRef,Definition} from '../definition.ts';
import type {Question} from '../intake.ts';
import {Feedback,useResource} from './common.tsx';
import {field} from './parts.tsx';

// The other workflow asks questions too. Here it gets its answers from the first request, so nobody types them again.
export function ChildInputs({base,child,parent,change}:{base:string;child:ChildRef;parent:Question[];change:(inputs:InputMapping[])=>void}){
  const versions=useResource<{version:number;graph:Definition}[]>(base+'versions?definition='+encodeURIComponent(child.definition)+'&published='+child.version);
  const start=versions.data?.find(v=>v.version===child.version)?.graph.nodes.find(n=>n.type==='start');
  if(versions.error)return <Feedback error={versions.error}/>;
  if(!start?.questions?.length)return null;
  return <Fieldset className="m-0 flex flex-col gap-4"><FieldsetLegend>Answers for “{child.definition}”</FieldsetLegend>{start.questions.map(q=>{
    const mapped=sourceQuestion(q.id,child.inputs),valid=parent.some(p=>p.id===mapped),others=(child.inputs??[]).filter(m=>m.to!==q.id);
    return <label key={q.id} className={field}>{q.label}<NativeSelect aria-label={'Where the answer comes from: '+q.label} value={valid?mapped!:''} onChange={e=>change(e.target.value===q.id?others:[...others,{to:q.id,from:e.target.value||null}])}>
      <option value="">{q.required?'Pick a question of this workflow':'No answer'}</option>{parent.filter(p=>!p.providerOnly||q.providerOnly).map(p=><option key={p.id} value={p.id}>The answer to: {p.label}</option>)}</NativeSelect></label>;
  })}</Fieldset>;
}
