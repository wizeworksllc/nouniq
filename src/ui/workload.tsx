import {Button,Input} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,useAction,type Person} from './common.tsx';
import {changed} from './give.tsx';
import type {Organization} from './organization.tsx';
import {Face,field,listOf,RowItem,Rows,Sheet,span,Tag} from './parts.tsx';
import {row as line} from './setting-page.tsx';

type Row=Organization['staffing'][number];
// One limit for one person, over all the teams together.
export function SharedLimits({base,people,data,reload}:{base:string;people:Person[];data:Organization;reload:()=>Promise<void>}){
  const [open,setOpen]=useState(''),workers=people.flatMap(p=>{const rows=data.staffing.filter(s=>s.actor===p.actor);return rows.length?[{p,r:rows[0],team:rows.some(x=>x.work_slots!==null),teams:rows.map(x=>data.teams.find(t=>t.id===x.team)?.name??'')}]:[];});
  if(!workers.length)return null;
  return <Sheet title="How much one person can have" id="shared-limits" lead="This counts the jobs of all their teams together."><Rows>{workers.map(({p,r,team,teams})=><RowItem key={p.actor} shape={<Face name={p.name} size="sm"/>} title={p.name} detail={listOf(teams)+', '+span(r.daily)+' a day'} open={()=>setOpen(open===p.actor?'':p.actor)} label={'Change how much '+p.name+' can have'} below={open===p.actor&&<Limits key={r.limit_revision} r={r} base={base} done={async()=>{await reload();changed();setOpen('');}}/>}>
    <span>{r.occupied} {r.concurrent===null?(r.occupied===1?'job':'jobs')+(team?'. Only the team limits count':', no limit'):'of '+r.concurrent+' jobs'}</span>{r.concurrent===0?<Tag tone="warning">Gets no new jobs</Tag>:r.concurrent!==null&&r.occupied>=r.concurrent&&<Tag tone="warning">Full</Tag>}</RowItem>)}</Rows></Sheet>;
}
function Limits({r,base,done}:{r:Row;base:string;done:()=>Promise<void>}){
  const [daily,setDaily]=useState(String(r.daily/60)),[limit,setLimit]=useState(r.concurrent?.toString()??''),a=useAction(),concurrent=limit===''?null:Number(limit),minutes=Math.round(Number(daily)*60);
  return <form className="m-0 flex flex-col gap-3 rounded-2xl bg-shell p-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'organization/provider-limits',{actor:r.actor,daily:minutes,concurrent,revision:r.limit_revision});await done();});}}>
    <div className={line}><label className={field}>Jobs at the same time<Input type="number" min={0} max={1000} placeholder="No limit" value={limit} onChange={e=>setLimit(e.target.value)}/></label><label className={field}>Hours of work in one day<Input type="number" required min={.25} max={24} step={.25} value={daily} onChange={e=>setDaily(e.target.value)}/></label>
      <Button type="submit" color="primary" disabled={a.busy||!(minutes>0)||r.daily===minutes&&r.concurrent===concurrent}>Save it</Button></div>
    <p className="m-0 text-sm text-muted">{concurrent===0?'With zero, this person gets no new jobs.':concurrent!==null&&concurrent<r.occupied?'This person has '+r.occupied+' jobs now. They keep them, but get no new ones.':'Decisions and jobs that are for this person only do not count.'}</p>{a.notice}</form>;
}
