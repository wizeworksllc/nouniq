import { Button, NativeSelect,Input,Badge,Collapse,CollapseTitle,CollapseContent } from '@wizeworks/silicaui-react';
import {CalendarClock,Package} from 'lucide-react';
import {Strip,when} from './parts.tsx';
import {Collection} from './collection.tsx';
import type {TermAction} from '../equipment.ts';
import {useState} from 'react';
import {api,Feedback,time,useAction,useResource} from './common.tsx';

type Option={id:string;title:string;reference:string;loan:string|null};
export function EquipmentWork({base,run,node,reloadTask}:{base:string;run:string;node:string;reloadTask:()=>Promise<void>}){
  const options=useResource<{rows:Option[]}>(base+'equipment/work?'+new URLSearchParams({run,node}),true);
  const [asset,setAsset]=useState(''),[key,setKey]=useState(()=>crypto.randomUUID()),a=useAction();
  const [due,schedule]=useState('');
  const item=options.data?.rows.find(r=>r.id===asset);
  return <section aria-label="Equipment handoff"><h3>Equipment handoff</h3><Feedback error={options.error}/>
    {options.data?.rows.length===0?<p>No equipment is available for this handoff.</p>:<><label>Inventory item<NativeSelect value={item?.id??''}
      onChange={e=>{setAsset(e.target.value);schedule('');setKey(crypto.randomUUID());}}><option value="">Choose equipment</option>
      {options.data?.rows.map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}{r.loan?' · On loan':' · Available'}</option>)}</NativeSelect></label>
      {item&&!item.loan&&<label>Return by (optional, UTC)<Input type="date" value={due} min={new Date().toISOString().slice(0,10)} onChange={e=>schedule(e.target.value)}/></label>}
      <Button variant="outline" disabled={!item||a.busy} onClick={()=>void a.act(async()=>{
        if(!item)return;
        try{await api(base+'equipment/work',{run,node,asset:item.id,loan:item.loan||key,due:!item.loan&&due?due:undefined,action:item.loan?'return':'issue'});}
        catch(e){setAsset('');await options.reload();throw e;}
        setAsset('');setKey(crypto.randomUUID());await Promise.all([options.reload(),reloadTask()]);
        return item.loan?'Equipment return recorded.':'Equipment issued to the requester.';
      })}>{item?.loan?'Record equipment return':'Issue equipment'}</Button></>}{a.notice}</section>;
}

function RequestReturn({base,loan,open,openRequest}:{base:string;loan:string;open:string|null;openRequest:(run:string)=>void}){
  const [id]=useState(()=>crypto.randomUUID()),action=useAction();
  if(open)return <Button variant="link" onClick={()=>openRequest(open)}>See the return</Button>;
  return <><Button variant="outline" disabled={action.busy} onClick={()=>void action.act(async()=>{
    const result=await api<{run:string}>(base+'equipment/return-request',{loan,id});openRequest(result.run);
  })}>Give it back</Button>{action.notice}</>;
}
export function EquipmentHistory({base,asset,openRequest}:{base:string;asset?:string;openRequest?:(run:string)=>void}){
  const [page,setPage]=useState(0),[returned,view]=useState(false);
  const list=useResource<Loan[]>(
    base+(asset?'equipment/history?asset='+asset+'&':'equipment/mine?returned='+returned+'&')+'page='+page,true);
  return <section aria-label={asset?'Equipment loan history':'Equipment issued to me'}><h3>{asset?'Equipment loan history':returned?'What you gave back':'What you have'}</h3>
    {!asset&&<label>Show<NativeSelect value={returned?'returned':'active'} onChange={e=>{view(e.target.value==='returned');setPage(0);}}>
      <option value="active">What you have</option><option value="returned">What you gave back</option></NativeSelect></label>}
    <Feedback error={list.error}/>{list.data?.length===0&&<p>{asset?'No equipment loans on this page.':returned?'You gave nothing back yet.':'You have nothing on loan.'}</p>}
    {list.data?.map(r=><div key={r.loan}><p><strong>{r.title}</strong>{asset?' · '+(r.borrower??'Workspace member'):''}<br/>
      {r.reference}. {asset?'Given':'Yours since'} {when(r.issued_at)}{r.returned_at?'. Given back '+when(r.returned_at):''}</p>
      <Dates row={r}/>
      {openRequest&&r.revision>0&&<ExtensionHistory key={r.loan+r.revision} row={r} base={base}/>}
      {openRequest&&r.returned_at&&<div className="buttons">
        <Button variant="outline" onClick={()=>receipt(r)}>Download the receipt</Button>
        <Button variant="link" onClick={()=>openRequest(r.issue_run!)}>See the request</Button></div>}
      {openRequest&&!r.returned_at&&!r.open_return&&r.due&&<LoanActions row={r} base={base} reload={list.reload} key={r.revision}/>}
      {openRequest&&r.requested&&<small>If you give it back, we drop your question for more time.</small>}
      {openRequest&&!r.returned_at&&<RequestReturn base={base} loan={r.loan} open={r.open_return??null} openRequest={openRequest}/>}</div>)}
    {(page>0||list.data?.length===50)&&<nav aria-label="Equipment history pages"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
      <Button disabled={list.data?.length!==50} onClick={()=>setPage(page+1)}>Next</Button></nav>}</section>;
}

