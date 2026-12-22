import {Button,Checkbox,DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger,Fieldset,FieldsetLegend,Input,NativeSelect,Radio,SearchInput,Table} from '@wizeworks/silicaui-react';
import {Ellipsis,TriangleAlert} from 'lucide-react';
import {Fragment,useState} from 'react';
import type {AccessPage,AccessRow} from '../admin-page.ts';
import {atList,type EmailRules} from '../email-domains.ts';
import {AgentConnections} from './agent-connections.tsx';
import {api,Feedback,pageFrom,useAction,useResource,type Person,type Role} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {BackLink,Face,field,firstName,Heading,Pic,RowItem,Rows,Sheet,sinceDay,Strip,tableLook,Tag,when} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {Turns} from './setting-page.tsx';

const jobs=[['initiator','Can ask'],['provider','Does the work'],['manager','Decides']] as const;
const joins:Record<string,string>={initiator:'ask for things',provider:'do the work',manager:'decide',agent:'work as an AI agent'};
type Edit={row:AccessRow;roles:string[]|null};
const list=(words:string[])=>words.length>1?words.slice(0,-1).join(', ')+' and '+words.at(-1):words[0];
function question({row,roles}:Edit){
  const name=firstName(row.name);
  if(!roles)return row.suspended?'Give '+name+' the access back?':'Take all access away from '+name+'?';
  const words=(from:string[],to:string[])=>jobs.filter(([r])=>to.includes(r)&&!from.includes(r)).map(([r])=>({initiator:'ask',provider:'do the work',manager:'decide'}[r])),more=words(row.roles,roles),less=words(roles,row.roles);
  return [more.length?'Let '+name+' '+list(more)+'?':'',less.length?name+' cannot '+list(less)+' anymore?':''].filter(Boolean).join(' ');
}
function result({row,roles}:Edit){
  if(!roles)return row.suspended?'The old boxes come back. Add the teams and the manager again in “Teams”.':'The open work goes back to the team. The old requests stay.';
  return row.roles.some(r=>r!=='initiator'&&!roles.includes(r))?'The open work goes back to the team.':'It works at once.';
}

