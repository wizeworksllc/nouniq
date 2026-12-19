import { Button, Collapse, CollapseContent, CollapseTitle, Input, Textarea } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,useAction,useResource,type Role} from './common.tsx';

export type Review={id:string;definition:string;version:number;revision:number;team:string|null;review_on:string;today:string};
export type ReviewList=ReturnType<typeof useResource<Review[]>>;
export function ServiceReviews({base,role,list}:{base:string;role:Exclude<Role,'initiator'>;list:ReviewList}){
  const path=base+'service-reviews/'+role;
  const [success,setSuccess]=useState('');
  return <><Feedback error={list.error}/>{!!list.data?.length && <section aria-label="Service reviews due">
    <h3>Service reviews due</h3>{list.data.map(row=><ReviewItem key={row.id+'/'+row.revision+'/'+row.version} row={row} submit={async(next,note)=>{
      await api(path,{id:row.id,version:row.version,revision:row.revision,next,note});
      setSuccess(row.definition+' reviewed. Next review '+next+'.');await list.reload();
    }}/>)}</section>}{success && <p role="status">{success}</p>}</>;
}
function ReviewItem({row,submit}:{row:Review;submit:(next:string,note:string)=>Promise<void>}){
  const [next,setNext]=useState(''),[note,setNote]=useState('');
  const action=useAction();
  return <Collapse ghost><CollapseTitle>{row.definition} · Due {row.review_on}</CollapseTitle><CollapseContent>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(()=>submit(next,note));}}>
      <p>Published version {row.version} · {row.team||'Workspace administration'}</p>
      <label>Review findings<Textarea required maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
      <label>Next review date<Input required type="date" value={next} onChange={e=>setNext(e.target.value)}/></label>
      <Button type="submit" disabled={action.busy||next<=row.today||!note.trim()}>Record service review</Button>{action.notice}
    </form></CollapseContent></Collapse>;
}
