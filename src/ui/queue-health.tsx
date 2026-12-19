import {Button,Collapse,CollapseContent,CollapseTitle,Alert} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {ReportData} from './display.tsx';
import {Feedback,time,useResource} from './common.tsx';
import type {Queue} from '../queue-snapshot.ts';

export function QueueHealth({base,navigate}:{base:string;navigate:(tab:string)=>void}){
  const [open,setOpen]=useState(false);
  const {data,error,reload}=useResource<{queues:Queue[];observed_at:string;human_work:number;waiting_for_signal:number}>(open?base+'queue-health':null);
  const needs=data?.queues.filter(q=>q.blocked||q.expired_leases);
  return <Collapse onToggle={e=>setOpen(e.currentTarget.open)}><CollapseTitle>Queue health</CollapseTitle><CollapseContent>
    <Feedback error={error}/>
    {data&&<>
      <p>Checked {time(data.observed_at)} / {data.human_work} human tasks / {data.waiting_for_signal} waiting for a signal</p>
      {!!needs?.length&&<Alert color="warning">Review blocked work or expired leases in {needs.map(q=>q.queue).join(', ')}.</Alert>}
      {!!data.queues.length?<div className="report-table"><ReportData columns={['Queue','Outstanding','Due','Oldest due','Blocked','Expired leases','Paused','Retries']}
        caption={<>Wait time starts when work becomes eligible. A paused job is excluded from the due count.</>}
        rows={data.queues.map(q=>({key:q.queue,cells:[q.queue,q.outstanding,q.due,q.oldest_due_seconds===null?'None':q.oldest_due_seconds+' s',q.blocked,q.expired_leases,q.paused,q.retries]}))}/></div>:
        <p>No pending jobs.</p>}
    </>}
    <div className="buttons"><Button variant="outline" onClick={()=>void reload()}>Refresh queues</Button>
      <Button variant="link" onClick={()=>navigate('History')}>Inspect executions</Button></div>
  </CollapseContent></Collapse>;
}
