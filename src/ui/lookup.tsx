import {Button} from '@wizeworks/silicaui-react';
import {ArrowLeftRight,ChevronRight,MapPin,PackagePlus,UserRound,type LucideIcon} from 'lucide-react';
import {useEffect,useState} from 'react';
import type {Found,Job,LookupRole,PlaceCard,PlaceRow,ThingCard,ThingFilter,ThingRow} from '../lookups.ts';
import {Feedback,pageFrom,useResource} from './common.tsx';
import {RecordPanel,RecordsImport} from './directory-edit.tsx';
import {EquipmentHistory,ThingTabs} from './equipment.tsx';
import type {Go} from './frame.tsx';
import {BackLink,dueWords,exact,Face,firstName,Heading,isLate,Pair,Pic,RowItem,Rows,Section,Shape,Sheet,sides,sinceDay,Tag,theDay,when} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {besidePanel,Filter,ListTitle,Sorted,State,TableBox,useAddress} from './table.tsx';
import {To} from './task-sheet.tsx';
import {writeRoute} from './workspace-route.ts';

type Props={base:string;role:LookupRole;initial:string;go:Go;canAsk:boolean;lends?:boolean};
const noon=(day:string)=>day+'T12:00:00';
const size=20;

// The address of the page names the one that is open, so a link or the Back button can open it again.
function useChoice(initial:string){
  const [id,setId]=useState(initial);
  const choose=(next:string)=>{const url=new URL(location.href);if(next)url.searchParams.set('q',next);else url.searchParams.delete('q');writeRoute(url);setId(next);};
  useEffect(()=>{if(id)document.getElementById('looked-up')?.focus({preventScroll:matchMedia('(min-width:64rem)').matches});},[id]);
  return [id,choose] as const;
}
export function Missing({error,what}:{error:string;what:string}){
  return error?/unavailable/i.test(error)?<p role="status" className="m-0 text-muted">You cannot see {what}. It is gone, or it is only for some people.</p>:<Feedback error={error}/>:null;
}
export function Jobs({jobs,go,none,title}:{jobs:Job[];go:Go;none:string;title:string}){
  return <div className="flex flex-col gap-1"><Section title={title}/>{jobs.length?<Rows>{jobs.map(j=><RowItem key={j.run} shape={<Pic text={j.title} kind={j.request_type}/>} title={j.title} detail={j.waiting?'You wait for '+(j.requester==='A customer'?'the customer':firstName(j.requester)):j.instructions} open={()=>go({role:'provider',view:'',query:j.run})}>
    {j.due_at&&<span className={'font-medium '+(isLate(j.due_at)?'text-error':'')}>{dueWords(j.due_at)}</span>}<ChevronRight size={18} aria-hidden="true" className="max-md:hidden"/></RowItem>)}</Rows>:<p className="m-0 text-muted">{none}</p>}</div>;
}
// A list, and a full page for the one you open.
export function Places(props:Props){
  const [id,choose]=useChoice(props.initial);
  return id?<Place {...props} key={id} id={id} close={()=>choose('')}/>:<PlaceList {...props} choose={choose}/>;
}
function PlaceList({base,role,choose}:Props&{choose:(id:string)=>void}){
  const [f,set]=useAddress({find:'',status:'',at:'0',panel:''}),admin=role==='designer',page=Math.max(0,parseInt(f.at)||0),panel=admin?f.panel:'',close=()=>set({panel:''});
  const names=admin?[['used','In use'],['unused','Not used anymore']] as const:[['jobs','You have a job there']] as const,filter=names.find(([v])=>v===f.status)?.[0]??'';
  const list=useResource<Found<PlaceRow>>(base+'lookup/'+role+'/places?'+new URLSearchParams({term:f.find,page:String(page),filter:filter||'all'}),30000,base+'places'),{data}=list;
  return <div className={'flex flex-col gap-4 '+(panel?besidePanel:'')}><ListTitle title="Places" count={data?.total}>{admin&&<><Button variant="outline" onClick={()=>set({panel:'import'},true)}>Import</Button><Button color="primary" onClick={()=>set({panel:'add'},true)}>Add place</Button></>}</ListTitle><Feedback error={list.error}/>
    <TableBox label="Places" find="Search places" term={f.find} search={find=>set({find,at:'0'})} filtered={!!filter} clear={()=>set({find:'',status:'',at:'0'})} page={pageFrom(data?.page,page,list.updating)} size={size} matched={data?.matched} turn={n=>set({at:String(n)})} loading={list.updating}
      filters={<Filter name="Status" value={filter} change={status=>set({status,at:'0'})} options={names}/>}
      empty={<p className="m-0 text-muted">{admin?'There are no places yet. Add the first one, or import a file.':'There are no places yet. An administrator can add them.'}</p>} head={<><th scope="col" aria-sort="ascending"><Sorted>Name</Sorted></th><th scope="col">Number</th>{admin&&<th scope="col">Who can see it</th>}<th scope="col">Status</th></>}>
      {data?.rows.map(p=><tr key={p.id}><th scope="row"><span className="flex items-center gap-2.5 wrap-anywhere"><Pic text={p.title} kind="place" size="xs"/><To onClick={()=>choose(p.id)}>{p.title}</To></span></th><td data-label="Number">{p.reference}</td>{admin&&<td data-label="Who can see it">{p.only?'Only '+p.only:'Everybody'}</td>}
        <td data-label="Status">{p.archived?<State tone="off">Not used anymore</State>:p.jobs?<State tone="wait">You have {p.jobs===1?'a job':p.jobs+' jobs'} there</State>:<State tone="on">In use</State>}</td></tr>)}</TableBox>
    {admin&&<><RecordPanel base={base} kind="place" open={panel==='add'} close={close} done={id=>{close();choose(id);}}/><RecordsImport key={panel} base={base} open={panel==='import'} close={close} done={()=>{close();void list.reload();}}/></>}</div>;
}
function Place({base,role,id,close,go,canAsk}:Props&{id:string;close:()=>void}){
  const [f,set]=useAddress({panel:''}),admin=role==='designer',editing=admin&&f.panel==='edit',shut=()=>set({panel:''});
  const {data:p,error,reload}=useResource<PlaceCard>(base+'lookup/'+role+'/place?'+new URLSearchParams({id}),30000);
  return <div id="looked-up" tabIndex={-1} className={'flex flex-col gap-stack outline-none '+(editing?besidePanel:'')}><BackLink onClick={()=>{shut();close();}}>Places</BackLink><Missing error={error} what="this place"/>
    {p&&<><Heading shape={<Shape noun="place" size="xl"><MapPin/></Shape>} title={p.title} lead={'Number '+p.reference+(p.archived?'. Not used anymore.':'')}>{admin&&<Button variant="outline" onClick={()=>set({panel:'edit'},true)}>Edit</Button>}{canAsk&&!p.archived&&<Button color="primary" onClick={()=>go({role:'initiator',view:'New Request',query:p.id})}>Report a problem</Button>}</Heading>
      <Sheet label="Your jobs here"><Jobs title="Your jobs here" jobs={p.jobs} go={go} none="You have no jobs here."/></Sheet>
      {admin&&<RecordPanel base={base} id={p.id} kind="place" open={editing} close={shut} done={()=>{shut();void reload();}}/>}</>}</div>;
}

