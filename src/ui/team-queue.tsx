import {Button,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {Hand} from 'lucide-react';
import {useEffect,useState} from 'react';
import {priorityNames} from '../priority.ts';
import {api,Feedback,pageFrom,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {dueWords,Heading,isLate,Pic,RowItem,Rows,Sheet,span,Strip,Tag,when} from './parts.tsx';
import {writeRoute} from './workspace-route.ts';

type Job={run:string;node:string;assignment_revision:number;definition:string;request_type:string|null;team:string;priority:number;due_at:string|null;queued_at:string;room:number|null;minutes:number|null;fits:boolean};
type Queue={rows:Job[];page:number;matched:number;total:number;fitting:number;free:number|null;off:boolean;unskilled:number;teams:string[]};
const jobs=(n:number)=>n+(n===1?' job':' jobs');
const about:Record<string,string>={asset:'About a thing',place:'About a place',custom:'About something we keep'};
// Half an hour is exact enough for a plan.
function freeWords(minutes:number){
  if(minutes<60)return minutes+' free minutes';
  const h=Math.floor(minutes/30)/2;return h+(h===1?' free hour':' free hours');
}

export function TeamQueue({base,target:linked,go}:{base:string;target:string;go:Go}){
  const [term,setTerm]=useState(''),[urgent,setUrgent]=useState(false),[team,setTeam]=useState(''),[index,setIndex]=useState(0),[target,setTarget]=useState(linked);
  const params=new URLSearchParams({target,page:String(index),term,urgent:String(urgent),team}),a=useAction();
  const {data,error,reload,updating}=useResource<Queue>(base+'team-page?'+params,true,base),at=pageFrom(data?.page,index,updating);
  useEffect(()=>{if(linked&&data)document.getElementById('team-queue')?.focus();},[linked,!!data]);
  const take=(t:Job)=>void a.act(async()=>{
    try{await api(base+'team-queue/claim',{run:t.run,node:t.node,revision:t.assignment_revision});}
    catch(e){await reload();throw e;}
    window.dispatchEvent(new Event('nouniq-changed'));go({role:'provider',view:'',query:t.run});
  });
  const fit=data?.rows.filter(t=>t.fits)??[],rest=data?.rows.filter(t=>!t.fits)??[],full=data?.rows[0]?.room===0,narrowed=!!term||urgent||!!team;
  const title=!data?'Team queue':data.free!==null&&data.fitting?'You have '+freeWords(data.free)+'. '+(data.fitting===1?'This job fits.':'These '+data.fitting+' jobs fit.'):
    data.total?jobs(data.total)+(data.total===1?' waits':' wait')+' for your team.':'Nothing waits for your team.';
  const lead=!data?undefined:data.off?'You are not at work now, so we show no jobs.':!data.teams.length?'You are not in a team yet. A manager can add you.':data.total?'Nobody has them yet. Take one and it moves to your work.':'Good. Look again later.';
  const list=(rows:Job[])=><Rows>{rows.map(t=><RowItem wide key={t.run} shape={<Pic text={t.definition} kind={t.request_type}/>} title={t.definition} detail={[about[t.request_type??''],data!.teams.length>1?t.team:'',dueWords(t.due_at),'Number '+t.run.slice(0,8)].filter(Boolean).join('. ')}>
    {(t.priority>=2||isLate(t.due_at))&&<Tag tone={t.priority>2||isLate(t.due_at)?'error':'warning'}>{t.priority>=2?priorityNames[t.priority]:'Late'}</Tag>}
    {t.minutes!==null&&<span className="text-base-content md:min-w-28">{span(t.minutes)}</span>}<span className="max-md:mr-auto md:min-w-28">{when(t.queued_at,true)}</span>
    <Button variant="outline" disabled={a.busy||t.room===0} aria-label={'Take '+t.definition+', number '+t.run.slice(0,8)} onClick={()=>take(t)}>Take it</Button></RowItem>)}</Rows>;
  const pages=data&&data.matched>10&&<nav className="flex flex-wrap items-center gap-2 pt-2" aria-label="More jobs"><Button variant="outline" disabled={!at} onClick={()=>{setIndex(at-1);document.getElementById('team-queue')?.focus();}}>Back</Button>
    <Button variant="outline" disabled={(at+1)*10>=data.matched} onClick={()=>{setIndex(at+1);document.getElementById('team-queue')?.focus();}}>More</Button><span className="text-sm text-muted">{data.page*10+1} to {data.page*10+data.rows.length} of {data.matched}</span></nav>;
  return <div className="flex flex-col gap-stack"><Heading id="team-queue" title={title} lead={lead}>
      {data&&data.teams.length>1&&!target&&<NativeSelect aria-label="Team" value={team} onChange={e=>{setTeam(e.target.value);setIndex(0);}}><option value="">All your teams</option>{data.teams.map(n=><option key={n}>{n}</option>)}</NativeSelect>}
      {data?.teams.length===1&&<Tag>{data.teams[0]}</Tag>}</Heading>
    <Feedback error={error}/>{a.notice}
    {full&&<Strip icon={Hand} role="status"><p className="m-0"><strong>You have enough work now.</strong> Finish a job or give one back. Then you can take a new one.</p></Strip>}
    {target?<Button variant="ghost" color="primary" className="self-start" onClick={()=>{
        const url=new URL(location.href);url.searchParams.delete('q');writeRoute(url,true);setTarget('');}}>See all jobs of your team</Button>:
      data&&(data.total>6||narrowed)&&<div className="flex flex-wrap gap-2"><SearchInput className="min-w-0 flex-[0_1_22rem]" maxLength={256} aria-label="Find in the team queue" placeholder="Find a kind of job, a team or a number" value={term} onValueChange={v=>{setTerm(v);setIndex(0);}}/>
        <Button variant={urgent?'solid':'outline'} color={urgent?'neutral':undefined} aria-pressed={urgent} onClick={()=>{setUrgent(!urgent);setIndex(0);}}>High or urgent</Button>
        {narrowed&&<Button variant="ghost" color="primary" onClick={()=>{setTerm('');setUrgent(false);setTeam('');setIndex(0);}}>Show everything</Button>}</div>}
    {data&&!data.matched&&(target||data.total>0)&&<Sheet><p className="m-0 text-muted">{target?'Somebody took this job, or it is done.':'No job matches.'}</p></Sheet>}
    {fit.length>0&&<Sheet title="Good for you" id="good-for-you" lead="You know how to do these, and they fit in your day.">{list(fit)}{!rest.length&&pages}</Sheet>}
    {rest.length>0&&<Sheet title={fit.length?'Also waiting':undefined} label={fit.length?undefined:'Jobs that wait'} id="also-waiting" lead={fit.length?'These need more time, or we do not know yet how long they take.':undefined}>{list(rest)}{pages}</Sheet>}
    {!!data?.unskilled&&<p className="m-0 text-muted">{data.unskilled===1?'One more job needs a skill':data.unskilled+' more jobs need a skill'} that you do not have yet. A manager can add a skill for you.</p>}</div>;
}
