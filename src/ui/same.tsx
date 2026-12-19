import {Button,Card,CardBody,Input,SearchInput} from '@wizeworks/silicaui-react';
import {MessageCircle,Undo2} from 'lucide-react';
import {useEffect,useState} from 'react';
import {api,Feedback,useAction,useResource} from './common.tsx';
import type {Frame} from './frame.tsx';
import {changed} from './give.tsx';
import {alikeNames,alikeTitle,type Alike} from './open-work.tsx';
import {BackLink,exact,Face,firstName,Heading,listOf,numberWords,Pic,RowItem,Rows,Shape,Sheet,Tag} from './parts.tsx';
import {To} from './task-sheet.tsx';

// Several people ask for the same fix. A manager joins the requests, or says that they differ.
type Match={run:string;title:string;state:string;primary_run?:string|null;primary_title?:string|null};
type Review=Match&{revision:number;primary_run:string|null;primary_title:string|null;reason:string|null;members:Match[];more:boolean};
type One={run:string;subject:string|null;definition:string;requester:string|null;started:string|null;queued_at:string;assignee:string|null;unassigned:boolean;team:string|null;primary_run:string|null};
const states:Record<string,string>={ready:'Moving',waiting:'Moving',completed:'Done',rejected:'A no',cancelled:'Stopped'};
async function join(base:string,run:string,primary:string|null,reason:string){
  const now=await api<Review>(base+'duplicate-review?'+new URLSearchParams({run,page:'0'}));
  if(now.primary_run===primary)return;
  await api(base+'duplicate-review',{run,primary,id:crypto.randomUUID(),expected:now.revision,reason});
}

