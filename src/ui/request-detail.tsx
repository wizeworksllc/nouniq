import {Button,Collapse,CollapseContent,CollapseTitle,Textarea} from '@wizeworks/silicaui-react';
import {Box,FileText,LifeBuoy,ListChecks,Paperclip,Route} from 'lucide-react';
import {useState} from 'react';
import type {Rating} from '../experience.ts';
import type {Answer,FieldKind} from '../intake.ts';
import type {PathStep} from '../request-path.ts';
import {requestStages} from '../request-progress.ts';
import {dispositions,type Disposition} from '../reconciliation.ts';
import {Guidance,type Feed} from './advisories.tsx';
import type {Ask} from './ask.tsx';
import {pendingQuestion,ReplyForm,type Clarification} from './clarifications.tsx';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {FileList} from './files.tsx';
import {SubmittedAnswers} from './intake.tsx';
import {Face,firstName,onDay,Pair,Pic,RowItem,Rows,Section,Shape,sinceDay,stepNow,when,When} from './parts.tsx';
import {RequestRating} from './request-rating.tsx';
import {RequestStory,type Moment} from './request-updates.tsx';
import {WithdrawRequest,type Withdrawal} from './withdrawals.tsx';

type Progress={event:string;occurred_at:string;message?:string|null;explanation?:string|null};
type Detail={path:PathStep[];rating:Rating|null;links:{run:string;title:string;state:string}[];request_type:string|null;equipment:{reference:string;title:string;issued_at:string;returned_at:string|null}[];
  withdrawal:Withdrawal|null;followups:{kind:string;state:string;disposition:Disposition|null}[];clarifications:Clarification[];version:number;answers:(Answer & {kind?:FieldKind})[];
  children:{run:string;definition:string;state:string;outcome:string|null;needs_reply:boolean}[];progress:Progress[]};
const ended=(state:string)=>['completed','rejected','cancelled'].includes(state);
const record=(a:Answer & {kind?:FieldKind})=>{const [reference,...title]=(a.display??'').split(' \u00b7 ');return {reference,title:title.join(' \u00b7 ')||reference};};

// The story tells who did what. Messages are added by RequestStory.
function story(data:Detail):Moment[]{
  const all:Moment[]=[];
  for(const s of data.path){
    if(!s.at||s.state==='next')continue;
    const name=s.me?'You':s.who??s.team??(s.type==='approval'?'A manager':'The team');
    const text=s.type==='start'?'asked for this':s.type==='approval'?s.result==='late'?'did not answer in time':s.result==='no'||s.state==='stopped'?'said no':'said yes':
      s.type==='task'?s.state==='stopped'?'stopped here':'did this part':s.type==='confirm'?'said it works':'';
    if(text)all.push({id:s.id,at:s.at,name,face:s.who??s.team,text,body:data.progress.find(p=>p.occurred_at===s.at&&p.explanation)?.explanation});
  }
  for(const c of data.clarifications){
    const by=c.answered_by??'You',face=c.answered_by??data.path.find(s=>s.type==='start')?.who;
    if(pendingQuestion(c)||!c.asked_at)continue;
    all.push({id:c.id,at:c.asked_at,name:c.asked_by??'The team',face:c.asked_by,text:c.confirmation?'asked if it works':'asked',body:c.question});
    if(c.withdrawn_at)all.push({id:c.id+'/off',at:c.withdrawn_at,name:c.asked_by??'The team',face:c.asked_by,text:'does not need that answer now'});
    else if(c.verdict!=='confirmed')all.push({id:c.id+'/reply',at:c.answered_at??c.asked_at,name:by,face,text:c.verdict==='needs_work'?'said something is wrong':'answered',body:c.answer});
    // A yes to “Does it work?” shows once. A confirm step of the workflow already says it at about the same time.
    else if(c.answered_at&&!all.some(x=>x.text==='said it works'&&Math.abs(Date.parse(x.at)-Date.parse(c.answered_at!))<5000))
      all.push({id:c.id+'/yes',at:c.answered_at,name:by,face,text:'said it works',body:c.answer==='It works.'?undefined:c.answer??undefined});
  }
  for(const [i,p] of data.progress.entries())if(p.message)all.push({id:'p'+i,at:p.occurred_at,name:'NounIQ',text:'has news',body:p.message});
  return all;
}

