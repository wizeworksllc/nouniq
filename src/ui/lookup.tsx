import {Badge,Button,SearchInput,Table} from '@wizeworks/silicaui-react';
import {ArrowLeft,ArrowLeftRight,ChevronRight,MapPin,PackagePlus,Plus,Upload,UserRound,Users,type LucideIcon} from 'lucide-react';
import {useEffect,useState,type ReactNode} from 'react';
import type {Found,Job,LookupRole,PersonCard,PersonRow,PlaceCard,PlaceRow,ThingCard,ThingFilter,ThingRow} from '../lookups.ts';
import {Feedback,pageFrom,useResource} from './common.tsx';
import {EditRecord,ManyRecords} from './directory-edit.tsx';
import {EquipmentHistory} from './equipment.tsx';
import type {Go} from './frame.tsx';
import {dueWords,exact,Face,firstName,Heading,isLate,Pair,Pic,RowItem,Rows,Section,Shape,Sheet,sides,sinceDay,tableLook,Tag,theDay,useTwoSides,when} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {To} from './task-sheet.tsx';
import {writeRoute} from './workspace-route.ts';

type Props={base:string;role:LookupRole;initial:string;go:Go;canAsk:boolean};
const noon=(day:string)=>day+'T12:00:00';
const size=20;

function useList<T extends {page:number}>(base:string,role:LookupRole,kind:string,filter:ThingFilter='all'){
  const [term,write]=useState(''),[index,turn]=useState(0);
  const list=useResource<T>(base+'lookup/'+role+'/'+kind+'?'+new URLSearchParams({term,page:String(index),filter}),30000,base+kind);
  return {...list,at:pageFrom(list.data?.page,index,list.updating),term,search:(v:string)=>{write(v);turn(0);},turn};
}
// The address of the page names the one that is open, so a link or the Back button can open it again.
function useChoice(initial:string){
  const [id,setId]=useState(initial);
  const choose=(next:string)=>{const url=new URL(location.href);if(next)url.searchParams.set('q',next);else url.searchParams.delete('q');writeRoute(url);setId(next);};
  useEffect(()=>{if(id)document.getElementById('looked-up')?.focus({preventScroll:matchMedia('(min-width:64rem)').matches});},[id]);
  return [id,choose] as const;
}
function Turn<T>({data,at,turn}:{data?:Found<T>;at:number;turn:(page:number)=>void}){
  if(!data||data.matched<=size)return null;
  return <nav aria-label="More of this list" className="flex flex-wrap items-center gap-2"><Button variant="outline" disabled={!at} onClick={()=>turn(at-1)}>Back</Button><Button variant="outline" disabled={(at+1)*size>=data.matched} onClick={()=>turn(at+1)}>More</Button>
    <span className="text-sm text-muted">{data.page*size+1} to {data.page*size+data.rows.length} of {data.matched}</span></nav>;
}
// The list is on the left and the one you picked is on the right. A phone shows one at a time.
function TwoSides({title,list,children,open,close}:{title:string;list:ReactNode;children:ReactNode;open:boolean;close:()=>void}){
  return <div className="grid items-start gap-x-5 gap-y-5 lg:grid-cols-[minmax(15rem,17.75rem)_minmax(0,1fr)]"><section aria-label={title} className={'m-0 flex min-w-0 flex-col gap-3.5 '+(open?'max-lg:hidden':'')}><h1 className="m-0 text-sheet font-bold">{title}</h1>{list}</section>
    <section id="looked-up" tabIndex={-1} aria-label="The one you picked" className={'m-0 flex min-w-0 flex-col gap-7 outline-none md:rounded-box md:bg-base-100 md:p-panel lg:px-8 lg:py-8 '+(open?'':'max-lg:hidden')}>
      <Button variant="ghost" color="primary" className="-mb-3 -ml-3 self-start lg:hidden" onClick={close}><ArrowLeft size={18}/>{title}</Button>{children}</section></div>;
}
function Pick({shape,title,detail,current,open,children}:{shape:ReactNode;title:string;detail?:string;current:boolean;open:()=>void;children?:ReactNode}){
  return <li><Button variant={current?'solid':'ghost'} color={current?'paper':undefined} aria-current={current?'true':undefined} onClick={open} className="flex h-auto w-full justify-start gap-3 rounded-2xl px-3 py-2.5 text-left leading-snug font-normal whitespace-normal lg:-mx-3 lg:w-[calc(100%+1.5rem)]">{shape}
    <span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold">{title}</span>{detail&&<span className="block text-sm text-muted">{detail}</span>}</span>{children}</Button></li>;
}
function Missing({error,what}:{error:string;what:string}){
  return error?/unavailable/i.test(error)?<p role="status" className="m-0 text-muted">You cannot see {what}. It is gone, or it is only for some people.</p>:<Feedback error={error}/>:null;
}
function Jobs({jobs,go,none,title}:{jobs:Job[];go:Go;none:string;title:string}){
  return <div className="flex flex-col gap-1"><Section title={title}/>{jobs.length?<Rows>{jobs.map(j=><RowItem key={j.run} shape={<Pic text={j.title} kind={j.request_type}/>} title={j.title} detail={j.waiting?'You wait for '+(j.requester==='A customer'?'the customer':firstName(j.requester)):j.instructions} open={()=>go({role:'provider',view:'',query:j.run})}>
    {j.due_at&&<span className={'font-medium '+(isLate(j.due_at)?'text-error':'')}>{dueWords(j.due_at)}</span>}<ChevronRight size={18} aria-hidden="true" className="max-md:hidden"/></RowItem>)}</Rows>:<p className="m-0 text-muted">{none}</p>}</div>;
}
const facts='grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3';