type Loan={loan:string;initial_due?:string|null;issue_run?:string;open_return?:string|null;reference:string;title:string;borrower:string|null;issued_at:string;
  returned_at?:string|null;revision:number;due:string|null;requested:string|null;today:string;own?:boolean;returning?:boolean;last_action?:TermAction};

function Dates({row:r}:{row:Loan}){
  if(!r.due)return <small>No due date</small>;
  const late=!r.returned_at&&r.due<r.today;
  return <div><Badge color={late?'warning':'neutral'} variant="soft">{late?'Late since':'Back by'} {when(r.due+'T12:00:00')}</Badge>
    {!r.returned_at&&(r.requested?<p>You asked to keep it until {when(r.requested+'T12:00:00')}</p>:
      r.last_action==='approve'?<p>Extension approved</p>:r.last_action==='decline'?<p>Extension declined</p>:null)}</div>;
}

function LoanActions({base,row,reload,manager=false,notify}:{notify?:(message:string)=>void;base:string;row:Loan;reload:()=>Promise<void>;manager?:boolean}){
  const [day,pick]=useState(''),a=useAction();
  function send(action:TermAction){
    void a.act(async()=>{
      await api(base+'equipment/terms',{loan:row.loan,revision:row.revision,action,day:action==='schedule'||action==='extend'?day:undefined});
      notify?.(row.reference+' / '+({approve:'Extension approved',decline:'Extension declined',schedule:'Return date set',extend:'Extension requested',withdraw:'Extension withdrawn'})[action]);
      await reload();
    });
  }
  if(row.returning)return <small>Return in progress</small>;
  if(manager&&row.own)return <small>Another manager must review your loan.</small>;
  if(row.requested)return <div className="buttons">
    {manager?<><Button color="primary" disabled={a.busy||row.requested<row.today} onClick={()=>send('approve')}>Approve extension</Button>
      <Button variant="outline" disabled={a.busy} onClick={()=>send('decline')}>Decline extension</Button>
      {row.requested<row.today&&<small>The requested date has passed.</small>}</>:
      <Button variant="outline" disabled={a.busy} onClick={()=>send('withdraw')}>Do not ask for more time</Button>}
    {a.notice}</div>;
  if(manager&&row.due)return <small>On loan</small>;
  const label=manager?'Set return date':'Keep it longer';
  if(row.due==='9999-12-31')return <small>Latest supported return date</small>;
  const min=row.due&&row.due>=row.today?new Date(Date.parse(row.due)+86400000).toISOString().slice(0,10):row.today;
  return <Collapse ghost><CollapseTitle>{label}</CollapseTitle><CollapseContent>
    <form onSubmit={e=>{e.preventDefault();send(manager?'schedule':'extend');}}>
      <label>{manager?'Return date (UTC)':'Keep it until (UTC)'}<Input type="date" required min={min} max="9999-12-31" value={day} onChange={e=>pick(e.target.value)}/></label>
      <Button type="submit" disabled={!day||day<min||a.busy} color="primary">{manager?'Save return date':'Ask for more time'}</Button>
      {a.notice}
    </form>
  </CollapseContent></Collapse>;
}

type Reminders={overdue:number;soon:number;pending:number};

export function BorrowerReminders({base,show}:{base:string;show:()=>void}){
  const {data}=useResource<Reminders>(base+'equipment/my-reminders',60000);
  if(!data||!data.overdue&&!data.soon)return null;
  const things=(n:number)=>n===1?'One thing':n+' things';
  return <Strip icon={CalendarClock} actions={<Button variant="outline" onClick={show}>See your things</Button>}><p className="m-0">{data.overdue>0&&<><strong>{things(data.overdue)} {data.overdue===1?'is':'are'} late.</strong> Give {data.overdue===1?'it':'them'} back, or ask for more time. </>}
    {data.soon>0&&<>{things(data.soon)} must come back in the next 7 days.</>}</p></Strip>;
}

