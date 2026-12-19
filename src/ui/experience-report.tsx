import {Button,Collapse,CollapseTitle,CollapseContent,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {DraftTotals} from '../draft-activity.ts';
import type {ExperienceRow} from '../experience.ts';
import {experienceCSV} from '../experience-export.ts';
import {Feedback,time,useResource} from './common.tsx';
import {ReportData} from './display.tsx';

function duration(seconds:number|null){
  if(seconds===null)return 'No response yet';
  if(seconds<60)return Math.round(seconds)+' s';
  return seconds<3600?Math.round(seconds/60)+' min':(seconds/3600).toFixed(1)+' h';
}
function download(rows:ExperienceRow[],days:string){
  const url=URL.createObjectURL(new Blob([experienceCSV(rows,Number(days))],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='request-experience-'+days+'-days.csv';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const key=(r:ExperienceRow)=>JSON.stringify([r.channel,r.service]);
const name=(r:ExperienceRow)=><>{r.service}<small>{r.channel}</small></>;
export function ExperienceReport({base,days,inspect}:{base:string;days:string;inspect:(run:string)=>void}){
  const [open,toggle]=useState(false),[channel,choose]=useState(''),[term,search]=useState('');
  const report=useResource<ExperienceRow[]>(open?base+'experience/'+days:null,30000);
  const drafts=useResource<DraftTotals[]>(open?base+'draft-activity/'+days:null,30000);
  const visible=report.data?.filter(r=>(!channel||r.channel===channel)&&r.service.toLowerCase().includes(term.trim().toLowerCase()));
  return <section className="data-panel experience-report" aria-label="Request experience">
    <Collapse onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>Request experience and ratings</CollapseTitle>
      <CollapseContent>{open&&<>
        <p>Top-level requests opened in the last {days} UTC days, including today. Follow-ups and ratings can change older results.</p>
        <div className="collection-controls">
          <NativeSelect className="collection-select" aria-label="Request channel" value={channel} onChange={e=>choose(e.target.value)}>
            <option value="">All channels</option><option>Workspace</option><option>Portal</option>
          </NativeSelect>
          <SearchInput className="collection-search" aria-label="Find service or topic" placeholder="Find service or topic" value={term} onValueChange={search}/>
          <Button variant="outline" disabled={!visible?.length||report.updating||!!report.error} onClick={()=>visible&&download(visible,days)}>Download experience CSV</Button>
        </div>
        <Feedback error={drafts.error}/>
        {!term.trim()&&!drafts.updating&&drafts.data&&<><h3>Draft activity</h3>
          <div className="report-table" role="region" tabIndex={0} aria-label="Draft activity">
            <ReportData columns={['Channel','Started','Submitted','Discarded','Saved now','Inactive for 7 days']}
              caption={<>Actions during the period since tracking began. Current totals include drafts from earlier periods. A discard is an explicit choice. Expiry and retention cleanup are excluded. Draft counts cover the selected channel across all services.</>}
              rows={drafts.data.filter(r=>!channel||r.channel===channel).map(r=>({key:r.channel,cells:[r.channel,r.created,r.submitted,r.discarded,r.pending,r.inactive]}))}/>
          </div></>}
        <Feedback error={report.error}/>
        {report.updating?<p role="status">Loading request experience...</p>:visible?.length===0?<p>No requests match this period and filter.</p>:!!visible?.length&&<>
          <h3>First human response</h3>
          <div className="report-table" role="region" tabIndex={0} aria-label="First human response">
            <ReportData columns={['Service or topic','Opened','Responded','Median','90th percentile','Open without response']}
              caption={<>Elapsed time to the first provider message, question, completed task or manager decision on the main request. Times include only requests with a recorded response.</>}
              rows={visible.map(r=>({key:key(r),cells:[name(r),r.total,r.responded,duration(r.median),duration(r.p90),r.open_unanswered]}))}/>
          </div>
          {visible.map(r=>r.pending&&<Collapse ghost key={key(r)}><CollapseTitle>{r.service} / {r.channel} / Awaiting response ({r.open_unanswered})</CollapseTitle>
            <CollapseContent><p>Oldest 25 open requests without a recorded response.</p>
              {r.pending.map(p=><div className="buttons" key={p.run}><small>Opened {time(p.opened)}</small>
                <Button variant="outline" onClick={()=>inspect(p.run)}>Review {p.run.slice(0,8)}</Button></div>)}
            </CollapseContent></Collapse>)}
          <h3>Outcomes and feedback</h3>
          <div className="report-table" role="region" tabIndex={0} aria-label="Outcomes and feedback">
            <ReportData columns={['Service or topic','Closed','Followed up','Rework requested','Ratings','Satisfied','Ease / 5']}
              caption={<>Each original counts once for linked follow-ups or requests for more work. Ratings include closed requests of all outcomes. Satisfaction is the share rated 4 or 5. Average ease and satisfaction require three distinct respondents per row.</>}
              rows={visible.map(r=>({key:key(r),cells:[name(r),r.closed,r.followed,r.rework,r.responses+' of '+r.closed,
                r.satisfied===null?'Insufficient data':r.satisfied+'%',r.ease===null?'Insufficient data':r.ease.toFixed(1)]}))}/>
          </div>
        </>}
      </>}</CollapseContent>
    </Collapse>
  </section>;
}
