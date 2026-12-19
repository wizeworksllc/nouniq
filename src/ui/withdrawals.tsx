import {X} from 'lucide-react';
import { Fieldset, FieldsetLegend, Button, Checkbox, Collapse, CollapseContent, CollapseTitle, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {canReconcile,dispositions,type Disposition,type FollowupAssignment} from '../reconciliation.ts';
import {useEffect,useRef,useState} from 'react';
import {api,Feedback,time,useAction,useResource} from './common.tsx';
import type {WithdrawalReview} from '../withdrawal.ts';
export type Withdrawal={unanswered?:string;recovery?:boolean;id:string;reason:string;state:string;resolution:string|null;requested_at:string};

export function WithdrawRequest({base,run,current,closed,reload}:{base:string;run:string;current:Withdrawal|null;closed:boolean;reload:()=>Promise<void>}){
  const [reason,setReason]=useState(''),[key,setKey]=useState(()=>crypto.randomUUID());
  const a=useAction();
  return <section className="m-0">{current && <p><strong>{current.unanswered?({pending:'Waiting for a reply or manager decision',accepted:'Closed without a reply',declined:'Request remains open',superseded:'No further review needed'} as Record<string,string>)[current.state]:current.recovery?({pending:'Manager reviewing failed fulfillment',accepted:'Fulfillment failed',declined:'Recovery continuing',superseded:'Request closed before recovery review'} as Record<string,string>)[current.state]:({pending:'A manager looks at your cancel request',accepted:'Cancelled',declined:'A manager kept this open',superseded:'It closed before a manager looked'} as Record<string,string>)[current.state]}</strong>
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
  if(state==='pending')return <p role="status">A manager is reviewing the possible false alarm. Completion is paused.</p>;
  return <section>
    {state==='declined'&&<p>A manager kept this incident open. Continue the investigation.</p>}
    <Collapse ghost><CollapseTitle>Report a possible false alarm</CollapseTitle><CollapseContent>
      <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
        await api(base+'withdrawals/false-alarm',{id:key,run,node,revision,reason});
        setKey(crypto.randomUUID());setReason('');await reload();
      });}}>
        <p>A manager will review the incident before closing it. Keep private diagnostics in the handoff.</p>
        <label>Explanation shared with requester<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <Button variant="outline" type="submit" disabled={action.busy||!reason.trim()}>Send for manager review</Button>
      </form>{action.notice}
    </CollapseContent></Collapse>
  </section>;
}

