import {Alert,Button,Input,Navbar,NavbarEnd} from '@wizeworks/silicaui-react';
import {Check,CircleCheck} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import type {Closure} from '../closure.ts';
import type {Rating} from '../experience.ts';
import type {Answer} from '../intake.ts';
import type {PortalSettings} from '../support.ts';
import {BackTo} from './knowledge.tsx';
import {field,Tag,type Tone} from './parts.tsx';

export type Site=Pick<PortalSettings,'draftDays'|'title'|'intro'|'revision'|'accent'|'forms'|'articles'|'identityLabel'|'footer'>&{signedIn:boolean;branded:boolean};
export type Draft={expires_at:string|null;id:string;revision:number;form_revision:number;topic:string;subject:string;details:string;responses:Record<string,string>;updated_at:string};
export type Ticket={closure_kind?:Closure|null;run:string;subject:string;state:string;topic:string;queued_at:string;respond:boolean};
export type Question={id:string;question:string;answer:string|null;confirmation:boolean;verdict?:string;asked_at:string};
export type Message={id:string;body:string;mine:boolean;sent_at:string};
export type Detail=Ticket&{rating:Rating|null;links:{run:string;subject:string}[];details:string;description:string|null;responses:Answer[];files:{name:string;id:string;size:number;quarantined:boolean}[];
  node?:string;revision?:number;more:boolean;closing:boolean;questions:Question[];messages:Message[]};
export type Call=<T>(action:string,data?:object)=>Promise<T>;
export type Work={call:Call;act:(task:()=>Promise<string|void>)=>Promise<void>;busy:boolean;error:string;notice:string;slug:string;site:Site};

export const goTo=(page:string)=>{location.hash=encodeURIComponent(page);};
export const closed=(t:{state:string})=>['completed','cancelled','rejected'].includes(t.state);
export function status(t:Ticket):[string,Tone]{
  if(t.state==='completed')return ['Solved','primary'];
  if(t.state==='rejected')return ['We cannot do this','neutral'];
  if(t.state==='cancelled')return t.closure_kind==='failed'?['We could not do it','error']:t.closure_kind==='no_reply'?['Closed, no answer came','neutral']:['Closed','neutral'];
  return t.respond?['We need your answer','warning']:t.state==='ready'?['We have it','neutral']:['We work on it','neutral'];
}
export function Status({item}:{item:Ticket}){const [words,tone]=status(item);return <Tag tone={tone}>{words}</Tag>;}

// The company name is the link to the first page. With an own logo, the logo takes its place.
export function PortalTop({slug,site,children,onBrand}:{slug:string;site?:Site;children?:ReactNode;onBrand?:boolean}){
  const name=site?.identityLabel||site?.title||'Support';
  return <Navbar role="banner" className="flex-wrap gap-x-2 gap-y-1 bg-transparent px-page py-4.5"><a href="#" className={'inline-flex min-h-11 min-w-0 items-center text-section font-bold no-underline '+(onBrand?'text-primary-content':'text-base-content')}>{site?.branded?<img className={'max-h-12 max-w-52 '+(onBrand?'rounded-lg bg-white p-1.5':'')} src={'/api/support/'+slug+'/logo'} alt={name}/>:name}</a>
    <NavbarEnd className="w-auto flex-auto flex-wrap gap-x-1 gap-y-1 md:gap-x-2 max-md:[&_.btn]:px-2">{children}</NavbarEnd></Navbar>;
}
const platform=()=>document.querySelector<HTMLMetaElement>('meta[name="platform"]')?.content??'';
export function PortalFoot({site}:{site?:Site}){
  return <footer className="flex flex-wrap items-center gap-x-6 gap-y-1 px-page pb-8 text-sm text-muted">{site?.footer&&<span className="basis-full text-base">{site.footer}</span>}<span>Support page by NounIQ</span>
    {[['/support','Find another support page'],['/login','Do you work here? Sign in'],['/privacy','Privacy']].map(([href,name])=><a key={href} href={platform()+href} className="inline-flex min-h-11 items-center text-muted">{name}</a>)}</footer>;
}
export function News({error,notice}:{error:string;notice:string}){
  return <>{error&&<Alert color="alarm" role="alert" className="m-0">{error}</Alert>}<div role="status">{notice&&<Alert color="calm" role="none" className="m-0"><CircleCheck aria-hidden="true"/>{notice}</Alert>}</div></>;
}
export const PageTitle=({children,lead,small}:{children:ReactNode;lead?:ReactNode;small?:boolean})=><div><h1 id="support-title" tabIndex={-1} className={'m-0 font-bold text-balance wrap-anywhere '+(small?'text-title':'text-headline')}>{children}</h1>{lead&&<p className="mt-2.5 mb-0 text-lg text-muted wrap-anywhere">{lead}</p>}</div>;

