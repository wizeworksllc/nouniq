import {Button,Checkbox,Fieldset,FieldsetLegend,Input,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {Plus,Users} from 'lucide-react';
import {useState} from 'react';
import {ApprovalGroups,type Group} from './approval-groups.tsx';
import {api,Feedback,useAction,useResource,type Person} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {Face,field,listOf,RowItem,Rows,Shape,Sheet,Tag,tick} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {row as line,SettingPage,wide} from './setting-page.tsx';
import {StaffEditor,type Staff} from './staffing.tsx';
import {SharedLimits} from './workload.tsx';

type Unit={id:string;name:string};
type Allocation=Staff&{occupied:number;daily:number;concurrent:number|null;limit_revision:number;team:string;allocation_revision:string};
export type Organization={approvalGroups:Group[];staffing:Allocation[];departments:Unit[];teams:(Unit&{department:string|null;members:string[]})[];lines:{actor:string;manager:string}[]};

export function Teams({base,people,go}:{base:string;people:Person[];go:Go}){
  const {data,error,reload}=useResource<Organization>(base+'organization'),[open,setOpen]=useState(''),[adding,setAdding]=useState(false),name=(id:string)=>people.find(p=>p.actor===id)?.name??'somebody who left';
  const fresh=async()=>{await reload();changed();};
  return <SettingPage go={go} title="Teams" lead="A job goes to a team. One person of the team takes it." actions={!adding&&<Button color="primary" onClick={()=>setAdding(true)}><Plus size={18}/>Make a team</Button>}><Feedback error={error}/>
    {data&&<>{(adding||!data.teams.length)&&<NewTeam base={base} data={data} close={()=>setAdding(false)} done={async id=>{await fresh();setAdding(false);if(id)setOpen(id);}}/>}
      {data.teams.length>0&&<Sheet label="Teams"><Rows>{data.teams.map(t=>{const staff=data.staffing.filter(s=>s.team===t.id),unset=staff.filter(s=>s.work_slots===null).length,department=data.departments.find(d=>d.id===t.department)?.name;
        return <RowItem key={t.id} shape={<Shape noun="person"><Users/></Shape>} title={t.name} detail={[department,t.members.length?listOf(t.members.map(name)):'Nobody is in it yet'].filter(Boolean).join('. ')} open={()=>setOpen(open===t.id?'':t.id)} label={'Change the team '+t.name} below={open===t.id&&<Team base={base} team={t} staff={staff} people={people} reload={fresh}/>}>
          {!staff.length?<Tag tone="warning">Nobody can do the work</Tag>:unset>0&&<Tag>{unset===staff.length?'No limits yet':unset+' without a limit'}</Tag>}</RowItem>;})}</Rows></Sheet>}
      <SharedLimits base={base} people={people} data={data} reload={fresh}/><ApprovalGroups base={base} people={people} groups={data.approvalGroups} reload={fresh}/><Lines base={base} people={people} lines={data.lines} reload={fresh}/></>}</SettingPage>;
}
function NewTeam({base,data,close,done}:{base:string;data:Organization;close:()=>void;done:(team?:string)=>Promise<void>}){
  const [kind,setKind]=useState('team'),[name,setName]=useState(''),[department,setDepartment]=useState(''),a=useAction();
  return <Sheet label="Make a team"><form className={'m-0 '+line} onSubmit={e=>{e.preventDefault();void a.act(async()=>{const unit=await api<Unit>(base+'organization/'+kind,{name:name.trim(),department:kind==='team'&&department?department:null});setName('');await done(kind==='team'?unit.id:undefined);});}}>
    <label className={field}>Make<NativeSelect value={kind} onChange={e=>setKind(e.target.value)}><option value="team">a team</option><option value="department">a department (a group of teams)</option></NativeSelect></label><label className={field+wide}>Name<Input autoFocus required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    {kind==='team'&&data.departments.length>0&&<label className={field}>Department<NativeSelect value={department} onChange={e=>setDepartment(e.target.value)}><option value="">None</option>{data.departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</NativeSelect></label>}
    <Button type="submit" color="primary" disabled={a.busy||!name.trim()}>Make it</Button>{data.teams.length>0&&<Button variant="ghost" onClick={close}>Cancel</Button>}</form>{a.notice}</Sheet>;
}
function Team({base,team,staff,people,reload}:{base:string;team:Organization['teams'][number];staff:Allocation[];people:Person[];reload:()=>Promise<void>}){
  const [term,setTerm]=useState(''),[moving,setMoving]=useState<{actor:string;on:boolean}>(),a=useAction(),able=people.filter(p=>p.roles.includes('provider')||team.members.includes(p.actor)),shown=able.filter(p=>p.name.toLowerCase().includes(term.trim().toLowerCase()));
  const member=(actor:string,enabled:boolean)=>void a.act(async()=>{setMoving({actor,on:enabled});try{await api(base+'organization/member',{team:team.id,actor,enabled});await reload();}finally{setMoving(undefined);}});
  return <div className="flex flex-col gap-5 rounded-2xl bg-shell p-4"><Fieldset className="m-0 flex flex-col gap-2.5"><FieldsetLegend>Who is in it</FieldsetLegend>{able.length>12&&<SearchInput aria-label={'Find a person for '+team.name} placeholder="Find a person" value={term} onValueChange={setTerm}/>}
      <div className="grid max-h-80 gap-2.5 overflow-y-auto p-1 sm:grid-cols-2">{shown.map(p=><label key={p.actor} className={tick}><Checkbox color="primary" disabled={a.busy} checked={moving?.actor===p.actor?moving.on:team.members.includes(p.actor)} onChange={e=>member(p.actor,e.target.checked)}/><span>{p.name}{!p.roles.includes('provider')&&<span className="block text-sm text-muted">Cannot do the work</span>}</span></label>)}</div></Fieldset>{able.length<people.length&&<p className="m-0 text-sm text-muted">You see the people who can do the work. Let more people do it in “Roles and access”.</p>}{a.notice}
    {staff.length>0&&<div className="flex flex-col gap-3"><p className="m-0 font-semibold">How much each person can have</p>{staff.map(s=><Capacity key={s.actor+s.allocation_revision} r={s} base={base} reload={reload} name={people.find(p=>p.actor===s.actor)?.name??'Somebody'}/>)}</div>}</div>;
}
function Capacity({r,name,base,reload}:{r:Allocation;name:string;base:string;reload:()=>Promise<void>}){
  const [skills,setSkills]=useState(r.skills.join(', ')),[plan,setPlan]=useState(r.staffing),[slots,setSlots]=useState(r.work_slots?.toString()??''),a=useAction();
  const tags=[...new Set(skills.split(',').map(v=>v.trim().replace(/\s+/g,' ').toLowerCase()).filter(Boolean))],expires=Object.fromEntries(Object.entries(plan.expires).filter(([s])=>tags.includes(s))),old=r.skills.filter(s=>Object.hasOwn(r.staffing.expires,s)&&r.staffing.expires[s]<r.today);
  const same=JSON.stringify(plan)===JSON.stringify(r.staffing)&&slots===(r.work_slots?.toString()??'')&&skills===r.skills.join(', ');
  return <form className="m-0 flex flex-col gap-3 rounded-2xl border border-base-300 p-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{try{await api(base+'organization/capacity',{team:r.team,actor:r.actor,skills:tags,staffing:{...plan,expires},slots:slots===''?null:Number(slots),revision:r.allocation_revision});}finally{await reload();}});}}>
    <div className="flex flex-wrap items-center gap-3"><Face name={name} size="sm"/><span className="min-w-0 flex-1 font-semibold">{name}</span><Tag tone={r.on_shift?'primary':'neutral'}>{r.on_shift?'Works now':'Does not work now'}</Tag>{old.length>0&&<Tag tone="error">{listOf(old)}: too old</Tag>}</div>
    <div className={line}><label className={field}>Jobs at the same time<Input type="number" min={0} max={1000} placeholder="Not set" aria-label={'Jobs at the same time for '+name} value={slots} onChange={e=>setSlots(e.target.value)}/></label><label className={field+wide}>Skills<Input maxLength={800} placeholder="network, laptops" aria-label={'Skills of '+name} value={skills} onChange={e=>setSkills(e.target.value)}/></label></div>
    <Fold title="Hours, days off and dates"><StaffEditor name={name} row={r} skills={tags} plan={plan} change={setPlan}/></Fold>{!same&&<Button type="submit" color="primary" className="self-start" aria-label={'Save the limits of '+name} disabled={a.busy}>Save it</Button>}{a.notice}</form>;
}
// The manager in this list decides when a step says "the manager of the person who asks".
function Lines({base,people,lines,reload}:{base:string;people:Person[];lines:Organization['lines'];reload:()=>Promise<void>}){
  const [term,setTerm]=useState(''),[all,setAll]=useState(false),a=useAction(),managers=people.filter(p=>p.roles.includes('manager')),found=people.filter(p=>p.name.toLowerCase().includes(term.trim().toLowerCase())),none=people.filter(p=>!lines.some(l=>l.actor===p.actor)).length;
  return <Sheet title="Who is whose manager" id="reporting" lead={'This manager says yes or no when a step needs “their manager”. An agent gets no work without one.'+(none?' '+none+(none===1?' person has':' people have')+' no manager here.':'')}>{people.length>8&&<SearchInput className="w-full sm:w-72" aria-label="Find a person" placeholder="Find a person" value={term} onValueChange={setTerm}/>}<Rows>{(all||term?found:found.slice(0,8)).map(p=><RowItem key={p.actor} shape={<Face name={p.name} size="sm"/>} title={p.name} wide>
      <NativeSelect className="w-full md:w-60" aria-label={'Manager of '+p.name} disabled={a.busy} value={lines.find(l=>l.actor===p.actor)?.manager??''} onChange={e=>{const manager=e.target.value||null;void a.act(async()=>{await api(base+'organization/manager',{actor:p.actor,manager});await reload();return 'Saved.';});}}><option value="">No manager</option>{managers.filter(m=>m.actor!==p.actor).map(m=><option key={m.actor} value={m.actor}>{m.name}</option>)}</NativeSelect></RowItem>)}</Rows>
    {!all&&!term&&found.length>8&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>setAll(true)}>Show {found.length-8} more</Button>}{a.notice}</Sheet>;
}
