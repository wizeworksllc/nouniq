import {Button} from '@wizeworks/silicaui-react';
import {CalendarClock} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import type {DirectoryRecord} from '../intake.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {RecordList} from './directory.tsx';
import {ExtensionHistory,LoanActions,receipt,RequestReturn,type Loan} from './equipment.tsx';
import {Heading,onDay,Pic,RowItem,Rows,Sheet,sinceDay,Strip,when} from './parts.tsx';

const noon=(day:string)=>day+'T12:00:00';
const addDays=(day:string,n:number)=>new Date(Date.parse(day)+n*864e5).toISOString().slice(0,10);
const last='9999-12-31';
// A thing that must come back this week, or is late already.
const isSoon=(l:Loan)=>!!l.due&&l.due<=addDays(l.today,7);

function ComesBack({base,loan:l,reload,open}:{base:string;loan:Loan;reload:()=>Promise<void>;open:(run:string)=>void}){
  const a=useAction(),late=l.due!<l.today,next=addDays(late?l.today:l.due!,7);
  const extend=()=>a.act(async()=>{await api(base+'equipment/terms',{loan:l.loan,revision:l.revision,action:'extend',day:next});await reload();});
  return <Strip icon={CalendarClock} actions={l.open_return?<RequestReturn base={base} loan={l.loan} open={l.open_return} openRequest={open}/>:<>
      {l.requested?<LoanActions base={base} row={l} reload={reload}/>:next<last&&<Button color="primary" disabled={a.busy} onClick={()=>void extend()}>Keep it one more week</Button>}
      <RequestReturn base={base} loan={l.loan} open={null} openRequest={open}/></>}>
    <p className="m-0"><strong>{l.title}: {late?'it is late since ':'it must come back '}{late?when(noon(l.due!)):onDay(noon(l.due!)).replace('at 12:00 PM','today')}.</strong> {l.open_return?'You give it back now.':l.requested?'You asked to keep it until '+when(noon(l.requested))+'. A manager decides.':l.last_action==='decline'?'A manager said no to more time.':'A manager decides if you can keep it longer.'}</p>{a.notice}</Strip>;
}
function GaveBack({base,open}:{base:string;open:(run:string)=>void}){
  const [page,setPage]=useState(0),list=useResource<Loan[]>(base+'equipment/mine?returned=true&page='+page,true);
  return <Sheet title="What you gave back" id="gave-back"><Feedback error={list.error}/>{list.data?.length===0&&<p className="m-0 text-muted">You gave nothing back yet.</p>}
    <Rows>{list.data?.map(l=><RowItem key={l.loan} shape={<Pic text={l.title} kind="asset"/>} title={l.title} detail={l.reference+'. You had it from '+when(l.issued_at)+' to '+when(l.returned_at)+'.'} below={l.revision>0?<ExtensionHistory row={l} base={base}/>:undefined}>
      <Button variant="ghost" color="primary" onClick={()=>receipt(l)}>Download the receipt</Button><Button variant="ghost" color="primary" onClick={()=>open(l.issue_run!)}>See the request</Button></RowItem>)}</Rows>
    {(page>0||list.data?.length===50)&&<nav aria-label="More things" className="flex gap-3"><Button variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Newer</Button>
      <Button variant="outline" disabled={list.data?.length!==50} onClick={()=>setPage(page+1)}>Older</Button></nav>}</Sheet>;
}
export function DueBack({base,open}:{base:string;open:(run:string)=>void}){
  const loans=useResource<Loan[]>(base+'equipment/mine?returned=false&page=0',true);
  return <>{loans.data?.filter(isSoon).map(l=><ComesBack key={l.loan+l.revision} base={base} loan={l} reload={loans.reload} open={open}/>)}</>;
}
export function YourThings({base,actor,open,report,manage}:{base:string;actor:string;open:(run:string)=>void;report:(record:string)=>void;manage?:ReactNode}){
  const [page,setPage]=useState(0),[more,setMore]=useState<'back'|'all'>();
  const loans=useResource<Loan[]>(base+'equipment/mine?returned=false&page='+page,true),records=useResource<DirectoryRecord[]>(base+'records/initiator',10000);
  const mine=page?[]:records.data?.filter(r=>r.kind==='asset'&&r.custodian===actor&&!r.archived&&!loans.data?.some(l=>l.asset===r.id))??[];
  const count=(loans.data?.length??0)+mine.length,soon=loans.data?.filter(isSoon)??[],ready=loans.data&&records.data,full=loans.data?.length===50||page>0;
  const toggle=(what:'back'|'all')=>setMore(more===what?undefined:what);
  return <><Heading title={!ready||full?'Your things from work':count===1?'You have one thing from work.':count?'You have '+count+' things from work.':'You have nothing from work.'}
      lead={soon.length===1?'One must come back soon.':soon.length?soon.length+' must come back soon.':undefined}>{manage}</Heading>
    <Feedback error={loans.error||records.error}/>
    {soon.map(l=><ComesBack key={l.loan+l.revision} base={base} loan={l} reload={loans.reload} open={open}/>)}
    {count>0&&<Sheet label="Your things"><Rows>{mine.map(r=><RowItem key={r.id} shape={<Pic text={r.title} kind="asset" size="lg"/>} title={r.title} detail={'Yours. Number '+r.reference+'.'}>
        <Button variant="ghost" color="primary" aria-label={'Report a problem with '+r.title} onClick={()=>report(r.id)}>Report a problem</Button></RowItem>)}
      {loans.data?.map(l=><RowItem key={l.loan} shape={<Pic text={l.title} kind="asset" size="lg"/>} title={l.title+', on loan'} detail={'Yours since '+sinceDay(l.issued_at)+'. '+(l.due?'Back by '+when(noon(l.due))+'.':'No date to give it back.')}
        below={l.revision>0?<ExtensionHistory key={l.revision} row={l} base={base}/>:undefined}>
        {!isSoon(l)&&<><LoanActions key={l.revision} base={base} row={l} reload={loans.reload}/><RequestReturn base={base} loan={l.loan} open={l.open_return??null} openRequest={open}/></>}
        <Button variant="ghost" color="primary" aria-label={'Report a problem with '+l.title} onClick={()=>report(l.asset!)}>Report a problem</Button></RowItem>)}</Rows>
      {full&&<nav aria-label="More things" className="flex gap-3"><Button variant="outline" disabled={!page} onClick={()=>setPage(page-1)}>Newer</Button>
        <Button variant="outline" disabled={loans.data?.length!==50} onClick={()=>setPage(page+1)}>Older</Button></nav>}</Sheet>}
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3"><span className="flex-[1_1_18rem] text-muted">Something missing from this list, or not yours?</span><Button variant="outline" onClick={()=>report('general')}>Fix this list</Button></div>
    <div className="flex flex-wrap gap-2"><Button variant="ghost" color="primary" aria-expanded={more==='back'} onClick={()=>toggle('back')}>What you gave back</Button>
      <Button variant="ghost" color="primary" aria-expanded={more==='all'} onClick={()=>toggle('all')}>All things at work</Button></div>
    {more==='back'&&<GaveBack base={base} open={open}/>}{more==='all'&&<RecordList base={base} kind="asset" request={report}/>}</>;
}