export function LoanReview({base}:{base:string}){
  const [open,toggle]=useState(false),[filter,choose]=useState('all'),[term,search]=useState(''),[page,go]=useState(0);
  const [notice,notify]=useState('');
  const summary=useResource<Reminders>(base+'equipment/team-reminders',30000);
  const params=new URLSearchParams({filter,term,page:String(page)});
  const list=useResource<{rows:Loan[];more:boolean}>(open?base+'equipment/review?'+params:null,30000);
  return <section className="data-panel" id="equipment-loans" tabIndex={-1} aria-label="Equipment returns">
    {summary.data&&!!(summary.data.overdue+summary.data.soon+summary.data.pending)&&
      <p>Equipment awaiting return / {summary.data.overdue} overdue · {summary.data.soon} due within seven days · {summary.data.pending} pending extensions</p>}
    <Collapse onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>Equipment loans and extensions</CollapseTitle>
      <CollapseContent>
        <div className="triage-controls"><p>Dates use UTC. The borrower keeps the equipment until a provider records its return.</p></div>
        {notice&&<p role="status">{notice}</p>}
        <div className="triage-controls">
          <label>Loan status<NativeSelect value={filter} onChange={e=>{choose(e.target.value);go(0);}}>
            <option value="all">All current loans</option><option value="pending">Extension requested</option>
            <option value="overdue">Overdue</option><option value="week">Due within seven days</option>
            <option value="unset">No due date</option><option value="returning">Return in progress</option>
          </NativeSelect></label>
          <Button variant="outline" disabled={list.updating} onClick={()=>void Promise.all([list.reload(),summary.reload()])}>Refresh loans</Button>
        </div>
        <Collection title="Current loans" label="Equipment" column="Return date" searchLabel="Equipment or borrower"
          search={{value:term,change:v=>{search(v.slice(0,100));go(0);}}} error={list.error}
          empty="No loans on this page." rows={list.data?.rows.map(r=>({id:r.loan,name:r.title,icon:Package,
            detail:<>{r.reference} / {r.borrower}<div>Issued {time(r.issued_at)}</div></>,value:<Dates row={r}/>,
            actions:<LoanActions key={r.loan+r.revision} row={r} base={base} notify={notify} reload={async()=>{await Promise.all([list.reload(),summary.reload()]);}} manager/>}))}/>
        {(page>0||list.data?.more)&&<nav aria-label="Loan review pages">
          <Button disabled={!page} onClick={()=>go(page-1)}>Previous loans</Button> Page {page+1} <Button disabled={!list.data?.more} onClick={()=>go(page+1)}>Next loans</Button>
        </nav>}
      </CollapseContent>
    </Collapse>
  </section>;
}

function receipt(row:Loan){
  if(!row.returned_at)return;
  const lines=['NounIQ equipment return receipt','Loan ID / '+row.loan,'Issue request / '+row.issue_run,
    'Reference / '+row.reference.replace(/[\r\n]+/g,' '),'Item / '+row.title.replace(/[\r\n]+/g,' '),
    'Issued / '+new Date(row.issued_at).toISOString(),'Final due date / '+(row.due??'No due date'),
    'Return recorded / '+new Date(row.returned_at).toISOString()];
  const link=document.createElement('a');
  link.download='equipment-return-'+row.loan+'.txt';
  const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
  link.href=url;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const descriptions={schedule:'Date set',extend:'Extension requested',approve:'Extension approved',decline:'Extension declined',withdraw:'Extension withdrawn'};
type Term={revision:number;action:TermAction;due:string;requested:string|null;recorded_at:string};
function ExtensionHistory({row,base}:{row:Loan;base:string}){
  const [page,go]=useState(0),[open,toggle]=useState(false);
  const list=useResource<{rows:Term[];more:boolean}>(open?base+'equipment/timeline?loan='+row.loan+'&page='+page:null);
  return <Collapse ghost onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>Return date history</CollapseTitle>
    <CollapseContent>
      <p>Original date / {row.initial_due??'No due date'}</p><Feedback error={list.error}/>
      <ol>{list.data?.rows.map(change=><li key={change.revision}>
        {descriptions[change.action]} / {change.requested??change.due} <small>({time(change.recorded_at)})</small>
      </li>)}</ol>
      {(page>0||list.data?.more)&&<div className="buttons">
        <Button disabled={!page} onClick={()=>go(page-1)}>Newer decisions</Button>
        <Button disabled={!list.data?.more} onClick={()=>go(page+1)}>Older decisions</Button>
      </div>}
    </CollapseContent>
  </Collapse>;
}
