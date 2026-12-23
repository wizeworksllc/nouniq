import {Button,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {TriangleAlert} from 'lucide-react';
import {useState} from 'react';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {inTheirWords,type Choice} from './decide.tsx';
import type {Frame} from './frame.tsx';
import {changed} from './give.tsx';
import {Face,firstName,Heading,Pic,RowItem,Rows,Sheet,sides,Strip,when} from './parts.tsx';

type Period={id:string;name:string;active:boolean;outgoing:boolean;starts_at:string;ends_at:string;pending:number;reason:string|null};
type Coverage={managers:{actor:string;name:string;away:{from:string;until:string}[]|null}[];periods:Period[]};
const local=(d:Date)=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const add=(day:string,n:number)=>{const d=new Date(day+'T00:00');d.setDate(d.getDate()+n);return local(d);};
// A day starts at midnight, and the last day belongs to the holiday. Today starts now.
const starts=(day:string)=>day===local(new Date())?new Date():new Date(day+'T00:00'),ends=(day:string)=>new Date(add(day,1)+'T00:00');
const lastDay=(until:string)=>when(new Date(Date.parse(until)-1).toISOString()).replace(/^\d.*$/,'today').replace('Tomorrow','tomorrow');
const none='term=&owner=&service=&state=&approvalTerm=&systemTerm=&assignmentPage=0&approvalPage=0&systemPage=0';
const pill='field-shell h-auto min-h-0 w-auto py-1 text-ask font-semibold sm:text-band';

export function Cover({base,go}:{base:string;go:Frame['go']}){
  const list=useResource<Coverage>(base+'approvals/coverage',15000),mine=useResource<{queues:{approvals:{total:number;rows:Choice[]}}}>(base+'operations-page?'+none,30000),today=local(new Date());
  const [who,setWho]=useState(''),[from,setFrom]=useState(add(today,1)),[until,setUntil]=useState(add(today,8)),[why,setWhy]=useState(''),[key,setKey]=useState(()=>crypto.randomUUID()),a=useAction();
  const managers=list.data?.managers??[],person=managers.find(m=>m.actor===who)??managers[0],name=person&&firstName(person.name),edit=(act:()=>void)=>{act();setKey(crypto.randomUUID());};
  const away=person?.away?.find(p=>Date.parse(p.from)<ends(until).getTime()&&Date.parse(p.until)>starts(from).getTime()),free=managers.find(m=>m!==person&&!m.away?.some(p=>Date.parse(p.from)<ends(until).getTime()&&Date.parse(p.until)>starts(from).getTime()));
  const reload=async()=>{await Promise.all([list.reload(),mine.reload()]);changed();},out=list.data?.periods.filter(p=>p.outgoing)??[],others=list.data?.periods.filter(p=>!p.outgoing)??[],choices=mine.data?.queues.approvals;
  const end=(p:Period)=><Button variant="outline" disabled={a.busy} aria-label={(p.active?'Stop ':'Cancel ')+p.name} onClick={()=>void a.act(async()=>{await api(base+'approvals/end-coverage',{id:p.id});await reload();return p.outgoing?'You decide again.':'You do not cover for '+firstName(p.name)+' now.';})}>{p.active?'Stop it now':'Cancel it'}</Button>;
  const rows=(l:Period[])=><Rows>{l.map(p=><RowItem key={p.id} shape={<Face name={p.name}/>} title={p.name} detail={(p.active?'Until ':'From '+when(p.starts_at).replace(/^\d.*$/,'today').replace('Tomorrow','tomorrow')+' until ')+lastDay(p.ends_at)+'. '+(!p.active?'':p.pending?p.pending+(p.pending===1?' decision waits.':' decisions wait.'):p.outgoing?'Nothing waits now.':'Nothing waits for you.')+(p.reason?' '+p.reason:'')}>{end(p)}</RowItem>)}</Rows>;
  return <div className="flex flex-col gap-stack"><Heading title="Out of office" lead="Going away? Somebody can decide for you. Requests never wait for a person on holiday."/><Feedback error={list.error}/>
    {out.length>0&&<Sheet title="Who decides for you" id="who-decides">{rows(out)}</Sheet>}
    {list.data&&(!person?<Sheet><p className="m-0">You are the only manager here. An administrator can make somebody else a manager. Then that person can decide for you.</p></Sheet>:<Sheet label="Pick who decides for you"><form className="m-0 flex flex-col gap-5 py-2" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
        await api(base+'approvals/coverage',{id:key,delegate:person.actor,startsAt:starts(from).toISOString(),endsAt:ends(until).toISOString(),reason:why});setWhy('');setKey(crypto.randomUUID());await reload();return person.name+' decides for you then.';});}}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 text-ask sm:text-band"><NativeSelect className={pill} aria-label="Who decides for you" value={person.actor} onChange={e=>edit(()=>setWho(e.target.value))}>{managers.map(m=><option key={m.actor} value={m.actor}>{m.name}</option>)}</NativeSelect>
        <span>decides for me from</span><Input type="date" required className={pill} aria-label="First day" min={today} value={from} onChange={e=>edit(()=>{setFrom(e.target.value);if(e.target.value>until)setUntil(e.target.value);})}/>
        <span>until</span><Input type="date" required className={pill} aria-label="Last day" min={from} value={until} onChange={e=>edit(()=>setUntil(e.target.value))}/>
        <span>because</span><Input required maxLength={500} className={pill+' min-w-0 flex-[1_1_14rem] placeholder:font-normal'} aria-label="Why" placeholder="I am on holiday" value={why} onChange={e=>edit(()=>setWhy(e.target.value))}/></div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Button type="submit" color="primary" disabled={a.busy||!why.trim()||!from||!until||until<from||!!away}>Save it</Button><span className="text-muted">After the last day, decisions come back to you. {name} decides everything, but not {name}’s own requests.</span></div></form></Sheet>)}{a.notice}
    {away&&<Strip icon={TriangleAlert} role="status" actions={free&&<Button color="paper" onClick={()=>edit(()=>setWho(free.actor))}>Ask {firstName(free.name)} for those days</Button>}><p className="m-0"><strong>{name} is away too.</strong> {name} comes back after {lastDay(away.until)}.</p></Strip>}
    <div className={sides}><Sheet title="What they will see" id="will-see" lead={choices?.total?'If nothing changes before that day.':undefined}>{!choices?.total?<p className="m-0 text-muted">Nothing waits for your yes now.</p>:<Rows>{choices.rows.map(r=>{const t=r.subject||r.definition,f=inTheirWords(r.answers);return <RowItem key={r.run} shape={<Pic text={t}/>} title={t} detail={f.facts.slice(0,2).map(x=>x.value).join(', ')||f.quote}>
        <Button variant="outline" aria-label={'Decide '+t+' now'} onClick={()=>go({role:'manager',view:'',query:r.run})}>Decide it now</Button></RowItem>;})}</Rows>}</Sheet>
      <Sheet title="You cover for" id="you-cover">{others.length?rows(others):<p className="m-0 text-muted">Nobody asked you.</p>}</Sheet></div></div>;
}
