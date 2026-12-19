import { Button, SearchInput, Textarea } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,RequestReference,useAction,useResource} from './common.tsx';

type Match={run:string;title:string;state:string};
type Review=Match&{revision:number;primary_run:string|null;primary_title:string|null;reason:string|null;members:Match[];more:boolean};
function RequestSearch({base,label,select,choosePrimary=false}:{base:string;label:string;select:(row:Match)=>void;choosePrimary?:boolean}){
  const [input,setInput]=useState(''),[term,setTerm]=useState<string>(),[page,setPage]=useState(0);
  const list=useResource<{rows:(Match&{primary_run:string|null;primary_title:string|null})[];more:boolean}>(term===undefined?null:base+'duplicate-search?'+new URLSearchParams({term,page:String(page)}));
  return <section aria-label={label}><form className="buttons" onSubmit={e=>{e.preventDefault();const next=input.trim();if(page===0&&next===term)void list.reload();else{setPage(0);setTerm(next);}}}>
    <label>{label}<SearchInput maxLength={256} value={input} onValueChange={value=>setInput(value)} placeholder="Request title or ID"/></label>
    <Button type="submit">Search requests</Button></form>
    <Feedback error={list.error}/>
    {list.data&&<>{!list.data.rows.length&&<p>No matching requests.</p>}<ul>{list.data.rows.map(r=><li key={r.run}>
      <Button variant="link" onClick={()=>select(choosePrimary&&r.primary_run?{...r,run:r.primary_run,title:r.primary_title??r.title}:r)}>
        {r.title} · {r.run.slice(0,8)}{choosePrimary&&r.primary_run?' · Use primary request '+r.primary_title:''}</Button> <small>{r.state}</small>
    </li>)}</ul>{(page>0||list.data.more)&&<nav aria-label={label+' pages'}><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
      <Button disabled={!list.data.more} onClick={()=>setPage(page+1)}>Next</Button></nav>}</>}</section>;
}

function LinkEditor({base,review,refresh}:{base:string;review:Review;refresh:()=>Promise<void>}){
  const [target,setTarget]=useState<Match>(),[mode,setMode]=useState<'choose'|'clear'>(),[reason,setReason]=useState('');
  const [key,setKey]=useState(()=>crypto.randomUUID()),action=useAction();
  const change=(value:'choose'|'clear'|undefined)=>{setMode(value);setTarget(undefined);setReason('');setKey(crypto.randomUUID());};
  if(review.members.length)return <p>Open a linked request to move or clear its link before marking this primary request as a duplicate.</p>;
  return <section aria-label="Edit duplicate link">{mode===undefined?<div className="buttons">
    <Button variant="outline" onClick={()=>change('choose')}>{review.primary_run?'Change primary request':'Mark as duplicate'}</Button>
    {review.primary_run&&<Button variant="outline" onClick={()=>change('clear')}>Clear duplicate link</Button>}</div>:<>
    {mode==='choose'&&!action.busy&&<RequestSearch choosePrimary base={base} label="Find primary request" select={item=>{setTarget(item);setKey(crypto.randomUUID());}}/>}
    {target&&<p>Selected primary request · {target.title} · {target.run.slice(0,8)}</p>}
    {mode==='clear'&&<p>Remove the link to {review.primary_title}.</p>}
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      await api(base+'duplicate-review',{run:review.run,primary:mode==='clear'?null:target?.run,id:key,expected:review.revision,reason:reason.trim()});await refresh();
    });}}><label>Review reason<Textarea maxLength={500} value={reason} onChange={e=>{setReason(e.target.value);setKey(crypto.randomUUID());}}/></label>
      <div className="buttons"><Button type="submit" disabled={action.busy||!reason.trim()||mode==='choose'&&(!target||target.run===review.run||target.run===review.primary_run)}>Save duplicate review</Button>
      <Button type="button" variant="outline" disabled={action.busy} onClick={()=>change(undefined)}>Cancel</Button></div>
    </form></>}{action.notice}</section>;
}

function RequestGroup({base,run,open}:{base:string;run:string;open:(run:string)=>void}){
  const [page,setPage]=useState(0);const review=useResource<Review>(base+'duplicate-review?'+new URLSearchParams({run,page:String(page)}));
  const [notice,setNotice]=useState('');
  const r=review.data;
  return <section aria-label="Duplicate review details"><Feedback error={review.error}/>{r&&<>
    <h3>{r.title}</h3><RequestReference run={r.run}/><p>Status · {r.state}</p>
    {r.primary_run?<p>Duplicate of <Button variant="link" onClick={()=>open(r.primary_run!)}>{r.primary_title} · {r.primary_run.slice(0,8)}</Button></p>:<p>No primary request linked.</p>}
    {r.reason&&<p>Last review · {r.reason}</p>}
    {r.members.length>0&&<><h4>Requests marked as duplicates</h4><ul>{r.members.map(m=><li key={m.run}>
      <Button variant="link" onClick={()=>open(m.run)}>{m.title} · {m.run.slice(0,8)}</Button> <small>{m.state}</small></li>)}</ul></>}
    {(page>0||r.more)&&<nav aria-label="Duplicate group pages"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
      <Button disabled={!r.more} onClick={()=>setPage(page+1)}>Next</Button></nav>}
    <LinkEditor key={r.revision} base={base} review={r} refresh={async()=>{await review.reload();setNotice('Duplicate review saved.');}}/>
    {notice&&<p role="status">{notice}</p>}
    <Button variant="link" onClick={()=>void review.reload()}>Reload review</Button>
  </>}</section>;
}

export function DuplicateReview({base}:{base:string}){
  const [open,setOpen]=useState(false),[run,setRun]=useState('');
  return <section className="data-panel" aria-label="Duplicate requests"><h2 id="duplicates" tabIndex={-1}>Duplicate requests</h2>
    <Button variant="outline" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Close duplicate review':'Review duplicate requests'}</Button>
    {open&&<><p>Link reports of the same issue for managers to review. Each request keeps its own workflow and requester history.</p>
      {run?<><RequestGroup key={run} base={base} run={run} open={setRun}/>
        <Button variant="link" onClick={()=>setRun('')}>Choose another request</Button></>:
        <RequestSearch base={base} label="Find request to review" select={item=>setRun(item.run)}/>}</>}
    </section>;
}
