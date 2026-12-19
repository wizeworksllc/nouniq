import { Button, Collapse, CollapseContent, CollapseTitle, NativeSelect } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {priorityNames} from '../priority.ts';
import {api,useAction,type Run} from './common.tsx';

export function RequestPriority({base,run,reload}:{base:string;run:Run;reload:()=>Promise<void>}){
  const [priority,setPriority]=useState(run.priority??1);
  const action=useAction();
  return <Collapse ghost><CollapseTitle>{priorityNames[run.priority??1]} priority</CollapseTitle><CollapseContent>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      try{await api(base+'priority',{run:run.run,priority,revision:run.priority_revision});}finally{await reload();}
    });}}>
      <label>Request priority<NativeSelect aria-label="Request priority" value={priority} onChange={e=>setPriority(Number(e.target.value))}>
        {priorityNames.map((name,i)=><option key={name} value={i}>{name}</option>)}</NativeSelect></label>
      <Button type="submit" disabled={action.busy||priority===run.priority}>Save priority</Button>{action.notice}
    </form></CollapseContent></Collapse>;
}
