import {Button,NativeSelect,Input,SearchInput,Collapse,CollapseTitle,CollapseContent} from '@wizeworks/silicaui-react';
import {Heading,numberWords,Pic,RowItem,Rows,Sheet,sinceDay,Tag,when} from './parts.tsx';
import type {TermAction} from '../equipment.ts';
import {useState} from 'react';
import {api,Feedback,time,useAction,useResource} from './common.tsx';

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
export function EquipmentHistory({base,asset}:{base:string;asset:string}){
  const [page,setPage]=useState(0),list=useResource<Loan[]>(base+'equipment/history?asset='+asset+'&page='+page,true);
  return <section aria-label="Equipment loan history"><h3>Equipment loan history</h3>
    <Feedback error={list.error}/>{list.data?.length===0&&<p>No equipment loans on this page.</p>}
    {list.data?.map(r=><div key={r.loan}><p><strong>{r.title}</strong> · {r.borrower??'Workspace member'}<br/>
      {r.reference}. Given {when(r.issued_at)}{r.returned_at?'. Given back '+when(r.returned_at):''}</p><p>{r.due?(!r.returned_at&&r.due<r.today?'Late since ':'Back by ')+when(r.due+'T12:00:00'):'No date to give it back'}</p></div>)}
    {(page>0||list.data?.length===50)&&<nav aria-label="Equipment history pages"><Button disabled={!page} onClick={()=>setPage(page-1)}>Previous</Button>
      <Button disabled={list.data?.length!==50} onClick={()=>setPage(page+1)}>Next</Button></nav>}</section>;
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

const loanFilters=[['all','Everything'],['pending','They want more time'],['overdue','Late'],['week','Back in 7 days'],['unset','No date'],['returning','On the way back']];
// Things that people borrowed. A manager sets the day, and says yes or no to more time.
export function LoanReview({base}:{base:string}){
  const [filter,choose]=useState('all'),[term,search]=useState(''),[page,go]=useState(0),[notice,notify]=useState('');
  const summary=useResource<Reminders>(base+'equipment/team-reminders',30000),s=summary.data,params=new URLSearchParams({filter,term,page:String(page)});
  const list=useResource<{rows:Loan[];more:boolean}>(base+'equipment/review?'+params,30000),things=(n:number)=>n===1?'One thing':numberWords(n)+' things';
  const title=!s?'Things on loan':s.pending?(s.pending===1?'One person wants':numberWords(s.pending)+' people want')+' more time.':s.overdue?things(s.overdue)+(s.overdue===1?' is':' are')+' late.':s.soon?things(s.soon)+' must come back this week.':'No thing is late.';
  return <div className="flex flex-col gap-stack"><Heading title={title} lead="A person keeps the thing until your team writes down that it came back."/><Feedback error={list.error||summary.error} message={notice}/>
    <Sheet title="On loan now" id="equipment-loans"><div className="flex flex-wrap items-center gap-2.5"><SearchInput className="min-w-0 flex-[1_1_14rem] sm:max-w-md" aria-label="Find a thing or a person" placeholder="Find a thing or a person" maxLength={100} value={term} onValueChange={v=>{search(v.slice(0,100));go(0);}}/>
      <NativeSelect className="w-auto" aria-label="Show" value={filter} onChange={e=>{choose(e.target.value);go(0);}}>{loanFilters.map(([v,name])=><option key={v} value={v}>{name}</option>)}</NativeSelect></div>
      {!list.data?!list.error&&<p role="status" className="m-0">One moment…</p>:!list.data.rows.length?<p role="status" className="m-0 text-muted">{term||filter!=='all'||page?'Nothing matches.':'Nobody has a thing on loan.'}</p>:<Rows>{list.data.rows.map(r=>{
        const late=!!r.due&&r.due<r.today;return <RowItem key={r.loan+r.revision} shape={<Pic text={r.title} kind="asset"/>} title={r.title} detail={(r.borrower??'Somebody')+' has it since '+sinceDay(r.issued_at)+'. Number '+r.reference+'.'+(r.requested?' They want it until '+when(r.requested+'T12:00:00')+'.':'')}>
          <Tag tone={late?'error':r.requested?'warning':'neutral'}>{r.returning?'On the way back':!r.due?'No date':(late?'Late since ':'Back by ')+when(r.due+'T12:00:00')}</Tag>
          <LoanActions row={r} base={base} notify={notify} manager reload={async()=>{await Promise.all([list.reload(),summary.reload()]);}}/></RowItem>;})}</Rows>}
      {(page>0||list.data?.more)&&<nav aria-label="More things on loan" className="flex gap-2"><Button variant="outline" disabled={!page} onClick={()=>go(page-1)}>Back</Button><Button variant="outline" disabled={!list.data?.more} onClick={()=>go(page+1)}>More</Button></nav>}</Sheet></div>;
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
const descriptions={schedule:'Date set',extend:'Extension requested',approve:'Extension approved',decline:'Extension declined',withdraw:'Extension withdrawn'};
type Term={revision:number;action:TermAction;due:string;requested:string|null;recorded_at:string};
export function ExtensionHistory({row,base}:{row:Loan;base:string}){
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
