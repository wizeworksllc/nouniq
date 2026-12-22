import {Button,Table} from '@wizeworks/silicaui-react';
import {ArrowLeftRight} from 'lucide-react';
import {useState} from 'react';
import type {OpenRow,StuckRow} from '../stuck.ts';
import type {AgentDraft} from '../agent-work.ts';
import type {TeamLoad} from '../team-load.ts';
import {api,Feedback,pageFrom,useAction,useResource} from './common.tsx';
import {DraftCard} from './agent-drafts.tsx';
import {DecisionCard,type Choice} from './decide.tsx';
import type {Frame} from './frame.tsx';
import {changed,gaveWords,give,GiveMenu,LoadBar,loadWords,suggest,useLoad} from './give.tsx';
import {exact,Face,firstName,Heading,listOf,numberWords,Pic,RowItem,Rows,Section,Sheet,span,tableLook} from './parts.tsx';
import {To} from './task-sheet.tsx';
import {Withdrawals} from './withdrawals.tsx';

type List={rows:StuckRow[];stops:number;open:number;total:number};
type Page={queues:{approvals:{page:number;total:number;rows:Choice[]}}};
const none={term:'',owner:'',service:'',state:'',approvalTerm:'',systemTerm:'',assignmentPage:'0',systemPage:'0'};

// Only facts that the app knows. No guess about a supplier or a person.
export function whyStuck(r:OpenRow){
  const who=r.requester_id?firstName(r.requester):'The customer';
  switch(r.reason){
    case 'decide':return 'It waits for your yes.';
    case 'nobody':return 'No one was picked.';
    case 'unclaimed':return 'Nobody in '+(r.team_name??'the team')+' took it.';
    case 'late':return 'It should be done '+exact(r.due_at!)+'.';
    case 'question':return who+' did not answer a question.';
    case 'decision':return firstName(r.assignee_name)+' did not decide yet.';
    case 'no_approver':return 'No manager can say yes to this.';
    case 'blocked':return r.problem||'A step did not work.';
    default:return '';
  }
}
export const howLong=(since:string)=>{const m=(Date.now()-Date.parse(since))/6e4;return span(m<1440?Math.floor(m/60)*60||Math.floor(m):Math.floor(m/1440)*1440);};
export function Owner({r}:{r:Pick<OpenRow,'assignee_name'|'team_name'|'kind'>}){
  const name=r.assignee_name??r.team_name;
  return name?<span className="inline-flex items-center gap-2.5"><Face name={name} size="sm"/><span className="min-w-0 wrap-anywhere">{name}</span></span>:r.kind?<strong className="font-semibold text-error">Nobody</strong>:<span className="text-muted">It waits by itself</span>;
}

// Who has too much work and who can help, in one sentence.
export function loadTitle(load:TeamLoad){
  const full=load.people.filter(p=>p.load==='full').map(p=>firstName(p.name)),room=load.people.filter(p=>p.load==='room').map(p=>firstName(p.name));
  const has=(l:string[])=>l.length>1?' have ':' has ';
  if(!load.people.length)return 'Nobody is in a team yet.';
  if(!full.length)return room.length===load.people.length&&room.length>1?'Everybody has room.':room.length?listOf(room)+has(room)+'room.':'The work fits.';
  return listOf(full)+has(full)+'too much.'+(room.length?' '+listOf(room)+has(room)+'room.':'');
}
export function useMove(base:string,load:ReturnType<typeof useLoad>){
  const a=useAction(),m=load.data?.move,to=load.data?.people.find(p=>p.actor===m?.to);
  return {...a,title:m?.title,to:to&&firstName(to.name),go:m&&to?()=>void a.act(async()=>{
    try{await api(base+'reassign',{run:m.run,node:m.node,revision:m.revision,provider:m.to,reason:'A manager moved this to share the work.'});}finally{await load.reload();}
    changed();return firstName(to.name)+' has “'+m.title+'” now.';}):undefined};
}