export function People({base,role,initial,go}:Props){
  const list=useList<Found<PersonRow>>(base,role,'people'),{data}=list,[id,choose]=useChoice(initial);
  const first=data&&!data.page&&!list.term?data.rows[0]?.actor:undefined,two=useTwoSides(),shown=id||(two?first:undefined);
  const card=useResource<PersonCard>(shown?base+'lookup/'+role+'/person?'+new URLSearchParams({id:shown}):null,30000),p=card.data;
  return <TwoSides title="People" open={!!id} close={()=>choose('')} list={<><SearchInput maxLength={100} aria-label="Find a person" placeholder={data?'Find one of '+data.total+(data.total===1?' person':' people'):'Find a person'} value={list.term} onValueChange={list.search}/><Feedback error={list.error}/>
      {data?.matched===0&&<p className="m-0 text-muted">Nobody has this name.</p>}
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{data?.rows.map(r=><Pick key={r.actor} shape={<Face name={r.name}/>} title={r.name} detail={r.teams.join(', ')||(r.manager?'Works with '+r.manager:undefined)} current={r.actor===shown} open={()=>choose(r.actor)}/>)}</ul><Turn data={data} at={list.at} turn={list.turn}/></>}>
    <Missing error={card.error} what="this person"/>{p&&<><header className="flex flex-wrap items-center gap-x-5 gap-y-3"><Face name={p.name} size="xl"/><div className="min-w-0"><h2 className="m-0 text-sheet font-bold wrap-anywhere">{p.name}</h2><p className="m-0 mt-1 text-muted">{p.teams.length?'Does work for others':'Asks for things'}</p></div>{role==='designer'&&<Button variant="outline" className="ml-auto" onClick={()=>go({role,view:'Access',query:p.name})}>What {firstName(p.name)} can do</Button>}</header>
      {(p.manager||p.teams.length>0)&&<div className={facts}>{p.manager&&<Pair shape={<Face name={p.manager}/>} label={p.manager_id?<To onClick={()=>choose(p.manager_id!)}>{p.manager}</To>:p.manager} value="Manager"/>}
        {p.teams.map(t=><Pair key={t} shape={<Shape noun="process"><Users/></Shape>} label={t} value="Team"/>)}</div>}
      {role==='provider'&&<Jobs title={'Your jobs for '+firstName(p.name)} jobs={p.jobs} go={go} none={'You have no open job for '+firstName(p.name)+'.'}/>}
      <div className="flex flex-col gap-3"><Section title="Has"/>{p.things.length?<div className={facts}>{p.things.map(t=><Pair key={t.loan} shape={<Pic text={t.title} kind="asset"/>} label={<To onClick={()=>go({role,view:'Things',query:t.asset})}>{t.title}</To>} value={t.due?(t.due<t.today?'Late since ':'Back by ')+when(noon(t.due)):'Since '+sinceDay(t.issued_at)}/>)}</div>:
        <p className="m-0 text-muted">{firstName(p.name)} has nothing on loan.</p>}</div></>}</TwoSides>;
}

