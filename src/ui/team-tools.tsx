import {Button,Checkbox,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {deadlineZones} from '../definition.ts';
import {priorityNames} from '../priority.ts';
import type {DispatchPlan} from '../team-dispatch.ts';
import {api,Feedback,time,useAction,useResource} from './common.tsx';
import {ReportData} from './display.tsx';
import {changed} from './give.tsx';
import {listOf} from './parts.tsx';
import {describe,status,type Staff} from './staffing.tsx';

type Team={id:string;name:string};
export const homeZone=()=>{const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;return (deadlineZones as readonly string[]).includes(zone)?zone:'UTC';};
export function PickTeam({teams,value,change,disabled,label='Team'}:{teams:Team[];value:string;change:(id:string)=>void;disabled?:boolean;label?:string}){
  return teams.length>1?<label className="m-0 flex items-center gap-2.5">{label}<NativeSelect className="w-auto" disabled={disabled} value={value} onChange={e=>change(e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></label>:null;
}
const line='flex flex-wrap items-end gap-3';

// The computer shows who can take which job. Nothing moves until the manager says so.
export function Dispatch({base,teams,reload}:{base:string;teams:(Team&{waiting:number})[];reload:()=>Promise<void>}){
  const [selected,choose]=useState(''),[plan,setPlan]=useState<DispatchPlan>(),[left,leave]=useState<string[]>([]),a=useAction();
  const team=selected||(teams.find(t=>t.waiting)??teams[0]).id,chosen=plan?.changes.filter(t=>!left.includes(t.run))??[];
  // A job that stays out frees a place for the next one.
  const after=(item:DispatchPlan['changes'][number])=>left.includes(item.run)?'It stays':(item.after-plan!.changes.slice(0,plan!.changes.indexOf(item)).filter(t=>t.provider===item.provider&&left.includes(t.run)).length)+' of '+item.slots;
  return <><p className="m-0 text-muted">We look at skills, shifts and how much each person has. You see the list first.</p>
    <div className={line}><PickTeam teams={teams} value={team} disabled={a.busy} change={id=>{choose(id);setPlan(undefined);}}/><Button variant={plan?'outline':'solid'} color={plan?undefined:'primary'} disabled={a.busy} onClick={()=>void a.act(async()=>{leave([]);setPlan(undefined);setPlan(await api<DispatchPlan>(base+'team/dispatch-preview',{team}));})}>{plan?'Look again':'Show me who can do what'}</Button></div>{a.notice}
    {plan&&<>{plan.unmatched.length>0&&<p className="m-0">{plan.blocked.skills} {plan.blocked.skills===1?'job needs':'jobs need'} a skill that nobody at work has{': '+plan.unmatched.join('; ')}.</p>}{plan.blocked.shared+plan.blocked.full>0&&<p className="m-0">{plan.blocked.shared+plan.blocked.full} {plan.blocked.shared+plan.blocked.full===1?'job must':'jobs must'} wait, because the people who can do them have enough work.</p>}
      {!plan.changes.length?<p role="status" className="m-0">{plan.more?'Nobody has room now. Set how many jobs each person can have first.':'No jobs wait for this team.'}</p>:<><ReportData columns={['Job','Who gets it','How much it matters','Jobs after that','Give it']} rows={plan.changes.map(item=>({key:item.run,cells:[<>{item.definition}<span className="block text-sm font-normal text-muted">Number {item.run.slice(0,8)}{item.required_skills.length?'. Needs '+item.required_skills.join(', '):''}</span></>,item.name,priorityNames[item.priority],after(item),
          <Checkbox color="primary" aria-label={'Give '+item.definition+' '+item.run.slice(0,8)+' to '+item.name} checked={!left.includes(item.run)} disabled={a.busy} onChange={e=>leave(e.target.checked?left.filter(id=>id!==item.run):[...left,item.run])}/>]}))}/>
        {plan.more&&<p className="m-0">More jobs wait. They stay in the team queue.</p>}
        <div className={line}><Button color="primary" disabled={a.busy||!chosen.length} onClick={()=>void a.act(async()=>{try{await api(base+'team/dispatch-apply',{team,token:plan.token,selected:chosen.map(t=>t.run)});changed();return chosen.length===1?'One job has an owner now.':chosen.length+' jobs have an owner now.';}finally{setPlan(undefined);await reload();}})}>{chosen.length===1?'Give out this job':'Give out these '+chosen.length+' jobs'}</Button>
          <Button variant="ghost" color="primary" disabled={a.busy} onClick={()=>leave(left.length?[]:plan.changes.map(t=>t.run))}>{left.length?'Pick all':'Pick none'}</Button></div></>}</>}</>;
}

type Capacity={id:string;name:string;providers:number;configured:number;slots:number|null;tasks:number;unclaimed:number};
export function TeamRoom({base}:{base:string}){
  const {data,error}=useResource<Capacity[]>(base+'team-capacity',15000);
  return <><Feedback error={error}/>{data&&<ReportData columns={['Team','Open jobs','Nobody took','People','Room for jobs','How full']} rows={data.map(r=>({key:r.id,cells:[r.name,r.tasks,r.unclaimed,r.providers,r.configured===r.providers?r.slots??0:'Set for '+r.configured+' of '+r.providers+' people',
    !r.providers?'Nobody is in it':r.configured<r.providers?'Not known':r.slots?Math.round(r.tasks*100/r.slots)+'%':r.tasks?'Too full':'Empty']}))}/>}<p className="m-0 text-muted">An administrator sets how many jobs a person can have at the same time.</p></>;
}

type Member=Staff&{daily:number;occupied:number;concurrent:number|null;assigned:number;name:string};
export function Shifts({base,teams}:{base:string;teams:Team[]}){
  const [selected,choose]=useState(''),team=selected||teams[0].id,{data,error}=useResource<Member[]>(base+'team-capacity/roster?team='+team,30000);
  const room=data?.reduce((n,s)=>n+(s.on_shift?Math.max(0,Math.min((s.work_slots??0)-s.assigned,(s.concurrent??Infinity)-s.occupied)):0),0)??0;
  return <><div className={line}><PickTeam teams={teams} value={team} change={choose}/></div><Feedback error={error}/>
    {data&&<><p className="m-0">{data.filter(s=>s.on_shift).length} of {data.length} {data.length===1?'person is':'people are'} at work now. {data.every(s=>s.work_slots===null)?'Nobody set how many jobs each person can have. So we cannot count the room.':'They have room for '+room+' more '+(room===1?'job.':'jobs.')}</p>
      <ReportData columns={['Person','When they work','Jobs in this team','Jobs in all teams','Skills']} rows={data.map(s=>({key:s.actor,cells:[s.name,<>{s.staffing.off.includes(s.today)?'Free today':s.on_shift?'At work now':'Not at work now'}<span className="block text-sm text-muted">{s.staffing.shifts.length?s.staffing.shifts.map(describe).join('; ')+'. '+s.staffing.zone:'No shifts, so always'}</span></>,
        s.assigned+(s.work_slots===null?'':' of '+s.work_slots),<>{s.occupied}{s.concurrent===null?'':' of '+s.concurrent}<span className="block text-sm text-muted">{Math.round(s.daily/6)/10} hours a day</span></>,
        s.skills.length?s.skills.map(skill=><span key={skill} className="block">{skill}{Object.hasOwn(s.staffing.expires,skill)&&<span className="text-sm text-muted"> {status(s.staffing.expires[skill],s.today)}, {s.staffing.expires[skill]}</span>}</span>):'None yet']}))}/>
      <CheckDays key={team} team={team} base={base} skills={[...new Set(data.flatMap(s=>s.skills))].sort()}/></>}</>;
}
export function Skills({all,picked,change,legend,hint}:{all:string[];picked:string[];change:(next:string[])=>void;legend:string;hint?:string}){
  return all.length?<Fieldset><FieldsetLegend>{legend}</FieldsetLegend>{hint&&<p className="m-0 text-sm text-muted">{hint}</p>}<div className="flex flex-wrap gap-x-5 gap-y-2">{all.map(s=><label key={s} className="m-0 inline-flex items-center gap-2"><Checkbox color="primary" disabled={!picked.includes(s)&&picked.length>=16} checked={picked.includes(s)} onChange={e=>change(e.target.checked?[...picked,s]:picked.filter(t=>t!==s))}/>{s}</label>)}</div></Fieldset>:null;
}
type Check={day:string;instant:string;skipped:boolean;slots:number;names:string[]};
function CheckDays({team,base,skills}:{team:string;base:string;skills:string[]}){
  const [day,start]=useState(new Date().toISOString().slice(0,10)),[at,setAt]=useState('09:00'),[zone,setZone]=useState(homeZone),[days,setDays]=useState('14'),[tags,match]=useState<string[]>([]),[min,setMin]=useState('1'),[gaps,filter]=useState(false),[query,review]=useState('');
  const params=new URLSearchParams({team,day,time:at,zone,days});tags.forEach(s=>params.append('skill',s));
  const current=params.toString(),{data,error,reload}=useResource<Check[]>(query&&query===current?base+'team-capacity/plan?'+query:null),ready=!!day&&!!at&&Number.isInteger(+min)&&+min>=1&&+min<=10000,rows=data??[],short=rows.filter(r=>!r.skipped&&r.slots<+min);
  return <section aria-label="Are enough people there?" className="m-0 flex flex-col gap-3 rounded-box bg-base-200 p-panel"><h3 className="m-0 text-ask font-semibold">Are enough people there?</h3><p className="m-0 text-muted">Pick one time. We look at that time on each day.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><label className="m-0">From<Input type="date" value={day} onChange={e=>start(e.target.value)}/></label><label className="m-0">At<Input type="time" value={at} onChange={e=>setAt(e.target.value)}/></label>
      <label className="m-0">Where<NativeSelect value={zone} onChange={e=>setZone(e.target.value)}>{deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label><label className="m-0">For<NativeSelect value={days} onChange={e=>setDays(e.target.value)}>{[7,14,28,90].map(n=><option key={n} value={n}>{n} days</option>)}</NativeSelect></label>
      <label className="m-0">Room for jobs<Input type="number" min={1} max={10000} value={min} onChange={e=>setMin(e.target.value)}/></label></div>
    <Skills legend="They must know" all={skills} picked={tags} change={match}/>
    <div><Button variant="outline" disabled={!ready} onClick={()=>query===current?void reload():review(current)}>Look at these days</Button></div><Feedback error={error}/>
    {ready&&query===current&&data&&<><p role="status" className="m-0">{short.length?short.length+' of '+rows.filter(r=>!r.skipped).length+' days do not have enough room.':'Every day has enough room.'}{rows.some(r=>r.skipped)?' On some days the clock changes, and this time does not exist.':''}</p>
      {short.length>0&&<label className="m-0 inline-flex items-center gap-2"><Checkbox color="primary" checked={gaps} onChange={e=>filter(e.target.checked)}/>Only days with a problem</label>}
      <ReportData columns={['Day','Who is there','Room for jobs','Enough?']} rows={(gaps&&short.length?short:rows).map(r=>({key:r.day,cells:[new Date(r.day+'T00:00').toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}),listOf(r.names)||'Nobody',r.slots,r.skipped?'This time does not exist':r.slots<+min?'No, '+(+min-r.slots)+' too few':'Yes']}))}/></>}</section>;
}

type Change={skills?:string[];seq:string;occurred_at:string;event:string;member:string;editor:string;slots:string|null};
export function TeamHistory({base,teams}:{base:string;teams:Team[]}){
  const [selected,setTeam]=useState(''),[days,setDays]=useState('30'),[page,setPage]=useState(0),team=selected||teams[0].id;
  const {data,error}=useResource<{rows:Change[];more:boolean}>(base+'team-capacity/history?'+new URLSearchParams({team,days,page:String(page)}));
  const what=(r:Change)=>r.event==='team.capacity_changed'?(r.slots===null?'Can have any number of jobs':'Can have '+r.slots+(r.slots==='1'?' job':' jobs')):r.event==='team.member_added'?'Joined the team':r.event==='team.member_removed'?'Left the team':'Shifts or skills changed';
  return <><div className={line}><PickTeam teams={teams} value={team} change={id=>{setTeam(id);setPage(0);}}/><label className="m-0">Show<NativeSelect value={days} onChange={e=>{setDays(e.target.value);setPage(0);}}>{['7','30','90'].map(n=><option key={n} value={n}>Last {n} days</option>)}</NativeSelect></label></div><Feedback error={error}/>
    {data&&(data.rows.length?<ReportData columns={['When','Who','What changed','Skills','Who changed it']} rows={data.rows.map(r=>({key:r.seq,cells:[time(r.occurred_at),r.member,what(r),r.skills?r.skills.join(', ')||'None':'',r.editor]}))}/>:<p className="m-0 text-muted">Nothing changed in these days.</p>)}
    {(page>0||data?.more)&&<nav aria-label="More changes" className="flex gap-2"><Button variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Back</Button><Button variant="outline" disabled={!data?.more} onClick={()=>setPage(page+1)}>More</Button></nav>}</>;
}
