import {Button,Input,NativeSelect,Collapse,CollapseTitle,CollapseContent,Tabs,TabsList,TabsTab} from '@wizeworks/silicaui-react';
import {numberWords,Pic,RowItem,Rows,sinceDay,Tag,when} from './parts.tsx';
import {Filter,ListTitle,TableBox} from './table.tsx';
import type {TermAction} from '../equipment.ts';
import {Turns} from './setting-page.tsx';
import {useState} from 'react';
import {api,Feedback,pageFrom,useAction,useResource} from './common.tsx';

type Option={id:string;title:string;reference:string;loan:string|null};
export function EquipmentWork({base,run,node,reloadTask,who}:{who:string;base:string;run:string;node:string;reloadTask:()=>Promise<void>}){
  const options=useResource<{rows:Option[]}>(base+'equipment/work?'+new URLSearchParams({run,node}),true);
  const [asset,setAsset]=useState(''),[key,setKey]=useState(()=>crypto.randomUUID()),a=useAction();
  const [due,schedule]=useState('');
  const item=options.data?.rows.find(r=>r.id===asset);
  return <section aria-label="The thing" className="m-0 flex flex-col items-start gap-3"><Feedback error={options.error}/>
    {options.data?.rows.length===0?<p className="m-0">There is no thing on the shelf that fits.</p>:<><label className="w-full max-w-md">Which thing?<NativeSelect value={item?.id??''}
      onChange={e=>{setAsset(e.target.value);schedule('');setKey(crypto.randomUUID());}}><option value="">Pick a thing</option>
      {options.data?.rows.map(r=><option key={r.id} value={r.id}>{r.title}, {r.reference}{r.loan?', '+who+' has it':''}</option>)}</NativeSelect></label>
      {item&&!item.loan&&<label>Back by (you can leave this empty)<Input type="date" value={due} min={new Date().toISOString().slice(0,10)} onChange={e=>schedule(e.target.value)}/></label>}
      <Button variant="outline" disabled={!item||a.busy} onClick={()=>void a.act(async()=>{
        if(!item)return;
        try{await api(base+'equipment/work',{run,node,asset:item.id,loan:item.loan||key,due:!item.loan&&due?due:undefined,action:item.loan?'return':'issue'});}
        catch(e){setAsset('');await options.reload();throw e;}
        setAsset('');setKey(crypto.randomUUID());await Promise.all([options.reload(),reloadTask()]);
        return item.loan?'It is back on the shelf.':who+' has it now.';
      })}>{item?.loan?'It came back':'Give it to '+who}</Button></>}{a.notice}</section>;
}

export function RequestReturn({base,loan,open,openRequest}:{base:string;loan:string;open:string|null;openRequest:(run:string)=>void}){
  const [id]=useState(()=>crypto.randomUUID()),action=useAction();
  if(open)return <Button variant="link" onClick={()=>openRequest(open)}>See the return</Button>;
  return <><Button variant="outline" disabled={action.busy} onClick={()=>void action.act(async()=>{
    const result=await api<{run:string}>(base+'equipment/return-request',{loan,id});openRequest(result.run);
  })}>Give it back now</Button>{action.notice}</>;
}
// Each loan of one thing, also the very old ones. NounIQ writes down who looks.
export function EquipmentHistory({base,asset}:{base:string;asset:string}){
  const [page,setPage]=useState(0),{data,error}=useResource<Loan[]>(base+'equipment/history?asset='+asset+'&page='+page);
  return <><Feedback error={error}/>{data?.length===0&&<p className="m-0 text-muted">There are no more loans.</p>}<Rows>{data?.map(r=><RowItem key={r.loan} title={r.borrower??'Somebody who left'} detail={'Got it '+when(r.issued_at,true)+(r.returned_at?'. Gave it back '+when(r.returned_at,true):r.due?'. Must bring it back by '+sinceDay(r.due+'T12:00:00'):'')+'.'}/>)}</Rows><Turns page={page} more={data?.length===50} turn={setPage} label="More loans"/></>;
}

export type Loan={loan:string;asset?:string;initial_due?:string|null;issue_run?:string;open_return?:string|null;reference:string;title:string;borrower:string|null;issued_at:string;
  returned_at?:string|null;revision:number;due:string|null;requested:string|null;today:string;own?:boolean;returning?:boolean;last_action?:TermAction};

export function LoanActions({base,row,reload,manager=false,notify}:{notify?:(message:string)=>void;base:string;row:Loan;reload:()=>Promise<void>;manager?:boolean}){
  const [day,pick]=useState(''),a=useAction();
  function send(action:TermAction){
    void a.act(async()=>{
      await api(base+'equipment/terms',{loan:row.loan,revision:row.revision,action,day:action==='schedule'||action==='extend'?day:undefined});
      notify?.(row.title+': '+({approve:'they can keep it longer',decline:'it must come back on the old day',schedule:'the day is set',extend:'we asked for more time',withdraw:'you do not ask for more time'})[action]);
      await reload();
    });
  }
  if(row.returning)return <small>On the way back</small>;
  if(manager&&row.own)return <small>Another manager must decide about your loan.</small>;
  if(row.requested)return <div className="buttons">
    {manager?<><Button color="primary" disabled={a.busy||row.requested<row.today} onClick={()=>send('approve')}>Yes, keep it longer</Button>
      <Button variant="outline" disabled={a.busy} onClick={()=>send('decline')}>No</Button>
      {row.requested<row.today&&<small>That day is over already.</small>}</>:
      <Button variant="outline" disabled={a.busy} onClick={()=>send('withdraw')}>Do not ask for more time</Button>}
    {a.notice}</div>;
  if(manager&&row.due)return null;
  const label=manager?'Set a day':'Keep it longer';
  if(row.due==='9999-12-31')return <small>No later day is possible</small>;
  const min=row.due&&row.due>=row.today?new Date(Date.parse(row.due)+86400000).toISOString().slice(0,10):row.today;
  return <Collapse ghost><CollapseTitle>{label}</CollapseTitle><CollapseContent>
    <form onSubmit={e=>{e.preventDefault();send(manager?'schedule':'extend');}}>
      <label>{manager?'Back on':'Keep it until'}<Input type="date" required min={min} max="9999-12-31" value={day} onChange={e=>pick(e.target.value)}/></label>
      <Button type="submit" disabled={!day||day<min||a.busy} color="primary">{manager?'Save the day':'Ask for more time'}</Button>
      {a.notice}
    </form>
  </CollapseContent></Collapse>;
}

