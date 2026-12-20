import {Button,Card,Checkbox,NativeSelect,SearchInput,Table,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {Copy,SlidersHorizontal} from 'lucide-react';
import {useState} from 'react';
import type {findAlike} from '../look-alike.ts';
import type {DoneRow,WorkPage} from '../open-work.ts';
import type {OpenRow} from '../stuck.ts';
import type {WorkOrder,WorkState} from '../work-filter.ts';
import {api,Feedback,pageFrom,useAction,useResource} from './common.tsx';
import type {Frame} from './frame.tsx';
import {canGive,each,firstTarget,gaveWords,give,GiveMenu,suggest,useLoad,type Target} from './give.tsx';
import {Face,firstName,Heading,isLate,listOf,numberWords,onDay,Pic,Sheet,Strip,tableLook,Tag,when} from './parts.tsx';
import {SavedViews} from './saved-views.tsx';
import {To} from './task-sheet.tsx';
import {FollowupHistory} from './withdrawals.tsx';

export type Alike=Awaited<ReturnType<typeof findAlike>>;
type Filters={term:string;state:WorkState;order:WorkOrder;owner:string;service:string};
const plain:Filters={term:'',state:'',order:'due',owner:'',service:''};
const tabs=[['','Everything','all'],['stuck','Stuck','stuck'],['nobody','Nobody has it','nobody']] as const;
const more:Record<string,string>={approval:'Waits for a yes',reply:'Waits for an answer',escalated:'Late',system:'Waits by itself',done:'Finished'};
const orders:Record<WorkOrder,string>={due:'what is due first',priority:'what matters most',oldest:'what is oldest'};
const soon=(r:OpenRow)=>!!r.due_at&&Date.parse(r.due_at)-Date.now()<864e5;

export function StateTag({r}:{r:OpenRow}){
  if(isLate(r.due_at))return <Tag tone="error">Late</Tag>;
  if(r.reason)return <Tag tone="warning">Stuck</Tag>;
  if(r.question_id||r.wake_at)return <Tag>Waiting</Tag>;
  return soon(r)?<Tag tone="error">Due soon</Tag>:<Tag tone="primary">Moving</Tag>;
}
export const alikeTitle=(g:Alike[number])=>numberWords(g.people)+(g.people===1?' person asks':' people ask')+' for the same thing.';
export const alikeNames=(g:Alike[number])=>[...new Set(g.requests.map(r=>firstName(r.requester)))];
function closedWords(r:DoneRow){return r.state==='completed'?'Done':r.state==='rejected'?'A no':r.closure_kind==='withdrawn'?'Stopped':r.closure_kind==='failed'?'Did not work':r.closure_kind==='no_reply'?'No answer':r.closure_kind==='false_alarm'?'False alarm':'Closed';}

export function OpenWork({base,me,go,start}:{base:string;me:string;go:Frame['go'];start:WorkState}){
  const [f,set]=useState<Filters>({...plain,state:start}),[page,setPage]=useState(0),[picked,pick]=useState<string[]>([]),[asking,setAsking]=useState(false),a=useAction();
  const done=f.state==='done',path=base+'open-work?'+new URLSearchParams({...f,page:String(page)});
  const list=useResource<WorkPage>(path,10000,base+(done?'done':'open')),load=useLoad(base),alike=useResource<Alike>(base+'look-alike',60000);
  const d=done?undefined:list.data,ended=done?list.data as unknown as {rows:DoneRow[];more:boolean;page:number}|undefined:undefined,rows=d?.rows??[],chosen=rows.filter(r=>picked.includes(r.run));
  const change=(patch:Partial<Filters>)=>{set({...f,...patch});setPage(0);pick([]);},look=(run:string)=>go({role:'manager',view:'',query:run}),narrowed=!!f.owner||!!f.service||f.state in more;
  const at=pageFrom(list.data?.page,page,list.updating),turn=(to:number)=>{setPage(to);pick([]);document.getElementById('open-work')?.focus();};
  const run=(work:()=>Promise<string>)=>void a.act(async()=>{try{return await work();}finally{await list.reload();pick([]);}});
  const jobs=chosen.filter(canGive),best=suggest(load.data,jobs),many=(n:number)=>n===1?'One request':numberWords(n)+' requests',group=alike.data?.[0];
  const handOut=(to:Target)=>run(()=>each(jobs,j=>give(base,j,to),n=>n===1&&jobs.length===1?gaveWords(to):firstTarget(to)+' has '+many(n).toLowerCase()+' more now.'));
  const title=!d?done?'Finished requests':'All open work':d.counts.all?d.counts.all+(d.counts.all===1?' open request. ':' open requests. ')+(d.counts.stuck?d.counts.stuck+(d.counts.stuck===1?' is stuck.':' are stuck.'):'All of them move.'):'No open requests.';
  return <div className="flex flex-col gap-stack"><Heading id="open-work" title={title} lead={done?'The newest ones come first.':'Tick some, then give them to one person at once.'}>
      <SearchInput className="w-full sm:w-72 lg:w-84" maxLength={256} aria-label="Find a request, person or thing" placeholder="Find a request, person or thing" value={f.term} onValueChange={term=>change({term})}/></Heading>
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <ToggleGroup color="neutral" className="max-md:w-full max-md:flex-wrap max-md:[&_button]:flex-auto max-md:[&_button]:px-2" aria-label="Which requests" value={[f.state||'all']} onValueChange={([v])=>{if(v!==undefined)change({state:(v==='all'?'':v) as WorkState});}}>{tabs.map(([state,name,key])=><ToggleGroupItem key={state} value={state||'all'}><span className="whitespace-nowrap">{name}{d&&<><span className="max-sm:hidden">,</span> {d.counts[key]}</>}</span></ToggleGroupItem>)}</ToggleGroup>
      <div className="flex flex-wrap items-center gap-2">{!done&&<label className="m-0 flex items-center gap-2 font-normal text-muted"><span className="whitespace-nowrap">Sorted by</span><NativeSelect value={f.order} onChange={e=>change({order:e.target.value as WorkOrder})}>{Object.entries(orders).map(([k,v])=><option key={k} value={k}>{v}</option>)}</NativeSelect></label>}
        <Button variant={narrowed?'solid':'ghost'} color={narrowed?'sand':undefined} className="btn-square" aria-label={'More filters'+(narrowed?', a filter is on':'')} aria-expanded={asking} onClick={()=>setAsking(!asking)}><SlidersHorizontal size={20}/></Button></div></div>
    {(asking||narrowed)&&<div role="group" aria-label="More filters" className="flex flex-wrap items-end gap-3">
      <label className="m-0 flex-[1_1_11rem] sm:max-w-64">Show<NativeSelect value={f.state in more?f.state:''} onChange={e=>change({state:e.target.value as WorkState})}><option value="">Every open request</option>{Object.entries(more).map(([k,v])=><option key={k} value={k}>{v}</option>)}</NativeSelect></label>
      {!done&&<><label className="m-0 flex-[1_1_11rem] sm:max-w-64">Who has it<NativeSelect value={f.owner} onChange={e=>change({owner:e.target.value})}><option value="">Everybody</option>{f.owner&&!d?.owners.some(o=>o.id===f.owner)&&<option value={f.owner}>Somebody who has no work now</option>}{d?.owners.map(o=><option key={o.id} value={o.id}>{o.name}, {o.count}</option>)}</NativeSelect></label>
        <label className="m-0 flex-[1_1_11rem] sm:max-w-64">What it is<NativeSelect value={f.service} onChange={e=>change({service:e.target.value})}><option value="">Every kind</option>{[...new Set([...(d?.services??[]),...(f.service?[f.service]:[])])].map(s=><option key={s}>{s}</option>)}</NativeSelect></label></>}
      {(narrowed||f.term)&&<Button variant="ghost" color="primary" onClick={()=>change(plain)}>Show everything</Button>}
      <div className="w-full"><SavedViews base={base} role="manager" filters={{term:f.term,owner:f.owner,service:f.service,state:f.state,approvalTerm:'',systemTerm:''}} apply={v=>change({term:v.term,owner:v.owner,service:v.service,state:v.state as WorkState})}/></div></div>}
    <Feedback error={list.error}/>{a.notice}
    {!done&&group&&!f.term&&<Strip icon={Copy} actions={<Button color="paper" onClick={()=>go({role:'manager',view:'Same'})}>See them</Button>}><p className="m-0"><strong>{alikeTitle(group)}</strong> {listOf(alikeNames(group))} {group.words.length?'write “'+group.words.slice(0,3).join(', ')+'”':'ask about '+group.requests[0].definition}.{alike.data!.length>1&&' And '+(alike.data!.length-1)+' more.'}</p></Strip>}
    {chosen.length>0&&<Card role="region" aria-label="What to do with them" data-theme="dark" className="side sticky top-3 z-10 flex-row flex-wrap items-center gap-x-4 gap-y-3 border-0 px-5 py-3"><strong role="status" className="flex-[1_1_9rem] font-semibold">{many(chosen.length)} chosen</strong>
      <div className="flex flex-wrap gap-2.5">{best&&<Button color="neutral" disabled={a.busy} onClick={()=>handOut(best)}>Give to {firstName(best.name)}</Button>}
        {jobs.length>0&&<GiveMenu base={base} jobs={jobs} load={load.data} pick={handOut} disabled={a.busy} variant={best?'outline':'solid'} color={best?undefined:'neutral'}>{best?'Somebody else':'Give to'}</GiveMenu>}
        <Button color="neutral" disabled={a.busy||chosen.every(r=>r.priority===3)} onClick={()=>run(()=>each(chosen.filter(r=>r.priority!==3),r=>api(base+'priority',{run:r.run,priority:3,revision:r.priority_revision}),n=>many(n)+(n===1?' comes':' come')+' first now.'))}>Make it first</Button>
        {chosen.length>1&&chosen.length<=10&&<Button color="neutral" disabled={a.busy} onClick={()=>go({role:'manager',view:'Same',query:chosen.map(r=>r.run).join(',')})}>Make it one job</Button>}
        <Button variant="ghost" onClick={()=>pick([])}>Clear</Button></div></Card>}
    {d&&<Sheet label="Open requests">{!rows.length?<p className="m-0 text-muted">{d.counts.all?'No request matches.':'New requests show up here by themselves.'}</p>:
      <Table stack="2xl" className={tableLook+' [&_:is(th,td):first-child]:w-11'}><thead><tr><td><span className="sr-only">Pick</span></td><th scope="col">Request</th><th scope="col">For</th><th scope="col">Who has it</th><th scope="col">Due or waiting</th><th scope="col"><span className="sr-only">How it goes</span></th></tr></thead>
        <tbody>{rows.map(r=>{const on=picked.includes(r.run),name=r.assignee_name??r.team_name;return <tr key={r.run}><td className="align-middle"><Checkbox color="primary" aria-label={'Pick '+r.title+(r.requester?' for '+r.requester:'')} checked={on} onChange={()=>pick(on?picked.filter(x=>x!==r.run):[...picked,r.run])}/></td>
          <th scope="row"><span className="flex items-center gap-3.5 text-left"><Pic text={r.title} kind={r.request_type} size="sm"/><span className="min-w-0 wrap-anywhere"><To onClick={()=>look(r.run)}>{r.title}</To>{r.parent_title&&<span className="block text-sm font-normal text-muted">Part of {r.parent_title}</span>}</span></span></th>
          <td data-label="For">{r.requester??'Nobody'}</td>
          <td data-label="Who has it">{name?<span className="inline-flex items-center gap-2.5"><Face name={name} size="xs"/>{r.assignee_name===me?'You':r.assignee_name?firstName(name):name}</span>:r.kind?<strong className="font-semibold text-note-content">Nobody</strong>:<span className="text-muted">It waits by itself</span>}</td>
          <td data-label="Due or waiting">{r.wake_at&&!r.kind?'Goes on '+onDay(r.wake_at):r.due_at&&(!r.reason||isLate(r.due_at))?when(r.due_at,true):'Since '+when(r.since).replace('Yesterday','yesterday')}</td><td className="@2xl:text-right"><StateTag r={r}/></td></tr>;})}</tbody></Table>}
      {d.matched>rows.length&&<nav aria-label="More requests" className="flex flex-wrap items-center gap-2 pt-1"><Button variant="outline" disabled={!at} onClick={()=>turn(at-1)}>Back</Button><Button variant="outline" disabled={(at+1)*20>=d.matched} onClick={()=>turn(at+1)}>More</Button><span className="text-sm text-muted">{d.page*20+1} to {d.page*20+rows.length} of {d.matched}</span></nav>}</Sheet>}
    {ended&&<Sheet label="Finished requests">{!ended.rows.length?<p className="m-0 text-muted">No finished request matches.</p>:<Table stack="2xl" className={tableLook}><thead><tr><th scope="col">Request</th><th scope="col">For</th><th scope="col">Finished</th><th scope="col"><span className="sr-only">How it ended</span></th></tr></thead>
        <tbody>{ended.rows.map(r=><tr key={r.run}><th scope="row"><span className="flex items-center gap-3.5 text-left"><Pic text={r.title} kind={r.request_type} size="sm"/><span className="min-w-0 wrap-anywhere"><To onClick={()=>look(r.run)}>{r.title}</To></span></span></th><td data-label="For">{r.requester??'Nobody'}</td><td data-label="Finished">{when(r.finished,true)||'Not known'}</td>
          <td className="@2xl:text-right"><Tag tone={r.state==='completed'?'primary':'neutral'}>{closedWords(r)}</Tag></td></tr>)}</tbody></Table>}
      {(ended.page>0||ended.more)&&<nav aria-label="More requests" className="flex gap-2 pt-1"><Button variant="outline" disabled={!at} onClick={()=>turn(at-1)}>Back</Button><Button variant="outline" disabled={!ended.more} onClick={()=>turn(at+1)}>More</Button></nav>}</Sheet>}
    {done&&<FollowupHistory base={base}/>}</div>;
}
