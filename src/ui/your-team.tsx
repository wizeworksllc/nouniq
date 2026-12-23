import {Button,NativeSelect} from '@wizeworks/silicaui-react';
import {Inbox} from 'lucide-react';
import {useEffect,useState} from 'react';
import {baseline,project,type DemandSeries} from '../forecast.ts';
import type {LoadPerson,TeamLoad} from '../team-load.ts';
import {api,Feedback} from './common.tsx';
import type {Frame} from './frame.tsx';
import {LoadBar,loadWords,useLoad} from './give.tsx';
import {Face,firstName,listOf,numberWords,RowItem,Rows,Sheet,Strip} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {loadTitle,useMove} from './stuck.tsx';
import {cut,Filter,ListTitle,TableBox,useAddress} from './table.tsx';
import {Dispatch,homeZone,Shifts,TeamHistory,TeamRoom} from './team-tools.tsx';

const hours=(minutes:number)=>{const h=Math.max(.5,Math.round(minutes/30)/2);return h+(h===1?' hour':' hours');};
function Note({p}:{p:LoadPerson}){
  if(!p.on)return <>Not at work</>;
  if(p.day&&p.booked!==null&&p.booked>p.day)return <strong className="font-semibold text-note-content">{hours(p.booked-p.day)} too much</strong>;
  if(p.load==='full')return <strong className="font-semibold text-note-content">Too much</strong>;
  if(p.late)return <strong className="font-semibold text-error">{p.late} late</strong>;
  return p.next?<span className="line-clamp-1">Next: {p.next}</span>:p.load==='room'?<>Has room</>:null;
}
export function YourTeam({base,w,section,go}:{base:string;w:Frame['w'];section:string;go:Frame['go']}){
  const load=useLoad(base),move=useMove(base,load),d=load.data,on=d?.people.filter(p=>p.on).length??0,waiting=d?.teams.filter(t=>t.waiting)??[],jobs=waiting.reduce((n,t)=>n+t.waiting,0),[giving,setGiving]=useState(0);
  const [f,set]=useAddress({find:'',team:'',at:'0'}),narrow=(patch:Partial<typeof f>)=>set({...patch,at:'0'});
  if(!d)return <div className="flex flex-col gap-stack"><ListTitle title="Your team"/><Feedback error={load.error} message={load.error?'':'One moment…'}/></div>;
  if(!d.teams.length||!d.people.length)return <div className="flex flex-col gap-stack"><ListTitle title="Your team"/><p className="m-0">You have no team yet. An administrator makes a team and puts people in it. Then you see here who has too much work.</p>{w.roles.includes('designer')&&<Button color="primary" className="self-start" onClick={()=>go({role:'designer',view:'People'})}>Make a team</Button>}</div>;
  const look=f.find.trim().toLowerCase(),found=d.people.filter(p=>(p.name+' '+p.skills.join(' ')).toLowerCase().includes(look)&&(!f.team||p.teams.includes(f.team))),shown=cut(found,Math.max(0,parseInt(f.at)||0),12);
  return <div className="flex flex-col gap-4"><ListTitle title="Your team" count={d.people.length} note={loadTitle(d)+' '+(move.go?'Move one job, and the work is fair again.':on===d.people.length?'Everybody is at work now.':numberWords(on)+' of '+d.people.length+(on===1?' is':' are')+' at work now.')}>{move.go&&<Button color="primary" disabled={move.busy} onClick={move.go}>Move {move.title} to {move.to}</Button>}</ListTitle>{move.notice}
    <TableBox label="Today" find="Search people" term={f.find} search={find=>narrow({find})} filtered={!!f.team} clear={()=>narrow({find:'',team:''})} page={shown.page} size={12} matched={found.length} turn={n=>set({at:String(n)})} filters={<Filter name="Team" value={f.team} change={team=>narrow({team})} options={d.teams.map(t=>[t.id,t.name] as const)}/>} empty={null}><Rows>{shown.rows.map(p=><RowItem wide key={p.actor} shape={<Face name={p.name}/>} title={p.name} detail={p.skills.join(', ')||p.teams.map(t=>d.teams.find(x=>x.id===t)?.name).filter(Boolean).join(', ')||undefined}>
      <span className="w-75 max-lg:w-40 max-md:min-w-0 max-md:flex-1"><LoadBar p={p}/></span><span className="min-w-28 text-base-content">{loadWords(p)}</span><span className="min-w-0 max-md:w-full md:w-56 md:text-right"><Note p={p}/></span></RowItem>)}</Rows></TableBox>
    {jobs>0&&<Strip icon={Inbox} actions={<Button color="paper" onClick={()=>{setGiving(giving+1);requestAnimationFrame(()=>document.getElementById('give-out')?.scrollIntoView({block:'start'}));}}>See who can take them</Button>}><p className="m-0"><strong>{numberWords(jobs)} {jobs===1?'job waits':'jobs wait'} in a team queue.</strong> {listOf(waiting.map(t=>t.name))} {waiting.length===1?'has':'have'} not taken {jobs===1?'it':'them'} yet.</p></Strip>}
    <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><NextWeek d={d} tenant={w.tenant} change={w.roles.includes('designer')?()=>go({role:'designer',view:'People'}):undefined}/><WhatNext base={base} teams={d.teams} open={()=>go({role:'manager',view:'Plan'})}/></div>
    <section aria-label="More about your team" className="m-0 flex flex-col gap-2"><div id="give-out" className="scroll-mt-4"><Fold key={giving} start={giving>0} title="Give out the jobs that wait"><Dispatch base={base} teams={d.teams} reload={load.reload}/></Fold></div>
      <Fold title="How full each team is" start={section==='Capacity'||section==='Team workload'}><TeamRoom base={base}/></Fold><Fold title="Shifts and skills"><Shifts base={base} teams={d.teams}/></Fold><Fold title="What changed in your teams"><TeamHistory base={base} teams={d.teams}/></Fold></section></div>;
}
// The number of people you need is your own choice. This computer remembers it.
function NextWeek({d,tenant,change}:{d:TeamLoad;tenant:string;change?:()=>void}){
  const key='nouniq.need.'+tenant,[need,setNeed]=useState(()=>Math.max(1,Math.min(20,Number(localStorage.getItem(key))||Math.min(2,d.people.length))));
  const days=d.week.map(day=>({day,date:new Date(day+'T00:00'),people:d.people.filter(p=>p.days.includes(day))})).filter((x,i)=>i<5||x.people.length>0),short=days.filter(x=>x.people.length<need);
  return <Sheet title="Next week" id="next-week" className="h-full"><label className="m-0 flex flex-wrap items-center gap-2 text-base font-normal text-muted">You need<NativeSelect size="sm" aria-label="People you need each day" className="field-shell w-auto font-semibold" value={need} onChange={e=>{setNeed(+e.target.value);try{localStorage.setItem(key,e.target.value);}catch{/* The choice stays until the page closes. */}}}>{Array.from({length:Math.max(d.people.length,need)},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</NativeSelect>{need===1?'person each day.':'people each day.'}</label>
    <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-5" aria-label="Who works on each day">{days.map(x=>{const few=need-x.people.length;return <li key={x.day} className={'flex min-h-32 min-w-0 flex-col gap-2 rounded-2xl border-2 p-3 '+(few>0?'border-warning bg-note':'border-transparent bg-base-200')}>
      <span className="font-semibold"><span className="sr-only">{x.date.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})}</span><span aria-hidden="true">{x.date.toLocaleDateString(undefined,{weekday:'short'})} {x.date.getDate()}</span></span>
      <span className="flex flex-wrap gap-1.5">{x.people.slice(0,6).map(p=><span key={p.actor} title={p.name}><Face name={p.name} size="xs"/><span className="sr-only">{p.name}</span></span>)}{x.people.length>6&&<span className="self-center text-sm">and {x.people.length-6} more</span>}</span>
      {few>0&&<span className="mt-auto text-sm font-semibold text-note-content">{x.people.length?few===1?'One person short':few+' people short':'Nobody works'}</span>}</li>;})}</ul>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{change&&<Button variant={short.length?'outline':'ghost'} color={short.length?undefined:'primary'} onClick={change}>Change shifts</Button>}
      <p className="m-0 min-w-0 flex-1 basis-60 text-sm text-muted">{d.people.every(p=>!p.planned)?'Nobody has shifts yet, so we count every working day.':d.people.some(p=>!p.planned)?listOf(d.people.filter(p=>!p.planned).map(p=>firstName(p.name)))+' have no shifts yet. We count every working day.':''}{change?'':' An administrator changes shifts.'}</p></div></Sheet>;
}
function WhatNext({base,teams,open}:{base:string;teams:TeamLoad['teams'];open:()=>void}){
  const [all,setAll]=useState<DemandSeries[]>(),[error,setError]=useState(''),ids=teams.slice(0,5).map(t=>t.id).join(',');
  useEffect(()=>{let live=true;Promise.all(ids.split(',').map(team=>api<DemandSeries>(base+'team-capacity/forecast?'+new URLSearchParams({team,zone:homeZone(),weeks:'12',days:'28'})))).then(r=>live&&setAll(r),e=>live&&setError((e as Error).message));return ()=>{live=false;};},[base,ids]);
  const plans=all?.map(s=>project(s,{...baseline,minutes:Math.min(1440,Math.max(1,s.effort?.median??60))})),sum=(pick:(p:NonNullable<typeof plans>[number])=>number)=>plans?.reduce((n,p)=>n+pick(p),0)??0;
  const week=Math.round(sum(p=>p.total)/4),left=Math.round(sum(p=>p.ending)),known=sum(p=>p.historical)>0,blind=!!all?.length&&all.every(s=>s.future.every(d=>!d.hours));
  return <Sheet title="What comes next" id="what-next" className="h-full"><Feedback error={error}/>{plans&&(known?<><p className="m-0">We think <strong className="font-semibold">{week<1?'less than one new job':week===1?'about one new job':'about '+week+' new jobs'} a week</strong> comes to your team.</p>
      <p className="m-0 text-muted">{blind?'We do not know the hours of your team yet.':left?'In four weeks '+(left===1?'one job is':left+' jobs are')+' still open.':'Your team has time for all of them.'} This is a guess from the last 12 weeks.</p></>:<p className="m-0 text-muted">We cannot guess yet. We need a few weeks of work first.</p>)}
    <Button variant="outline" className="mt-auto self-start" onClick={open}>See the plan</Button></Sheet>;
}