const thingNames:[ThingFilter,string][]=[['late','Late'],['loan','On loan'],['shelf','On the shelf']];
export function Things(props:Props){
  const [id,choose]=useChoice(props.initial);
  return id?<Thing {...props} id={id} close={()=>choose('')}/>:<ThingList {...props} choose={choose}/>;
}
function ThingList({base,role,go,lends,choose}:Props&{choose:(id:string)=>void}){
  const [f,set]=useAddress({find:'',status:'all',at:'0',panel:''}),panel=role==='designer'?f.panel:'',close=()=>set({panel:''}),page=Math.max(0,parseInt(f.at)||0),filter=thingNames.find(([v])=>v===f.status)?.[0]??'all';
  const list=useResource<Found<ThingRow>&{counts:Record<'loan'|'late'|'shelf',number>}>(base+'lookup/'+role+'/things?'+new URLSearchParams({term:f.find,page:String(page),filter}),30000,base+'things'),{data}=list,late=data?.counts.late??0;
  const note=(t:ThingRow)=>t.due&&t.due<t.today?<Tag tone="error">Late since {when(noon(t.due))}</Tag>:t.jobs?<Tag tone="warning">You have a job</Tag>:t.due?<Tag>Back {when(noon(t.due))}</Tag>:t.archived?<Tag>Not used anymore</Tag>:null;
  return <div className={'flex flex-col gap-4 '+(panel?besidePanel:'')}><ListTitle title="Things" count={data?.total} note={late?late+(late===1?' is late':' are late'):undefined}>{role==='designer'&&<><Button variant="outline" onClick={()=>set({panel:'import'},true)}>Import</Button><Button color="primary" onClick={()=>set({panel:'add'},true)}>Add thing</Button></>}</ListTitle>
    {lends&&<ThingTabs on="all" go={view=>go({role:view==='loan'?'manager':role,view:view==='loan'?'Loans':'Things'})}/>}<Feedback error={list.error}/>
    <TableBox label="Things" find="Search things" term={f.find} search={find=>set({find,at:'0'})} filtered={filter!=='all'} clear={()=>set({find:'',status:'all',at:'0'})} page={pageFrom(data?.page,page,list.updating)} size={size} matched={data?.matched} turn={n=>set({at:String(n)})} loading={list.updating}
      filters={<Filter name="Status" value={filter==='all'?'':filter} change={v=>set({status:v||'all',at:'0'})} options={thingNames.map(([v,name])=>[v,name+(data?', '+data.counts[v as 'loan']:'')] as const)}/>}
      empty={<p className="m-0 text-muted">{role==='designer'?'There are no things yet. Add the first one, or import a file.':'There are no things yet. An administrator can add them.'}</p>} head={<><th scope="col">Name</th><th scope="col">Number</th><th scope="col">Who has it</th><th scope="col">Since</th><th scope="col">Note</th></>}>
      {data?.rows.map(t=><tr key={t.id}><th scope="row"><span className="flex items-center gap-2.5 wrap-anywhere"><Pic text={t.title} kind="asset" size="xs"/><To onClick={()=>choose(t.id)}>{t.title}</To></span></th><td data-label="Number">{t.reference}</td>
        <td data-label="Who has it">{t.holder_id?<span className="inline-flex items-center gap-2.5"><Face name={t.holder} size="xs"/>{t.holder??'Somebody'}</span>:t.keeper_id?<span className="inline-flex items-center gap-2.5"><Face name={t.keeper} size="xs"/>{t.keeper??'Somebody'}<span className="text-sm text-muted">keeps it</span></span>:<span className="text-muted">On the shelf</span>}</td><td data-label="Since">{t.since?theDay(t.since):''}</td><td>{note(t)}</td></tr>)}</TableBox>
    {role==='designer'&&<><RecordPanel base={base} kind="asset" open={panel==='add'} close={close} done={id=>{close();choose(id);}}/><RecordsImport key={panel} base={base} open={panel==='import'} close={close} done={()=>{close();void list.reload();}}/></>}</div>;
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
  const [f,set]=useAddress({panel:''}),editing=role==='designer'&&f.panel==='edit',shut=()=>set({panel:''});
  const {data:t,error,reload}=useResource<ThingCard>(base+'lookup/'+role+'/thing?'+new URLSearchParams({id}),30000),late=!!t?.due&&t.due<t.today,events=t?story(t):[];
  return <div id="looked-up" tabIndex={-1} className={'flex flex-col gap-stack outline-none '+(editing?besidePanel:'')}><BackLink onClick={()=>{shut();close();}}>Things</BackLink><Missing error={error} what="this thing"/>
    {t&&<><Heading shape={<Pic text={t.title} kind="asset" size="xl"/>} title={t.title} lead={'Number '+t.reference+(t.archived?'. Not used anymore.':'')}>{role==='designer'&&<Button variant="outline" onClick={()=>set({panel:'edit'},true)}>Edit</Button>}{canAsk&&!t.archived&&<Button variant="outline" onClick={()=>go({role:'initiator',view:'New Request',query:t.id})}>Report a problem</Button>}</Heading>
      {role==='designer'&&<RecordPanel base={base} id={t.id} kind="asset" open={editing} close={shut} done={()=>{shut();void reload();}}/>}
      <div className={sides}><div className="flex min-w-0 flex-col gap-4">{t.jobs_open.length>0&&<Sheet label="Your jobs about this thing"><Jobs title="Your jobs about this thing" jobs={t.jobs_open} go={go} none=""/></Sheet>}
          <Sheet title="Its story" id="its-story">{events.length?<ol className="m-0 flex list-none flex-col p-0">{events.map(e=><li key={e.id} className="relative flex gap-4 pb-7 last:pb-0 not-last:after:absolute not-last:after:top-10 not-last:after:bottom-1 not-last:after:left-4.5 not-last:after:w-0.5 not-last:after:-translate-x-1/2 not-last:after:bg-base-300 not-last:after:content-['']"><span className="grid size-9 flex-none place-items-center rounded-full border-2 border-base-300 text-primary" aria-hidden="true"><e.Icon size={18}/></span>
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4"><span className="min-w-0 flex-[1_1_12rem]"><span className="block font-semibold">{e.title}</span>{e.detail&&<span className="block text-sm text-muted">{e.detail}</span>}</span><time dateTime={e.at} className="text-sm text-muted">{exact(e.at)}</time></span></li>)}</ol>:<p className="m-0 text-muted">Nothing happened with it yet.</p>}{role==='designer'&&t.turns.length===50&&<Fold title="Each loan, also the old ones"><EquipmentHistory base={base} asset={t.id}/></Fold>}</Sheet></div>
        <div className="flex min-w-0 flex-col gap-4"><Sheet title="Now" id="now">{t.holder_id?<Pair shape={<Face name={t.holder}/>} label={<To onClick={()=>go({role,view:'People',query:t.holder_id!})}>{t.holder??'Somebody'}</To>} value={'Has it since '+sinceDay(t.since!)}/>:t.keeper_id?<Pair shape={<Face name={t.keeper}/>} label={<To onClick={()=>go({role,view:'People',query:t.keeper_id!})}>{t.keeper??'Somebody'}</To>} value="Keeps it to use. It isn’t a loan."/>:<Pair shape={<Pic text={t.title} kind="asset"/>} label="On the shelf" value="Nobody has it on loan"/>}</Sheet>
          <Sheet title="Facts" id="facts"><dl className="m-0 flex flex-col">{([['Number',t.reference],['Back by',t.holder_id?t.due?when(noon(t.due))+(late?', late':''):'No date':null],['Times on loan',String(t.turns.length)+(t.turns.length===50?' or more':'')],['In NounIQ since',t.added_at?theDay(t.added_at):null]] as const).filter(f=>f[1]).map(([k,v])=>
            <div key={k} className="flex flex-wrap justify-between gap-x-4 border-t border-base-300 py-3"><dt className="text-muted">{k}</dt><dd className="m-0 font-semibold wrap-anywhere">{v}</dd></div>)}</dl></Sheet></div></div></>}</div>;
}