export function Access({base,start,go}:{base:string;start:string;go:Go}){
  const [term,write]=useState(start),[index,turn]=useState(0),page=useResource<AccessPage>(base+'access-page?'+new URLSearchParams({term:term.trim(),page:String(index)}),false,base),data=page.data,at=pageFrom(data?.page,index,page.updating);
  const [edit,setEdit]=useState<Edit>(),[why,setWhy]=useState(''),a=useAction();
  const pick=(next?:Edit)=>{setEdit(next);setWhy('');};
  function tick(row:AccessRow,role:string,on:boolean){
    const now=edit?.row.actor===row.actor&&edit.roles?edit.roles:row.roles,roles=on?[...now,role]:now.filter(r=>r!==role);
    pick(roles.length===row.roles.length&&roles.every(r=>row.roles.includes(r))?undefined:{row,roles});
  }
  const save=()=>void a.act(async()=>{
    if(!edit)return;
    const {row,roles}=edit,name=firstName(row.name);
    if(roles)await api(base+'organization/roles',{actor:row.actor,revision:row.revision,current:row.roles,desired:roles,reason:why});
    else await api(base+'organization/access',{actor:row.actor,revision:row.revision,suspended:!row.suspended,reason:why});
    pick();await page.reload();changed();return roles?'Saved. It works for '+name+' now.':row.suspended?name+' can come in again.':name+' cannot come in anymore.';
  });
  return <div className="flex flex-col gap-stack"><BackLink onClick={()=>go({role:'designer',view:'Administration'})}>Settings</BackLink><Heading title="Who can do what" lead="Tick a box to let somebody do more. One person can have all of them.">
      <SearchInput className="w-full sm:w-72" maxLength={100} aria-label="Find a person" placeholder={data?'Find one of '+data.total+(data.total===1?' person':' people'):'Find a person'} value={term} onValueChange={v=>{write(v);turn(0);pick();}}/></Heading>
    <Feedback error={page.error}/>{a.notice}<Undecided base={base}/>
    {data&&<Sheet label="People">{!data.rows.length?<p className="m-0 text-muted">Nobody has this name.</p>:<Table stack="2xl" className={tableLook+' @2xl:[&_:is(th,td):nth-child(n+2):nth-child(-n+5)]:text-center'}><thead><tr><th scope="col">Person</th>{jobs.map(([,label])=><th key={label} scope="col">{label}</th>)}<th scope="col">Changes settings</th><th scope="col">Last here</th><th scope="col"><span className="sr-only">More</span></th></tr></thead><tbody>
      {data.rows.map(row=>{const open=edit?.row.actor===row.actor?edit:undefined,roles=open?.roles??row.roles,fixed=row.protected||row.suspended||a.busy;return <Fragment key={row.actor}><tr>
          <th scope="row"><span className="flex items-center gap-3.5 font-normal"><Face name={row.name}/><span className="min-w-0"><span className="block font-semibold">{row.name}{row.me&&', you'}</span><span className="block text-sm text-muted">{row.suspended?'No access now':row.teams.join(', ')||(row.roles.includes('provider')?'No team':'')}</span></span></span></th>
          {row.roles.includes('agent')?<td colSpan={4} data-label="What it can do"><Tag>Agent</Tag></td>:<>{jobs.map(([role,label])=><td key={role} data-label={label}><Checkbox color="primary" aria-label={row.name+', '+label.toLowerCase()} checked={roles.includes(role)} disabled={fixed} onChange={e=>tick(row,role,e.target.checked)}/></td>)}
          <td data-label="Changes settings"><Checkbox color="primary" aria-label={row.name+', changes settings'} checked={row.roles.includes('designer')} disabled readOnly/></td></>}
          <td data-label="Last here" className={row.roles.includes('agent')?'text-left!':undefined}>{row.last?sinceDay(row.last).replace(/^t/,'T').replace(/^y/,'Y'):'Not yet'}</td>
          <td><DropdownMenu><DropdownMenuTrigger><Button variant="ghost" size="sm" className="btn-square" aria-label={'More about '+row.name}><Ellipsis size={18}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={()=>go({role:'designer',view:'People',query:row.actor})}>Open the page of {firstName(row.name)}</DropdownMenuItem>
            {!row.protected&&<DropdownMenuItem onClick={()=>pick({row,roles:null})}>{row.suspended?'Give the access back':'Take all access away'}</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu></td></tr>
        {open&&<tr><td colSpan={7}><form className="m-0 flex flex-wrap items-end gap-3 rounded-2xl bg-note p-4 text-left" onSubmit={e=>{e.preventDefault();save();}}><label className={field+' min-w-0 flex-[1_1_18rem]'}>{question(open)}<Input required autoFocus maxLength={500} placeholder="Why?" aria-label={question(open)+' Why?'} value={why} onChange={e=>setWhy(e.target.value)}/><small>{result(open)} Other people can read the reason in “Who changed what”.</small></label>
          <div className="flex gap-2 sm:mb-7"><Button type="submit" color={open.roles||row.suspended?'primary':'error'} disabled={a.busy||!why.trim()||open.roles?.length===0}>{open.roles||row.suspended?'Save it':'Take it away'}</Button><Button variant="ghost" onClick={()=>pick()}>Cancel</Button></div></form></td></tr>}</Fragment>;})}</tbody></Table>}
      {data.matched>data.size&&<nav aria-label="More people" className="flex flex-wrap items-center gap-2"><Button variant="outline" disabled={!at} onClick={()=>{turn(at-1);pick();}}>Back</Button><Button variant="outline" disabled={(at+1)*data.size>=data.matched} onClick={()=>{turn(at+1);pick();}}>More</Button><span className="text-sm text-muted">{data.page*data.size+1} to {data.page*data.size+data.rows.length} of {data.matched}</span></nav>}
      <p className="m-0 text-sm text-muted">Nobody can change the boxes of an administrator here. This protects you from a mistake.</p></Sheet>}
    <Invites base={base}/><Agents base={base}/></div>;
}

function Agents({base}:{base:string}){
  const studio=useResource<{people:Person[]}>(base+'studio',60000),agents=studio.data?.people.filter(p=>p.roles.includes('agent'))??[];
  return agents.length?<AgentConnections base={base} names={actor=>agents.find(p=>p.actor===actor)?.name??'An agent'}/>:null;
}
type Invite={id:string;role:Role;expires_at:string;address:string|null;issuer:string;recipient:string|null;status:string};
function Invites({base}:{base:string}){
  const [index,turn]=useState(0),list=useResource<{rows:Invite[];more:boolean}>(base+'invites?page='+index,15000,base),[role,setRole]=useState('initiator'),[made,setMade]=useState<{code:string;id:string}>(),a=useAction();
  // With an email list, a code is for the list, or for one other person (ADR-037).
  const rules=useResource<EmailRules>(base+'email-rules').data,[one,setOne]=useState(false),[email,setEmail]=useState(''),address=rules?.on&&one?email.trim():null;
  const states:Record<string,string>={Accepted:'Here now',Revoked:'Stopped',Expired:'Too late'};
  const waiting=list.data?.rows.filter(i=>i.status==='Pending')??[],used=list.data?.rows.filter(i=>i.status!=='Pending')??[],turns=<Turns page={index} more={!!list.data?.more} turn={turn} label="More codes"/>;
  return <div className="grid items-start gap-4 lg:grid-cols-2"><Sheet title="Invite somebody" id="invite-person" lead="You get a code. Send it to the person yourself. It works one time, for 24 hours."><form className={'m-0 flex '+(rules?.on?'flex-col items-start gap-4':'flex-wrap items-end gap-3')} onSubmit={e=>{e.preventDefault();void a.act(async()=>{setMade(await api<{code:string;id:string}>(base+'invites',{role,...(address===null?{}:{address})}));turn(0);await list.reload();changed();});}}>
        <label className={field+(rules?.on?' w-full':' min-w-0 flex-[1_1_12rem]')}>The person can<NativeSelect value={role} onChange={e=>{setMade(undefined);setRole(e.target.value);}}>{Object.entries(joins).map(([r,label])=><option key={r} value={r}>{label}</option>)}</NativeSelect></label>
        {rules?.on&&<Fieldset className="m-0 w-full min-w-0 border-0 p-0"><FieldsetLegend className="mb-1 font-semibold">Who can use the code</FieldsetLegend>{([[false,'An address from your list',atList(rules.domains.map(d=>d.domain)).replace(/ and (?=[^ ]*$)/,' or ')],[true,'One other address','For a helper from outside, for example']] as const).map(([value,title,detail])=><label key={title} className="m-0 flex cursor-pointer items-start gap-3 py-2 font-normal">
          <Radio name="who-can-use" color="primary" className="mt-0.5 flex-none" checked={one===value} onChange={()=>{setOne(value);setMade(undefined);}}/><span className="min-w-0 wrap-anywhere"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{detail}</span></span></label>)}</Fieldset>}
        {address!==null&&<label className={field+' w-full'}>Their email<Input required type="email" maxLength={254} autoComplete="off" placeholder="name@other-company.com" value={email} onChange={e=>{setEmail(e.target.value);setMade(undefined);}}/><small>The code works only for this address.</small></label>}
        <Button type="submit" color="primary" disabled={a.busy}>Make a code</Button></form>{a.notice}
      {role==='agent'&&<p className="m-0 text-sm text-muted">Make a new account for the agent first, with its own email. Then use the code there.</p>}
      {made&&<div className="flex flex-wrap items-end gap-3"><label className={field+' min-w-0 flex-[1_1_12rem]'}>The code<Input readOnly value={made.code} onFocus={e=>e.target.select()}/></label><Button variant="outline" onClick={()=>void a.act(async()=>{await navigator.clipboard.writeText(made.code);return 'Copied.';})}>Copy it</Button></div>}</Sheet>
    <Sheet title="Waiting to join" id="waiting-to-join"><Feedback error={list.error}/>{list.data&&!waiting.length&&<p className="m-0 text-muted">Nobody waits now.</p>}
      <Rows>{waiting.map(i=><RowItem key={i.id} title={'Can '+(joins[i.role]??'change settings')} detail={(i.address?'Only '+i.address+'. ':rules?.on?'An address from your list. ':'')+'Until '+when(i.expires_at,true).replace(/^To/,'to')+'. '+i.issuer+' made the code.'}><Button variant="outline" size="sm" disabled={a.busy} aria-label={'Stop the code that '+i.issuer+' made'} onClick={()=>void a.act(async()=>{await api(base+'invites/revoke',{id:i.id});if(made?.id===i.id)setMade(undefined);await list.reload();changed();return 'The code does not work anymore.';})}>Stop it</Button></RowItem>)}</Rows>
      {waiting.length===10&&turns}{(used.length>0||index>0)&&<Fold title="Codes from before"><Rows>{used.map(i=><RowItem key={i.id} title={i.recipient??'Can '+(joins[i.role]??'change settings')} detail={i.issuer+' made the code.'}><Tag tone={i.status==='Accepted'?'primary':'neutral'}>{states[i.status]??i.status}</Tag></RowItem>)}</Rows>{waiting.length<10&&turns}</Fold>}</Sheet></div>;
}

type Missing={allowed:string[]|null;group_name:string|null;voted:string[];run:string;node:string;subject:string|null;definition:string;started_by:string;instructions:string;assignment_revision:number};
// Decisions without a person: their manager left, or the group is empty. An administrator picks who decides.
function Undecided({base}:{base:string}){
  const list=useResource<{members:unknown[];approvals:Missing[]}>(base+'organization/access',15000),studio=useResource<{people:Person[]}>(list.data?.approvals.length?base+'studio':null);
  return <>{list.data?.approvals.map(m=><PickManager key={m.run+m.node+m.assignment_revision} base={base} m={m} people={studio.data?.people??[]} reload={list.reload}/>)}</>;
}
function PickManager({base,m,people,reload}:{base:string;m:Missing;people:Person[];reload:()=>Promise<void>}){
  const [who,setWho]=useState(''),a=useAction(),title=m.subject||m.definition,free=people.filter(p=>p.actor!==m.started_by&&(!m.allowed||m.allowed.includes(p.actor))&&!m.voted.includes(p.actor)&&p.roles.includes('manager'));
  return <Strip icon={TriangleAlert} label={'Nobody can decide '+title} actions={<form className="m-0 flex flex-wrap items-center gap-2" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'organization/route-approval',{run:m.run,node:m.node,manager:who,revision:m.assignment_revision,reason:'An administrator picked who decides.'});await reload();changed();});}}>
      <NativeSelect className="w-auto max-w-full" aria-label={'Who decides '+title} required value={who} onChange={e=>setWho(e.target.value)}><option value="">Who decides?</option>{free.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect><Button type="submit" color="paper" disabled={a.busy||!who}>Save it</Button></form>}>
    <span className="flex items-center gap-4"><Pic text={title}/><span><strong className="block">Nobody can decide “{title}”.</strong>{m.instructions}{m.group_name&&!free.length?' The group “'+m.group_name+'” has no manager who can do it. Add one in “Teams”.':''}</span></span>{a.notice}</Strip>;
}
