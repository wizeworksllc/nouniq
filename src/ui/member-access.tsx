import { Fieldset, FieldsetLegend, Button, Checkbox, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {api,Feedback,useResource,useAction,roleNames,type Person,type Role} from './common.tsx';

type Member={roles:Role[];actor:string;name:string;suspended:boolean;revision:number};
type MissingApproval={allowed:string[]|null;group_name:string|null;voted:string[];run:string;node:string;subject:string|null;definition:string;started_by:string;instructions:string;assignment_revision:number};

function MemberRoles({base,member,refresh}:{base:string;member:Member;refresh:()=>Promise<void>}){
  const [roles,setRoles]=useState(member.roles),[reason,setReason]=useState(''),a=useAction();
  const dirty=roles.length!==member.roles.length||roles.some(role=>!member.roles.includes(role));
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'organization/roles',{actor:member.actor,revision:member.revision,current:member.roles,desired:roles,reason});await refresh();
  });}}><Fieldset><FieldsetLegend>Roles for {member.name}</FieldsetLegend>{(['initiator','provider','manager'] as const).map(role=>
    <label key={role}><Checkbox color="primary" checked={roles.includes(role)} onChange={e=>setRoles(e.target.checked?[...roles,role]:roles.filter(r=>r!==role))}/>{roleNames[role]}</label>)}</Fieldset>
    {dirty&&<><p>Removing a fulfillment or approval role returns that member’s open assignments for routing.</p>
      <label>Reason for role changes<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <Button type="submit" disabled={a.busy||!roles.length||!reason.trim()}>Save workspace roles</Button></>}{a.notice}</form>;
}

function RouteApproval({base,item,people,refresh}:{base:string;item:MissingApproval;people:Person[];refresh:()=>Promise<void>}){
  const a=useAction(),[manager,setManager]=useState(''),[reason,setReason]=useState('');
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'organization/route-approval',{run:item.run,node:item.node,manager,revision:item.assignment_revision,reason});await refresh();
  });}}><h4>{item.subject||item.definition}</h4><p>{item.instructions}</p>
    {item.group_name&&<p>Approval group / {item.group_name}. Add an eligible manager under Organization if needed.</p>}
    <label>Approval owner<NativeSelect aria-label="Approval owner" required value={manager} onChange={e=>setManager(e.target.value)}>
    <option value="">Choose a manager</option>{people.filter(p=>p.actor!==item.started_by&&(!item.allowed||item.allowed.includes(p.actor))&&!item.voted.includes(p.actor)&&p.roles.includes('manager')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label>
    <label>Routing reason<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <Button type="submit" disabled={a.busy||!manager||!reason.trim()}>Route approval</Button>{a.notice}</form>;
}

export function MemberAccess({base,people,reload,initialMember,directory}:{directory:(manage:(id:string)=>void,members:Member[])=>ReactNode;initialMember:string;base:string;people:Person[];reload:()=>Promise<void>}){
  const list=useResource<{members:Member[];approvals:MissingApproval[]}>(base+'organization/access',true);
  const [actor,setActor]=useState(initialMember),[reason,setReason]=useState(''),a=useAction();
  const section=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(initialMember)section.current?.focus();},[initialMember]);
  function manage(id:string){
    if(id!==actor){setActor(id);setReason('');}
    section.current?.focus();
  }
  const member=list.data?.members.find(m=>m.actor===actor);
  async function refresh(){await list.reload();await reload();}
  return <>{directory(manage,list.data?.members??[])}<section className="data-panel"><h2 tabIndex={-1} ref={section}>Workspace access</h2>{actor&&list.data&&!member&&<p role="status">This member is unavailable.</p>}<Feedback error={list.error}/>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();if(!member)return;void a.act(async()=>{
      await api(base+'organization/access',{actor,revision:member.revision,suspended:!member.suspended,reason});
      await refresh();setReason('');setActor('');return member.suspended?'Workspace access restored.':'Workspace access suspended.';
    });}}>
      <label>Workspace member<NativeSelect aria-label="Workspace member" value={actor} onChange={e=>{setActor(e.target.value);setReason('');}}>
        <option value="">Choose a member</option>{list.data?.members.map(m=><option key={m.actor} value={m.actor}>{m.name}{m.suspended?' · Suspended':''}</option>)}</NativeSelect></label>
      {member && <><p>{member.suspended?'Restoring access reinstates the previous workspace roles. Reconfigure teams and reporting lines in Organization.':'Suspension immediately revokes workspace roles, removes team membership and reporting lines, and returns open assignments for routing. Request history is retained.'}</p>
        <label>Reason for access change<Textarea required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        <Button type="submit" variant="outline" disabled={a.busy||!reason.trim()}>{member.suspended?'Restore workspace access':'Suspend workspace access'}</Button></>}
    </form>{a.notice}{member&&!member.suspended&&<MemberRoles key={member.actor+member.revision+JSON.stringify(member.roles)} base={base} member={member} refresh={refresh}/>}
    {!!list.data?.approvals.length && <section aria-label="Unassigned approvals"><h3>Unassigned approvals</h3>
      {list.data.approvals.map(r=><RouteApproval key={r.run+r.node+r.assignment_revision} base={base} item={r} people={people} refresh={refresh}/>)}</section>}
  </section></>;
}
