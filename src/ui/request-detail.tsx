import {Button,Collapse,CollapseContent,CollapseTitle,Textarea} from '@wizeworks/silicaui-react';
import {Box,Route} from 'lucide-react';
import {useState} from 'react';
import type {Rating} from '../experience.ts';
import type {Answer} from '../intake.ts';
import type {PathStep} from '../request-path.ts';
import {requestStages} from '../request-progress.ts';
import {dispositions,type Disposition} from '../reconciliation.ts';
import {Guidance,type Feed} from './advisories.tsx';
import type {Ask} from './ask.tsx';
import {Conversation,pendingQuestion,type Clarification} from './clarifications.tsx';
import {api,Feedback,RequestReference,useAction,useResource} from './common.tsx';
import {Attachments} from './files.tsx';
import {SubmittedAnswers} from './intake.tsx';
import {Face,Pair,Path,RowItem,Rows,Shape,Sheet,stepNow,when,When} from './parts.tsx';
import {RequestRating} from './request-rating.tsx';
import {RequestUpdates} from './request-updates.tsx';
import {WithdrawRequest,type Withdrawal} from './withdrawals.tsx';

type Detail={path:PathStep[];rating:Rating|null;links:{run:string;title:string;state:string}[];request_type:string|null;equipment:{reference:string;title:string;issued_at:string;returned_at:string|null}[];
  withdrawal:Withdrawal|null;followups:{kind:string;state:string;disposition:Disposition|null}[];clarifications:Clarification[];version:number;answers:Answer[];
  children:{run:string;definition:string;state:string;outcome:string|null;needs_reply:boolean}[];progress:{event:string;occurred_at:string;message?:string;explanation?:string}[]};
const kinds:Record<string,string>={asset:'About a thing. ',place:'About a place. ',custom:'About a record. '};
const ended=(state:string)=>['completed','rejected','cancelled'].includes(state);

export function RequestDetail({base,run:r,feed,open}:{base:string;run:Ask;feed:Feed;open:(run:string)=>void}){
  const run=r.run,isChild=!!r.parent,closed=ended(r.state);
  const [id,renew]=useState(()=>crypto.randomUUID()),[details,write]=useState(''),a=useAction();
  const {data,error,reload}=useResource<Detail>(base+'request-detail/'+run,true);
  if(!data)return <Feedback error={error}/>;
  const now=stepNow(data.path),waiting=closed?[]:data.clarifications.filter(pendingQuestion),answered=data.clarifications.filter(c=>!waiting.includes(c));
  return <><Feedback error={error}/>{data.path.length>0&&<Sheet label="Who has it now"><Path steps={data.path}/></Sheet>}
    <div className="grid items-start gap-4 lg:grid-cols-[1.85fr_1fr]"><div className="flex min-w-0 flex-col gap-4">
        {waiting.length>0&&<Sheet className="border-warning"><Conversation entries={waiting} reply={{base,run,reload}}/></Sheet>}
        {closed&&!isChild&&<Sheet title="How did it go?" id="how-did-it-go"><RequestRating value={data.rating} save={async input=>{
            try{return await api<Rating>(base+'requests/rate',{run,...input});}finally{await reload();}}}/>
          <Collapse><CollapseTitle>Do you still need help?</CollapseTitle><CollapseContent><p>We open a new request and link it to this one.</p>
            <label>What is still wrong?<Textarea maxLength={760} value={details} onChange={e=>write(e.target.value)}/></label>
            <Button color="primary" disabled={!details.trim()||a.busy} onClick={()=>void a.act(async()=>{
              const next=await api<{run:string}>(base+'requests/follow',{run,details,id});renew(crypto.randomUUID());write('');await reload();open(next.run);
            })}>Ask again</Button>{a.notice}</CollapseContent></Collapse></Sheet>}
        <Sheet title="So far" id="so-far"><RequestUpdates key={run} base={base} run={run}/><Conversation closed={closed} entries={answered}/>
          <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-label="What happened">{data.progress.map((p,i)=><li key={i} className="flex flex-wrap justify-between gap-x-4"><span>{p.message||requestStages[p.event]}{p.explanation&&<span className="block text-muted">{p.explanation}</span>}</span><small className="text-muted"><When value={p.occurred_at} full/></small></li>)}</ol></Sheet>
        {data.children.length>0&&<Sheet title="Related work" id="related-work" lead={data.children.filter(c=>ended(c.state)).length+' of '+data.children.length+' finished'}><Rows>{data.children.map(c=><RowItem key={c.run} title={c.definition}
          detail={c.needs_reply?'Needs your answer':c.outcome??(c.state==='waiting'?'Waits for the next step':'Somebody works on it')} open={()=>open(c.run)}/>)}</Rows></Sheet>}</div>
      <Sheet label="About this request">
        {now?.state==='now'&&(now.who||now.team)&&<Pair shape={<Face name={now.who??now.team}/>} label={now.me?'You':now.who??now.team} value="Has it now"/>}
        {data.equipment.map((l,i)=><Pair key={i} shape={<Shape noun="thing"><Box/></Shape>} label={l.title} value={l.reference+'. '+(l.returned_at?'Given back '+when(l.returned_at):'Yours since '+when(l.issued_at))}/>)}
        <Pair shape={<Shape noun="process"><Route/></Shape>} label={r.definition} value={(kinds[data.request_type??'']??'')+'Form '+data.version}/>
        {data.links?.map(l=><Button key={l.run} variant="link" onClick={()=>open(l.run)}>See {l.title}</Button>)}
        <Guidance feed={feed} definition={r.definition}/>
        {data.answers.length>0&&<Collapse><CollapseTitle>What you told us</CollapseTitle><CollapseContent><SubmittedAnswers answers={data.answers}/></CollapseContent></Collapse>}
        <Attachments base={base} run={run} role="initiator" closed={closed}/>
        {data.followups.length>0&&<section aria-label="After you cancelled"><h3 className="text-base font-semibold">After you cancelled</h3><ul>{data.followups.map((f,i)=><li key={i}>{f.disposition?dispositions[f.disposition]:f.state==='cancelled'?'Stopped':'We check what was already done'}</li>)}</ul></section>}
        {!isChild&&<WithdrawRequest base={base} run={run} current={data.withdrawal} closed={closed} reload={reload}/>}
        <RequestReference run={run}/></Sheet></div></>;
}
