import {Button} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {ratingSummary} from '../experience.ts';
import {Feedback,useResource} from './common.tsx';
import {ExperienceReport} from './experience-report.tsx';
import type {Frame} from './frame.tsx';
import {Heading,Pic,RowItem,Rows,Sheet} from './parts.tsx';
import {Period} from './time-goes.tsx';

type Summary=Awaited<ReturnType<typeof ratingSummary>>;
const bars=[['easy','Easy','bg-primary'],['okay','Okay','bg-line'],['hard','Hard','bg-warning']] as const;
const ratings=(n:number)=>n+(n===1?' rating':' ratings');

export function Ratings({base,go,open}:{base:string;go:Frame['go'];open:boolean}){
  const [days,setDays]=useState(30),{data,error}=useResource<Summary>(base+'ratings/'+days,60000),t=data?.total,top=t?Math.max(t.easy,t.okay,t.hard,1):1;
  const hard=data?.services.filter(s=>s.hard>0)??[],worst=hard.find(s=>s.hard*2>=s.ratings),mood=!t?'':t.easy*2>t.ratings?'Most people say it is easy.':t.hard*2>t.ratings?'Most people say it is hard.':'Some say easy, some say hard.';
  return <div className="flex flex-col gap-stack"><Heading title={!data?'What people say':t?mood+(worst&&t.easy*2>t.ratings?' “'+worst.service+'” is hard.':''):'Not enough people told us yet.'} lead={data&&(t?t.people+' people told us in the last '+days+' days.':'We show numbers when three people or more told us. So nobody can see who said what.')}><Period days={days} change={setDays}/></Heading>
    <Feedback error={error}/>
    {t&&<div className="grid items-stretch gap-4 lg:grid-cols-2"><Sheet title="How was it to get it?" id="how-was-it"><ul className="m-0 flex list-none flex-col gap-4 p-0 py-1">{bars.map(([key,label,paint])=><li key={key} className="flex items-center gap-3"><span className="w-12 flex-none">{label}</span><span className="flex min-w-0 flex-1 items-center gap-2.5"><span aria-hidden="true" className={'h-5.5 min-w-0.5 rounded-r-sm '+paint} style={{width:85*t[key]/top+'%'}}/><span>{t[key]}</span></span></li>)}</ul>
        <p className="m-0 text-muted">{t.satisfied} of {ratings(t.ratings)} say that the result is good.</p></Sheet>
      <Sheet title="Where “hard” comes from" id="where-hard">{hard.length?<Rows>{hard.map(s=><RowItem key={s.service} shape={<Pic text={s.service}/>} title={s.service} detail={s.hard+' of '+ratings(s.ratings)+' said hard.'}><Button variant="outline" aria-label={'See why '+s.service+' is hard'} onClick={()=>go({role:'manager',view:'Reports',query:s.service})}>See why</Button></RowItem>)}</Rows>:<p className="m-0 text-muted">Nobody said hard.</p>}</Sheet></div>}
    <ExperienceReport base={base} days={String(days)} open={open} inspect={run=>go({role:'manager',view:'',query:run})}/></div>;
}