export function RequestDetail({base,run:r,feed,open}:{base:string;run:Ask;feed:Feed;open:(run:string)=>void}){
  const run=r.run,isChild=!!r.parent,closed=ended(r.state);
  const [id,renew]=useState(()=>crypto.randomUUID()),[details,write]=useState(''),[files,showFiles]=useState(false),a=useAction();
  const {data,error,reload}=useResource<Detail>(base+'request-detail/'+run,true);
  if(!data)return <Feedback error={error}/>;
  const now=stepNow(data.path),waiting=closed?[]:data.clarifications.filter(c=>pendingQuestion(c)&&!c.confirmation);
  const linked=data.answers.filter(x=>x.display&&['asset','place','custom'].includes(x.kind??''));
  return <><Feedback error={error}/><div className="grid items-start gap-x-[clamp(2rem,6vw,5.5rem)] gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,18.75rem)]"><div className="flex min-w-0 flex-col gap-8">
      {waiting.map(c=><div key={c.id} className="flex flex-col gap-4 rounded-box bg-note p-panel max-md:-mx-page max-md:rounded-none max-md:px-page max-md:first:-mt-8"><div><h2 className="m-0 text-section font-semibold">{c.question}</h2>
        <p className="mt-1 mb-0">{firstName(c.asked_by)} asked this{c.asked_at?' '+onDay(c.asked_at):''}. The work waits for your answer.</p></div><ReplyForm context={{base,run,reload}} entry={c}/></div>)}
      {closed&&!isChild&&<div className="flex flex-col gap-3"><Section title="How did it go?" id="how-did-it-go"/><RequestRating value={data.rating} save={async input=>{
          try{return await api<Rating>(base+'requests/rate',{run,...input});}finally{await reload();}}}/>
        <Collapse><CollapseTitle><span className="inline-flex items-center gap-2"><LifeBuoy size={18}/>Do you still need help?</span></CollapseTitle><CollapseContent><p>We open a new request and link it to this one.</p>
          <label>What is still wrong?<Textarea maxLength={760} value={details} onChange={e=>write(e.target.value)}/></label>
          <Button color="primary" disabled={!details.trim()||a.busy} onClick={()=>void a.act(async()=>{
            const next=await api<{run:string}>(base+'requests/follow',{run,details,id});renew(crypto.randomUUID());write('');await reload();open(next.run);
          })}>Ask again</Button>{a.notice}</CollapseContent></Collapse></div>}
      <div className="flex flex-col gap-5"><Section title="So far" id="so-far"/><RequestStory key={run} base={base} run={run} moments={story(data)} to={now?.state==='now'&&!now.me?firstName(now.who??now.team):undefined} me={data.path[0]?.who} files={()=>showFiles(!files)} filesOpen={files}/>
        {files&&<section className="files m-0" aria-label="Files"><FileList base={base} run={run} role="initiator" closed={closed}/></section>}</div>
      {data.children.length>0&&<div className="flex flex-col gap-2"><Section title="Related work" id="related-work" actions={<span className="text-muted">{data.children.filter(c=>ended(c.state)).length} of {data.children.length} finished</span>}/>
        <Rows>{data.children.map(c=><RowItem key={c.run} shape={<Pic text={c.definition}/>} title={c.definition} detail={c.needs_reply?'Needs your answer':c.outcome??(c.state==='waiting'?'Waits for the next step':'Somebody works on it')} open={()=>open(c.run)}/>)}</Rows></div>}</div>
    <aside aria-label="Details" className="flex min-w-0 flex-col gap-5">
      {now?.state==='now'&&(now.who||now.team)&&<Pair shape={<Face name={now.who??now.team} size="lg"/>} label={now.me?'You':now.who??now.team} value={now.me?'It is your turn':'Has it now'}/>}
      {data.equipment.map((l,i)=><Pair key={i} shape={<Shape noun="thing" size="lg"><Box/></Shape>} label={l.title} value={l.returned_at?'Given back '+when(l.returned_at):'Yours since '+sinceDay(l.issued_at)}/>)}
      {linked.map(x=><Pair key={x.id} shape={<Pic text={record(x).title} kind={x.kind} size="lg"/>} label={record(x).title} value={record(x).reference}/>)}
      <Pair shape={<Shape noun="process" size="lg"><Route/></Shape>} label={r.definition} value={'Number '+run.slice(0,8)}/>
      {data.links?.map(l=><Button key={l.run} variant="link" className="justify-start px-0 text-left whitespace-normal" onClick={()=>open(l.run)}>See {l.title}</Button>)}
      <div className="flex flex-col items-stretch gap-1 border-t border-base-300 pt-3"><Guidance feed={feed} definition={r.definition}/>
        <Collapse ghost><CollapseTitle><span className="inline-flex items-center gap-2 text-primary"><FileText size={18}/>What you told us</span></CollapseTitle><CollapseContent><SubmittedAnswers answers={data.answers}/><small className="text-muted wrap-anywhere">Full number: <code>{run}</code>. Form {data.version}.</small></CollapseContent></Collapse>
        <Collapse ghost><CollapseTitle><span className="inline-flex items-center gap-2 text-primary"><ListChecks size={18}/>Every step</span></CollapseTitle><CollapseContent><ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Every step">{data.progress.map((p,i)=><li key={i}>{p.message||requestStages[p.event]}<small className="block text-muted"><When value={p.occurred_at} full/></small></li>)}</ol></CollapseContent></Collapse>
        {closed&&<Button variant="ghost" color="primary" className="justify-start px-0" aria-expanded={files} onClick={()=>showFiles(!files)}><Paperclip size={18}/>Files</Button>}
        {data.followups.length>0&&<section className="m-0" aria-label="After you cancelled"><h3 className="text-base font-semibold">After you cancelled</h3><ul>{data.followups.map((f,i)=><li key={i}>{f.disposition?dispositions[f.disposition]:f.state==='cancelled'?'Stopped':'We check what was already done'}</li>)}</ul></section>}
        {!isChild&&<WithdrawRequest base={base} run={run} current={data.withdrawal} closed={closed} reload={reload}/>}</div></aside></div></>;
}
