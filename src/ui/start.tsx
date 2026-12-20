import {Button,CardBody,Checkbox,Fieldset,FieldsetLegend,Input} from '@wizeworks/silicaui-react';
import {ArrowLeft,Car,KeyRound,Laptop,LockKeyhole,Package,UserPlus,Wrench,type LucideIcon} from 'lucide-react';
import {useRef,useState} from 'react';
import {firstWorkflows} from '../first-workflows.ts';
import {api,useAction,type Workspace} from './common.tsx';
import {field,Heading,RowItem,Rows,Shape,Sheet,type Noun} from './parts.tsx';

const pictures:Record<string,[Noun,LucideIcon]>={laptop:['thing',Laptop],app:['process',KeyRound],repair:['place',Wrench],colleague:['person',UserPlus],supplies:['thing',Package],parking:['place',Car]};
function Kind({id,size}:{id:string;size?:'sm'}){const [noun,Icon]=pictures[id];return <Shape noun={noun} size={size}><Icon/></Shape>;}
const Logo=()=><><img className="logo-light h-9.5" src="/branding/nouniq-horizontal-color.svg" alt="NounIQ"/><img className="logo-dark h-9.5" src="/branding/nouniq-horizontal-ivory.svg" alt="NounIQ"/></>;

// The first minute. Without a workspace the page has its own logo. With one it is inside the app, and you can go back.
export function Start({done,cancel}:{done:(tenant:string)=>Promise<void>;cancel?:()=>void}){
  const [join,setJoin]=useState(false),a=useAction();
  return <div className="flex flex-col gap-8"><div className="flex flex-wrap items-center justify-between gap-3">{cancel?<Button variant="ghost" color="primary" className="-ml-3" onClick={cancel}><ArrowLeft size={18}/>Go back</Button>:<Logo/>}
      <Button variant="ghost" color="primary" onClick={()=>setJoin(!join)}>{join?'Make a new workspace':'I have an invite'}</Button></div>
    {join?<Join a={a} done={done}/>:<Create a={a} done={done}/>}</div>;
}
type Part={a:ReturnType<typeof useAction>;done:(tenant:string)=>Promise<void>};
function Join({a,done}:Part){
  const [code,write]=useState('');
  return <form className="m-0 flex max-w-160 flex-col items-start gap-6" onSubmit={e=>{e.preventDefault();void a.act(async()=>{const w=await api<{tenant:string}>('/api/workspaces/join',{code:code.trim()}).catch(e=>{throw Error(e.message==='Invitation unavailable'?'This code does not work. It is wrong, used or too old. Ask your company for a new one.':e.message);});await done(w.tenant);});}}>
    <Heading big title="Type your invite code" lead="You find it in the email from your company. One code works one time. Is it too old? Ask for a new one."/><label className={field+' w-full'}>Your code<Input required maxLength={100} autoComplete="off" value={code} onChange={e=>write(e.target.value)}/></label>
    <Button type="submit" size="lg" color="primary" disabled={a.busy||!code.trim()}>Go in</Button>{a.notice}</form>;
}
function Create({a,done}:Part){
  const [title,name]=useState(''),[first,pick]=useState(['laptop','app','repair']),sent=useRef({body:'',key:''});
  const make=()=>a.act(async()=>{
    // One key for one set of answers. A second tap after a lost answer does not make a second workspace.
    const body=JSON.stringify([title.trim(),first]);
    if(sent.current.body!==body)sent.current={body,key:crypto.randomUUID()};
    const w=await api<{tenant:string}>('/api/workspaces',{title:title.trim(),first,key:sent.current.key});await done(w.tenant);
  });
  return <div className="grid items-start gap-x-14 gap-y-9 lg:grid-cols-2"><form className="m-0 flex min-w-0 flex-col gap-7.5" onSubmit={e=>{e.preventDefault();void make();}}><Heading big title="Two questions, then you are in."/>
      <label className={field}>What is your company called?<Input required maxLength={100} autoComplete="organization" value={title} onChange={e=>name(e.target.value)}/></label>
      <Fieldset className="m-0 min-w-0 border-0 p-0"><FieldsetLegend className="font-semibold">What do people ask you for most?</FieldsetLegend><p className="mt-0 mb-3 text-sm text-muted">We start a workflow for each one. You can change it later.</p><div className="grid gap-2.5 sm:grid-cols-2">{firstWorkflows.map(f=>{const on=first.includes(f.key);
        return <label key={f.key} className={'m-0 flex min-h-15 cursor-pointer items-center gap-3 rounded-2xl border bg-base-100 py-2 pr-3.5 pl-2.5 text-base font-semibold '+(on?'border-primary outline outline-primary':'border-base-300')}><Kind id={f.key}/><span className="min-w-0 flex-1">{f.name}</span><Checkbox color="primary" checked={on} onChange={()=>pick(firstWorkflows.map(x=>x.key).filter(k=>k===f.key?!on:first.includes(k)))}/></label>;})}</div></Fieldset>
      <div className="flex flex-wrap items-center gap-3.5"><Button type="submit" size="lg" color="primary" disabled={a.busy}>{a.busy?'We make it ready…':'Open my workspace'}</Button><span className="text-muted">You invite your team inside.</span></div>{a.notice}</form>
    <section aria-label="Your workspace" className="m-0 rounded-box bg-night p-[clamp(.875rem,2vw,1.875rem)]"><div className="flex min-h-110 flex-col gap-4.5 rounded-2xl bg-base-200 p-6.5"><span className="font-semibold wrap-anywhere">{title.trim()||'Your company'}</span><strong className="text-sheet">What do you need?</strong><span className="rounded-2xl border-2 border-base-content bg-base-100 px-4.5 py-3 text-muted">Say it your way</span>
      {first.length?<ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2">{firstWorkflows.filter(f=>first.includes(f.key)).map(f=><li key={f.key} className="flex min-h-13.5 items-center gap-2.5 rounded-2xl bg-base-100 px-2.5 py-1.5 text-sm leading-tight font-semibold"><Kind id={f.key} size="sm"/>{f.name}</li>)}</ul>:<p className="m-0 text-muted">Pick one, and it shows up here.</p>}</div></section></div>;
}

// The account is fine, but this workspace does not let the person in.
export function NoAccess({others,open,start}:{others:Workspace[];open:(tenant:string)=>void;start:()=>void}){
  return <div className="flex flex-col gap-7"><Logo/><Heading big shape={<Shape noun="process" size="xl"><LockKeyhole/></Shape>} title="You cannot open this workspace now." lead="You are signed in. Ask the person who looks after this workspace to let you in."/>
    {others.length>0&&<Sheet label="Your other workspaces" className="max-md:self-stretch md:w-full md:max-w-160"><Rows>{others.map(w=><RowItem key={w.tenant} big title={w.title} detail="Open this one" open={()=>open(w.tenant)}/>)}</Rows></Sheet>}
    <Button variant="outline" className="self-start" onClick={start}>Make or join a workspace</Button></div>;
}
