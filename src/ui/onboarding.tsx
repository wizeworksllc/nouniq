import { Button, Collapse, CollapseContent, CollapseTitle, Input, NativeSelect } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {onboardingTeams} from '../onboarding.ts';
import {api,Feedback,useAction,useResource,type Person} from './common.tsx';
import type {Organization} from './organization.tsx';

export function Onboarding({base,people,reload}:{base:string;people:Person[];reload:()=>Promise<void>}){
  const [name,setName]=useState('Employee onboarding'),[owners,setOwners]=useState(['','','']),[manager,setManager]=useState('reporting');
  const [key,setKey]=useState(()=>crypto.randomUUID());
  const groups=useResource<Organization>(base+'organization'),action=useAction();
  return <Collapse><CollapseTitle>Set up employee onboarding</CollapseTitle><CollapseContent>
    <p>Publish one requester service and three related workflows. Department work starts together. Manager readiness review begins after all three finish.</p>
    <form className="intake-form" onChange={()=>setKey(crypto.randomUUID())} onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      await api(base+'workflows/onboarding',{key,name,owners,manager});await reload();return 'Published '+name+' and its three related workflows.';
    });}}>
    <label>Onboarding service name<Input required maxLength={70} value={name} onChange={e=>setName(e.target.value)}/></label>
    {onboardingTeams.map((team,i)=><label key={team}>{team} owner<NativeSelect aria-label={team+' owner'} required value={owners[i]} onChange={e=>setOwners(owners.map((owner,n)=>n===i?e.target.value:owner))}>
      <option value="">Choose a team or provider</option>{groups.data?.teams.map(g=><option key={g.id} value={'team/'+g.id}>{g.name} (team)</option>)}
      {people.filter(p=>p.roles.includes('provider')).map(p=><option key={p.actor} value={'provider/'+p.actor}>{p.name}</option>)}</NativeSelect></label>)}
    <label>Readiness approver<NativeSelect aria-label="Readiness approver" value={manager} onChange={e=>setManager(e.target.value)}>
      <option value="reporting">Requester's reporting manager</option>{people.filter(p=>p.roles.includes('manager')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label>
    <Feedback error={groups.error}/><Button type="submit" disabled={action.busy||!name.trim()||owners.some(o=>!o)}>Publish onboarding workflows</Button>{action.notice}</form>
  </CollapseContent></Collapse>;
}
