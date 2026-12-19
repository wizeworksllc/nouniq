import {RequestRating} from './request-rating.tsx';
import type {Rating} from '../experience.ts';
import {useState} from 'react';
import {api,useAction} from './common.tsx';
import { Button,Textarea,Collapse,CollapseTitle,CollapseContent } from '@wizeworks/silicaui-react';
import {RequestUpdates} from './request-updates.tsx';
import {requestStages} from '../request-progress.ts';
import {dispositions,type Disposition} from '../reconciliation.ts';
import {WithdrawRequest,type Withdrawal} from './withdrawals.tsx';
import { Attachments } from './files.tsx';
import { Conversation, type Clarification } from './clarifications.tsx';
import type { Answer } from '../intake.ts';
import { Feedback, time, useResource } from './common.tsx';
import { SubmittedAnswers } from './intake.tsx';


export function RequestDetail({ base, run,closed,isChild,showRelated }: { base: string; run: string; closed:boolean;isChild:boolean;showRelated:(id:string)=>void }) {
  const [id,renew]=useState(()=>crypto.randomUUID()),[details,write]=useState(''),a=useAction();
  const { data, error, reload } = useResource<{rating:Rating|null; links:{run:string;title:string;state:string}[];request_type:string|null;equipment:{reference:string;title:string;issued_at:string;returned_at:string|null}[];withdrawal:Withdrawal|null;followups:{kind:string;state:string;disposition:Disposition|null}[]; clarifications:Clarification[]; version: number; answers: Answer[]; children:{run:string;definition:string;state:string;outcome:string|null;needs_reply:boolean}[]; progress: {event:string; occurred_at:string;message?:string;explanation?:string}[] }>(
    base + 'request-detail/' + run, true);
  return <div className="request-details"><Feedback error={error}/>{data && <>
    {data.links?.map(l=><Button key={l.run} variant="link" onClick={()=>showRelated(l.run)}>Related request - {l.title} ({l.state})</Button>)}
    {closed&&!isChild&&<RequestRating value={data.rating} save={async input=>{
      try{return await api<Rating>(base+'requests/rate',{run,...input});}finally{await reload();}
    }}/>}
    {closed&&!isChild&&<Collapse><CollapseTitle>Still need help?</CollapseTitle><CollapseContent>
      <p>Open a linked request for manager triage. The original outcome stays on record.</p>
      <label>What still needs attention?<Textarea maxLength={760} value={details} onChange={e=>write(e.target.value)}/></label>
      <Button disabled={!details.trim()||a.busy} onClick={()=>void a.act(async()=>{
        const next=await api<{run:string}>(base+'requests/follow',{run,details,id});
        renew(crypto.randomUUID());write('');await reload();showRelated(next.run);
      })}>Create follow-up</Button>{a.notice}
    </CollapseContent></Collapse>}
    {data.request_type && <p>Request type · {data.request_type==='asset'?'Equipment or asset':data.request_type==='place'?'Place or facility':data.request_type==='custom'?'Workspace record':'General request'}</p>}
    {!!data.equipment?.length&&<section aria-label="Equipment on this request"><h4>Equipment on this request</h4>{data.equipment.map((l,i)=><p key={i}>{l.reference} · {l.title} · {l.returned_at?'Returned '+time(l.returned_at):'Issued '+time(l.issued_at)}</p>)}</section>}
    <Conversation closed={closed} entries={data.clarifications} reply={closed?undefined:{base,run,reload}}/>
    <RequestUpdates key={run} base={base} run={run}/>
    {!isChild && <WithdrawRequest base={base} run={run} current={data.withdrawal} closed={closed} reload={reload}/>}
    <Attachments base={base} run={run} role="initiator" closed={closed}/>
     {!!data.followups?.length&&<section aria-label="Withdrawal follow-up"><h4>Withdrawal follow-up</h4><ul>{data.followups.map((f,i)=><li key={i}>{f.kind==='humanTask'?'Provider work':f.kind} · {f.disposition?'Provider reported · '+dispositions[f.disposition]:f.state==='cancelled'?'Follow-up cancelled':'Awaiting provider verification'}</li>)}</ul></section>}
    {!!data.children.length && <section><h4>Related workflows</h4><p>{data.children.filter(c=>c.state==='completed'||c.state==='rejected'||c.state==='cancelled').length} of {data.children.length} finished</p>
      {data.children.map(c=><div key={c.run}><Button variant="link" onClick={()=>showRelated(c.run)}>{c.definition}</Button>
        <span> · {c.needs_reply?<strong>Reply needed</strong>:c.outcome??(c.state==='waiting'?'Waiting for the next step':'In progress')}</span></div>)}</section>}
    <h4>Request progress</h4><small>Workflow version {data.version}</small>
    <ol className="timeline">{data.progress.map((p,i) => <li key={i}>{p.message||requestStages[p.event]}{p.explanation&&<p>{p.explanation}</p>}
      <small><time dateTime={p.occurred_at}>{time(p.occurred_at)}</time></small></li>)}</ol>
    {data.answers.length > 0 && <><h4>Submitted answers</h4><SubmittedAnswers answers={data.answers}/></>}
  </>}</div>;
}
