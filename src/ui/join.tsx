import {Button,Input} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,useAction} from './common.tsx';
import {field,Heading,LinkButton,RowItem,Rows,Sheet} from './parts.tsx';

type Answer={tenant?:string;title?:string;email?:string;outside?:string[];prove?:boolean;alone?:boolean};
type Proof={done?:boolean;ticket?:string;email:string};
const link='h-auto min-h-11 p-0 no-underline';
// A person types the code of a company. The company can check the email too (ADR-037).
export function Join({a,done}:{a:ReturnType<typeof useAction>;done:(tenant:string)=>Promise<void>}){
  const [code,write]=useState(''),[stop,setStop]=useState<Answer>(),[proof,setProof]=useState<Proof>(),[numbers,setNumbers]=useState('');
  const send=async()=>{const now=await api<Proof>('/api/account/proof/code',{});setProof(now);setNumbers('');return now;};
  async function enter(){
    const answer=await api<Answer>('/api/workspaces/join',{code:code.trim()}).catch(e=>{throw Error(e.message==='Invitation unavailable'?'This code does not work. It is wrong, used or too old. Ask your company for a new one.':e.message);});
    if(answer.tenant)return done(answer.tenant);
    // The inbox was checked in another window in the meantime. Then the code works now.
    if(answer.prove&&(await send()).done)throw Error('Try it one more time.');
    setStop(answer);
  }
  const back=()=>{setStop(undefined);setProof(undefined);void a.act(async()=>{});};
  if(stop?.outside)return <div className="flex max-w-160 flex-col items-start gap-6">
    <Heading big title="This email does not fit" lead={<>You are signed in with <strong className="font-semibold wrap-anywhere text-base-content">{stop.email}</strong>. {stop.outside.length?stop.title+' lets in only these addresses:':'This code of '+stop.title+' is for one other address.'}</>}/>
    {stop.outside.length>0&&<Sheet label="The addresses that fit" className="max-md:self-stretch md:w-full"><Rows>{stop.outside.map(d=><RowItem key={d} title={'@'+d}/>)}</Rows></Sheet>}
    <p className="m-0 text-lg text-muted">{stop.outside.length?'Do you have one of these?':'Is the other address yours too?'} Change your email, and then use the code again. It still works.</p>
    <div className="flex flex-wrap gap-3"><LinkButton href="/?account=email" size="lg" color="primary">Change my email</LinkButton><Button size="lg" variant="outline" onClick={()=>{back();write('');}}>Other code</Button></div>
    <p className="m-0 text-sm text-muted">{stop.outside.length?'You have no address like that?':'Is it not yours?'} Ask the person who sent you the code. They can make a code for {stop.outside.length?'one other address':'your address'}.</p></div>;
  if(stop?.alone)return <div className="flex max-w-160 flex-col items-start gap-6"><Heading big title="An agent needs its own account" lead={'This account has a different job in '+stop.title+'. An agent cannot have two jobs. Sign out, and make a new account for the agent. The code still works.'}/>
    <Button size="lg" variant="outline" onClick={()=>{back();write('');}}>Other code</Button></div>;
  if(stop?.prove&&proof)return <form className="m-0 flex max-w-160 flex-col gap-6" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api('/api/account/proof/confirm',{ticket:proof.ticket,code:numbers});await enter();});}}>
    <Heading big title="Is this your email?" lead={<>{stop.title} checks who comes in. We sent 8 numbers to <strong className="font-semibold wrap-anywhere text-base-content">{proof.email}</strong>. They work for 10 minutes. We ask this only one time.</>}/>
    <div className="flex max-w-105 flex-col gap-4.5"><label className={field}>Your code<Input required autoFocus size="lg" className="text-2xl font-semibold! tracking-[.22em] tabular-nums" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={12} value={numbers} onChange={e=>setNumbers(e.target.value)}/></label>
      <Button type="submit" size="lg" color="primary" disabled={a.busy}>Go in</Button>{a.notice}
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1"><LinkButton href="/?account=email" variant="link" color="primary" className={link}>Other address</LinkButton>
        <Button variant="link" color="primary" className={link} disabled={a.busy} onClick={()=>void a.act(async()=>{await send();return 'A new code is on its way.';})}>New code</Button></div>
      <p className="m-0 text-sm text-muted">Nothing there? Look in your spam folder.</p></div></form>;
  return <form className="m-0 flex max-w-160 flex-col items-start gap-6" onSubmit={e=>{e.preventDefault();void a.act(enter);}}>
    <Heading big title="Type your invite code" lead="You find it in the email from your company. One code works one time. Is it too old? Ask for a new one."/><label className={field+' w-full'}>Your code<Input required maxLength={100} autoComplete="off" value={code} onChange={e=>write(e.target.value)}/></label>
    <Button type="submit" size="lg" color="primary" disabled={a.busy||!code.trim()}>Go in</Button>{a.notice}</form>;
}
