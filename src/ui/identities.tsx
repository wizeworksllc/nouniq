import {Button,Input,SearchInput} from '@wizeworks/silicaui-react';
import {KeyRound} from 'lucide-react';
import {useState} from 'react';
import {api,ApiError,Feedback,useAction,useResource,type Person} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {Face,field,RowItem,Rows,Sheet,Strip,Tag} from './parts.tsx';
import {row,SettingPage,wide} from './setting-page.tsx';

type Link={actor:string;object_id:string};
// Which Microsoft account belongs to which person. NounIQ gives access to that account.
export function Identities({base,people,go}:{base:string;people:Person[];go:Go}){
  const links=useResource<Link[]>(base+'entra/members'),[term,setTerm]=useState(''),[open,setOpen]=useState(''),[size,setSize]=useState(25),id=(actor:string)=>links.data?.find(l=>l.actor===actor)?.object_id??null;
  const found=people.filter(p=>p.name.toLowerCase().includes(term.trim().toLowerCase())),n=links.data?.length??0;
  return <SettingPage go={go} title="Microsoft accounts" lead="When a workflow gives access to an app, the access goes to this account."><Feedback error={links.error}/><Switch base={base}/>
    {links.data&&<Sheet title={n?n+' of '+people.length+' people are connected':'Nobody is connected yet'} id="microsoft-people" actions={people.length>8&&<SearchInput className="w-full sm:w-72" aria-label="Find a person" placeholder="Find a person" value={term} onValueChange={setTerm}/>}><Rows>{found.slice(0,size).map(p=><RowItem key={p.actor} shape={<Face name={p.name}/>} title={p.name} detail={id(p.actor)??undefined} open={()=>setOpen(open===p.actor?'':p.actor)} label={'Change the Microsoft account of '+p.name}
        below={open===p.actor&&<Account key={p.actor+id(p.actor)} base={base} actor={p.actor} now={id(p.actor)} reload={links.reload} done={()=>{changed();setOpen('');}}/>}><Tag tone={id(p.actor)?'primary':'neutral'}>{id(p.actor)?'Connected':'Not connected'}</Tag></RowItem>)}</Rows>
      {found.length>size&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>setSize(size+25)}>Show more</Button>}{!found.length&&<p className="m-0 text-muted">Nobody has this name.</p>}</Sheet>}</SettingPage>;
}
function Account({base,actor,now,reload,done}:{base:string;actor:string;now:string|null;reload:()=>Promise<void>;done:()=>void}){
  const [value,setValue]=useState(now??''),[late,setLate]=useState(false),a=useAction(),next=value.trim().toLowerCase()||null;
  return <form className="m-0 flex flex-col gap-3 rounded-2xl bg-shell p-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    try{await api(base+'entra/members',{actor,objectId:next,expected:now});}catch(e){if(e instanceof ApiError&&e.status===409)setLate(true);throw e;}
    await reload();done();});}}><div className={row}><label className={field+wide}>Object ID in Microsoft Entra<Input autoFocus placeholder="00000000-0000-0000-0000-000000000000" value={value} onChange={e=>setValue(e.target.value)}/></label>
      {late?<Button variant="outline" onClick={()=>void a.act(async()=>{await reload();setLate(false);})}>Load it again</Button>:<Button type="submit" color={next||!now?'primary':'error'} disabled={a.busy||next===now}>{next||!now?'Connect it':'Disconnect it'}</Button>}</div>
    <p className="m-0 text-sm text-muted">You find this number in Microsoft Entra, on the page of the user.</p>{a.notice}</form>;
}
type Dispatch={paused:boolean;revision:number;reason:string|null;queued:number;sending:number;confirmed:number;manual:number};
function Switch({base}:{base:string}){
  const {data:d,error,reload}=useResource<Dispatch>(base+'entra/dispatch',10000),[reason,setReason]=useState(''),[expected,setExpected]=useState<number>(),a=useAction();
  if(!d)return <Feedback error={error}/>;
  const facts=[d.queued&&d.queued+' wait',d.sending&&d.sending+' on the way',d.confirmed&&d.confirmed+' done',d.manual&&d.manual+' done by a person'].filter(Boolean).join(', ');
  return <Strip icon={KeyRound} tone={d.paused?'warning':'primary'} role="region" label="The connection with Microsoft" actions={expected===undefined&&<Button variant="outline" onClick={()=>{setExpected(d.revision);setReason('');}}>{d.paused?'Turn it on':'Turn it off'}</Button>}>
    <p className="m-0"><strong>{d.paused?'The connection is off.':'The connection is on.'}</strong> {facts?facts+'.':'Nobody asked for access yet.'}{d.reason&&' Last time: '+d.reason}</p>
    {expected!==undefined&&<form className={'m-0 mt-3 '+row} onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'entra/dispatch',{paused:!d.paused,revision:expected,reason});setExpected(undefined);await reload();changed();});}}><label className={field+wide}>Why?<Input autoFocus required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/><small>{d.paused?'The requests that wait go on.':'New requests for access wait. One that is on the way can still finish.'}</small></label>
      <Button type="submit" color="primary" disabled={!reason.trim()||expected!==d.revision||a.busy}>{d.paused?'Turn it on':'Turn it off'}</Button><Button variant="ghost" onClick={()=>setExpected(undefined)}>Cancel</Button>{expected!==d.revision&&<p role="alert" className="m-0 w-full">Somebody else changed this now. Cancel, and look again.</p>}</form>}{a.notice}</Strip>;
}
