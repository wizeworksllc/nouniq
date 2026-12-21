import {Button,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {AlarmClock} from 'lucide-react';
import {useRef,useState} from 'react';
import {visibleQuestions,type DirectoryRecord,type Question} from '../intake.ts';
import {timeWords} from '../workflow-path.ts';
import {api,Feedback,useAction,useResource,type Run} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {AskField} from './intake.tsx';
import {field,Pic,RowItem,Rows,Sheet,Strip,Tag,when} from './parts.tsx';
import {Pick,Wait} from './sentence-fields.tsx';
import {row,SettingPage} from './setting-page.tsx';

type Schedule={id:string;definition:string;version:number;state:string;requester:string;next_at:string;minutes:number|null;revision:number;problem:string|null;last_run:string|null};
const states:Record<string,[string,'primary'|'neutral'|'error']>={active:['On','primary'],paused:['Off','neutral'],blocked:['Stopped','error'],finished:['Done','neutral']};
export function Schedules({base,go}:{base:string;go:Go}){
  const list=useResource<Schedule[]>(base+'schedules',10000),catalog=useResource<{services:{definition:string;version:number;questions:Question[]}[]}>(base+'request-catalog'),records=useResource<DirectoryRecord[]>(base+'records/initiator');
  const [title,setTitle]=useState(''),[minutes,setMinutes]=useState(1440),[first,setFirst]=useState(''),[again,setAgain]=useState('repeat'),[answers,setAnswers]=useState<Record<string,string>>({});
  const a=useAction(),id=useRef(crypto.randomUUID()),service=catalog.data?.services.find(s=>s.definition===title),short=again==='repeat'&&minutes<15;
  const create=()=>void a.act(async()=>{
    if(!service)return;
    await api(base+'schedules/create',{id:id.current,definition:title,version:service.version,first:new Date(first).toISOString(),minutes:again==='once'?null:minutes,answers});
    id.current=crypto.randomUUID();setTitle('');setAnswers({});setFirst('');await list.reload();changed();return 'The plan is on.';
  });
  return <SettingPage go={go} title="Requests that start by themselves" lead="For work that comes back: a check each month, a cleanup each week."><Feedback error={list.error||catalog.error||records.error}/>
    <Sheet label="Make a plan"><form className="m-0 flex flex-col gap-5" onSubmit={e=>{e.preventDefault();create();}}><div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 text-ask sm:text-band">Ask for <Pick label="What we ask for" value={title} change={v=>{setTitle(v);setAnswers({});}}><option value="">pick one</option>{catalog.data?.services.map(s=><option key={s.definition}>{s.definition}</option>)}</Pick>{' '}
        <Pick label="One time or again and again" value={again} change={setAgain}><option value="repeat">every</option><option value="once">one time</option></Pick>{again==='repeat'&&<Wait label="Time between two requests" minutes={minutes} change={setMinutes}/>}</div>
      {service&&<>{visibleQuestions(service.questions,answers).map(q=><AskField key={q.id} q={q} value={answers[q.id]??''} change={v=>setAnswers({...answers,[q.id]:v})} records={records.data}/>)}
        <div className={row}><label className={field}>The first time<Input type="datetime-local" required value={first} onChange={e=>setFirst(e.target.value)}/></label><Button type="submit" color="primary" disabled={a.busy||short||!first}>Make the plan</Button></div>
        <p className="m-0 text-sm text-muted">{short?'The shortest time between two requests is 15 minutes.':'You are the person who asks. It always uses the version that is live now, also when there is a new one.'}</p></>}</form>{a.notice}</Sheet>
    {list.data&&<Sheet title="Plans" id="plans">{!list.data.length&&<p className="m-0 text-muted">There are no plans yet.</p>}<Rows>{list.data.map(s=><Plan key={s.id+s.revision} base={base} s={s} reload={list.reload} go={go}/>)}</Rows></Sheet>}</SettingPage>;
}
function Plan({base,s,reload,go}:{base:string;s:Schedule;reload:()=>Promise<void>;go:Go}){
  const [next,setNext]=useState<string>(),a=useAction(),on=s.state==='active',[label,tone]=states[s.state]??[s.state,'neutral'];
  return <RowItem shape={<Pic text={s.definition}/>} title={s.definition} detail={[s.minutes===null?'One time':'Every '+timeWords(s.minutes).replace(/^1 /,''),'asked by '+s.requester,on&&'the next one '+when(s.next_at,true).replace('Today','today').replace('Tomorrow','tomorrow')].filter(Boolean).join(', ')+'.'}
    below={(s.problem||next!==undefined||a.error)&&<div className="flex flex-col gap-3">{s.problem&&<Strip icon={AlarmClock} tone="error">{s.problem}</Strip>}{next!==undefined&&<form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'schedules/reschedule',{id:s.id,revision:s.revision,next:new Date(next).toISOString()});await reload();});}}>
      <label className={field}>The next one<Input autoFocus required type="datetime-local" value={next} onChange={e=>setNext(e.target.value)}/></label><Button type="submit" color="primary" disabled={a.busy||!next}>Save it</Button><Button variant="ghost" onClick={()=>setNext(undefined)}>Cancel</Button></form>}{a.notice}</div>}>
    <Tag tone={tone}>{label}</Tag>{s.last_run&&<Button variant="ghost" size="sm" aria-label={'See the last request of '+s.definition} onClick={()=>go({role:'designer',view:'Requests',query:s.last_run!})}>The last one</Button>}
    {(on||s.state==='paused')&&next===undefined&&<Button variant="ghost" size="sm" aria-label={'Change the next time of '+s.definition} onClick={()=>setNext('')}>Change the time</Button>}
    {s.state!=='finished'&&<Button variant="outline" size="sm" disabled={a.busy} aria-label={(on?'Turn off ':'Turn on ')+s.definition} onClick={()=>void a.act(async()=>{await api(base+'schedules/change',{id:s.id,revision:s.revision,active:!on});await reload();changed();})}>{on?'Turn it off':'Turn it on'}</Button>}</RowItem>;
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
