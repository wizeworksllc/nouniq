import {Button,Checkbox,Collapse,CollapseTitle,CollapseContent,Fieldset,FieldsetLegend,Input,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {ApprovalGroup} from '../approval-groups.ts';
import {api,useAction,type Person} from './common.tsx';

export type Group=ApprovalGroup&{pending:number;workflows:{definition:string;required:number}[]};
type Props={groups:Group[];people:Person[];base:string;reload:()=>Promise<void>};
export function ApprovalGroups({groups,people,base,reload}:Props){
  const [id,select]=useState('');
  const group=groups.find(g=>g.id===id);
  const action=useAction();
  return <Collapse><CollapseTitle>Approval groups</CollapseTitle><CollapseContent>
    <p>Only selected managers can vote, receive delegated decisions or provide coverage for this group. A requester cannot approve their own work.</p>
    <label>Approval group<NativeSelect aria-label="Approval group" value={id} disabled={action.busy} onChange={e=>select(e.target.value)}>
      <option value="">New approval group</option>
      {groups.map(g=><option key={g.id} value={g.id}>{g.name} ({g.members.length}){g.retired?' / Retired':''}</option>)}
    </NativeSelect></label>
    <Editor key={(group?.id??'new')+'/'+group?.revision} group={group} people={people.filter(p=>p.roles.includes('manager'))}
      busy={action.busy} save={input=>void action.act(async()=>{
        const result=await api<{id:string;rerouted:number}>(base+'organization/approval-group',input);
        await reload();select(result.id);
        return 'Approval group saved.'+(result.rerouted?' Decisions routed again / '+result.rerouted:'');
      })}/>
    {action.notice}
    {action.error&&<Button variant="outline" onClick={()=>void reload()}>Reload groups</Button>}
  </CollapseContent></Collapse>;
}

function Editor({group,people,busy,save}:{group?:Group;people:Person[];busy:boolean;save:(input:ApprovalGroup)=>void}){
  const [id]=useState(()=>group?.id??crypto.randomUUID()),[name,rename]=useState(group?.name??'');
  const [members,set]=useState(group?.members??[]),[term,search]=useState('');
  const shown=people.filter(p=>p.name.toLowerCase().includes(term.trim().toLowerCase()));
  const [retired,retire]=useState(group?.retired??false);
  const changed=!group||retired!==group.retired||group.name!==name.trim()||members.length!==group.members.length||members.some(m=>!group.members.includes(m));
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();save({id,name:name.trim(),members,retired,revision:group?.revision??0});}}>
    <label>Group name<Input required disabled={busy} maxLength={100} value={name} onChange={e=>rename(e.target.value)}/></label>
    <Fieldset><FieldsetLegend>Eligible managers ({members.length} selected)</FieldsetLegend>
      {people.length>6&&<label>Find manager<SearchInput value={term} onValueChange={search}/></label>}
      {shown.map(p=><label key={p.actor}><Checkbox checked={members.includes(p.actor)}
        disabled={busy||members.length>=100&&!members.includes(p.actor)}
        onChange={e=>set(e.target.checked?[...members,p.actor]:members.filter(a=>a!==p.actor))}/>{p.name}
        {people.some(other=>other.actor!==p.actor&&other.name===p.name)&&<small>{p.actor}</small>}</label>)}
      {!shown.length&&<p>No matching managers.</p>}
    </Fieldset>
    {group&&<>
      <h4>Latest published workflows</h4>
      {group.workflows.length?<ul>{group.workflows.map(w=><li key={w.definition}>
        {w.definition} / Managers required {w.required}
        {w.required>members.length&&<strong> / Short by {w.required-members.length}</strong>}
      </li>)}</ul>:<p>No current publications use this group.</p>}
      <label><Checkbox checked={retired} disabled={busy} onChange={e=>retire(e.target.checked)}/>Retire from new publications</label>
      <small>Existing publications and open decisions continue using this group. Clear the option to allow new publications.</small>
    </>}
    {group&&<p>Pending decisions / {group.pending}. Saving membership changes immediately routes unassigned decisions and replaces ineligible reviewers. Recorded votes remain.</p>}
    <Button type="submit" color="primary" disabled={busy||!changed||!members.length||!name.trim()}>Save approval group</Button>
  </form>;
}