export function Places({base,role,initial,go,canAsk}:Props){
  const [edit,setEdit]=useState<'add'|'many'|'change'>();
  const list=useList<Found<PlaceRow>>(base,role,'places'),{data}=list,[id,choose]=useChoice(initial);
  const first=data&&!data.page&&!list.term?(data.rows.find(r=>r.jobs)??data.rows[0])?.id:undefined,two=useTwoSides(),shown=id||(two?first:undefined);
  const card=useResource<PlaceCard>(shown?base+'lookup/'+role+'/place?'+new URLSearchParams({id:shown}):null,30000),p=card.data,n=p?.jobs.length??0;
  return <TwoSides title="Places" open={!!id||edit==='add'||edit==='many'} close={()=>{choose('');setEdit(undefined);}} list={<>{role==='designer'&&<div className="flex flex-wrap gap-2"><Button color="primary" size="sm" onClick={()=>{choose('');setEdit('add');}}><Plus size={16}/>Add a place</Button><Button variant="outline" size="sm" onClick={()=>{choose('');setEdit('many');}}><Upload size={16}/>From a file</Button></div>}{!!data&&(data.total>8||list.term)&&<SearchInput maxLength={100} aria-label="Find a place" placeholder={'Find one of '+data.total+' places'} value={list.term} onValueChange={list.search}/>}<Feedback error={list.error}/>
      {data?.matched===0&&<p className="m-0 text-muted">{data.total?'No place has this name.':'There are no places yet. An administrator can add them.'}</p>}
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{data?.rows.map(r=><Pick key={r.id} shape={<Pic text={r.title} kind="place"/>} title={r.title} detail={r.reference} current={r.id===shown} open={()=>{setEdit(undefined);choose(r.id);}}>{r.jobs>0&&<Badge color="note" aria-label={r.jobs+(r.jobs===1?' job':' jobs')+' for you'}>{r.jobs}</Badge>}</Pick>)}</ul><Turn data={data} at={list.at} turn={list.turn}/></>}>
    {edit==='add'?<EditRecord base={base} kind="place" close={()=>setEdit(undefined)} done={x=>{setEdit(undefined);void list.reload();choose(x);}}/>:edit==='many'?<ManyRecords base={base} close={()=>setEdit(undefined)} done={()=>{setEdit(undefined);void list.reload();}}/>:<><Missing error={card.error} what="this place"/>{p&&<><header className="flex flex-wrap items-center gap-x-5 gap-y-3"><Shape noun="place" size="xl"><MapPin/></Shape><div className="min-w-0 flex-[1_1_12rem]"><h2 className="m-0 text-sheet font-bold wrap-anywhere">{p.title}</h2><p className="m-0 mt-1 text-muted">Number {p.reference}.{role==='provider'?n?' You have '+n+(n===1?' job':' jobs')+' here.':' You have no jobs here.':''}</p></div>
        {role==='designer'&&edit!=='change'&&<Button variant="outline" onClick={()=>setEdit('change')}>Change it</Button>}{canAsk&&role==='provider'&&<Button color="primary" onClick={()=>go({role:'initiator',view:'New Request',query:p.id})}>Report a problem here</Button>}</header>
      {edit==='change'&&<EditRecord key={p.id} base={base} id={p.id} kind="place" close={()=>setEdit(undefined)} done={()=>{setEdit(undefined);void list.reload();void card.reload();}}/>}
      {role==='provider'&&n>0&&<Jobs title="Your jobs here" jobs={p.jobs} go={go} none=""/>}</>}</>}</TwoSides>;
}

