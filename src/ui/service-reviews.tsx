import {Button,Input,Textarea} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,Feedback,useAction,useResource,type Role} from './common.tsx';
import {field,Pic,RowItem,Rows,Sheet,sinceDay} from './parts.tsx';

export type Review={id:string;definition:string;version:number;revision:number;team:string|null;review_on:string;today:string};
export type ReviewList=ReturnType<typeof useResource<Review[]>>;
// Somebody looks at each service again from time to time: is it still right?
export function ServiceReviews({base,role,list}:{base:string;role:Exclude<Role,'initiator'>;list:ReviewList}){
  const [success,setSuccess]=useState(''),[open,setOpen]=useState('');
  return <><Feedback error={list.error} message={success}/>{!!list.data?.length&&<Sheet title="Look at these again" id="look-again" lead="Is it still right? Write one line, and pick the next day to check."><Rows>{list.data.map(r=><RowItem key={r.id+'/'+r.revision+'/'+r.version} shape={<Pic text={r.definition}/>} title={r.definition} detail={'Check it by '+sinceDay(r.review_on+'T12:00:00')+'. '+(r.team??'An administrator')+' looks after it.'}
    open={()=>setOpen(open===r.id?'':r.id)} label={'Check '+r.definition} below={open===r.id&&<Check row={r} save={async(next,note)=>{
      await api(base+'service-reviews/'+role,{id:r.id,version:r.version,revision:r.revision,next,note});
      setSuccess('You checked “'+r.definition+'”. The next time is '+sinceDay(next+'T12:00:00')+'.');await list.reload();}}/>}/>)}</Rows></Sheet>}</>;
}
function Check({row,save}:{row:Review;save:(next:string,note:string)=>Promise<void>}){
  const [next,setNext]=useState(''),[note,setNote]=useState(''),a=useAction();
  return <form className="m-0 flex flex-col gap-4 rounded-2xl bg-shell p-4" onSubmit={e=>{e.preventDefault();void a.act(()=>save(next,note));}}>
    <label className={field}>What did you find?<Textarea className="w-full" required maxLength={500} rows={2} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <label className={field+' self-start'}>Check it again on<Input required type="date" value={next} onChange={e=>setNext(e.target.value)}/></label>
    <Button type="submit" color="primary" className="self-start" disabled={a.busy||next<=row.today||!note.trim()}>It is right</Button>{a.notice}</form>;
}