export function Stuck({base,w,go}:{base:string;w:Frame['w'];go:Frame['go']}){
  const [page,setPage]=useState(0),[all,setAll]=useState(false),[notice,notify]=useState(''),a=useAction();
  const list=useResource<List>(base+'stuck',10000),mine=useResource<Page>(base+'operations-page?'+new URLSearchParams({...none,approvalPage:String(page)}),10000,base),drafts=useResource<{rows:AgentDraft[];total:number}>(base+'agent-drafts',10000),load=useLoad(base),move=useMove(base,load);
  const reload=async()=>{await Promise.all([list.reload(),drafts.reload(),mine.reload(),load.reload()]);},d=list.data,rows=d?.rows??[],yours=rows.filter(r=>r.reason==='decide').length,others=rows.filter(r=>r.reason!=='decide');
  const choices=mine.data?.queues.approvals,at=pageFrom(choices?.page,page,mine.updating),names=new Map(rows.map(r=>[r.run,r])),look=(run:string)=>go({role:'manager',view:'',query:run});
  const waiting=drafts.data?.total??0;
  const title=!d||!drafts.data?'What is stuck':waiting?numberWords(waiting)+(waiting===1?' agent waits':' agents wait')+' for you.'+(d.total?' '+numberWords(d.total)+(d.total===1?' request is':' requests are')+' stuck.':''):!d.total?'Nothing is stuck.':yours===d.total?numberWords(yours)+(yours===1?' request needs':' requests need')+' your yes.':
    numberWords(d.total)+(d.total===1?' request is':' requests are')+' stuck.'+(yours?' '+numberWords(yours)+(yours===1?' needs':' need')+' your yes.':'');
  const moving=d?Math.max(0,d.open-d.total):0,now=new Date().toLocaleString(undefined,{weekday:'long',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'});
  const action=(r:StuckRow)=>{
    if(r.kind==='humanTask'&&r.reason!=='question'&&r.reason!=='blocked'){
      const best=r.reason==='late'?undefined:suggest(load.data,[r]),pick=(to:Parameters<typeof give>[2])=>void a.act(async()=>{try{await give(base,r,to);}finally{await reload();}changed();return gaveWords(to);});
      return best?<Button variant="outline" disabled={a.busy} aria-label={'Give '+r.title+' to '+best.name} onClick={()=>pick(best)}>Give to {firstName(best.name)}</Button>:<GiveMenu base={base} jobs={[r]} load={load.data} pick={pick} disabled={a.busy}>Give it to</GiveMenu>;
    }
    if(r.reason==='no_approver'&&w.roles.includes('designer'))return <Button variant="outline" onClick={()=>go({role:'designer',view:'People'})}>Pick a manager</Button>;
    return <Button variant="outline" aria-label={'Look at '+r.title} onClick={()=>look(r.run)}>Look at it</Button>;
  };
  return <div className="flex flex-col gap-[calc(var(--spacing-stack)*1.35)]"><Heading title={title} lead={d&&(moving?moving+(d.total?' other':'')+(moving===1?' open request is moving. ':' open requests are moving. '):'')+now+'.'}/>
    <Feedback error={list.error||mine.error||drafts.error} message={notice}/>{a.notice}
    {!!drafts.data?.rows.length&&<section aria-label="From your agents" className="m-0 flex flex-col gap-4"><div className="grid items-start gap-4 xl:grid-cols-2">{drafts.data.rows.map(x=><DraftCard key={x.id} base={base} draft={x} reload={reload} notify={notify} open={()=>look(x.run)}/>)}</div>
      {waiting>drafts.data.rows.length&&<p className="m-0 text-muted">And {waiting-drafts.data.rows.length} more after these.</p>}</section>}
    {!!choices?.rows.length&&<section aria-label="You decide" className="m-0 flex flex-col gap-4"><div className="grid items-start gap-4 xl:grid-cols-2">{choices.rows.map(r=><DecisionCard key={r.run} base={base} run={{...r,requester:names.get(r.run)?.requester,requester_id:names.get(r.run)?.requester_id}} reload={reload} notify={notify} open={()=>look(r.run)}/>)}</div>
      {choices.total>10&&<nav aria-label="More decisions" className="flex items-center gap-2"><Button variant="outline" disabled={!at} onClick={()=>setPage(at-1)}>Back</Button><Button variant="outline" disabled={(at+1)*10>=choices.total} onClick={()=>setPage(at+1)}>More</Button></nav>}</section>}
    {!!d?.stops&&<Withdrawals base={base} reload={reload} tell={notify}/>}
    {others.length>0&&<Sheet title="Stuck with someone else" id="stuck-others"><Table stack="2xl" className={tableLook}><thead><tr><th scope="col">What</th><th scope="col">Why it stopped</th><th scope="col">For</th><th scope="col">Who has it</th><th scope="col" className="text-right!">Do something</th></tr></thead>
      <tbody>{(all?others:others.slice(0,8)).map(r=><tr key={r.run}><th scope="row"><span className="flex items-center gap-3.5 text-left"><Pic text={r.title} kind={r.request_type} size="fit"/><span className="min-w-0 wrap-anywhere"><To onClick={()=>look(r.run)}>{r.title}</To>{r.requester&&<span className="block text-sm font-normal text-muted">{r.requester}</span>}</span></span></th>
        <td data-label="Why it stopped" className="wrap-anywhere">{whyStuck(r)}</td><td data-label="For" className="font-semibold whitespace-nowrap">{howLong(r.since)}</td><td data-label="Who has it"><Owner r={r}/></td><td className="@2xl:text-right">{action(r)}</td></tr>)}</tbody></Table>
      {others.length>8&&!all&&<Button variant="ghost" color="primary" className="-ml-3 self-start" onClick={()=>setAll(true)}>Show {others.length-8} more</Button>}</Sheet>}
    {!!load.data?.people.length&&<section aria-labelledby="who-has-room" className="m-0 grid items-start gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)]"><div className="flex flex-col items-start gap-2.5"><Section id="who-has-room" title={loadTitle(load.data)}/>
        <p className="m-0 text-muted">{load.data.people.some(p=>p.day&&p.booked!==null)?'Hours of work for today, against the hours each person has.':'Open jobs of each person.'}</p>
        {move.go?<Button variant="outline" disabled={move.busy} onClick={move.go}><ArrowLeftRight size={18}/>Move work to {move.to}</Button>:<Button variant="outline" onClick={()=>go({role:'manager',view:'Team'})}>See your team</Button>}{move.notice}</div>
      <div className="min-w-0 [&>.list]:bg-transparent"><Rows label="Your team today">{load.data.people.slice(0,5).map(p=><RowItem key={p.actor} shape={<Face name={p.name}/>} title={p.name} detail={p.teams.map(t=>load.data!.teams.find(x=>x.id===t)?.name).filter(Boolean).join(', ')||undefined}>
        <span className="w-48 max-md:w-32 max-sm:flex-1"><LoadBar p={p}/></span><span className="min-w-24 text-base-content">{p.on?loadWords(p):'Not at work'}</span></RowItem>)}</Rows></div></section>}</div>;
}
