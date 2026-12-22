import {Button,Card,CardBody,Textarea} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {AgentDraft,ReviewAction} from '../agent-work.ts';
import {api,useAction} from './common.tsx';
import {changed} from './give.tsx';
import {exact,Face,firstName} from './parts.tsx';
import {RichView} from './rich-text.tsx';
import {writeRich} from '../rich-text.ts';
import {To} from './task-sheet.tsx';

// What an agent wants to say or finish (ADR-038). Nobody else sees it before a manager says yes.
type Mode='edit'|'answer'|'reject';
const longest=(d:AgentDraft)=>d.kind==='message'?4000:500;
export function DraftCard({base,draft:d,reload,notify,open}:{base:string;draft:AgentDraft;reload:()=>Promise<void>;notify:(message:string)=>void;open:()=>void}){
  const [mode,setMode]=useState<Mode>(),[text,write]=useState(''),a=useAction(),fileUrl=(id:string)=>base+'agent-files/'+d.run+'/'+id,pictures=d.files.filter(f=>f.picture),papers=d.files.filter(f=>!f.picture),agent=d.agent_name.replace(/ \(agent\)$/i,''),who=d.requester==='a customer'?'the customer':d.requester?firstName(d.requester):'the person who asked',finish=d.kind==='finish';
  const does=finish?'says that this is done':d.kind==='question'?'wants to ask '+who:d.kind==='confirmation'?'wants to ask '+who+' if it works':'wants to write to '+who;
  const start=(next?:Mode)=>{setMode(next);write(next==='edit'?d.body:'');};
  const send=(action:ReviewAction,words='')=>void a.act(async()=>{
    notify('');
    await api(base+'agent-drafts/review',{run:d.run,id:d.id,action,text:words});
    notify(action==='answer'?agent+' has your answer. Nobody else sees it.':action==='reject'?agent+' reads why, and tries again.':finish?'“'+d.title+'” is checked. The work goes on.':'It is on its way to '+who+'.');
    changed();await reload();
  });
  const labels={edit:'Your version. '+who.charAt(0).toUpperCase()+who.slice(1)+' reads this.',answer:'What is the answer? Only the agent reads it.',reject:finish?'What is missing? Only the agent reads it.':'Why not? Only the agent reads it.'};
  return <Card role="article" aria-label={d.title+', from '+d.agent_name} className="border-0"><CardBody className="gap-4 p-panel">
    <div className="flex items-center gap-4"><Face name={d.agent_name}/><div className="min-w-0"><h2 className="m-0 text-section font-semibold text-balance wrap-anywhere [&_.btn]:text-[length:inherit]"><To onClick={open}>{d.title}</To></h2>
      <p className="m-0 text-muted wrap-anywhere">{agent}, an agent, {does}.</p></div></div>
    {mode!=='edit'&&<p className="m-0 max-h-80 overflow-y-auto text-lg leading-snug wrap-anywhere whitespace-pre-wrap" tabIndex={0} role="group" aria-label="The words of the agent">“{d.body}”</p>}
    {!!d.files.length&&<div className="flex flex-col gap-3" role="group" aria-label="The files of the agent">
      {!!pictures.length&&<RichView text={writeRich(pictures.map(f=>({t:'img',id:f.id,name:f.name})))} src={id=>fileUrl(id)+'?view'}/>}
      {papers.map(f=><a key={f.id} href={fileUrl(f.id)} className="link link-primary self-start wrap-anywhere">{f.name}</a>)}</div>}
    <p className="m-0 text-muted">{finish?'It closes only after you say yes. ':'Nobody else can see this yet. '}Waiting since {exact(d.created_at).replace(/^T/,'t').replace(/^Y/,'y')}.{!d.mine&&d.manager?' '+firstName(d.manager)+' looks after this agent. You can decide too.':''}</p>
    {mode?<form className="m-0 flex flex-col gap-3" onSubmit={e=>{e.preventDefault();send(mode==='edit'?'send':mode,text);}}><label className="m-0">{labels[mode]}<Textarea autoFocus required rows={mode==='edit'?5:2} maxLength={mode==='edit'?longest(d):1000} disabled={a.busy} value={text} onChange={e=>write(e.target.value)}/></label>
        <div className="flex flex-wrap gap-2.5"><Button type="submit" color="primary" disabled={a.busy||!text.trim()}>{mode==='edit'?'Send it':mode==='answer'?'Give answer':finish?'Not done yet':'Do not send'}</Button><Button variant="outline" disabled={a.busy} onClick={()=>start()}>Go back</Button></div></form>:
      <div className="flex flex-wrap gap-2.5"><Button color="primary" disabled={a.busy} onClick={()=>send('send')}>{finish?'Yes, done':'Send it'}</Button>
        {!finish&&<Button variant="outline" disabled={a.busy} onClick={()=>start('edit')}>Change it</Button>}
        {d.kind==='question'&&<Button variant="outline" disabled={a.busy} onClick={()=>start('answer')}>I know it</Button>}
        <Button variant="ghost" color="primary" disabled={a.busy} onClick={()=>start('reject')}>{finish?'Not yet':'No'}</Button></div>}
    {a.notice}</CardBody></Card>;
}
