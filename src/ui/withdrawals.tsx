import {X} from 'lucide-react';
import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,NativeSelect,Textarea} from '@wizeworks/silicaui-react';
import {canReconcile,dispositions,type Disposition,type FollowupAssignment} from '../reconciliation.ts';
import {useEffect,useState} from 'react';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {firstName,Pic,RowItem,Rows,Sheet,when} from './parts.tsx';
import type {WithdrawalReview} from '../withdrawal.ts';
export type Withdrawal={unanswered?:string;recovery?:boolean;id:string;reason:string;state:string;resolution:string|null;requested_at:string};

export function WithdrawRequest({base,run,current,closed,reload}:{base:string;run:string;current:Withdrawal|null;closed:boolean;reload:()=>Promise<void>}){
  const [reason,setReason]=useState(''),[key,setKey]=useState(()=>crypto.randomUUID());
  const a=useAction();
  return <section className="m-0">{current && <p><strong>{current.unanswered?({pending:'We wait for your answer. A manager can close this',accepted:'Closed, because no answer came',declined:'A manager kept this open',superseded:'Nobody needs to close this anymore'} as Record<string,string>)[current.state]:current.recovery?({pending:'Something went wrong. A manager looks at it',accepted:'It could not be done',declined:'We try again',superseded:'It closed before a manager looked'} as Record<string,string>)[current.state]:({pending:'A manager looks at your cancel request',accepted:'Cancelled',declined:'A manager kept this open',superseded:'It closed before a manager looked'} as Record<string,string>)[current.state]}</strong>
    {' · '+current.reason}{current.resolution && ' · '+current.resolution}</p>}
    {!closed&&current?.state!=='pending' && <Collapse ghost><CollapseTitle><span className="inline-flex items-center gap-2 text-primary"><X size={18}/>Cancel this request</span></CollapseTitle><CollapseContent><form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
      await api(base+'withdrawals/request',{id:key,run,reason});await reload();setKey(crypto.randomUUID());setReason('');
    });}}>
      <p>A manager looks at the work that is already done. The work goes on until the manager says yes.</p>
      <label>Why do you want to cancel?<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <Button type="submit" variant="outline" disabled={a.busy||!reason.trim()}>Ask to cancel</Button>
    </form></CollapseContent></Collapse>}{a.notice}</section>;
}

export function FalseAlarm({base,run,node,revision,state,reload}:{base:string;run:string;node:string;revision:number;state:string;reload:()=>Promise<void>}){
  const [reason,setReason]=useState(''),[key,setKey]=useState(()=>crypto.randomUUID());
  const action=useAction();
  if(state==='pending')return null;
  return <section className="m-0">
    {state==='declined'&&<p className="m-0">A manager says this is a real problem. Please look further.</p>}
    <Collapse ghost><CollapseTitle className="px-0">Is this a false alarm?</CollapseTitle><CollapseContent>
      <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
        await api(base+'withdrawals/false-alarm',{id:key,run,node,revision,reason});
        setKey(crypto.randomUUID());setReason('');await reload();
      });}}>
        <p className="m-0">A manager looks at it before it closes. Put private facts in a team note.</p>
        <label>Why is it a false alarm? The person who asked reads this.<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <Button variant="outline" type="submit" disabled={action.busy||!reason.trim()}>Ask a manager</Button>
      </form>{action.notice}
    </CollapseContent></Collapse>
  </section>;
}

