import {Button,Fieldset,FieldsetLegend,Input,NativeSelect,Radio,Textarea} from '@wizeworks/silicaui-react';
import {X} from 'lucide-react';
import {useEffect,useState} from 'react';
import {atList,emailPattern,messageProblem,type EmailRules} from '../email-domains.ts';
import type {Found,PersonCard,PersonRow} from '../lookups.ts';
import {api,Feedback,useAction,useResource,type Role} from './common.tsx';
import {changed} from './give.tsx';
import {Face,field,RowItem,Rows,Strip,Tag,when} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {Turns} from './setting-page.tsx';
import {SidePanel} from './table.tsx';

// Somebody to invite: a person from the list, or only an address.
export type Picked={name?:string;actor?:string;email:string;error?:string};
const roles=[['initiator','Requester','Sends and follows requests'],['provider','Support staff','Works on requests for a team'],['manager','Manager','Approves requests and leads a team']] as const;
const same=(a:Picked,b:Picked)=>a.actor?a.actor===b.actor:a.email===b.email;

export function InvitePanel({base,open,start,close,done,code}:{base:string;open:boolean;start:Picked[];close:()=>void;done:()=>void;code?:()=>void}){
  const [people,setPeople]=useState(start),[text,setText]=useState(''),[role,setRole]=useState<string>('initiator'),[message,setMessage]=useState(''),[preview,setPreview]=useState(false),a=useAction();
  const mail=useResource<{signUpCode:boolean}>(open?'/api/account-capabilities':null).data,term=text.trim(),found=useResource<Found<PersonRow>>(open&&term.length>1&&!term.includes('@')?base+'lookup/designer/people?'+new URLSearchParams({term,account:'none'}):null).data?.rows.filter(p=>!people.some(x=>x.actor===p.actor)).slice(0,5);
  const add=(more:Picked[])=>setPeople(now=>[...now,...more.filter((m,i)=>!now.some(n=>same(n,m))&&!more.slice(0,i).some(n=>same(n,m)))]);
  // The email of a person from the list can be empty. Then the administrator types it here.
  const pick=(p:{actor:string;name:string})=>void a.act(async()=>{const card=await api<PersonCard>(base+'lookup/designer/person?'+new URLSearchParams({id:p.actor}));setText('');add([{name:p.name,actor:p.actor,email:card.email??''}]);});
  useEffect(()=>{for(const p of start)if(open&&p.actor&&!p.email)void api<PersonCard>(base+'lookup/designer/person?'+new URLSearchParams({id:p.actor})).then(card=>{if(card.email)setPeople(now=>now.map(n=>n.actor===p.actor&&!n.email?{...n,email:card.email!}:n));}).catch(()=>{/* The field for the email is empty then. */});},[open]);
  const read=(value:string)=>value.split(/[\s,;]+/).map(v=>v.trim().toLowerCase()).filter(Boolean);
  // Emails with a comma, a space or a new line between them become chips.
  function type(value:string){
    const parts=read(value);
    if(/[,;\s]/.test(value)&&parts.length&&parts.every(p=>emailPattern.test(p))){add(parts.map(email=>({email})));setText('');}else setText(value);
  }
  const typed=read(text),ready=[...people,...(typed.length&&typed.every(t=>emailPattern.test(t))?typed.map(email=>({email} as Picked)).filter(t=>!people.some(p=>p.email===t.email)):[])],wrong=messageProblem(message.trim()),missing=ready.some(p=>!emailPattern.test(p.email.trim()));
  const send=()=>void a.act(async()=>{
    const left:Picked[]=[];let sent=0;
    for(const p of ready)try{
      const address=p.email.trim().toLowerCase();
      if(p.actor){const card=await api<PersonCard>(base+'lookup/designer/person?'+new URLSearchParams({id:p.actor}));
        // The email connects the new account with this person, so the person keeps it.
        if(card.email!==address)await api(base+'people/save',{id:p.actor,revision:card.revision,name:card.name,job:card.job??'',email:address,phone:card.phone??'',team:card.team});}
      await api(base+'invites/send',{address,role,message:message.trim()});sent++;
    }catch(e){left.push({...p,error:(e as Error).message});}
    setText('');setPeople(left);
    if(sent)done();
    if(left.length)throw Error((sent?'We sent '+sent+'. ':'')+(left.length===1?'One invite':left.length+' invites')+' did not go out. Look at the reason next to the name.');
    setMessage('');return sent===1?'We sent the invite.':'We sent '+sent+' invites.';
  });
  if(mail&&!mail.signUpCode)return <CodePanel base={base} open={open} close={close} done={done} noMail/>;
  const edited=text!==''||message!==''||people.length!==start.length;
  return <SidePanel title="Invite people" open={open} close={close} dirty={edited&&!a.busy} footer={<><Button type="submit" form="invite-form" color="primary" disabled={a.busy||!ready.length||missing||!!wrong}>{ready.length>1?'Send '+ready.length+' invites':'Send invite'}</Button><Button variant="outline" onClick={close}>{a.message?'Close':'Cancel'}</Button>{code&&<Button variant="ghost" color="primary" className="ml-auto px-1" onClick={code}>Get a code</Button>}</>}>
    {a.notice}<form id="invite-form" className="m-0 flex flex-col gap-5" onSubmit={e=>{e.preventDefault();send();}}><div className="flex flex-col gap-2"><label className={field} htmlFor="invite-who">People</label>
        {people.length>0&&<ul aria-label="People to invite" className="m-0 flex list-none flex-col gap-2 p-0">{people.map((p,i)=><li key={p.actor??p.email} className="flex flex-col gap-1.5 rounded-box bg-shell px-3 py-2"><span className="flex items-center gap-2.5"><Face name={p.name} size="xs"/><span className="min-w-0 flex-1 wrap-anywhere"><span className="font-semibold">{p.name??p.email}</span>{p.name&&start.concat(people).some(s=>s.actor===p.actor&&s.email)&&<span className="block text-sm text-muted">{p.email}</span>}</span>
            <Button variant="ghost" size="sm" className="btn-square" aria-label={'Remove '+(p.name??p.email)} onClick={()=>setPeople(people.filter((_,n)=>n!==i))}><X size={16}/></Button></span>
          {p.actor&&<MissingEmail p={p} put={email=>setPeople(people.map((x,n)=>n===i?{...x,email}:x))}/>}{p.error&&<span role="alert" className="text-sm text-error">{p.error}</span>}</li>)}</ul>}
        <Input id="invite-who" autoFocus autoComplete="off" maxLength={4000} placeholder="Name or email" aria-describedby="invite-who-help" value={text} onChange={e=>type(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&term&&!typed.every(t=>emailPattern.test(t))){e.preventDefault();if(found?.[0])pick(found[0]);}}}/>
        {found&&<ul aria-label="People in the list" className="m-0 flex list-none flex-col p-0">{found.map(p=><li key={p.actor}><Button variant="ghost" className="w-full justify-start gap-2.5 font-normal" onClick={()=>pick(p)}><Face name={p.name} size="xs"/><span className="min-w-0 truncate">{p.name}{p.job&&<span className="text-muted">, {p.job}</span>}</span></Button></li>)}{!found.length&&<li className="text-sm text-muted">Nobody without an account has this name. Type an email.</li>}</ul>}
        <small id="invite-who-help" className="text-muted">Pick a person, or type emails with a comma between them.</small></div>
      <Fieldset className="m-0 min-w-0 border-0 p-0"><FieldsetLegend className="mb-1 font-semibold">Role</FieldsetLegend>{roles.map(([value,title,detail])=><label key={value} className="m-0 flex cursor-pointer items-start gap-3 py-1.5 font-normal"><Radio name="invite-role" color="primary" className="mt-0.5 flex-none" checked={role===value} onChange={()=>setRole(value)}/><span><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{detail}</span></span></label>)}</Fieldset>
      <label className={field}>Message (optional)<Textarea rows={2} maxLength={300} aria-invalid={!!wrong||undefined} aria-describedby={wrong?'invite-message-problem':undefined} value={message} onChange={e=>setMessage(e.target.value)}/></label>{wrong&&<p id="invite-message-problem" role="alert" className="m-0 -mt-3 text-sm text-error">{wrong}</p>}</form>
    <Strip tone="primary"><p className="m-0">Each person gets an email with a link to join. The link works one time, for 7 days. <Button variant="link" color="primary" className="h-auto p-0" aria-expanded={preview} onClick={()=>setPreview(!preview)}>{preview?'Hide email':'Preview email'}</Button></p></Strip>
    {preview&&<div role="group" aria-label="The email" className="flex flex-col gap-2 rounded-box border border-base-300 p-4"><strong>Your company invites you to NounIQ</strong><span>You are wanted on the team. Role: {roles.find(([r])=>r===role)![1]}.</span>{message.trim()&&<span className="border-l-2 border-line pl-3 whitespace-pre-wrap wrap-anywhere">{message.trim()}</span>}<span className="font-semibold text-primary">Join the team</span></div>}</SidePanel>;
}
// It stays open while the administrator types, also when the address is already right.
function MissingEmail({p,put}:{p:Picked;put:(email:string)=>void}){
  const [needs,setNeeds]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>{if(!p.email)setNeeds(true);},400);return ()=>clearTimeout(t);},[p.email]);
  return needs||p.error?<Input type="email" maxLength={254} autoComplete="off" aria-label={'Email of '+p.name} placeholder={'Email of '+p.name} value={p.email} onChange={e=>put(e.target.value)}/>:null;
}

