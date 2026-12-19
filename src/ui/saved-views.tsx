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
    if(forecast)return 'remove' in edit?'Scenario removed.':edit.revision?'Scenario updated.':'Scenario saved.';
    return 'remove' in edit?'Saved view removed.':edit.revision?'View updated.':'View saved.';
  });
  return <Collapse ghost className="saved-views" onToggle={event=>setOpen(event.currentTarget.open)}>
    <CollapseTitle>{forecast?'Saved scenarios':'Saved views'}</CollapseTitle><CollapseContent>
    <p>{forecast?'Only you can use these scenarios. Apply saved assumptions to the current team, period and skill selection. Demand and staffing come from the current forecast.':'Only you can use these views. They save filters and search text. Results reflect your current access.'}</p>
    <Feedback error={list.error}/>
    {list.data?.map(v=><div className="buttons" key={v.id}>
      <Button variant="link" disabled={action.busy} onClick={()=>void action.act(async()=>{
        setPending(undefined);apply(v.filters);return forecast?'Scenario applied.':'View applied.';
      })}>{v.name}</Button>
      <Button variant="outline" aria-label={'Update '+v.name} disabled={action.busy} onClick={()=>setPending({view:v,remove:false})}>Update</Button>
      <Button variant="outline" aria-label={'Remove '+v.name} disabled={action.busy} onClick={()=>setPending({view:v,remove:true})}>Remove</Button>
    </div>)}
    {pending?<div className="buttons"><p>{pending.remove?'Remove “'+pending.view.name+'”?':'Replace “'+pending.view.name+'” with the current '+(forecast?'assumptions':'filters')+'?'}</p>
      <Button disabled={action.busy} onClick={()=>void save(pending.remove?{id:pending.view.id,revision:pending.view.revision,remove:true}:{...pending.view,filters})}>
        {forecast?(pending.remove?'Remove scenario':'Replace assumptions'):(pending.remove?'Remove saved view':'Replace filters')}</Button>
      <Button disabled={action.busy} variant="outline" onClick={()=>setPending(undefined)}>Cancel</Button>
    </div>:<form className="buttons" onSubmit={e=>{e.preventDefault();void save({id:key,revision:0,name,filters});}}>
      <label>{forecast?'Scenario name':'View name'}<Input required maxLength={60} disabled={action.busy} value={name} onChange={e=>{setName(e.target.value);setKey(crypto.randomUUID());}}/></label>
      <Button type="submit" disabled={action.busy||!name.trim()}>{forecast?'Save scenario':'Save current view'}</Button>
    </form>}
    <Button variant="link" disabled={action.busy} onClick={()=>void action.act(async()=>{setPending(undefined);await list.reload();})}>{forecast?'Reload scenarios':'Reload saved views'}</Button>
    {action.notice}
  </CollapseContent></Collapse>;
}
