import {Button,Checkbox,DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {Ellipsis,TriangleAlert} from 'lucide-react';
import {Fragment,useState} from 'react';
import type {AccessPage,AccessRow} from '../admin-page.ts';
import {AgentConnections} from './agent-connections.tsx';
import {api,Feedback,pageFrom,useAction,useResource,type Person} from './common.tsx';
import type {Go} from './frame.tsx';
import {Filter,ListTitle,TableBox} from './table.tsx';
import {changed} from './give.tsx';
import {BackLink,Face,field,firstName,Pic,sinceDay,Strip,Tag} from './parts.tsx';

const jobs=[['initiator','Requester'],['provider','Support staff'],['manager','Manager']] as const;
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
  const [term,write]=useState(start),[index,turn]=useState(0),[only,narrow]=useState(''),page=useResource<AccessPage>(base+'access-page?'+new URLSearchParams({term:term.trim(),page:String(index),role:only}),false,base),data=page.data,at=pageFrom(data?.page,index,page.updating);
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
  return <div className="flex flex-col gap-4"><BackLink onClick={()=>go({role:'designer',view:'Administration'})}>Settings</BackLink><ListTitle title="Roles and access" count={data?.total} note="Tick a box to give a role. One person can have all of them."><Button color="primary" onClick={()=>go({role:'designer',view:'People'})}>Open People</Button></ListTitle>
    <Feedback error={page.error}/>{a.notice}<Undecided base={base}/>
    <TableBox label="People with access" find="Search people" term={term} search={v=>{write(v);turn(0);pick();}} filtered={!!only} clear={()=>{write('');narrow('');turn(0);pick();}} page={at} size={data?.size??25} matched={data?.matched} turn={n=>{turn(n);pick();}} loading={page.updating}
      filters={<Filter name="Role" value={only} change={v=>{narrow(v);turn(0);pick();}} options={[...jobs,['designer','Administrator'],['agent','AI agent'],['removed','Access removed']]}/>} empty={<p className="m-0 text-muted">Nobody has access yet.</p>}
      head={<><th scope="col">Name</th>{jobs.map(([,label])=><th key={label} scope="col">{label}</th>)}<th scope="col">Administrator</th><th scope="col">Last here</th><th scope="col"><span className="sr-only">Actions</span></th></>}>
      {data?.rows.map(row=>{const open=edit?.row.actor===row.actor?edit:undefined,roles=open?.roles??row.roles,fixed=row.protected||row.suspended||a.busy;return <Fragment key={row.actor}><tr>
          <th scope="row"><span className="flex items-center gap-3.5 font-normal"><Face name={row.name}/><span className="min-w-0"><span className="block font-semibold">{row.name}{row.me&&', you'}</span><span className="block text-sm text-muted">{row.suspended?'No access now':row.teams.join(', ')||(row.roles.includes('provider')?'No team':'')}</span></span></span></th>
          {row.roles.includes('agent')?<td colSpan={4} data-label="What it can do"><Tag>Agent</Tag></td>:<>{jobs.map(([role,label])=><td key={role} data-label={label}><Checkbox color="primary" aria-label={row.name+', '+label.toLowerCase()} checked={roles.includes(role)} disabled={fixed} onChange={e=>tick(row,role,e.target.checked)}/></td>)}
          <td data-label="Administrator"><Checkbox color="primary" aria-label={row.name+', administrator'} checked={row.roles.includes('designer')} disabled readOnly/></td></>}
          <td data-label="Last here" className={row.roles.includes('agent')?'text-left!':undefined}>{row.last?sinceDay(row.last).replace(/^t/,'T').replace(/^y/,'Y'):'Not yet'}</td>
          <td><DropdownMenu><DropdownMenuTrigger><Button variant="ghost" size="sm" className="btn-square" aria-label={'More about '+row.name}><Ellipsis size={18}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={()=>go({role:'designer',view:'People',query:row.actor})}>Open the page of {firstName(row.name)}</DropdownMenuItem>
            {!row.protected&&<DropdownMenuItem onClick={()=>pick({row,roles:null})}>{row.suspended?'Give the access back':'Take all access away'}</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu></td></tr>
        {open&&<tr><td colSpan={7}><form className="m-0 flex flex-wrap items-end gap-3 rounded-2xl bg-note p-4 text-left" onSubmit={e=>{e.preventDefault();save();}}><label className={field+' min-w-0 flex-[1_1_18rem]'}>{question(open)}<Input required autoFocus maxLength={500} placeholder="Why?" aria-label={question(open)+' Why?'} value={why} onChange={e=>setWhy(e.target.value)}/><small>{result(open)} Other people can read the reason in the audit log.</small></label>
          <div className="flex gap-2 sm:mb-7"><Button type="submit" color={open.roles||row.suspended?'primary':'error'} disabled={a.busy||!why.trim()||open.roles?.length===0}>{open.roles||row.suspended?'Save it':'Take it away'}</Button><Button variant="ghost" onClick={()=>pick()}>Cancel</Button></div></form></td></tr>}</Fragment>;})}</TableBox>
      <p className="m-0 text-sm text-muted">Nobody can change the boxes of an administrator here. This protects you from a mistake.</p>
    <Agents base={base}/></div>;
}

function Agents({base}:{base:string}){
  const studio=useResource<{people:Person[]}>(base+'studio',60000),agents=studio.data?.people.filter(p=>p.roles.includes('agent'))??[];
  return agents.length?<AgentConnections base={base} names={actor=>agents.find(p=>p.actor===actor)?.name??'An agent'}/>:null;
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
