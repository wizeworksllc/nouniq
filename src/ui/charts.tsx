import {useState} from 'react';
import {Legend} from './parts.tsx';

type Day={day:string;first:number;second:number};
export const dayName=(value:string)=>new Date(value+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
const short=(n:number)=>new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1}).format(n);
// Two lines over days. Point at a day to read its numbers. The page also has the same numbers in a table.
export function LineChart({days,labels,summary}:{days:Day[];labels:[string,string];summary:string}){
  const [at,setAt]=useState<number>(),top=Math.ceil(Math.max(2,...days.flatMap(d=>[d.first,d.second]))/2)*2,x=(i:number)=>days.length>1?100*i/(days.length-1):50,y=(n:number)=>100-100*n/top;
  const line=(key:'first'|'second')=>days.map((d,i)=>x(i)+','+y(d[key])).join(' '),d=at===undefined?undefined:days[at];
  return <figure className="m-0 flex flex-col gap-2.5"><div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1"><Legend items={[['bg-warning',labels[0]],['bg-primary',labels[1]]]}/><span className="min-h-5 text-sm">{d&&<><strong className="font-semibold">{dayName(d.day)}</strong>: {labels[0]} {short(d.first)}, {labels[1].toLowerCase()} {short(d.second)}</>}</span></div>
    <div className="flex gap-2.5 pt-2 text-sm text-muted"><div aria-hidden="true" className="-my-2.5 flex flex-col justify-between text-right"><span>{short(top)}</span><span>{short(top/2)}</span><span>0</span></div>
      <div className="relative h-44 min-w-0 flex-1" onPointerMove={e=>{const box=e.currentTarget.getBoundingClientRect();setAt(Math.max(0,Math.min(days.length-1,Math.round((e.clientX-box.left)/box.width*(days.length-1)))));}} onPointerLeave={()=>setAt(undefined)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={summary} className="block size-full overflow-visible fill-none">
          {[0,50,100].map(n=><line key={n} x1="0" x2="100" y1={n} y2={n} vectorEffect="non-scaling-stroke" className="stroke-base-300"/>)}{d&&<line x1={x(at!)} x2={x(at!)} y1="0" y2="100" vectorEffect="non-scaling-stroke" className="stroke-line"/>}
          <polyline points={line('first')} vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinejoin="round" className="stroke-warning"/><polyline points={line('second')} vectorEffect="non-scaling-stroke" strokeWidth="2" strokeLinejoin="round" className="stroke-primary"/></svg>
        {d&&(['first','second'] as const).map(key=><span key={key} aria-hidden="true" className={'absolute size-2.5 -translate-1/2 rounded-full ring-2 ring-base-100 '+(key==='first'?'bg-warning':'bg-primary')} style={{left:x(at!)+'%',top:y(d[key])+'%'}}/>)}</div></div>
    {days.length>1&&<div aria-hidden="true" className="flex justify-between pl-8 text-sm text-muted"><span>{dayName(days[0].day)}</span><span>{dayName(days[days.length-1].day)}</span></div>}</figure>;
}