export function Same({base,query,go}:{base:string;query:string;go:Frame['go']}){
  const runs=query.split(',').filter(Boolean),alike=useResource<Alike>(runs.length?null:base+'look-alike',60000),[notice,notify]=useState('');
  const back=()=>go({role:'manager',view:'',query:runs.length===1?runs[0]:undefined}),groups=alike.data??[];
  const finish=async(text:string)=>{notify(text);await alike.reload();document.getElementById('same')?.focus();};
  if(runs.length===1)return <ByHand base={base} run={runs[0]} go={go} back={back}/>;
  if(runs.length>1)return <div className="flex flex-col gap-stack"><BackLink onClick={back}>All open work</BackLink>{notice?<Heading id="same" title={notice}><Button color="primary" onClick={back}>See all open work</Button></Heading>:
    <><Heading id="same" title={'Are these '+numberWords(runs.length).toLowerCase()+' the same?'} lead="Join them, and your team sees that it is one problem."/><Group base={base} runs={runs} why="A manager joined them." finish={finish} go={go}/></>}</div>;
  return <div className="flex flex-col gap-stack"><BackLink onClick={back}>All open work</BackLink>
    <Heading id="same" title={groups.length===1?alikeTitle(groups[0]):groups.length?numberWords(groups.length)+' things come from more than one person.':alike.data?'Nobody asks for the same thing now.':'The same thing twice'} lead={groups.length?'Join them, and your team sees that it is one problem.':alike.data?'We look at the words that people write. You can also join requests by hand.':undefined}/>
    <Feedback error={alike.error} message={notice}/>
    {groups.map(g=><section key={g.requests[0].run} aria-label={alikeTitle(g)} className="m-0 flex flex-col gap-stack"><Group base={base} runs={g.requests.map(r=>r.run)} title={groups.length>1?alikeTitle(g):undefined} finish={finish} go={go}
      words={g.words} why={'They ask for the same thing'+(g.words.length?': '+g.words.join(', '):'')+'.'} apart={()=>api(base+'look-alike/dismiss',{runs:g.requests.map(r=>r.run)}).then(()=>finish('Good. We do not show '+listOf(alikeNames(g))+' together again.'))}/></section>)}
    <Sheet title="Join requests by hand" id="join-by-hand" lead="Find one request. Then pick the one it belongs to."><Find base={base} pick={r=>go({role:'manager',view:'Same',query:r.run})}/></Sheet></div>;
}
function Group({base,runs,title,words=[],why,finish,apart,go}:{base:string;runs:string[];title?:string;words?:string[];why:string;finish:(text:string)=>Promise<void>;apart?:()=>Promise<unknown>;go:Frame['go']}){
  const [rows,setRows]=useState<One[]>(),[error,setError]=useState(''),[first,setFirst]=useState(runs[0]),a=useAction(),key=runs.join(',');
  useEffect(()=>{let live=true;Promise.all(runs.map(run=>api<One>(base+'open-work/'+run))).then(r=>live&&setRows(r),e=>live&&setError((e as Error).message));return ()=>{live=false;};},[base,key]);
  if(!rows)return <Feedback error={error} message={error?'':'One moment…'}/>;
  const lead=rows.find(r=>r.run===first)??rows[0],others=rows.filter(r=>r!==lead),owner=lead.unassigned?null:lead.assignee,name=(r:One)=>firstName(r.requester),names=listOf([...new Set(others.map(name))]);
  return <>{title&&<h2 className="m-0 text-section font-semibold">{title}</h2>}
    <ul className="m-0 grid list-none gap-4 p-0 sm:grid-cols-2 xl:grid-cols-3">{[lead,...others].map(r=><li key={r.run} className="min-w-0"><Card className={'h-full '+(r===lead?'border-2 border-primary':'')}><CardBody className="gap-3 p-panel">
      <div className="flex items-center gap-2.5"><Face name={r.requester} size="xs"/><span className="min-w-0 flex-1 wrap-anywhere">{r.requester??'A customer'}</span><span className="text-sm text-muted">{exact(r.started??r.queued_at)}</span></div>
      <h3 className="m-0 text-ask font-semibold wrap-anywhere [&_.btn]:text-[length:inherit]"><To onClick={()=>go({role:'manager',view:'',query:r.run})}>{r.subject||r.definition}</To></h3>
      {words.length>0&&<p className="m-0 text-muted">They write “{words.slice(0,4).join(', ')}”.</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1"><Tag tone={r===lead?'primary':'neutral'}>{r===lead?'This one stays':'Joins the first one'}</Tag>{r!==lead&&<Button variant="ghost" size="sm" color="primary" disabled={a.busy} aria-label={'Keep the request of '+name(r)} onClick={()=>setFirst(r.run)}>Keep this one</Button>}</div></CardBody></Card></li>)}</ul>
    <div className="flex flex-wrap items-center gap-2.5"><Button color="primary" disabled={a.busy} onClick={()=>void a.act(async()=>{for(const r of others)await join(base,r.run,lead.run,why);changed();await finish('Joined. It is one job now.');})}>Make it one job</Button>
      {apart&&<Button variant="ghost" color="primary" disabled={a.busy} onClick={()=>void a.act(async()=>{await apart();})}>They are not the same</Button>}</div>{a.notice}
    <Sheet title="What happens then" id={'then-'+first}><Rows>
      <RowItem shape={<Face name={owner}/>} title={(owner?firstName(owner):'The team')+' starts with one request'} detail={owner?firstName(owner)+' has the request of '+name(lead)+' already.':'Nobody has the request of '+name(lead)+' yet.'}/>
      <RowItem shape={<Shape noun="process"><MessageCircle/></Shape>} title={names+(others.length===1?' keeps the request':' keep their requests')} detail="Each person still gets an own answer. Close the others when the fix works."/>
      <RowItem shape={<Shape noun="process"><Undo2/></Shape>} title="You can split them again" detail="Nothing is lost. Each person keeps their own messages."/></Rows></Sheet></>;
}
function Find({base,pick,not}:{base:string;pick:(r:Match)=>void;not?:string}){
  const [input,setInput]=useState(''),[term,setTerm]=useState<string>(),[page,setPage]=useState(0);
  const list=useResource<{rows:Match[];more:boolean}>(term===undefined?null:base+'duplicate-search?'+new URLSearchParams({term,page:String(page)})),rows=list.data?.rows.filter(r=>r.run!==not);
  return <div className="flex flex-col gap-2"><form className="m-0 flex flex-wrap gap-2.5" onSubmit={e=>{e.preventDefault();setPage(0);if(input.trim()===term)void list.reload();else setTerm(input.trim());}}>
      <SearchInput className="min-w-0 flex-[1_1_14rem] sm:max-w-md" aria-label="Title or number of a request" placeholder="Title or number" maxLength={256} value={input} onValueChange={setInput}/><Button type="submit" variant="outline">Find it</Button></form>
    <Feedback error={list.error}/>{rows&&!rows.length&&<p role="status" className="m-0 text-muted">No request matches.</p>}
    {!!rows?.length&&<Rows label="Requests that match">{rows.map(r=><RowItem key={r.run} shape={<Pic text={r.title} size="sm"/>} title={r.title} detail={'Number '+r.run.slice(0,8)+(r.primary_run?'. Joined with '+r.primary_title:'')} open={()=>pick(r)}><Tag>{states[r.state]??r.state}</Tag></RowItem>)}</Rows>}
    {(page>0||list.data?.more)&&<nav aria-label="More requests" className="flex gap-2"><Button variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Back</Button><Button variant="outline" disabled={!list.data?.more} onClick={()=>setPage(page+1)}>More</Button></nav>}</div>;
}
function ByHand({base,run,go,back}:{base:string;run:string;go:Frame['go'];back:()=>void}){
  const [page,setPage]=useState(0),[why,setWhy]=useState(''),[target,setTarget]=useState<Match>(),a=useAction(),review=useResource<Review>(base+'duplicate-review?'+new URLSearchParams({run,page:String(page)})),r=review.data;
  const act=(work:()=>Promise<void>,said:string)=>void a.act(async()=>{try{await work();}finally{await review.reload();}setTarget(undefined);setWhy('');changed();return said;});
  // A request that others joined stays the first one. Then the other request joins it.
  const link=(to:Match)=>act(()=>r!.members.length?join(base,to.run,run,why.trim()||'A manager joined them.'):join(base,run,to.primary_run??to.run,why.trim()||'A manager joined them.'),'Joined. It is one job now.');
  const split=(m:Match)=><Button variant="outline" disabled={a.busy} aria-label={'Split '+m.title+', number '+m.run.slice(0,8)} onClick={()=>act(()=>join(base,m.run,null,'A manager split them.'),'They are apart again.')}>Split it</Button>;
  const row=(m:Match,first:boolean)=><RowItem key={m.run} shape={<Pic text={m.title} size="sm"/>} title={m.title} detail={'Number '+m.run.slice(0,8)} open={()=>go({role:'manager',view:'',query:m.run})}>{first&&<Tag tone="primary">This one stays</Tag>}<Tag>{states[m.state]??m.state}</Tag>{!first&&split(m)}</RowItem>;
  return <div className="flex flex-col gap-stack"><BackLink onClick={back}>{r?.title??'All open work'}</BackLink><Heading id="same" title={r?.primary_run||r?.members.length?'These requests belong together.':'Is it the same as another one?'} lead={r?.reason??undefined}/><Feedback error={review.error}/>{a.notice}
    {r&&(r.primary_run||r.members.length>0||page>0)&&<Sheet label="Joined requests"><Rows>{r.primary_run?<>{row({run:r.primary_run,title:r.primary_title??'A request',state:'waiting'},true)}{row(r,false)}</>:<>{row(r,true)}{r.members.map(m=>row(m,false))}</>}</Rows>
      {(page>0||r.more)&&<nav aria-label="More joined requests" className="flex gap-2"><Button variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Back</Button><Button variant="outline" disabled={!r.more} onClick={()=>setPage(page+1)}>More</Button></nav>}</Sheet>}
    {r&&<Sheet title={r.members.length?'Join one more':r.primary_run?'Join it with a different one':'Which one is the same?'} id="join-more">{target?<form className="m-0 flex flex-col gap-3" onSubmit={e=>{e.preventDefault();link(target);}}>
        <p className="m-0">“{r.title}” and “{target.primary_run?target.primary_title:target.title}” become one job.</p><label className="m-0 max-w-md">Why?<Input autoFocus maxLength={500} placeholder="Only managers read this" value={why} onChange={e=>setWhy(e.target.value)}/></label>
        <div className="flex flex-wrap gap-2.5"><Button type="submit" color="primary" disabled={a.busy}>Make it one job</Button><Button type="button" variant="outline" disabled={a.busy} onClick={()=>setTarget(undefined)}>Pick another one</Button></div></form>:<Find base={base} pick={setTarget} not={run}/>}</Sheet>}</div>;
}
