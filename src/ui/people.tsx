import {AlertDialog,AlertDialogContent,AlertDialogDescription,AlertDialogTitle,Badge,Button,DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger,FileInput,Input,NativeSelect,Tabs,TabsList,TabsTab} from '@wizeworks/silicaui-react';
import {Ellipsis} from 'lucide-react';
import {useEffect,useState,type ReactNode} from 'react';
import type {Names} from '../admin-page.ts';
import type {AccountState,Found,LookupRole,PersonCard,PersonRequest,PersonRole,PersonRow} from '../lookups.ts';
import {peopleExample,readPeopleFile,type PersonEntry} from '../people-file.ts';
import {api,Feedback,pageFrom,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {CodePanel,InvitePanel,type Picked} from './invites.tsx';
import {Jobs,Missing} from './lookup.tsx';
import {BackLink,Face,field,firstName,Pic,RowItem,Rows,Sheet,sinceDay,theDay,when} from './parts.tsx';
import {besidePanel,Filter,ListTitle,SidePanel,Sorted,State,TableBox,useAddress} from './table.tsx';
import {To} from './task-sheet.tsx';

type Props={base:string;role:LookupRole;initial:string;go:Go;canAsk:boolean;lends?:boolean};
type Rowed=Found<PersonRow>&{choices:{id:string;name:string}[]};
const size=12,accounts:[AccountState,string][]=[['active','Active'],['invited','Invited'],['none','No account'],['stopped','Access removed']];
export const roleLabels:[PersonRole,string][]=[['initiator','Requester'],['provider','Support staff'],['manager','Manager'],['designer','Administrator'],['agent','AI agent']];
const start={find:'',account:'',as:'',team:'',at:'0',panel:''};
// One person can have many roles. The table shows the one that can do the most, and says that there are more.
function RoleWords({roles}:{roles:PersonRole[]}){
  const names=roleLabels.filter(([r])=>roles.includes(r)).map(([,label])=>label).reverse();
  return names.length?<span title={names.join(', ')}>{names[0]}{names.length>1&&<span className="text-muted"> +{names.length-1}<span className="sr-only">: {names.slice(1).join(', ')}</span></span>}</span>:<span className="text-muted">None</span>;
}
export function AccountWords({account}:{account:AccountState}){
  return <State tone={({active:'on',invited:'wait',none:'off',stopped:'bad'} as const)[account]}>{accounts.find(([a])=>a===account)![1]}</State>;
}
const onlyAddress=(p:PersonRow)=>p.actor.startsWith('invite:'),noAccount=(p:PersonRow)=>p.actor.startsWith('person:');

export function People(props:Props){
  return props.initial?<Person {...props}/>:<PeopleList {...props}/>;
}
function PeopleList({base,role,go}:Props){
  const [f,set]=useAddress(start),admin=role==='designer',page=Math.max(0,parseInt(f.at)||0),[who,setWho]=useState<Picked[]>([]),a=useAction();
  const list=useResource<Rowed>(base+'lookup/'+role+'/people?'+new URLSearchParams({term:f.find,page:String(page),account:f.account,as:f.as,team:f.team}),30000,base+'people'),{data}=list,at=pageFrom(data?.page,page,list.updating);
  const narrow=(patch:Partial<typeof start>)=>set({...patch,at:'0'}),panel=admin?f.panel:'',close=()=>set({panel:''}),done=()=>{void list.reload();changed();};
  const invite=(people:Picked[])=>{setWho(people);set({panel:'invite'},true);},tight=!!panel,wide=tight?' xl:hidden':'';
  return <div className={'flex flex-col gap-4 '+(panel?besidePanel:'')}><ListTitle title="People" count={data?.total}>{admin&&<><Button variant="outline" onClick={()=>set({panel:'import'},true)}>Import</Button><Button variant="outline" onClick={()=>set({panel:'add'},true)}>Add person</Button><Button color="primary" onClick={()=>invite([])}>Invite people</Button></>}</ListTitle>
    <Feedback error={list.error}/>{a.notice}
    <TableBox label="People" find="Search people" term={f.find} search={find=>narrow({find})} filtered={!!(f.account||f.as||f.team)} clear={()=>narrow({find:'',account:'',as:'',team:''})} page={at} size={size} matched={data?.matched} turn={n=>set({at:String(n)})} loading={list.updating}
      filters={<><Filter name="Account" value={f.account} change={account=>narrow({account})} options={admin?accounts:accounts.filter(([v])=>v==='active'||v==='none')}/><Filter name="Role" value={f.as} change={as=>narrow({as})} options={roleLabels}/><Filter name="Team" value={f.team} change={team=>narrow({team})} options={(data?.choices??[]).map(t=>[t.id,t.name] as const)}/></>}
      empty={<p className="m-0 text-muted">There is nobody here yet.</p>}
      head={<><th scope="col" aria-sort="ascending"><Sorted>Name</Sorted></th><th scope="col">Job title</th><th scope="col" className={wide}>Team</th><th scope="col" className={wide}>Manager</th><th scope="col" className={wide}>Role</th><th scope="col">Account</th>{admin&&<th scope="col"><span className="sr-only">Actions</span></th>}</>}>
      {data?.rows.map(p=><tr key={p.actor}><th scope="row"><span className="flex items-center gap-2.5 wrap-anywhere"><Face name={onlyAddress(p)?null:p.name} size="xs"/>{onlyAddress(p)?<span className="font-semibold">{p.name}</span>:<To onClick={()=>go({role,view:'People',query:p.actor})}>{p.name}</To>}</span></th>
        <td data-label="Job title">{p.job}</td><td data-label="Team" className={wide}>{p.teams.join(', ')}</td><td data-label="Manager" className={wide}>{p.manager}</td><td data-label="Role" className={wide}><RoleWords roles={p.roles}/></td><td data-label="Account"><AccountWords account={p.account}/></td>
        {admin&&<td className="text-right"><RowMenu base={base} p={p} go={go} invite={()=>invite([{name:p.name,actor:p.actor,email:''}])} act={a.act} busy={a.busy} done={done}/></td>}</tr>)}</TableBox>
    {admin&&<><InvitePanel key={panel==='invite'?'open':'shut'} base={base} open={panel==='invite'} start={who} close={close} done={done} code={()=>set({panel:'code'},true)}/><CodePanel base={base} open={panel==='code'} close={close} done={done}/>
      <PersonPanel key={panel} base={base} open={panel==='add'} close={close} done={done}/><ImportPanel base={base} open={panel==='import'} close={close} done={done}/></>}</div>;
}
function RowMenu({base,p,go,invite,act,busy,done}:{base:string;p:PersonRow;go:Go;invite:()=>void;act:ReturnType<typeof useAction>['act'];busy:boolean;done:()=>void}){
  const own=!onlyAddress(p);
  return <DropdownMenu><DropdownMenuTrigger><Button variant="ghost" size="sm" className="btn-square" disabled={busy} aria-label={'Actions for '+p.name}><Ellipsis size={18}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
    {own&&<DropdownMenuItem onClick={()=>go({role:'designer',view:'People',query:p.actor})}>Open</DropdownMenuItem>}
    {p.account==='none'&&<DropdownMenuItem onClick={invite}>Invite to NounIQ</DropdownMenuItem>}
    {p.invite&&<><DropdownMenuItem onClick={()=>void act(async()=>{await api(base+'invites/again',{id:p.invite});done();return 'We sent the invite to '+p.name+' again. The old link does not work anymore.';})}>Send invite again</DropdownMenuItem>
      <DropdownMenuItem onClick={()=>void act(async()=>{await api(base+'invites/revoke',{id:p.invite});done();return 'The invite of '+p.name+' does not work anymore.';})}>Cancel invite</DropdownMenuItem></>}
    {own&&!noAccount(p)&&<><DropdownMenuItem onClick={()=>go({role:'designer',view:'Access',query:p.name})}>Roles and access</DropdownMenuItem><DropdownMenuItem onClick={()=>go({role:'designer',view:'History',query:p.actor})}>See activity</DropdownMenuItem></>}
  </DropdownMenuContent></DropdownMenu>;
}

function Person({base,role,initial,go,canAsk}:Props){
  const card=useResource<PersonCard>(base+'lookup/'+role+'/person?'+new URLSearchParams({id:initial}),30000),p=card.data,admin=role==='designer',a=useAction();
  const [f,set]=useAddress({tab:'requests',panel:''}),[asking,ask]=useState(false),panel=admin?f.panel:'',close=()=>set({panel:''}),done=()=>{void card.reload();changed();},back=()=>go({role,view:'People'});
  useEffect(()=>{document.getElementById('looked-up')?.focus({preventScroll:true});},[initial]);
  if(!p)return <div className="flex flex-col gap-stack"><BackLink onClick={back}>People</BackLink><Missing error={card.error} what="this person"/></div>;
  const name=firstName(p.name),loose=noAccount(p),facts=([['Email',p.email],['Phone',p.phone],['Team',p.teams.join(', ')],['Manager',p.manager_id?<To onClick={()=>go({role,view:'People',query:p.manager_id!})}>{p.manager}</To>:null]] as [string,ReactNode][]).filter(([,v])=>v);
  const newRequest=canAsk&&p.account!=='stopped'&&!p.roles.includes('agent')&&<Button color="primary" onClick={()=>go({role:'initiator',view:'Overview',query:'for:'+p.actor})}>New request</Button>;
  return <div className={'flex flex-col gap-5 '+(panel?besidePanel:'')}><BackLink onClick={back}>People</BackLink><header className="flex flex-wrap items-center gap-x-4 gap-y-3"><Face name={p.name} size="xl"/><div className="min-w-0 flex-[1_1_14rem]"><h1 id="looked-up" tabIndex={-1} className="m-0 text-sheet font-bold wrap-anywhere outline-none">{p.name}</h1>
      <p className="m-0 mt-1 flex flex-wrap gap-x-4 text-muted">{p.job&&<span>{p.job}</span>}<AccountWords account={p.account}/></p></div>{!admin&&newRequest}{admin&&<div className="flex flex-wrap items-center gap-2"><Button variant="outline" onClick={()=>set({panel:'edit'},true)}>Edit</Button>
      {p.account==='none'&&<Button variant="outline" onClick={()=>set({panel:'invite'},true)}>Invite to NounIQ</Button>}{p.invite&&<Button variant="outline" disabled={a.busy} onClick={()=>void a.act(async()=>{await api(base+'invites/again',{id:p.invite});done();return 'We sent the invite again. The old link does not work anymore.';})}>Send invite again</Button>}{newRequest}
      <DropdownMenu><DropdownMenuTrigger><Button variant="ghost" className="btn-square" aria-label={'More actions for '+p.name}><Ellipsis size={20}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
        {!loose&&<><DropdownMenuItem onClick={()=>go({role,view:'Access',query:p.name})}>Roles and access</DropdownMenuItem><DropdownMenuItem onClick={()=>go({role,view:'History',query:p.actor})}>See activity</DropdownMenuItem></>}
        {p.invite&&<DropdownMenuItem onClick={()=>void a.act(async()=>{await api(base+'invites/revoke',{id:p.invite});done();return 'The invite does not work anymore.';})}>Cancel invite</DropdownMenuItem>}{loose&&<DropdownMenuItem onClick={()=>ask(true)}>Delete person</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu></div>}</header>
    {a.notice}<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,21rem)]"><div className="flex min-w-0 flex-col gap-3"><Tabs value={f.tab} onValueChange={tab=>set({tab:String(tab)})}><TabsList aria-label={'About '+p.name}><TabsTab value="requests">Requests, {admin?p.requests:p.jobs.length}</TabsTab><TabsTab value="things">Things, {p.things.length}</TabsTab></TabsList></Tabs>
        {f.tab==='things'?<Sheet label={'Things of '+p.name}>{p.things.length?<Rows>{p.things.map(t=><RowItem key={t.loan} shape={<Pic text={t.title} kind="asset" size="sm"/>} title={t.title} detail={t.reference} open={()=>go({role,view:'Things',query:t.asset})}>{t.due?(t.due<t.today?'Late since ':'Back by ')+when(t.due+'T12:00:00'):'Since '+sinceDay(t.issued_at)}</RowItem>)}</Rows>:<p className="m-0 text-muted">{name} has nothing on loan.</p>}</Sheet>:
          admin?<Requests base={base} actor={p.actor} name={name} go={go}/>:<Sheet label={'Your jobs for '+p.name}><Jobs title={'Your jobs for '+name} jobs={p.jobs} go={go} none={'You have no open job for '+name+'.'}/></Sheet>}</div>
      <Sheet title="Details" id="person-details">{facts.length?<dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2.5 wrap-anywhere [&_dd]:m-0 [&_dd]:font-semibold [&_dt]:text-muted">{facts.map(([k,v])=><div key={k} className="contents"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>:<p className="m-0 text-muted">Nothing here yet.</p>}
        <div className="mt-2 border-t border-base-300 pt-4"><h3 className="m-0 mb-1 text-base font-semibold">Account</h3><p className="m-0">{p.account==='active'?<>Role: <RoleWords roles={p.roles}/></>:p.account==='invited'?name+' got an invite by email and did not join yet.':p.account==='stopped'?name+' cannot sign in anymore.':name+' has no account. '+(p.email?'News about requests goes by email.':'Add an email, and '+name+' gets news about requests.')}</p></div></Sheet></div>
    {admin&&<><PersonPanel key={panel+p.revision} base={base} now={p} open={panel==='edit'} close={close} done={done}/><InvitePanel key={'invite'+panel} base={base} open={panel==='invite'} start={[{name:p.name,actor:p.actor,email:p.email??''}]} close={close} done={done}/>
      <AlertDialog open={asking} onOpenChange={ask}><AlertDialogContent><AlertDialogTitle>Delete {p.name}?</AlertDialogTitle><AlertDialogDescription>{name} goes out of the list. You cannot undo this.{p.invite?' The invite stops too.':''}</AlertDialogDescription><div className="mt-5 flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={()=>ask(false)}>Cancel</Button>
        <Button color="error" disabled={a.busy} onClick={()=>void a.act(async()=>{ask(false);await api(base+'people/delete',{id:p.actor});changed();back();})}>Delete person</Button></div></AlertDialogContent></AlertDialog></>}</div>;
}
// Titles and answers are private. An administrator sees only the kind of request, as in "All requests".
function Requests({base,actor,name,go}:{base:string;actor:string;name:string;go:Go}){
  const [f,set]=useAddress({find:'',state:'',at:'0'}),page=Math.max(0,parseInt(f.at)||0),list=useResource<Found<PersonRequest>>(base+'person-requests?'+new URLSearchParams({id:actor,term:f.find,state:f.state,page:String(page)}),30000,base+actor),{data}=list;
  const words=(r:PersonRequest)=>r.state==='waiting'||r.state==='ready'?<State tone="on">Open</State>:<State tone="off">{r.state==='completed'?'Done':r.state==='rejected'?'Declined':'Closed'}</State>;
  return <><Feedback error={list.error}/><TableBox label="Requests" find="Search requests" term={f.find} search={find=>set({find,at:'0'})} filtered={!!f.state} clear={()=>set({find:'',state:'',at:'0'})} page={pageFrom(data?.page,page,list.updating)} size={size} matched={data?.matched} turn={n=>set({at:String(n)})}
    filters={<Filter name="Status" value={f.state} change={state=>set({state,at:'0'})} options={[['open','Open'],['closed','Closed']]}/>} empty={<p className="m-0 text-muted">{name} has no requests.</p>} head={<><th scope="col">Request</th><th scope="col">Number</th><th scope="col">Status</th><th scope="col">Requested by</th><th scope="col" aria-sort="descending"><Sorted down>Date</Sorted></th></>}>
    {data?.rows.map(r=><tr key={r.run}><th scope="row"><span className="flex items-center gap-2.5 wrap-anywhere"><Pic text={r.definition} size="xs"/><To onClick={()=>go({role:'designer',view:'Requests',query:r.run})}>{r.definition}</To></span></th><td data-label="Number">{r.run.slice(0,8)}</td><td data-label="Status">{words(r)}</td><td data-label="Requested by">{r.by}</td><td data-label="Date">{theDay(r.queued_at)}</td></tr>)}</TableBox></>;
}

function PersonPanel({base,now,open,close,done}:{base:string;now?:PersonCard;open:boolean;close:()=>void;done:()=>void}){
  const first={name:now?.name??'',job:now?.job??'',email:now?.email??'',phone:now?.phone??'',team:now?.team??'',manager:now?.manager_id??''};
  const [id]=useState(()=>now?.actor??'person:'+crypto.randomUUID()),[v,set]=useState(first),a=useAction(),names=useResource<Names>(open?base+'admin-names':null),fixed=!!now&&!noAccount(now),dirty=JSON.stringify(v)!==JSON.stringify(first);
  const put=(patch:Partial<typeof first>)=>set({...v,...patch}),managers=names.data?.people.filter(p=>p.roles.includes('manager')&&p.actor!==id)??[];
  return <SidePanel title={now?'Edit '+now.name:'Add person'} open={open} close={close} dirty={dirty&&!a.busy} footer={<><Button type="submit" form="person-form" color="primary" disabled={a.busy||!v.name.trim()||!!now&&!dirty}>{now?'Save changes':'Add person'}</Button><Button variant="outline" onClick={close}>Cancel</Button></>}>
    <form id="person-form" className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'people/save',{id,revision:now?.revision??0,...v,team:v.team||null,manager:v.manager||null});close();done();});}}>
      <label className={field}>Name<Input required autoFocus={!fixed} disabled={fixed} maxLength={100} value={v.name} onChange={e=>put({name:e.target.value})}/>{fixed&&<small>{firstName(now.name)} can change the name in the account.</small>}</label>
      <label className={field}>Job title<Input maxLength={100} value={v.job} onChange={e=>put({job:e.target.value})}/></label><label className={field}>Email<Input type="email" maxLength={254} autoComplete="off" value={v.email} onChange={e=>put({email:e.target.value})}/>{fixed&&<small>This does not change the email for sign-in.</small>}</label>
      <label className={field}>Phone<Input type="tel" maxLength={40} autoComplete="off" value={v.phone} onChange={e=>put({phone:e.target.value})}/></label>
      <label className={field}>Team<NativeSelect value={v.team} onChange={e=>put({team:e.target.value})}><option value="">No team</option>{names.data?.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect><small>This gives no work. You do that in “Teams”.</small></label>
      <label className={field}>Manager<NativeSelect value={v.manager} onChange={e=>put({manager:e.target.value})}><option value="">No manager</option>{now?.manager_id&&!managers.some(m=>m.actor===now.manager_id)&&<option value={now.manager_id}>{now.manager}</option>}{managers.map(m=><option key={m.actor} value={m.actor}>{m.name}</option>)}</NativeSelect></label></form>
    {!now&&<p className="m-0 text-sm text-muted">The person gets no email and no account. You can invite them later.</p>}<Feedback error={names.error}/>{a.notice}</SidePanel>;
}
function ImportPanel({base,open,close,done}:{base:string;open:boolean;close:()=>void;done:()=>void}){
  const [file,setFile]=useState(''),[rows,setRows]=useState<PersonEntry[]>([]),a=useAction();
  return <SidePanel title="Import people" open={open} close={close} footer={<><Button color="primary" disabled={a.busy||!rows.length} onClick={()=>void a.act(async()=>{const r=await api<{added:number;skipped:number}>(base+'people/import',{file});setFile('');setRows([]);done();return 'We added '+r.added+(r.added===1?' person.':' people.')+(r.skipped?' '+r.skipped+(r.skipped===1?' was':' were')+' here already.':'');})}>{rows.length?'Add '+rows.length+(rows.length===1?' person':' people'):'Add people'}</Button><Button variant="outline" onClick={close}>Close</Button></>}>
    <p className="m-0">Use a CSV file. Excel and Google Sheets can save one. The first line has the names of the columns: Name, Job title, Email, Phone, Team.</p><p className="m-0"><a className="font-semibold text-primary" download="nouniq-people-example.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(peopleExample)}>Get an example file</a></p>
    <label className={field}>File<FileInput accept=".csv,text/csv" disabled={a.busy} onChange={e=>{const picked=e.currentTarget.files?.[0];setFile('');setRows([]);if(picked)void a.act(async()=>{if(picked.size>500000)throw Error('Pick a file up to 500 KB.');const text=await picked.text();setRows(readPeopleFile(text));setFile(text);});}}/></label>
    {rows.length>0&&<ul aria-label="People in the file" className="m-0 flex list-none flex-col gap-2 p-0">{rows.slice(0,6).map((r,i)=><li key={i} className="flex items-center gap-2.5"><Face name={r.name} size="xs"/><span className="min-w-0 wrap-anywhere">{r.name}{r.job&&<span className="text-muted">, {r.job}</span>}</span></li>)}{rows.length>6&&<li><Badge color="shell">{rows.length-6} more</Badge></li>}</ul>}
    <p className="m-0 text-sm text-muted">This only adds people. Nobody gets an email. A person who is here already does not change.</p>{a.notice}</SidePanel>;
}