type Item={unanswered:string|null;recovery:boolean;false_alarm:boolean;id:string;run:string;reason:string;requested_at:string;subject:string|null;definition:string;requester:string|null};
function Review({base,item,refresh}:{base:string;item:Item;refresh:()=>Promise<void>}){
  const [review,setReview]=useState<WithdrawalReview>(),[note,setNote]=useState('');
  const [selected,setSelected]=useState<Record<string,FollowupAssignment>>({});
  const count=review?.runs.filter(r=>r.state==='ready'||r.state==='waiting').length;
  const providers=useResource<{actor:string;name:string}[]>(review?.effects.some(canReconcile)?base+'providers':null);
  const a=useAction();
  async function load(){setReview(await api<WithdrawalReview>(base+'withdrawals/review',{id:item.id}));setSelected({});}
  const retryable=review?.failure&&review.effects.some(effect=>effect.kind==='receipt'&&effect.state==='blocked'&&
    effect.run===review.failure?.run&&effect.node===review.failure?.node);
  const launch=review?.retries.some(t=>t.kind==='children'&&t.run===review.failure?.run&&t.node===review.failure.node);
  async function decide(accept:boolean,retryReceipt=false,retry?:'children'|'all'){
    await a.act(async()=>{
      try{await api(base+'withdrawals/resolve',{id:item.id,token:review?.token??'',note,accept,retryReceipt,retry,followups:accept?Object.values(selected):[]});}
      catch(error){setReview(undefined);throw error;}
      await refresh();
    });
  }
  return <article className="data-panel"><h3>{item.subject||item.definition}</h3>{item.unanswered&&<strong>Unanswered reminder. Review the request before closing.</strong>}{item.recovery&&<strong>Fulfillment failed. Assign every completed or uncertain action for verification before closing.</strong>}{item.false_alarm&&<strong>Possible false alarm</strong>}<p>{item.requester} · {time(item.requested_at)}</p><p>{item.reason}</p>
    <Button disabled={a.busy} variant="outline" onClick={()=>void a.act(load)}>{review?'Refresh withdrawal review':'Review withdrawal'}</Button>
    {review && <div className="intake-form">{review.failure&&<p>Blocked step: {review.failure.definition} / {review.failure.node}. Review all related workflows before closing the request.</p>}<p>If you close this request, {count} open {count===1?'workflow':'workflows'} will close.</p>
      {review.effects.length>0 && <Collapse ghost open><CollapseTitle>Work to reconcile</CollapseTitle><CollapseContent><ul>{review.effects.map(e=><li key={[e.run,e.node,e.kind].join('/')}>
        <strong>{e.definition}</strong> · {e.node} · {e.kind==='humanTask'?'Provider task':e.kind} · {e.state}{e.owner?' · '+e.owner:''}{e.attempts?' · '+e.attempts+' delivery attempts':''}</li>)}</ul></CollapseContent></Collapse>}
      <p>{review.sending?'An external action is in flight. Refresh after it settles.':'Assign a provider to verify any completed work that needs follow-up after closure.'}</p>
      {review.effects.some(canReconcile)&&<Fieldset><FieldsetLegend>Assign follow-up work</FieldsetLegend>
        <Feedback error={providers.error}/>{review.effects.filter(canReconcile).map(e=>{
          const key=JSON.stringify([e.run,e.node,e.kind]),f=selected[key],label=e.definition+' · '+(e.kind==='equipment loan'?e.owner:e.node)+' · '+e.kind;
          return <div key={key}><label><Checkbox color="primary" checked={!!f} onChange={ev=>{
            const next={...selected};if(ev.target.checked)next[key]={run:e.run,node:e.node,kind:e.kind,provider:'',instructions:''};else delete next[key];setSelected(next);
          }}/>{label}</label>{f&&<><label>Provider for {label}<NativeSelect value={f.provider} onChange={ev=>setSelected({...selected,[key]:{...f,provider:ev.target.value}})}>
            <option value="">Choose a provider</option>{providers.data?.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}
          </NativeSelect></label><label>Private instructions for {label}<Textarea maxLength={500} value={f.instructions}
            onChange={ev=>setSelected({...selected,[key]:{...f,instructions:ev.target.value}})}/></label></>}</div>;
        })}</Fieldset>}
      <label>Decision shared with requester<Textarea maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
      {retryable&&<p>Retry sends only the blocked receipt using its original reference. The request stays open and completed steps are preserved. Clear follow-up selections to retry.</p>}
      {launch&&<p>Correct the cause first. Retrying uses the same published versions and submitted answers.</p>}
      {(launch||retryable)&&review.retries.length>1&&<Fieldset><FieldsetLegend>Recover blocked branches together</FieldsetLegend>
        <ul>{review.retries.map(t=><li key={t.run}>{t.definition} / {t.node} / {t.kind==='children'?'Launch related work':'Retry receipt'}</li>)}</ul>
        <p>All listed retries are queued together. Completed work stays complete. Each branch may still need attention after it runs.</p>
        <Button variant="outline" disabled={a.busy||!note.trim()||review.sending||!!Object.keys(selected).length} onClick={()=>void decide(false,false,'all')}>Retry all blocked branches</Button>
      </Fieldset>}
      <div className="buttons">{launch&&<Button color="primary" disabled={a.busy||!note.trim()||review.sending||!!Object.keys(selected).length}
        onClick={()=>void decide(false,false,'children')}>Retry blocked launch</Button>}{retryable&&<Button color="primary" disabled={a.busy||!note.trim()||review.sending||!!Object.keys(selected).length}
        onClick={()=>void decide(false,true)}>Retry blocked receipt</Button>}
      <Button disabled={a.busy||!note.trim()||review.sending||(item.recovery||!!item.unanswered)&&review.effects.filter(canReconcile).length!==Object.keys(selected).length||Object.values(selected).some(f=>!f.provider||!f.instructions.trim())} onClick={()=>void decide(true)}>{item.unanswered?'Close without a reply':item.recovery?'Close failed work':item.false_alarm?'Confirm false alarm and close':'Accept withdrawal and close'}</Button>
      <Button variant="outline" disabled={a.busy||!note.trim()} onClick={()=>void decide(false)}>Keep request open</Button></div></div>}{a.notice}</article>;
}