// Beside a form: a short list of what comes next, in the words that the question page uses.
export function Steps({title,items,ticks}:{title:string;items:ReactNode[];ticks?:boolean}){
  return <aside aria-labelledby="steps" className="flex min-w-0 flex-col gap-3 rounded-2xl bg-primary/10 p-panel"><h2 id="steps" className="m-0 text-section font-semibold">{title}</h2>
    <ol className="m-0 flex list-none flex-col gap-3 p-0">{items.map((x,i)=><li key={i} className="flex items-start gap-3"><span aria-hidden="true" className="flex size-7 flex-none items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-content">{ticks?<Check size={16}/>:i+1}</span><span className="min-w-0 pt-0.5">{x}</span></li>)}</ol></aside>;
}
export const twoSides='grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]',paper='flex min-w-0 flex-col gap-6 rounded-2xl border border-base-300 bg-base-100 p-panel md:px-10 md:py-9';

// A customer has no password. A code by email shows that the address is theirs.
export function CodeSignIn({work,done,about}:{work:Work;done:()=>Promise<void>;about?:string}){
  const [email,setEmail]=useState(''),[code,setCode]=useState(''),[sent,mark]=useState(false),{act,busy,call}=work;
  const send=()=>act(async()=>{await call('code',{email});const again=sent;mark(true);setCode('');return again?'We sent a new code. The old one does not work now.':undefined;});
  return <main className="flex flex-1 flex-col gap-5 px-page"><BackTo/><div className={twoSides}><div className={paper}><PageTitle small lead={sent?<>We sent 8 numbers to {email}. They work for 10 minutes.</>:'We send you a code. You do not need a password.'}>{sent?'Check your email':'What is your email?'}</PageTitle>
    {about&&!sent&&<p className="m-0">Then you can tell us about: <strong className="font-semibold">{about}</strong>.</p>}
    <form className="m-0 flex max-w-160 flex-col gap-6" onSubmit={e=>{e.preventDefault();void (sent?act(async()=>{await call('verify',{email,code});await done();}):send());}}>
      {sent?<label className={field}>Your code<Input key="code" autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{8}" required maxLength={8} placeholder="00000000" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))} className="h-19 max-w-90 rounded-2xl text-[2.375rem] font-semibold! tracking-[.12em] tabular-nums"/></label>:
        <label className={field}>Email<Input key="email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/></label>}
      <News error={work.error} notice={work.notice}/>
      <div className="flex flex-wrap gap-2.5"><Button type="submit" size="lg" color="primary" disabled={busy}>{sent?'See my questions':'Send me a code'}</Button>
        {sent&&<><Button size="lg" variant="ghost" color="primary" disabled={busy} onClick={()=>{mark(false);setCode('');}}>Use another email</Button><Button size="lg" variant="ghost" color="primary" disabled={busy} onClick={()=>void send()}>Send a new code</Button></>}</div>
      {sent&&<p className="m-0 text-muted">Nothing there? Look in your spam folder, or ask for a new code after one minute.</p>}</form></div>
    <Steps ticks title="With your email, you can" items={['See all your questions and our answers','Answer us when we need something from you','Send us files','Keep a question and send it later']}/></div></main>;
}