type Item={unanswered:string|null;recovery:boolean;false_alarm:boolean;id:string;run:string;reason:string;requested_at:string;subject:string|null;definition:string;requester:string|null};
const kinds:Record<string,string>={humanTask:'a job',approval:'a decision',receipt:'a message to another system','directory membership':'access to an app','equipment loan':'a thing on loan'};
const effectStates:Record<string,string>={open:'still open',completed:'done',cancelled:'stopped',approved:'yes',rejected:'no',issued:'the person has it',returned:'it came back',confirmed:'done',queued:'waits',sending:'runs now',retrying:'tries again',blocked:'did not work',manual:'a person did it'};
// A manager sees what is already done before a request stops. Nothing that was done is forgotten.
function Review({base,item,refresh,open:start}:{base:string;item:Item;refresh:(message:string)=>Promise<void>;open?:boolean}){
  const [review,setReview]=useState<WithdrawalReview>(),[note,setNote]=useState('');
  const [selected,setSelected]=useState<Record<string,FollowupAssignment>>({});
  const providers=useResource<{actor:string;name:string}[]>(review?.effects.some(canReconcile)?base+'providers':null);
  const a=useAction(),title=item.subject||item.definition,who=item.requester?firstName(item.requester):'The customer';
  async function load(){setReview(await api<WithdrawalReview>(base+'withdrawals/review',{id:item.id}));setSelected({});}
  useEffect(()=>{if(start)void a.act(load);},[]);
  const count=review?.runs.filter(r=>r.state==='ready'||r.state==='waiting').length??0,checks=review?.effects.filter(canReconcile)??[],picked=Object.values(selected);
  const retryable=!!review?.failure&&review.effects.some(effect=>effect.kind==='receipt'&&effect.state==='blocked'&&
    effect.run===review.failure?.run&&effect.node===review.failure?.node);
  const launch=!!review?.retries.some(t=>t.kind==='children'&&t.run===review.failure?.run&&t.node===review.failure.node);
  async function decide(accept:boolean,retryReceipt=false,retry?:'children'|'all'){
    await a.act(async()=>{
      try{await api(base+'withdrawals/resolve',{id:item.id,token:review?.token??'',note,accept,retryReceipt,retry,followups:accept?picked:[]});}
      catch(error){setReview(undefined);throw error;}
      window.dispatchEvent(new Event('nouniq-changed'));
      await refresh(accept?'“'+title+'” is closed.':retryReceipt||retry?'We try it again now.':'“'+title+'” goes on.');
    });
  }
  const must=item.recovery||!!item.unanswered,blocked=a.busy||!note.trim()||!!review?.sending,again=blocked||picked.length>0;
  const why=item.recovery?'A step did not work. Look at what is already done.':item.unanswered?who+' did not answer, also not after a reminder.':item.false_alarm?'Somebody says that this is a false alarm.':who+' wants to stop it.';
  return <RowItem wide shape={<Pic text={title} size="fit"/>} title={title+(item.requester?' for '+item.requester:'')} detail={why+' “'+item.reason+'” '+when(item.requested_at,true)} below={review&&<div className="flex flex-col gap-4 rounded-box bg-base-200 p-panel">
      <p className="m-0">{count===0?'All the work is done already.':'If you close it, '+(count===1?'one part stops.':count+' parts stop.')}{review.failure?' It stopped at “'+review.failure.node+'” in '+review.failure.definition+'.':''}{review.sending?' Another system works on it now. Wait a little, then look again.':''}</p>
      {review.effects.length>0&&<section className="m-0" aria-label="What happened already"><h4 className="m-0 font-semibold">What happened already</h4><ul className="m-0 mt-1.5 flex list-none flex-col gap-1.5 p-0">{review.effects.map(e=>{
        const key=JSON.stringify([e.run,e.node,e.kind]),f=selected[key],name=e.definition+', '+(kinds[e.kind]??e.kind)+(e.owner?', '+e.owner:'')+(e.kind==='equipment loan'?'':', “'+e.node+'”'),text=<>{name}: <strong className="font-semibold">{effectStates[e.state]??e.state}</strong>{e.attempts?' after '+e.attempts+(e.attempts===1?' try':' tries'):''}</>;
        return <li key={key} className="flex flex-col gap-2">{canReconcile(e)?<label className="m-0 flex items-start gap-2.5"><Checkbox color="primary" checked={!!f} onChange={ev=>{
            const next={...selected};if(ev.target.checked)next[key]={run:e.run,node:e.node,kind:e.kind,provider:'',instructions:''};else delete next[key];setSelected(next);}}/><span>{text}. Somebody must check it.</span></label>:<span className="pl-8">{text}</span>}
          {f&&<div className="grid gap-3 pl-8 sm:grid-cols-2"><label className="m-0">Who checks it?<NativeSelect aria-label={'Who checks '+name} value={f.provider} onChange={ev=>setSelected({...selected,[key]:{...f,provider:ev.target.value}})}><option value="">Pick a person</option>{providers.data?.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label>
            <label className="m-0">What must they look at?<Textarea aria-label={'What must they look at for '+name} rows={2} maxLength={500} value={f.instructions} onChange={ev=>setSelected({...selected,[key]:{...f,instructions:ev.target.value}})}/></label></div>}</li>;})}</ul></section>}
      <Feedback error={providers.error}/>
      <label className="m-0">What do you tell {who}?<Textarea required rows={2} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
      {must&&checks.length>picked.length&&<p className="m-0">Pick a person for each thing that somebody must check. Then you can close it.</p>}
      {(retryable||launch)&&<p className="m-0 text-muted">You can also try the step again. Repair the cause first. Work that is done stays done.</p>}
      <div className="flex flex-wrap gap-2.5">
        {(launch||retryable)&&<Button color="primary" disabled={again} onClick={()=>void(launch?decide(false,false,'children'):decide(false,true))}>Try it again</Button>}
        {(launch||retryable)&&review.retries.length>1&&<Button variant="outline" disabled={again} onClick={()=>void decide(false,false,'all')}>Try all {review.retries.length} steps again</Button>}
        <Button variant={launch||retryable?'outline':'solid'} color={launch||retryable?undefined:'primary'} disabled={blocked||must&&checks.length!==picked.length||picked.some(f=>!f.provider||!f.instructions.trim())} onClick={()=>void decide(true)}>Yes, close it</Button>
        <Button variant="outline" disabled={a.busy||!note.trim()} onClick={()=>void decide(false)}>No, go on with it</Button></div></div>}>
    <Button variant="outline" disabled={a.busy} aria-expanded={!!review} aria-label={(review?'Look again at ':'Look at ')+title} onClick={()=>void a.act(load)}>{review?'Look again':'Look at it'}</Button>{a.notice}</RowItem>;
}

// The page shows the result with "tell" when this part goes away after the last answer.
export function Withdrawals({base,reload,target,say,tell}:{base:string;reload:()=>Promise<void>;target?:string;say?:boolean;tell?:(message:string)=>void}){
  const list=useResource<Item[]>(base+'withdrawals',10000),[notice,notify]=useState('');
  const items=target?list.data?.filter(item=>item.run===target):list.data;
  if(!items?.length&&!notice&&!list.error)return say&&items?<p role="status" className="m-0">This is done already. Nobody waits for you.</p>:null;
  return <><Feedback error={list.error} message={notice}/>{!!items?.length&&<Sheet title={target?'Stop this request?':'Stop these requests?'} id="stop-these"><Rows>{items.map(item=><Review key={item.id} base={base} item={item} open={!!target} refresh={async message=>{(tell??notify)(message);await list.reload();await reload();}}/>)}</Rows></Sheet>}</>;
}

export function ReportDisposition({base,run,node,reload,equipment=false,revision}:{revision:number;base:string;run:string;node:string;reload:()=>Promise<void>;equipment?:boolean}){
  const [disposition,setDisposition]=useState<Disposition|''>(''),[evidence,setEvidence]=useState('');
  const action=useAction();
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
    await api(base+'tasks/'+run+'/'+encodeURIComponent(node)+'/complete',{revision,report:{disposition,evidence}});await reload();
  });}}><label>What did you find?<NativeSelect required value={disposition} onChange={e=>setDisposition(e.target.value as Disposition)}>
    <option value="">Pick what happened</option>{Object.entries(dispositions).filter(([key])=>!equipment||key!=='no_effect').map(([id,label])=><option key={id} value={id}>{label}</option>)}
  </NativeSelect></label><label>How do you know? Managers read this.<Textarea required maxLength={500} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
  <Button type="submit" color="primary" disabled={action.busy||!disposition||!evidence.trim()}>Save and mark it done</Button>{action.notice}</form>;
}