type Invite={id:string;role:Role;expires_at:string;address:string|null;sent_at:string|null;issuer:string;recipient:string|null;status:string};
const names:Record<string,string>={initiator:'Requester',provider:'Support staff',manager:'Manager',agent:'AI agent'},states:Record<string,string>={Accepted:'Used',Revoked:'Canceled',Expired:'Too late'};
// The second way in: a code that the administrator sends by hand. An AI agent always joins this way.
export function CodePanel({base,open,close,done,noMail=false}:{base:string;open:boolean;close:()=>void;done:()=>void;noMail?:boolean}){
  const [index,turn]=useState(0),list=useResource<{rows:Invite[];more:boolean}>(open?base+'invites?page='+index:null,15000,base),[role,setRole]=useState('initiator'),[made,setMade]=useState<{code:string;id:string}>(),a=useAction();
  // With an email list, a code is for the list, or for one other person (ADR-037).
  const rules=useResource<EmailRules>(open?base+'email-rules':null).data,[one,setOne]=useState(false),[email,setEmail]=useState(''),address=rules?.on&&one?email.trim():null;
  const codes=list.data?.rows.filter(i=>!i.sent_at)??[],waiting=codes.filter(i=>i.status==='Pending'),used=codes.filter(i=>i.status!=='Pending');
  return <SidePanel title={noMail?'Invite people':'Get a code'} open={open} close={close} footer={<><Button type="submit" form="code-form" color="primary" disabled={a.busy}>Get a code</Button><Button variant="outline" onClick={close}>Close</Button></>}>
    <p className="m-0">{noMail&&'NounIQ cannot send email here. '}Send the code to the person yourself. It works one time, for 24 hours.</p>
    <form id="code-form" className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{setMade(await api<{code:string;id:string}>(base+'invites',{role,...(address===null?{}:{address})}));turn(0);await list.reload();changed();});}}>
      <label className={field}>Role<NativeSelect value={role} onChange={e=>{setMade(undefined);setRole(e.target.value);}}>{Object.entries(names).map(([r,label])=><option key={r} value={r}>{label}</option>)}</NativeSelect></label>
      {rules?.on&&<Fieldset className="m-0 w-full min-w-0 border-0 p-0"><FieldsetLegend className="mb-1 font-semibold">Who can use the code</FieldsetLegend>{([[false,'An address from your list',atList(rules.domains.map(d=>d.domain)).replace(/ and (?=[^ ]*$)/,' or ')],[true,'One other address','For a helper from outside, for example']] as const).map(([value,title,detail])=><label key={title} className="m-0 flex cursor-pointer items-start gap-3 py-2 font-normal">
        <Radio name="who-can-use" color="primary" className="mt-0.5 flex-none" checked={one===value} onChange={()=>{setOne(value);setMade(undefined);}}/><span className="min-w-0 wrap-anywhere"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{detail}</span></span></label>)}</Fieldset>}
      {address!==null&&<label className={field}>Their email<Input required type="email" maxLength={254} autoComplete="off" value={email} onChange={e=>{setEmail(e.target.value);setMade(undefined);}}/><small>The code works only for this address.</small></label>}</form>
    {role==='agent'&&<p className="m-0 text-sm text-muted">Make a new account for the agent first, with its own email. Then use the code there.</p>}{a.notice}
    {made&&<div className="flex flex-wrap items-end gap-2"><label className={field+' min-w-0 flex-[1_1_10rem]'}>The code<Input readOnly value={made.code} onFocus={e=>e.target.select()}/></label><Button variant="outline" onClick={()=>void a.act(async()=>{await navigator.clipboard.writeText(made.code);return 'Copied.';})}>Copy code</Button></div>}
    <Feedback error={list.error}/>{waiting.length>0&&<section aria-labelledby="codes-waiting" className="m-0"><h3 id="codes-waiting" className="m-0 text-base font-semibold">Codes that wait</h3><Rows>{waiting.map(i=><RowItem key={i.id} title={names[i.role]??'Administrator'} detail={(i.address?'Only '+i.address+'. ':'')+'Until '+when(i.expires_at,true).replace(/^To/,'to')+'. By '+i.issuer+'.'}><Button variant="outline" size="sm" disabled={a.busy} aria-label={'Cancel the code from '+i.issuer} onClick={()=>void a.act(async()=>{await api(base+'invites/revoke',{id:i.id});if(made?.id===i.id)setMade(undefined);await list.reload();done();return 'The code does not work anymore.';})}>Cancel</Button></RowItem>)}</Rows></section>}
    {(used.length>0||index>0||list.data?.more)&&<Fold title="Older codes"><Rows>{used.map(i=><RowItem key={i.id} title={i.recipient??names[i.role]??'Administrator'} detail={'By '+i.issuer}><Tag tone={i.status==='Accepted'?'primary':'neutral'}>{states[i.status]??i.status}</Tag></RowItem>)}</Rows><Turns page={index} more={!!list.data?.more} turn={turn} label="More codes"/></Fold>}</SidePanel>;
}
