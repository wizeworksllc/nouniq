import {Button,Card,CardBody,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {TimeRow,timeReport} from '../time-report.ts';
import {Feedback,useResource} from './common.tsx';
import type {Frame} from './frame.tsx';
import {MoreNumbers} from './service-report.tsx';
import {Heading,Legend,Pic,Sheet,Strip} from './parts.tsx';

type Report=Awaited<ReturnType<typeof timeReport>>;
type Part=[label:string,seconds:number];
// One unit for the whole page, so a person can compare two numbers.
const units=[[864e2,'day'],[3600,'hour'],[60,'minute']] as const;
const unitFor=(seconds:number)=>units.find(([size])=>seconds>=size)??units[2];
const amount=(seconds:number,size:number)=>{const n=seconds/size;return n>0&&n<.1?'less than 0.1':String(Math.round(n*10)/10);};
const words=(seconds:number,[size,name]:typeof units[number])=>{const n=amount(seconds,size);return n+' '+name+(n==='1'?'':'s');};
const waits=(r:TimeRow):Part[]=>([['A manager says yes',r.decision],['Somebody takes it',r.unclaimed],['The person answers a question',r.answer],['The planned day comes',r.planned],['Other steps and systems',r.other]] as Part[]).filter(p=>p[1]>=1).sort((a,b)=>b[1]-a[1]);
export const periods=[7,14,30,90];
export function Period({days,change,label='Show'}:{days:number;change:(n:number)=>void;label?:string}){
  return <label className="m-0 flex items-center gap-2.5 text-base font-normal text-muted"><span className="max-sm:sr-only">{label}</span><NativeSelect value={days} onChange={e=>change(Number(e.target.value))}>{periods.map(n=><option key={n} value={n}>Last {n} days</option>)}</NativeSelect></label>;
}

export function TimeGoes({base,query,section,w,go}:{base:string;query:string;section:string;w:Frame['w'];go:Frame['go']}){
  const [days,setDays]=useState(30),[picked,pick]=useState(query),{data,error}=useResource<Report>(base+'time-report/'+days,60000);
  const rows=data?.services??[],r=rows.find(x=>x.definition===picked)??rows[0],top=Math.max(...rows.map(x=>x.total),1),unit=unitFor(top),list=r?waits(r):[],waiting=r?r.total-r.held:0,most=Math.max(...list.map(p=>p[1]),1);
  const yes=data?.decided.find(d=>d.definition===r?.definition),inspect=(run:string)=>go({role:'manager',view:'',query:run});
  return <div className="flex flex-col gap-stack"><Heading title={r?'“'+r.definition+'” takes '+words(r.total,unit)+'. We work on it for '+amount(r.held,unit[0])+'.':'Where time goes'} lead={data&&!rows.length?'No request was finished in these '+days+' days.':undefined}><Period days={days} change={n=>setDays(n)}/></Heading>
    <Feedback error={error}/>
    {r&&<div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,2.15fr)_minmax(0,1fr)]"><Sheet title={'Average '+unit[1]+'s from ask to done'} id="ask-to-done" actions={<Legend items={[['bg-primary','Somebody has it'],['bg-warning','Waiting']]}/>}>
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 md:-mx-3.5">{rows.map(x=><li key={x.definition}><Button variant={x===r?'solid':'ghost'} color={x===r?'shell':undefined} aria-pressed={x===r} onClick={()=>pick(x.definition)} className="flex h-auto w-full flex-col items-stretch gap-2.5 rounded-2xl px-3.5 py-3.5 text-left leading-snug font-normal whitespace-normal">
            <span className="flex items-center gap-3"><Pic text={x.definition} size="sm"/><span className="min-w-0 flex-1 font-semibold wrap-anywhere">{x.definition}</span><span className="font-semibold">{words(x.total,unit)}</span></span>
            <span aria-hidden="true" className="flex h-5 gap-0.5" style={{width:Math.max(4,90*x.total/top)+'%'}}><span className="min-w-1 bg-primary" style={{flex:x.held}}/><span className="min-w-1 rounded-r-sm bg-warning" style={{flex:x.total-x.held}}/></span>
            <span className="text-sm text-muted">{amount(x.held,unit[0])} somebody has it, {amount(x.total-x.held,unit[0])} waiting. {x.done===1?'One request':x.done+' requests'}.</span></Button></li>)}</ul></Sheet>
      <Card role="region" data-theme="dark" aria-labelledby="waits-for" className="side border-0 max-md:-mx-page max-md:rounded-none"><CardBody className="gap-5 px-page py-panel md:px-panel"><div><h2 id="waits-for" className="m-0 text-section font-semibold text-balance">What “{r.definition}” waits for</h2><p className="mt-1.5 mb-0 text-muted">{words(waiting,unit)} of waiting, on average</p></div>
          {list.length?<ul className="m-0 flex list-none flex-col gap-4 p-0">{list.map(([label,seconds])=><li key={label}><span className="flex items-baseline justify-between gap-4"><span>{label}</span><strong className="flex-none font-semibold">{words(seconds,unit)}</strong></span><span aria-hidden="true" className="mt-2 block h-2.5 rounded-r-sm bg-warning" style={{width:Math.max(2,100*seconds/most)+'%'}}/></li>)}</ul>:<p className="m-0">It does not wait.</p>}</CardBody></Card></div>}
    {yes&&yes.total>=10&&yes.yes===yes.total&&<Strip actions={w.roles.includes('designer')&&<Button color="paper" onClick={()=>go({role:'designer',view:'Workflows',query:yes.definition})}>Change the workflow</Button>}><p className="m-0"><strong>You said yes to all {yes.total}.</strong> “{yes.definition}” waits for your yes every time. Does it need one?</p></Strip>}
    <MoreNumbers base={base} days={String(days)} inspect={inspect} section={section}/></div>;
}