const thingNames:[ThingFilter,string][]=[['all','Everything'],['late','Late'],['loan','On loan'],['shelf','On the shelf']];
export function Things(props:Props){
  const [id,choose]=useChoice(props.initial);
  return id?<Thing {...props} id={id} close={()=>choose('')}/>:<ThingList {...props} choose={choose}/>;
}
function ThingList({base,role,choose}:Props&{choose:(id:string)=>void}){
  const [edit,setEdit]=useState<'add'|'many'>();
  const [filter,setFilter]=useState<ThingFilter>('all'),list=useList<Found<ThingRow>&{counts:Record<'loan'|'late'|'shelf',number>}>(base,role,'things',filter),{data}=list,late=data?.counts.late??0;
  const note=(t:ThingRow)=>t.due&&t.due<t.today?<Tag tone="error">Late since {when(noon(t.due))}</Tag>:t.jobs?<Tag tone="warning">You have a job</Tag>:t.due?<Tag>Back {when(noon(t.due))}</Tag>:t.archived?<Tag>Not used anymore</Tag>:null;
  return <div className="flex flex-col gap-stack"><Heading title={!data?'Things':(data.total===1?'One thing.':data.total+' things.')+(late?late===1?' One is late.':' '+late+' are late.':'')} lead={!data?undefined:late?'They should be back already. Ask the person who has them.':data.total?'Everything that had to come back is back.':role==='designer'?'Add the first one, or bring in a file.':'An administrator can add things.'}>{role==='designer'&&<><Button variant="outline" onClick={()=>setEdit('many')}><Upload size={18}/>From a file</Button><Button color="primary" onClick={()=>setEdit('add')}><Plus size={18}/>Add a thing</Button></>}</Heading>
    {edit==='add'&&<Sheet title="A new thing" id="new-thing"><EditRecord base={base} kind="asset" close={()=>setEdit(undefined)} done={choose}/></Sheet>}{edit==='many'&&<ManyRecords base={base} close={()=>setEdit(undefined)} done={()=>{setEdit(undefined);void list.reload();}}/>}
    <div className="flex flex-wrap items-center gap-3"><SearchInput className="min-w-0 flex-[0_1_22rem]" maxLength={100} aria-label="Find a thing" placeholder="Find by name, person or number" value={list.term} onValueChange={list.search}/>
      <div role="group" aria-label="Which things" className="flex flex-wrap gap-2">{thingNames.map(([v,name])=><Button key={v} variant={v===filter?'solid':'outline'} color={v===filter?'neutral':undefined} aria-pressed={v===filter} onClick={()=>{setFilter(v);list.turn(0);}}>{name}{v!=='all'&&data?', '+data.counts[v]:''}</Button>)}</div></div>
    <Feedback error={list.error}/>{data&&<Sheet label="Things">{data.rows.length?<Table stack="2xl" className={tableLook}><thead><tr><th scope="col">Thing</th><th scope="col">Who has it</th><th scope="col">Since</th><th scope="col">Note</th></tr></thead>
      <tbody>{data.rows.map(t=><tr key={t.id}><th scope="row"><span className="flex items-center gap-3.5 text-left"><Pic text={t.title} kind="asset" size="fit"/><span className="min-w-0 wrap-anywhere"><To onClick={()=>choose(t.id)}>{t.title}</To><span className="block text-sm font-normal text-muted">{t.reference}</span></span></span></th>
        <td data-label="Who has it">{t.holder_id?<span className="inline-flex items-center gap-2.5"><Face name={t.holder} size="xs"/>{t.holder??'Somebody'}</span>:t.keeper_id?<span className="inline-flex items-center gap-2.5"><Face name={t.keeper} size="xs"/>{t.keeper??'Somebody'}<span className="text-sm text-muted">keeps it</span></span>:<span className="text-muted">On the shelf</span>}</td><td data-label="Since">{t.since?theDay(t.since):''}</td><td>{note(t)}</td></tr>)}</tbody></Table>:
      <p className="m-0 text-muted">{data.total?'Nothing matches.':'There are no things yet.'}</p>}<Turn data={data} at={list.at} turn={list.turn}/></Sheet>}</div>;
}
type Event={id:string;at:string;Icon:LucideIcon;title:string;detail?:string};
function story(t:ThingCard):Event[]{
  const all:Event[]=[];
  for(const x of t.turns){
    if(x.returned_at)all.push({id:x.loan+'/back',at:x.returned_at,Icon:ArrowLeftRight,title:firstName(x.borrower)+' gave it back',detail:x.returned_by?'Checked in by '+x.returned_by+'.':undefined});
    all.push({id:x.loan,at:x.issued_at,Icon:UserRound,title:'Given to '+x.borrower,detail:[x.issued_by&&'Handed over by '+x.issued_by+'.',x.due&&!x.returned_at&&'It must come back by '+when(noon(x.due))+'.'].filter(Boolean).join(' ')});
  }
  if(t.added_at)all.push({id:'added',at:t.added_at,Icon:PackagePlus,title:'Added to NounIQ',detail:t.added_by?t.added_by+' wrote it down.':undefined});
  return all.sort((a,b)=>b.at.localeCompare(a.at));
}
function Thing({base,role,id,close,go,canAsk}:Props&{id:string;close:()=>void}){
  const [edit,setEdit]=useState(false);
  const {data:t,error,reload}=useResource<ThingCard>(base+'lookup/'+role+'/thing?'+new URLSearchParams({id}),30000),late=!!t?.due&&t.due<t.today,events=t?story(t):[];
  return <div id="looked-up" tabIndex={-1} className="flex flex-col gap-stack outline-none"><Button variant="ghost" color="primary" className="-mb-3 -ml-3 self-start" onClick={close}><ArrowLeft size={18}/>All things</Button><Missing error={error} what="this thing"/>
    {t&&<><Heading shape={<Pic text={t.title} kind="asset" size="xl"/>} title={t.title} lead={'Number '+t.reference+(t.archived?'. Not used anymore.':'')}>{role==='designer'&&!edit&&<Button variant="outline" onClick={()=>setEdit(true)}>Change it</Button>}{canAsk&&role==='provider'&&!t.archived&&<Button variant="outline" onClick={()=>go({role:'initiator',view:'New Request',query:t.id})}>Report a problem</Button>}</Heading>
      {edit&&<EditRecord base={base} id={t.id} kind="asset" close={()=>setEdit(false)} done={()=>{setEdit(false);void reload();}}/>}
      <div className={sides}><div className="flex min-w-0 flex-col gap-4">{t.jobs_open.length>0&&<Sheet label="Your jobs about this thing"><Jobs title="Your jobs about this thing" jobs={t.jobs_open} go={go} none=""/></Sheet>}
          <Sheet title="Its story" id="its-story">{events.length?<ol className="m-0 flex list-none flex-col p-0">{events.map(e=><li key={e.id} className="relative flex gap-4 pb-7 last:pb-0 not-last:after:absolute not-last:after:top-10 not-last:after:bottom-1 not-last:after:left-4.5 not-last:after:w-0.5 not-last:after:-translate-x-1/2 not-last:after:bg-base-300 not-last:after:content-['']"><span className="grid size-9 flex-none place-items-center rounded-full border-2 border-base-300 text-primary" aria-hidden="true"><e.Icon size={18}/></span>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4"><span className="min-w-0 flex-[1_1_12rem]"><span className="block font-semibold">{e.title}</span>{e.detail&&<span className="block text-sm text-muted">{e.detail}</span>}</span><time dateTime={e.at} className="text-sm text-muted">{exact(e.at)}</time></span></li>)}</ol>:<p className="m-0 text-muted">Nothing happened with it yet.</p>}{role==='designer'&&t.turns.length===50&&<Fold title="Each loan, also the old ones"><EquipmentHistory base={base} asset={t.id}/></Fold>}</Sheet></div>
        <div className="flex min-w-0 flex-col gap-4"><Sheet title="Now" id="now">{t.holder_id?<Pair shape={<Face name={t.holder}/>} label={<To onClick={()=>go({role,view:'People',query:t.holder_id!})}>{t.holder??'Somebody'}</To>} value={'Has it since '+sinceDay(t.since!)}/>:t.keeper_id?<Pair shape={<Face name={t.keeper}/>} label={<To onClick={()=>go({role,view:'People',query:t.keeper_id!})}>{t.keeper??'Somebody'}</To>} value="Keeps it to use. It isn’t a loan."/>:<Pair shape={<Pic text={t.title} kind="asset"/>} label="On the shelf" value="Nobody has it on loan"/>}</Sheet>
          <Sheet title="Facts" id="facts"><dl className="m-0 flex flex-col">{([['Number',t.reference],['Back by',t.holder_id?t.due?when(noon(t.due))+(late?', late':''):'No date':null],['Times on loan',String(t.turns.length)+(t.turns.length===50?' or more':'')],['In NounIQ since',t.added_at?theDay(t.added_at):null]] as const).filter(f=>f[1]).map(([k,v])=>
            <div key={k} className="flex flex-wrap justify-between gap-x-4 border-t border-base-300 py-3"><dt className="text-muted">{k}</dt><dd className="m-0 font-semibold wrap-anywhere">{v}</dd></div>)}</dl></Sheet></div></div></>}</div>;
}
