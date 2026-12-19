import { Fieldset, FieldsetLegend, Button, Checkbox, Input, NativeSelect, SearchInput } from '@wizeworks/silicaui-react';
import {priorityNames} from '../priority.ts';
import { useEffect,useRef,useState } from 'react';
import { api, Feedback, RequestReference, time, useAction, useResource, type Person } from './common.tsx';

import {SharedLimits} from './workload.tsx';
import {ApprovalGroups,type Group} from './approval-groups.tsx';
type Unit={id:string;name:string};
import {StaffEditor,type Staff} from './staffing.tsx';
type Allocation=Staff&{occupied:number;daily:number;concurrent:number|null;limit_revision:number;team:string;allocation_revision:string};
export type Organization={approvalGroups:Group[];staffing:Allocation[];departments:Unit[]; teams:(Unit & {department:string|null;members:string[]})[]; lines:{actor:string;manager:string}[]};

function AllocationEditor({row,name,base,reload}:{row:Allocation;name:string;base:string;reload:()=>Promise<void>}){
  const [skills,setSkills]=useState(row.skills.join(', '));
  const [plan,setPlan]=useState(row.staffing);
  const tags=[...new Set(skills.split(',').map(v=>v.trim().replace(/\s+/g,' ').toLowerCase()).filter(Boolean))];
  const expires=Object.fromEntries(Object.entries(plan.expires).filter(([s])=>tags.includes(s)));
  const [value,setValue]=useState(row.work_slots?.toString()??'');
  const a=useAction();
  return <form className="triage-controls" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    try{await api(base+'organization/capacity',{team:row.team,actor:row.actor,skills:tags,staffing:{...plan,expires},slots:value===''?null:Number(value),revision:row.allocation_revision});}
    finally{await reload();}
  });}}><label>{name}<Input type="number" min={0} max={1000} value={value} aria-label={'Concurrent tasks for '+name}
    placeholder="Unset" onChange={e=>setValue(e.target.value)}/></label>
    <label>Team skills<Input aria-label={'Team skills for '+name} value={skills} maxLength={800} placeholder="Networking, hardware" onChange={e=>setSkills(e.target.value)}/></label>
    <StaffEditor name={name} row={row} skills={tags} plan={plan} change={setPlan}/>
    <Button type="submit" variant="outline" aria-label={'Save capacity for '+name} disabled={a.busy||JSON.stringify(plan)===JSON.stringify(row.staffing)&&value===(row.work_slots?.toString()??'')&&skills===row.skills.join(', ')}>Save capacity</Button>{a.notice}</form>;
}

export function OrganizationSettings({base,people}:{base:string;people:Person[]}) {
  const {data,error,reload}=useResource<Organization>(base+'organization');
  const action=useAction();
  const [name,setName]=useState(''),[kind,setKind]=useState('team'),[department,setDepartment]=useState('');
  const [teamId,setTeam]=useState(''),[employee,setEmployee]=useState(''),[manager,setManager]=useState('');
  const [pendingMember,setPendingMember]=useState<{team:string;actor:string;enabled:boolean}>();
  const team=data?.teams.find(t=>t.id===teamId);
  const personOptions=(persons:Person[])=>persons.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>);
  async function update(route:string,body:unknown){await api(base+'organization/'+route,body);await reload();}
  return <section className="data-panel"><h2>Organization</h2><Feedback error={error}/>
    <form onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      const unit=await api<Unit>(base+'organization/'+kind,{name,department:kind==='team' && department?department:null});
      setName('');if(kind==='team') setTeam(unit.id);else setDepartment(unit.id);await reload();return 'Created.';
    });}}><h3>Departments and teams</h3><div className="triage-controls">
      <label>Create<NativeSelect aria-label="Create" value={kind} onChange={e=>setKind(e.target.value)}><option value="team">Team</option><option value="department">Department</option></NativeSelect></label>
      <label>Name<Input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
      {kind==='team' && <label>Department<NativeSelect aria-label="Department" value={department} onChange={e=>setDepartment(e.target.value)}><option value="">No department</option>{data?.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</NativeSelect></label>}
      <Button type="submit" disabled={action.busy || !name.trim()}>Create {kind}</Button></div></form>
    <h3>Team members</h3><label>Team<NativeSelect aria-label="Team" value={teamId} onChange={e=>setTeam(e.target.value)}><option value="">Choose a team</option>{data?.teams.map(t=><option key={t.id} value={t.id}>{t.name}{t.department?' · '+data.departments.find(d=>d.id===t.department)?.name:''}</option>)}</NativeSelect></label>
    {team && <Fieldset><FieldsetLegend>Members of {team.name}</FieldsetLegend>{people.map(p=><label key={p.actor}><Checkbox color="primary" disabled={action.busy} checked={pendingMember?.team===team.id && pendingMember.actor===p.actor?pendingMember.enabled:team.members.includes(p.actor)} onChange={e=>{
      const enabled=e.target.checked;void action.act(async()=>{
        setPendingMember({team:team.id,actor:p.actor,enabled});
        try {await update('member',{team:team.id,actor:p.actor,enabled});return 'Membership updated.';}
        finally {setPendingMember(undefined);}
      });
    }}/>{p.name}</label>)}</Fieldset>}
    {team && <section><h3>Provider capacity</h3><p>Enter the number of tasks each provider can handle concurrently for {team.name}. Enter up to 16 comma-separated skills per team. Save capacity to update slots, skills, shifts and credential dates. Shift changes affect new assignments.</p>
      {data?.staffing.filter(s=>s.team===team.id).map(s=><AllocationEditor key={s.actor+s.allocation_revision} row={s} base={base} reload={reload} name={people.find(p=>p.actor===s.actor)?.name??s.actor}/>)}
      {!data?.staffing.some(s=>s.team===team.id)&&<p>Add a provider to configure capacity.</p>}</section>}
    {data&&<SharedLimits base={base} people={people} data={data} reload={reload}/>}
    {data&&<ApprovalGroups base={base} people={people} groups={data.approvalGroups} reload={reload}/>}
    <h3>Reporting lines</h3><div className="triage-controls">
      <label>Employee<NativeSelect aria-label="Employee" value={employee} onChange={e=>{setEmployee(e.target.value);setManager(data?.lines.find(l=>l.actor===e.target.value)?.manager??'');}}><option value="">Choose a person</option>{personOptions(people)}</NativeSelect></label>
      <label>Reporting manager<NativeSelect aria-label="Reporting manager" disabled={!employee} value={manager} onChange={e=>setManager(e.target.value)}><option value="">No manager</option>{personOptions(people.filter(p=>p.actor!==employee && p.roles.includes('manager')))}</NativeSelect></label>
      <Button disabled={!employee || action.busy} onClick={()=>void action.act(async()=>{await update('manager',{actor:employee,manager:manager||null});return 'Reporting line saved.';})}>Save reporting line</Button></div>
    {action.notice}</section>;
}

