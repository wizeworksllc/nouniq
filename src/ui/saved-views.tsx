import { Button, Collapse, CollapseContent, CollapseTitle, Input } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,useAction,useResource} from './common.tsx';
import type {SavedView,ViewRole,ViewEdit} from '../saved-views.ts';

type Props={base:string;role:ViewRole;filters:Record<string,string>;apply:(filters:Record<string,string>)=>void};

export function SavedViews({base,role,filters,apply}:Props){
  const [open,setOpen]=useState(false),[name,setName]=useState('');
  const [key,setKey]=useState(()=>crypto.randomUUID());
  const [pending,setPending]=useState<{view:SavedView;remove:boolean}>();
  const forecast=role==='forecast';
  const action=useAction(),path=base+'views/'+role;
  const list=useResource<SavedView[]>(open?path:null);
  const save=(edit:ViewEdit)=>action.act(async()=>{
    await api(path,edit);
    if(edit.revision===0){setKey(crypto.randomUUID());setName('');}
    setPending(undefined);await list.reload();
    return 'remove' in edit?'It is gone.':'Saved.';
  });
  const what=forecast?'plan':'filter';
  return <Collapse ghost onToggle={event=>{if(event.target===event.currentTarget)setOpen(event.currentTarget.open);}}>
    <CollapseTitle>Your saved {what}s</CollapseTitle><CollapseContent><div className="flex flex-col gap-3">
    <p className="m-0 text-sm text-muted">{forecast?'Only you see them. A plan keeps your “what if” numbers.':'Only you see them. A filter keeps what you search and pick.'}</p>
    <Feedback error={list.error}/>
    {!!list.data?.length&&<ul className="m-0 flex list-none flex-col gap-1 p-0">{list.data.map(v=><li className="flex flex-wrap items-center gap-2" key={v.id}>
      <Button variant="link" color="primary" className="min-w-0 flex-1 justify-start px-0 text-left whitespace-normal" disabled={action.busy} onClick={()=>void action.act(async()=>{
        setPending(undefined);apply(v.filters);return '“'+v.name+'” is on.';
      })}>{v.name}</Button>
      <Button variant="ghost" size="sm" aria-label={'Change '+v.name} disabled={action.busy} onClick={()=>setPending({view:v,remove:false})}>Change</Button>
      <Button variant="ghost" size="sm" aria-label={'Delete '+v.name} disabled={action.busy} onClick={()=>setPending({view:v,remove:true})}>Delete</Button>
    </li>)}</ul>}
    {pending?<div className="flex flex-col gap-2"><p className="m-0">{pending.remove?'Delete “'+pending.view.name+'”?':'Put what you see now into “'+pending.view.name+'”?'}</p><div className="flex flex-wrap gap-2">
      <Button color="primary" disabled={action.busy} onClick={()=>void save(pending.remove?{id:pending.view.id,revision:pending.view.revision,remove:true}:{...pending.view,filters})}>{pending.remove?'Yes, delete it':'Yes, change it'}</Button>
      <Button disabled={action.busy} variant="outline" onClick={()=>setPending(undefined)}>Go back</Button></div>
    </div>:<form className="m-0 flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void save({id:key,revision:0,name,filters});}}>
      <label className="m-0 min-w-0 flex-[1_1_9rem] sm:max-w-xs">Name<Input required maxLength={60} disabled={action.busy} value={name} onChange={e=>{setName(e.target.value);setKey(crypto.randomUUID());}}/></label>
      <Button type="submit" variant="outline" disabled={action.busy||!name.trim()}>Save this {what}</Button>
    </form>}
    {list.error&&<Button variant="link" className="self-start" disabled={action.busy} onClick={()=>void action.act(async()=>{setPending(undefined);await list.reload();})}>Try again</Button>}
    {action.notice}</div></CollapseContent></Collapse>;
}