type Reminders={overdue:number;soon:number;pending:number};

const loanFilters:[string,string][]=[['pending','They want more time'],['overdue','Late'],['week','Back in 7 days'],['unset','No date'],['returning','On the way back']];
// Things that people borrowed. A manager sets the day, and says yes or no to more time.
// A manager has two lists of things: all of them, and the ones that somebody borrowed.
export function ThingTabs({on,go}:{on:'all'|'loan';go:(view:'all'|'loan')=>void}){
  return <Tabs value={on} onValueChange={v=>go(v as 'all'|'loan')}><TabsList aria-label="Which things"><TabsTab value="all">All things</TabsTab><TabsTab value="loan">On loan</TabsTab></TabsList></Tabs>;
}
export function LoanReview({base,all}:{base:string;all?:()=>void}){
  const [filter,choose]=useState(''),[term,search]=useState(''),[page,go]=useState(0),[notice,notify]=useState('');
  const summary=useResource<Reminders>(base+'equipment/team-reminders',30000),s=summary.data,params=new URLSearchParams({filter:filter||'all',term,page:String(page)});
  const list=useResource<{rows:Loan[];matched:number;page:number}>(base+'equipment/review?'+params,30000,base+'loans'),things=(n:number)=>n===1?'One thing':numberWords(n)+' things';
  const note=!s?'':s.pending?(s.pending===1?'One person wants':numberWords(s.pending)+' people want')+' more time.':s.overdue?things(s.overdue)+(s.overdue===1?' is':' are')+' late.':s.soon?things(s.soon)+' must come back this week.':'No thing is late.';
  return <div className="flex flex-col gap-4"><ListTitle title={all?'Things':'Things on loan'} note={note}/>{all&&<ThingTabs on="loan" go={v=>{if(v==='all')all();}}/>}<Feedback error={list.error||summary.error} message={notice}/>
    <TableBox label="On loan now" find="Search things or people" term={term} search={v=>{search(v);go(0);}} filtered={!!filter} clear={()=>{search('');choose('');go(0);}} page={pageFrom(list.data?.page,page,list.updating)} size={20} matched={list.data?.matched} turn={go} loading={list.updating}
      filters={<Filter name="Status" value={filter} change={v=>{choose(v);go(0);}} options={loanFilters}/>} empty={<p className="m-0 text-muted">Nobody has a thing on loan.</p>}><Rows>{list.data?.rows.map(r=>{
        const late=!!r.due&&r.due<r.today;return <RowItem key={r.loan+r.revision} shape={<Pic text={r.title} kind="asset"/>} title={r.title} detail={(r.borrower??'Somebody')+' has it since '+sinceDay(r.issued_at)+'. Number '+r.reference+'.'+(r.requested?' They want it until '+sinceDay(r.requested+'T12:00:00')+'.':'')}>
          <Tag tone={late?'error':r.requested?'warning':'neutral'}>{r.returning?'On the way back':!r.due?'No date':(late?'Late since ':'Back by ')+sinceDay(r.due+'T12:00:00')}</Tag>
          <LoanActions row={r} base={base} notify={notify} manager reload={async()=>{await Promise.all([list.reload(),summary.reload()]);}}/></RowItem>;})}</Rows></TableBox>
    <p className="m-0 text-sm text-muted">A person keeps the thing until your team writes down that it came back.</p></div>;
}

export function receipt(row:Loan){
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
const descriptions={schedule:'A manager set the day',extend:'You asked for more time',approve:'A manager said yes',decline:'A manager said no',withdraw:'You did not need more time'};
type Term={revision:number;action:TermAction;due:string;requested:string|null;recorded_at:string};
export function ExtensionHistory({row,base}:{row:Loan;base:string}){
  const [page,go]=useState(0),[open,toggle]=useState(false);
  const list=useResource<{rows:Term[];more:boolean}>(open?base+'equipment/timeline?loan='+row.loan+'&page='+page:null);
  return <Collapse ghost onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>How the day changed</CollapseTitle>
    <CollapseContent>
      <p>At the start: {row.initial_due?when(row.initial_due+'T12:00:00'):'no date'}</p><Feedback error={list.error}/>
      <ol>{list.data?.rows.map(change=><li key={change.revision}>
        {descriptions[change.action]}: {when((change.requested??change.due)+'T12:00:00')}. <small>{when(change.recorded_at,true)}</small>
      </li>)}</ol>
      {(page>0||list.data?.more)&&<div className="buttons">
        <Button disabled={!page} onClick={()=>go(page-1)}>Newer</Button>
        <Button disabled={!list.data?.more} onClick={()=>go(page+1)}>Older</Button>
      </div>}
    </CollapseContent>
  </Collapse>;
}