type TeamTask={room:number|null;run:string;node:string;assignment_revision:number;priority:number;team:string;definition:string;due_at:string|null};
export function TeamQueue({base,target,showAll,refresh,setClaiming,queueRevision}:{queueRevision:number;setClaiming:(busy:boolean)=>void;base:string;target?:string;showAll:()=>void;refresh:(run:string)=>Promise<void>}) {
  const [term,setTerm]=useState(''),[urgent,setUrgent]=useState(false),[index,setIndex]=useState(0);
  const params=new URLSearchParams({target:target??'',page:String(index),term,urgent:String(urgent)});
  const {data,error,reload}=useResource<{rows:TeamTask[];page:number;matched:number;total:number}>(base+'team-page?'+params,true);
  const action=useAction();
  const lastRevision=useRef(queueRevision);
  useEffect(()=>{
    if(lastRevision.current!==queueRevision){lastRevision.current=queueRevision;void reload();}
  },[queueRevision,reload]);
  const heading=useRef<HTMLHeadingElement>(null),focused=useRef(false);
  useEffect(()=>{if(target!==undefined&&data&&!focused.current){heading.current?.focus();focused.current=true;}},[data,target]);
  return <section className="data-panel" aria-label="Team queue"><h2 id="team-queue" ref={heading} tabIndex={-1}>Team queue</h2><Feedback error={error}/>
    {target?<Button variant="link" onClick={showAll}>Show all team tasks</Button>:<div className="triage-controls">
      <label>Search team queue<SearchInput maxLength={256} value={term} placeholder="Team, service or reference" onValueChange={value=>{setTerm(value);setIndex(0);}}/></label>
      <label>Team task priority<NativeSelect value={urgent?'urgent':'all'} onChange={e=>{setUrgent(e.target.value==='urgent');setIndex(0);}}>
        <option value="all">All priorities</option><option value="urgent">High or urgent</option>
      </NativeSelect></label>
      {(term||urgent)&&<Button variant="link" onClick={()=>{setIndex(0);setUrgent(false);setTerm('');}}>Clear team filters</Button>}
    </div>}
    {data&&data.matched===0&&<p>{target?'The linked task is no longer in your unclaimed queue.':data.total?'No team tasks match these filters.':'No unclaimed tasks in your teams.'}</p>}
    {data&&data.matched>0&&!target&&<small role="status">{data.matched} of {data.total} unclaimed tasks</small>}
    {data?.rows[0]?.room===0&&<p role="status">Your shared team limit is reached. Complete or release work to claim another task.</p>}
    {data?.rows.map(t=><div key={t.run} className="row team-task"><div><strong>{t.definition}</strong><p>{t.team} · {priorityNames[t.priority]} priority</p><RequestReference run={t.run}/>
      {t.due_at&&<small>Due {time(t.due_at)}</small>}</div>
      <Button disabled={action.busy||t.room===0} onClick={()=>void action.act(async()=>{
        // Do not allow a message or completion on the previous selection while switching tickets.
        setClaiming(true);
        try{
          await api(base+'team-queue/claim',{run:t.run,node:t.node,revision:t.assignment_revision});
          await refresh(t.run);
          await reload();
        }finally{setClaiming(false);}
      })}>Claim task</Button></div>)}
    {data&&data.matched>10&&<nav className="buttons" aria-label="Team queue pages">
      <Button variant="outline" disabled={data.page===0} onClick={()=>{setIndex(data.page-1);heading.current?.focus();}}>Previous</Button>
      <span>{data.page*10+1}–{data.page*10+data.rows.length} of {data.matched}</span>
      <Button variant="outline" disabled={(data.page+1)*10>=data.matched} onClick={()=>{setIndex(data.page+1);heading.current?.focus();}}>Next</Button>
    </nav>}
    {action.notice}</section>;
}
