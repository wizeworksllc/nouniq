import { Button, Input, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import { useState } from 'react';
import { api, Feedback, useAction, useResource, type Run } from './common.tsx';

export function Reassign({ base, run, reload }: { base: string; run: Run; reload: () => Promise<void> }) {
  const [mode,setMode]=useState<'person'|'team'|null>(null);
  const props={base,run,reload,close:()=>setMode(null)};
  if(mode==='person')return <AssignmentForm {...props}/>;
  if(mode==='team')return <TeamForm {...props}/>;
  return <div className="buttons">
    <Button color="primary" variant="outline" onClick={()=>setMode('person')}>{run.assignee_id==='unrouted'?'Assign provider':'Reassign task'}</Button>
    {run.triage&&<Button color="primary" variant="outline" onClick={()=>setMode('team')}>{run.team?'Change team':'Assign to team'}</Button>}
  </div>;
}

function TeamForm({base,run,reload,close}:{base:string;run:Run;reload:()=>Promise<void>;close:()=>void}){
  const {data,error}=useResource<{id:string;name:string;providers:number;unclaimed:number}[]>(base+'team-capacity');
  const [team,setTeam]=useState(''),[reason,setReason]=useState(''),[id]=useState(()=>crypto.randomUUID());
  const eligible=data?.filter(t=>t.providers>0&&t.id!==run.team);
  const action=useAction();
  return <form onSubmit={e=>{e.preventDefault();void action.act(async()=>{
    await api(base+'route-team',{run:run.run,node:run.node,revision:run.assignment_revision,team,reason,id});
    await reload();
    close();
  });}}>
    <Feedback error={error}/>
    <p>{run.unassigned?'':'This releases the current provider. '}A provider in the new team must claim the task to see request details and handoff notes.</p>
    <label>Receiving team<NativeSelect required value={team} onChange={e=>setTeam(e.target.value)}>
      <option value="">Choose a team</option>
      {eligible?.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
    </NativeSelect></label>
    {eligible?.length===0&&<p>Ask an administrator to add a provider to another team in People.</p>}
    {eligible?.filter(t=>t.id===team).map(t=><small key={t.id}>{t.name} · {t.providers} {t.providers===1?'provider':'providers'} · {t.unclaimed} unclaimed</small>)}
    <label>Handoff instructions<Textarea rows={3} required maxLength={256} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <div className="buttons">
      <Button type="submit" color="primary" disabled={action.busy||!team||!reason.trim()}>Send to team queue</Button>
      <Button variant="outline" color="primary" disabled={action.busy} onClick={close}>Cancel</Button>
    </div>{action.notice}
  </form>;
}

function AssignmentForm({ base,run,reload,close }: { base:string; run:Run; reload:()=>Promise<void>; close:()=>void }) {
  const { data,error } = useResource<{actor:string;name:string;skills?:string[]}[]>(base + 'providers'+(run.team?'?team='+encodeURIComponent(run.team):''));
  const [provider,setProvider] = useState(''), [reason,setReason] = useState('');
  const action = useAction();
  const eligible = data?.filter(p => p.actor !== run.assignee_id&&(!run.required_skills?.length||run.required_skills.every(skill=>p.skills?.includes(skill))));
  return <form onSubmit={e => { e.preventDefault(); void action.act(async () => {
    await api(base+'reassign',{ run:run.run,node:run.node,revision:run.assignment_revision,provider,reason });
    await reload();
    close();
  }); }}>
    <Feedback error={error}/>
    {!!run.required_skills?.length&&<p>Required skills / {run.required_skills.join(', ')}</p>}
    <label>New provider<NativeSelect required value={provider} onChange={e=>setProvider(e.target.value)}>
      <option value="">Choose a provider</option>{eligible?.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}
    </NativeSelect></label>
    {eligible?.length === 0 && <p>{run.team?'Choose a different shift or add an on-shift team member with the required credentials.':'Invite another provider to this workspace to reassign the task.'}</p>}
    <label>{run.assignee_id==='unrouted'?'Assignment instructions':'Reason for reassignment'}<Input required maxLength={256} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <div className="buttons"><Button color="primary" type="submit" disabled={!provider || !reason.trim() || action.busy}>{run.assignee_id==='unrouted'?'Assign task':'Confirm reassignment'}</Button>
      <Button color="primary" variant="outline" disabled={action.busy} onClick={close}>Cancel</Button></div>{action.notice}
  </form>;
}
