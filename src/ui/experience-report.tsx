import {Button,Collapse,CollapseTitle,CollapseContent,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {DraftTotals} from '../draft-activity.ts';
import type {ExperienceRow} from '../experience.ts';
import {experienceCSV} from '../experience-export.ts';
import {Feedback,time,useResource} from './common.tsx';
import {DisplaySwitch,Numbers,ReportData} from './display.tsx';
import {Download} from 'lucide-react';

function duration(seconds:number|null){
  if(seconds===null)return 'No answer yet';
  if(seconds<60)return Math.round(seconds)+' sec';
  return seconds<3600?Math.round(seconds/60)+' min':(seconds/3600).toFixed(1)+' h';
}
function download(rows:ExperienceRow[],days:string){
  const url=URL.createObjectURL(new Blob([experienceCSV(rows,Number(days))],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='request-experience-'+days+'-days.csv';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const key=(r:ExperienceRow)=>JSON.stringify([r.channel,r.service]);
const channels:Record<string,string>={Workspace:'From your people',Portal:'From customers'};
const name=(r:ExperienceRow)=><>{r.service}<span className="block text-sm font-normal text-muted">{channels[r.channel]}</span></>;
// The exact numbers, for people who want them.
export function ExperienceReport({base,days,inspect,open:start=false}:{base:string;days:string;inspect:(run:string)=>void;open?:boolean}){
  const [open,toggle]=useState(start),[channel,choose]=useState(''),[term,search]=useState('');
  const report=useResource<ExperienceRow[]>(open?base+'experience/'+days:null,30000);
  const drafts=useResource<DraftTotals[]>(open?base+'draft-activity/'+days:null,30000);
  const visible=report.data?.filter(r=>(!channel||r.channel===channel)&&r.service.toLowerCase().includes(term.trim().toLowerCase()));
  return <Collapse open={start} onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>First answers, results and drafts</CollapseTitle><CollapseContent>{open&&<div className="flex flex-col gap-6">
    <div className="flex flex-wrap items-center gap-2.5"><NativeSelect className="w-auto" aria-label="Who asked" value={channel} onChange={e=>choose(e.target.value)}><option value="">Everybody who asks</option><option value="Workspace">Your people</option><option value="Portal">Customers</option></NativeSelect>
      <SearchInput className="min-w-0 flex-[0_1_20rem]" aria-label="Find a service" placeholder="Find a service" value={term} onValueChange={search}/>
      <Button variant="outline" disabled={!visible?.length||report.updating||!!report.error} onClick={()=>visible&&download(visible,days)}><Download size={18}/>Download the numbers</Button><DisplaySwitch/></div>
    <Feedback error={report.error||drafts.error}/>
    {report.updating?<p role="status" className="m-0">One moment…</p>:visible?.length===0?<p className="m-0 text-muted">No request matches.</p>:!!visible?.length&&<>
      <Numbers title="How fast is the first answer?" lead="From the ask to the first message, question, decision or finished job.">
        <ReportData columns={['Service','Asked','Got an answer','Half of them in','Nine of ten in','Still without an answer']} rows={visible.map(r=>({key:key(r),cells:[name(r),r.total,r.responded,duration(r.median),duration(r.p90),r.open_unanswered]}))}/></Numbers>
      {visible.map(r=>r.pending&&<Collapse ghost key={key(r)}><CollapseTitle>{r.open_unanswered} {r.open_unanswered===1?'waits':'wait'} for a first answer: {r.service}</CollapseTitle><CollapseContent>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{r.pending.map(p=><li key={p.run} className="flex flex-wrap items-center gap-3"><span>Asked {time(p.opened)}</span><Button size="sm" variant="outline" onClick={()=>inspect(p.run)}>Look at number {p.run.slice(0,8)}</Button></li>)}</ul>{r.open_unanswered>r.pending.length&&<p className="m-0 mt-2 text-muted">These are the {r.pending.length} oldest.</p>}</CollapseContent></Collapse>)}
      <Numbers title="How did it end?" lead="A happy person gave 4 or 5 of 5. We show it when three people or more told us.">
        <ReportData columns={['Service','Finished','Asked again','More work needed','Ratings','Happy','Easy, of 5']} rows={visible.map(r=>({key:key(r),cells:[name(r),r.closed,r.followed,r.rework,r.responses+' of '+r.closed,r.satisfied===null?'Too few':r.satisfied+'%',r.ease===null?'Too few':r.ease.toFixed(1)]}))}/></Numbers></>}
    {!term.trim()&&!drafts.updating&&drafts.data&&<Numbers title="Requests that people started to write" lead="A draft that nobody touched for 7 days is quiet.">
      <ReportData columns={['Who','Started','Sent','Thrown away','Open now','Quiet']} rows={drafts.data.filter(r=>!channel||r.channel===channel).map(r=>({key:r.channel,cells:[channels[r.channel]??r.channel,r.created,r.submitted,r.discarded,r.pending,r.inactive]}))}/></Numbers>}
  </div>}</CollapseContent></Collapse>;
}
