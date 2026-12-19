import {Button,Collapse,CollapseContent,CollapseTitle,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,useAction,type Task,type Person} from './common.tsx';
import type {Organization} from './organization.tsx';

type Row=Organization['staffing'][number];
export function SharedLimits({base,people,data,reload}:{base:string;people:Person[];data:Organization;reload:()=>Promise<void>}){
  const [selected,select]=useState('');
  const providers=people.filter(p=>data.staffing.some(s=>s.actor===p.actor));
  const person=providers.find(p=>p.actor===selected)??providers[0];
  const rows=data.staffing.filter(s=>s.actor===person?.actor);
  if(!person||!rows.length)return null;
  return <Collapse><CollapseTitle>Shared provider limits</CollapseTitle><CollapseContent>
    <p>Set a single limit across all team queues. Existing assignments stay in place. Individually assigned work and manager approvals are separate.</p>
    <label>Provider across teams<NativeSelect value={person.actor} onChange={e=>select(e.target.value)}>
      {providers.map(p=><option value={p.actor} key={p.actor}>{p.name}{providers.some(q=>q.name===p.name&&q.actor!==p.actor)?' / '+p.actor:''}</option>)}
    </NativeSelect></label>
    <p>Teams / {rows.map(r=>data.teams.find(t=>t.id===r.team)?.name).join(', ')}</p>
    <Limits key={person.actor+'/'+rows[0].limit_revision} row={rows[0]} base={base} reload={reload}/>
  </CollapseContent></Collapse>;
}

function Limits({row,base,reload}:{row:Row;base:string;reload:()=>Promise<void>}){
  const [daily,day]=useState(String(row.daily)),[limit,cap]=useState(row.concurrent?.toString()??'');
  const a=useAction();
  const concurrent=limit===''?null:Number(limit);
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'organization/provider-limits',{actor:row.actor,daily:+daily,concurrent,revision:row.limit_revision});
    await reload();
  });}}>
    <div className="triage-controls">
      <label>Concurrent team tasks<Input type="number" placeholder="No shared limit" min={0} max={1000} value={limit} onChange={e=>cap(e.target.value)}/></label>
      <label>Daily forecast minutes<Input type="number" required min={1} max={1440} value={daily} onChange={e=>day(e.target.value)}/></label>
    </div>
    <small>Leave the task limit blank to remove it. Zero pauses new team assignments and excludes this provider from forecasts. Daily minutes cap the available shift time across teams.</small>
    <p role="status">Assigned across teams / {row.occupied} of {row.concurrent??'unlimited'} · Daily budget / {row.daily} minutes</p>
    {concurrent!==null&&concurrent<row.occupied&&<p>{row.occupied-concurrent} tasks over the proposed limit. Existing work can still be finished or released.</p>}
    <Button color="primary" type="submit" disabled={a.busy||row.daily===+daily&&row.concurrent===concurrent}>Save shared limits</Button>
    {a.notice}{a.error&&<Button type="button" variant="outline" onClick={()=>void reload()}>Reload providers</Button>}
  </form>;
}

export function HandlingTime({base,task,reload}:{base:string;task:Task;reload:()=>Promise<void>}){
  const [minutes,edit]=useState(task.effort?.minutes.toString()??'');
  const a=useAction();
  return <Collapse><CollapseTitle>Handling time{task.effort?.minutes?' / '+task.effort.minutes+' min':''}</CollapseTitle>
    <CollapseContent>
      <p>Record only your active time on this assignment. Saving replaces your total. Enter zero to clear it. Managers see aggregate handling times for completed tasks.</p>
      <form className="triage-controls" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
        await api(base+'team-queue/effort',{run:task.run,node:task.node,assignment:task.assignment_revision,
          revision:task.effort?.revision??0,minutes:+minutes});
        await reload();
      });}}>
        <label>Active minutes<Input type="number" required min={0} max={100000} value={minutes} onChange={e=>edit(e.target.value)}/></label>
        <Button type="submit" variant="outline" disabled={a.busy||!minutes||+minutes===(task.effort?.minutes??0)}>Save handling time</Button>
        {a.notice}{a.error&&<Button type="button" onClick={()=>void reload()}>Reload task</Button>}
      </form>
    </CollapseContent>
  </Collapse>;
}