type FollowupRow={run:string;title:string;source:string;subject:string|null;node:string;kind:string;provider:string|null;assignee:string|null;
  state:string;disposition:Disposition|null;reporter:string|null;reported_at:string|null};
function Evidence({base,row}:{base:string;row:FollowupRow}){
  const [evidence,setEvidence]=useState(''),action=useAction();
  return <><Button variant="outline" disabled={action.busy} aria-expanded={!!evidence} onClick={()=>void action.act(async()=>{
      if(evidence){setEvidence('');return;}
      const data=await api<{evidence:string}>(base+'withdrawals/evidence',{run:row.run});setEvidence(data.evidence);
    })}>{evidence?'Hide it':'How do they know?'}</Button>{evidence&&<p className="m-0 w-full whitespace-pre-wrap text-base-content wrap-anywhere">{evidence}</p>}{action.notice}</>;
}
// After a request stops, somebody can check what was already done. This is the list of those checks.
export function FollowupHistory({base}:{base:string}){
  const [page,setPage]=useState(0);
  const list=useResource<{rows:FollowupRow[];more:boolean}>(base+'withdrawals/followups?page='+page,15000);
  if(!list.data?.rows.length&&!page&&!list.error)return null;
  return <Sheet title="Checks after a request stopped" id="stopped-checks"><Feedback error={list.error}/><Rows>{list.data?.rows.map(row=><RowItem wide key={row.run} shape={<Pic text={row.source} size="fit"/>} title={(row.subject||row.source)+', '+(kinds[row.kind]??row.kind)}
      detail={row.disposition?dispositions[row.disposition]+'. '+(row.reporter||'A team member')+', '+when(row.reported_at,true):row.state==='cancelled'?'This check stopped.':(row.provider||row.assignee||'Nobody')+' checks it.'}>{row.disposition&&<Evidence base={base} row={row}/>}</RowItem>)}</Rows>
    {(page>0||list.data?.more)&&<nav aria-label="More checks" className="flex gap-2"><Button variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Back</Button><Button variant="outline" disabled={!list.data?.more} onClick={()=>setPage(page+1)}>More</Button></nav>}</Sheet>;
}