export function Withdrawals({base,reload,target}:{base:string;reload:()=>Promise<void>;target?:string}){
  const list=useResource<Item[]>(base+'withdrawals',true);
  const heading=useRef<HTMLHeadingElement>(null),focused=useRef(false);
  useEffect(()=>{if(target&&list.data&&!focused.current){heading.current?.focus();focused.current=true;}},[target,list.data]);
  const items=target?list.data?.filter(item=>item.run===target):list.data;
  if(!target&&!list.error&&!items?.length)return null;
  return <section aria-label="Withdrawal reviews"><h2 ref={heading} tabIndex={-1}>Withdrawal reviews</h2><Feedback error={list.error}/>
    {target&&items?.length===0 && <p>The linked withdrawal has already been resolved.</p>}{items?.map(item=><Review key={item.id} base={base} item={item} refresh={async()=>{await list.reload();await reload();}}/>)}</section>;
}

export function ReportDisposition({base,run,node,reload,equipment=false,revision}:{revision:number;base:string;run:string;node:string;reload:()=>Promise<void>;equipment?:boolean}){
  const [disposition,setDisposition]=useState<Disposition|''>(''),[evidence,setEvidence]=useState('');
  const action=useAction();
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
    await api(base+'tasks/'+run+'/'+encodeURIComponent(node)+'/complete',{revision,report:{disposition,evidence}});await reload();
  });}}><label>Observed disposition<NativeSelect required value={disposition} onChange={e=>setDisposition(e.target.value as Disposition)}>
    <option value="">Choose what happened</option>{Object.entries(dispositions).filter(([key])=>!equipment||key!=='no_effect').map(([id,label])=><option key={id} value={id}>{label}</option>)}
  </NativeSelect></label><label>Verification shared with managers<Textarea required maxLength={500} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
  <Button type="submit" disabled={action.busy||!disposition||!evidence.trim()}>Record disposition and complete</Button>{action.notice}</form>;
}

type FollowupRow={run:string;title:string;source:string;subject:string|null;node:string;kind:string;provider:string|null;assignee:string|null;
  state:string;disposition:Disposition|null;reporter:string|null;reported_at:string|null};
function Evidence({base,row}:{base:string;row:FollowupRow}){
  const [evidence,setEvidence]=useState(''),action=useAction();
  return <div><small>{row.reporter||'Provider'} · {time(row.reported_at!)}</small>
    <Button variant="link" disabled={action.busy} onClick={()=>void action.act(async()=>{
      if(evidence){setEvidence('');return;}
      const data=await api<{evidence:string}>(base+'withdrawals/evidence',{run:row.run});setEvidence(data.evidence);
    })}>{evidence?'Hide verification evidence':'View verification evidence'}</Button>{evidence&&<p>{evidence}</p>}{action.notice}</div>;
}
export function FollowupHistory({base}:{base:string}){
  const [open,setOpen]=useState(false),[page,setPage]=useState(0);
  const list=useResource<{rows:FollowupRow[];more:boolean}>(open?base+'withdrawals/followups?page='+page:null,open);
  return <Collapse onToggle={e=>setOpen(e.currentTarget.open)}><CollapseTitle>Withdrawal follow-up history</CollapseTitle><CollapseContent>
    {open&&<><Feedback error={list.error}/>{list.data?.rows.length===0&&<p>No follow-up assignments on this page.</p>}
    {list.data?.rows.map(row=><article className="row" key={row.run}><div><h3>{row.subject||row.source} · {row.node}</h3>
      <p>{row.kind} · {row.disposition?dispositions[row.disposition]:row.state==='cancelled'?'Follow-up cancelled':'Awaiting verification'} · {row.provider||row.assignee||'Awaiting assignment'}</p>
      {row.disposition&&<Evidence base={base} row={row}/>}</div></article>)}
      {(page>0||list.data?.more)&&<nav aria-label="Follow-up history pages"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
        <Button disabled={!list.data?.more} onClick={()=>setPage(page+1)}>Next</Button></nav>}</>}</CollapseContent></Collapse>;
}
