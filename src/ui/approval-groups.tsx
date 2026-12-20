import {Alert,Button,Checkbox,Fieldset,FieldsetLegend,Input,SearchInput} from '@wizeworks/silicaui-react';
import {Plus} from 'lucide-react';
import {useState} from 'react';
import type {ApprovalGroup} from '../approval-groups.ts';
import {api,useAction,type Person} from './common.tsx';
import {changed} from './give.tsx';
import {field,listOf,RowItem,Rows,Sheet,Tag,tick} from './parts.tsx';

export type Group=ApprovalGroup&{pending:number;workflows:{definition:string;required:number}[]};
type Props={groups:Group[];people:Person[];base:string;reload:()=>Promise<void>};
// A group of managers. Any of them can decide, but nobody decides about their own request.
export function ApprovalGroups({groups,people,base,reload}:Props){
  const [open,setOpen]=useState(''),a=useAction(),managers=people.filter(p=>p.roles.includes('manager')),name=(id:string)=>people.find(p=>p.actor===id)?.name??'somebody who left';
  const editor=(group?:Group)=><Editor key={(group?.id??'new')+'/'+group?.revision} group={group} people={managers} busy={a.busy} close={()=>setOpen('')} save={input=>void a.act(async()=>{const r=await api<{id:string;rerouted:number}>(base+'organization/approval-group',input);await reload();changed();setOpen('');return r.rerouted?r.rerouted+(r.rerouted===1?' decision goes':' decisions go')+' to another manager now.':'Saved.';})}/>;
  return <Sheet title="Groups that decide" id="approval-groups" lead="For a step where more than one manager can say yes or no."><Rows>{groups.map(g=>{const short=g.workflows.filter(w=>w.required>g.members.length);return <RowItem key={g.id} title={g.name} detail={listOf(g.members.map(name))+(g.workflows.length?'. For '+listOf(g.workflows.map(w=>'“'+w.definition+'”')):'')} open={()=>setOpen(open===g.id?'':g.id)} label={'Change the group '+g.name} below={open===g.id&&editor(g)}>
      {g.pending>0&&<span>{g.pending} {g.pending===1?'waits':'wait'}</span>}{short.length>0&&<Tag tone="error">Too few people</Tag>}{g.retired&&<Tag>Not for new workflows</Tag>}</RowItem>;})}</Rows>
    {open==='new'?editor():<Button variant="link" color="primary" className="self-start p-0" onClick={()=>setOpen('new')}><Plus size={18}/>Make a group</Button>}{a.notice}{a.error&&<Button variant="outline" className="self-start" onClick={()=>void reload()}>Load it again</Button>}</Sheet>;
}
function Editor({group,people,busy,save,close}:{group?:Group;people:Person[];busy:boolean;save:(input:ApprovalGroup)=>void;close:()=>void}){
  const [id]=useState(()=>group?.id??crypto.randomUUID()),[name,setName]=useState(group?.name??''),[members,setMembers]=useState(group?.members??[]),[term,setTerm]=useState(''),[retired,setRetired]=useState(group?.retired??false);
  const shown=people.filter(p=>p.name.toLowerCase().includes(term.trim().toLowerCase())),short=(group?.workflows??[]).filter(w=>w.required>members.length),dirty=!group||retired!==group.retired||group.name!==name.trim()||members.length!==group.members.length||members.some(m=>!group.members.includes(m));
  return <form className="m-0 flex flex-col gap-4 rounded-2xl bg-shell p-4" onSubmit={e=>{e.preventDefault();save({id,name:name.trim(),members,retired,revision:group?.revision??0});}}><label className={field}>Name<Input autoFocus required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    <Fieldset className="m-0 flex flex-col gap-2.5"><FieldsetLegend>Managers in it</FieldsetLegend>{people.length>8&&<SearchInput aria-label="Find a manager" placeholder="Find a manager" value={term} onValueChange={setTerm}/>}<div className="grid gap-2.5 sm:grid-cols-2">{shown.map(p=><label key={p.actor} className={tick}><Checkbox color="primary" checked={members.includes(p.actor)} disabled={busy||members.length>=100&&!members.includes(p.actor)} onChange={e=>setMembers(e.target.checked?[...members,p.actor]:members.filter(m=>m!==p.actor))}/>{p.name}</label>)}</div>{!shown.length&&<p className="m-0 text-muted">No manager has this name.</p>}</Fieldset>
    {group&&<><label className={tick}><Checkbox color="primary" checked={retired} disabled={busy} onChange={e=>setRetired(e.target.checked)}/>Do not use it for new workflows</label><p className="m-0 text-sm text-muted">When you take somebody out, their open decisions go to another manager. A yes or no from before stays.</p></>}
    {short.length>0&&<Alert color="calm" role="status" className="m-0">{short.map(w=>'“'+w.definition+'” needs '+w.required+' managers.').join(' ')} This group has {members.length||'none'}. A step that needs more stops there.</Alert>}
    <div className="flex gap-2"><Button type="submit" color="primary" disabled={busy||!dirty||!members.length||!name.trim()}>{group?'Save it':'Make the group'}</Button><Button variant="ghost" onClick={close}>Cancel</Button></div></form>;
}
