import {Button} from '@wizeworks/silicaui-react';
import {Check} from 'lucide-react';
import {useState} from 'react';
import {api,Feedback,useAction,useResource,type Role} from './common.tsx';
import {mailSubjects,notificationView} from '../mail-events.ts';
import {ServiceReviews,type Review} from './service-reviews.tsx';
import {Back,Face,firstName,Heading,Pic,RowItem,Rows,Sheet,When} from './parts.tsx';
import type {Go} from './frame.tsx';

type News={id:string;run:string;role:Role;event:string;created_at:string;definition:string;subject?:string|null;read:boolean;by:string|null;question:string|null;note:string|null;requester:string|null};
const people=new Set(['information.requested','information.reminded','approval.approved','approval.rejected','provider.message','requester.message','information.received']);
export function newsWords(m:News){
  const who=firstName(m.by),about=m.subject||m.definition;
  switch(m.event){
    case 'information.requested':case 'information.reminded':return m.question?{title:who+' asks: '+m.question,detail:'For '+about}:{title:who+' had a question for you',detail:about};
    case 'approval.approved':return {title:who+' said yes',detail:m.note?'“'+m.note+'”':about};
    case 'approval.rejected':return {title:who+' said no',detail:m.note?'“'+m.note+'”':about};
    case 'approval.timed_out':return {title:'Nobody answered in time, so it was declined',detail:about};
    case 'agent.draft_submitted':return {title:'An agent waits for you: '+about,detail:'Read what it wants to say'};
    case 'approval.requested':return {title:'You decide: '+about,detail:m.requester?'For '+m.requester:'A new decision'};
    case 'provider.message':case 'requester.message':return {title:who+' wrote to you',detail:about};
    case 'information.received':return {title:who+' answered you',detail:about};
    case 'run.started':return {title:'We have your request',detail:about};
    case 'run.completed':return {title:about+' is done',detail:'Tell us how it went'};
    case 'task.opened':case 'task.reassigned':return {title:'This job is yours now: '+about,detail:m.requester?'For '+m.requester:''};
    case 'task.queued':return {title:'Your team can take this: '+about,detail:m.requester?'For '+m.requester:''};
    case 'task.escalated':return {title:about+' is late',detail:m.requester?'For '+m.requester:''};
    case 'task.unrouted':return {title:'Nobody has this: '+about,detail:'Pick a person'};
    case 'approval.unrouted':return {title:'Nobody can say yes to this: '+about,detail:'Pick a manager'};
    default:return {title:mailSubjects[m.event]??m.event,detail:about};
  }
}
// The news is the same for every role of the person. Only the questions to look at a process again belong to a role.
export function NewsPage({base,role,roles,go}:{base:string;role:Role;roles:readonly Role[];go:Go}){
  const [unread,setUnread]=useState(false);
  const path=base+'inbox/'+role+(unread?'?unread=1':'');
  const box=useResource<News[]>(path,true),action=useAction();
  const look=(r:Role)=>roles.includes(r)?base+'service-reviews/'+r:null;
  const reviews=[['designer',useResource<Review[]>(look('designer'),60000)],['manager',useResource<Review[]>(look('manager'),60000)],['provider',useResource<Review[]>(look('provider'),60000)]] as const;
  // Two roles can see the same review. It shows one time, for the role that can do more.
  const checks=reviews.map(([r,list],i)=>[r,{...list,data:list.data?.filter(x=>!reviews.slice(0,i).some(([,l])=>l.data?.some(y=>y.id===x.id)))}] as const);
  const fresh=box.data?.filter(m=>!m.read).map(m=>m.id)??[];
  async function seen(ids:string[]){
    await api(path,{ids});window.dispatchEvent(new Event('nouniq-changed'));await box.reload();
  }
  const today=new Date().toDateString(),week=Date.now()-6*864e5;
  const groups=[['Today',(m:News)=>new Date(m.created_at).toDateString()===today],['This week',(m:News)=>new Date(m.created_at).toDateString()!==today&&new Date(m.created_at).getTime()>=week],
    ['Before that',(m:News)=>new Date(m.created_at).getTime()<week&&new Date(m.created_at).toDateString()!==today]] as const;
  return <div className="flex flex-1 flex-col gap-stack">{role==='initiator'&&<Back to="You" onClick={()=>go({role,view:'You'})}/>}<Heading title="What is new" lead="Only things that changed for you.">{(unread||fresh.length>0&&fresh.length<box.data!.length||box.data?.length===50)&&<Button variant="outline" aria-pressed={unread} disabled={action.busy} onClick={()=>setUnread(!unread)}>{unread?'Show everything':'Only new ones'}</Button>}
      {fresh.length>0&&<Button variant="outline" disabled={action.busy} onClick={()=>void action.act(()=>seen(fresh))}><Check size={18}/>I have seen these</Button>}</Heading>
    <Feedback error={box.error}/>{action.notice}
    {box.data?.length===0&&<Sheet><p>{unread?'You have seen everything.':'Nothing yet. When somebody needs you, it shows up here.'}</p></Sheet>}
    {groups.map(([name,match])=>{const rows=box.data?.filter(match)??[];return rows.length>0&&<Sheet key={name} title={name} id={'news-'+name.replaceAll(' ','-').toLowerCase()}><Rows>{rows.map(m=>{const words=newsWords(m);
      return <RowItem key={m.id} title={words.title} detail={<>{words.detail}<span className="md:hidden">{words.detail&&', '}<When value={m.created_at}/></span></>} shape={people.has(m.event)&&m.by?<Face name={m.by}/>:<Pic text={m.subject||m.definition}/>}
        open={()=>void action.act(async()=>{if(!m.read)await seen([m.id]);go({role:m.role,view:notificationView(m.event),query:m.run});})}>
        <span className="text-sm max-md:hidden md:min-w-22"><When value={m.created_at}/></span><span className="size-2.5 rounded-full data-new:bg-warning" data-new={m.read?undefined:''}>{!m.read&&<span className="sr-only">New</span>}</span></RowItem>;})}</Rows></Sheet>;})}
    {box.data?.length===50&&<p className="m-0 text-sm text-muted">These are the newest 50{unread?' you have not seen':''}.</p>}
    {checks.map(([r,list])=>roles.includes(r)&&<ServiceReviews key={r} base={base} role={r} list={list}/>)}
    <p className="m-0 text-sm text-muted">Too many messages? <Button variant="link" onClick={()=>go({role,view:'You'})}>Choose what we send you</Button></p></div>;
}
