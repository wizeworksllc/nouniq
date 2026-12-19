import { Button, Collapse, CollapseContent, CollapseTitle, Input, NativeSelect } from '@wizeworks/silicaui-react';
import {useRef,useState} from 'react';
import {api,Feedback,time,useAction,useResource,type Run} from './common.tsx';
import {AnswerInput} from './intake.tsx';
import {visibleQuestions,type Question,type DirectoryRecord} from '../intake.ts';

type Schedule={id:string;definition:string;version:number;state:string;requester:string;next_at:string;minutes:number|null;revision:number;problem:string|null;last_run:string|null};
export function Schedules({base}:{base:string}){
  const list=useResource<Schedule[]>(base+'schedules',true),catalog=useResource<{services:{definition:string;version:number;questions:Question[]}[]}>(base+'request-catalog');
  const records=useResource<DirectoryRecord[]>(base+'records/initiator');
  const [title,setTitle]=useState(''),[minutes,setMinutes]=useState('1440'),[first,setFirst]=useState(''),[answers,setAnswers]=useState<Record<string,string>>({});
  const [frequency,setFrequency]=useState('repeat');
  const action=useAction(),id=useRef(crypto.randomUUID()),service=catalog.data?.services.find(s=>s.definition===title);
  return <section className="data-panel"><h2>Scheduled requests</h2><Feedback error={list.error||catalog.error||records.error}/>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();if(!service)return;void action.act(async()=>{
      await api(base+'schedules/create',{id:id.current,definition:title,version:service.version,first:new Date(first).toISOString(),minutes:frequency==='once'?null:Number(minutes),answers});
      id.current=crypto.randomUUID();setTitle('');setAnswers({});await list.reload();return 'Schedule created.';
    });}}><label>Service to schedule<NativeSelect aria-label="Service to schedule" value={title} onChange={e=>{setTitle(e.target.value);setAnswers({});}}>
      <option value="">Choose a published service</option>{catalog.data?.services.map(s=><option key={s.definition}>{s.definition}</option>)}</NativeSelect></label>
      {service && <><p>Each occurrence starts version {service.version} with you as the requester.</p>
      {visibleQuestions(service.questions,answers).map(q=><AnswerInput key={q.id} q={q} value={answers[q.id]??''}
        change={v=>setAnswers({...answers,[q.id]:v})} records={records.data}/>)}
      <label>First start in your time zone<Input aria-label="First start in your time zone" type="datetime-local" required value={first} onChange={e=>setFirst(e.target.value)}/></label>
      <label>Frequency<NativeSelect aria-label="Frequency" value={frequency} onChange={e=>setFrequency(e.target.value)}><option value="repeat">Repeat on an interval</option><option value="once">Run once</option></NativeSelect></label>
      {frequency==='repeat' && <label>Repeat every (minutes)<Input aria-label="Repeat every (minutes)" type="number" min={15} max={525600} required value={minutes} onChange={e=>setMinutes(e.target.value)}/></label>}
      <Button type="submit" disabled={action.busy}>Create schedule</Button></>}</form>{action.notice}
      {list.data?.map(s=><article className="row" key={s.id}><div><h3>{s.definition}</h3><p>{s.state} · {s.minutes===null?'One-time start':'Every '+s.minutes+' minutes'} · {s.requester}</p>
        {s.state==='active' && <p>Next start · {time(s.next_at)}</p>}{s.problem && <p>{s.problem}</p>}{s.last_run && <small>Last request · {s.last_run}</small>}</div>
        {s.state!=='finished' && <div>{(s.state==='active'||s.state==='paused') && <ChangeStart key={s.revision} schedule={s} base={base} refresh={list.reload}/>}
        <Button disabled={action.busy} onClick={()=>void action.act(async()=>{await api(base+'schedules/change',{id:s.id,revision:s.revision,active:s.state!=='active'});await list.reload();})}>
          {s.state==='active'?'Pause schedule':'Resume schedule'}</Button></div>}</article>)}</section>;
}

function ChangeStart({base,schedule,refresh}:{base:string;schedule:Schedule;refresh:()=>Promise<void>}){
  const [next,setNext]=useState('');const action=useAction();
  return <Collapse ghost><CollapseTitle>Change next start</CollapseTitle><CollapseContent><form onSubmit={e=>{e.preventDefault();void action.act(async()=>{
    await api(base+'schedules/reschedule',{id:schedule.id,revision:schedule.revision,next:new Date(next).toISOString()});
    await refresh();
  });}}><label>New start in your time zone<Input required type="datetime-local" value={next} onChange={e=>setNext(e.target.value)}/></label>
    <Button type="submit" variant="outline" disabled={action.busy||!next}>Save next start</Button>{action.notice}</form></CollapseContent></Collapse>;
}

export function RescheduleTimer({base,run,reload}:{base:string;run:Run;reload:()=>Promise<void>}){
  const [open,setOpen]=useState(false),[next,setNext]=useState(''),[reason,setReason]=useState(''),[version,setVersion]=useState('');
  const action=useAction(),key=useRef(crypto.randomUUID());
  if(!run.timer_revision||!run.wake_at)return null;
  return <div>{open?<form className="m-0 mt-2 flex flex-col gap-3" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
    const date=new Date(next);if(!Number.isFinite(date.getTime()))throw Error('Pick a time.');
    await api(base+'reschedule-timer',{run:run.run,node:run.workflow_node,expected:version,id:key.current,resumeAt:date.toISOString(),reason});
    setOpen(false);setNext('');setReason('');await reload();return 'We changed the time.';
  });}}>
    <div className="grid gap-3 sm:grid-cols-2"><label className="m-0">When must it go on?<Input required type="datetime-local" value={next} onChange={e=>setNext(e.target.value)}/></label>
      <label className="m-0">Why?<Input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label></div>
    {version!==run.timer_revision&&<p role="alert" className="m-0">Somebody changed the time while you wrote. Look at the new time first.</p>}
    <div className="flex flex-wrap gap-2.5"><Button type="submit" color="primary" disabled={action.busy||version!==run.timer_revision||!next||!reason.trim()}>Save the time</Button>
      <Button type="button" variant="outline" onClick={()=>setOpen(false)}>Go back</Button></div></form>:
    <Button variant="outline" className="mt-2" onClick={()=>{setVersion(run.timer_revision!);key.current=crypto.randomUUID();setOpen(true);}}>Change the time</Button>}{action.notice}</div>;
}
