import {useEffect,useState,type FormEvent} from 'react';
import {Alert,Badge,Button,Card,CardBody,Input,NativeSelect,Textarea} from '@wizeworks/silicaui-react';
import {ArrowLeft,ArrowRight,LifeBuoy,MailCheck,Plus,RefreshCw} from 'lucide-react';
import {RequestRating} from './request-rating.tsx';
import type {Rating} from '../experience.ts';
import {Knowledge} from './knowledge.tsx';
import {FilePicker,encodeFile,type PickedFile} from './files.tsx';
import {AnswerInput,SubmittedAnswers} from './intake.tsx';
import {visibleQuestions,type Answer} from '../intake.ts';
import type {PortalSettings} from '../support.ts';

type Site=Pick<PortalSettings,'draftDays'|'title'|'intro'|'revision'|'accent'|'forms'|'articles'|'identityLabel'|'footer'>&{signedIn:boolean;branded:boolean};
type Draft={expires_at:string|null;id:string;revision:number;form_revision:number;topic:string;subject:string;details:string;responses:Record<string,string>;updated_at:string};
import {closureLabel,type Closure} from '../closure.ts';
type Ticket={closure_kind?:Closure|null;run:string;subject:string;state:string;topic:string;queued_at:string;respond:boolean};
type Question={id:string;question:string;answer:string|null;confirmation:boolean;verdict?:string};
type Detail=Ticket&{rating:Rating|null;links:{run:string;subject:string}[];details:string;responses:Answer[];files:{name:string;id:string;size:number;quarantined:boolean}[];node?:string;revision?:number;more:boolean;questions:Question[];
  messages:{id:string;body:string;mine:boolean;sent_at:string}[]};
const date=(iso:string)=>new Date(iso).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
function Status({item}:{item:Ticket}){
  const closed=['completed','cancelled','rejected'].includes(item.state);
  return <Badge variant="soft" color={item.state==='completed'?'success':item.closure_kind==='failed'?'error':closed?'neutral':item.respond?'warning':'neutral'}>
    {item.state==='cancelled'?closureLabel(item.closure_kind):closed?item.state:item.respond?'Reply needed':item.state==='ready'?'Received':'In progress'}</Badge>;
}
function Finder(){
  const [name,set]=useState(''),[error,warn]=useState(false);
  return <div className="finder stack"><p className="eyebrow">Customer support</p><h1>Find your support portal</h1>
    <p>Enter the support link or short name your organization gave you. Ask their team for the address if you don&apos;t have it.</p>
    <form className="stack" onSubmit={e=>{
      e.preventDefault();
      const slug=name.trim().toLowerCase().replace(location.origin+'/support/','').replace(/^\/support\//,'').replace(/\/$/,'');
      if(!/^[a-z0-9-]{3,40}$/.test(slug))return warn(true);
      location.assign('/support/'+slug);
    }}><label>Support address<Input required placeholder="your-organization" value={name} onChange={e=>set(e.target.value)}/></label>
      {error&&<Alert color="error">Check the address or short name.</Alert>}
      <Button type="submit" color="primary">Open portal <ArrowRight size={18}/></Button></form></div>;
}

export function Support({slug}:{slug?:string}){
  return <main className="wrap portal">{slug?<Portal slug={slug}/>:<Finder/>}</main>;
}
function Portal({slug}:{slug:string}){
  const [drafts,setDrafts]=useState<Draft[]>([]),[draft,resume]=useState<Draft>(),[discard,confirmDiscard]=useState('');
  const [term,search]=useState(''),[filter,selectFilter]=useState('all');
  const [responses,respond]=useState<Record<string,string>>({});
  const [files,pick]=useState<PickedFile[]>([]);
  const [site,setSite]=useState<Site>(),[busy,lock]=useState(false),[error,warn]=useState('');
  const [email,setEmail]=useState(''),[code,setCode]=useState(''),[sent,challenge]=useState(false);
  const [items,list]=useState<Ticket[]>([]),[ticket,show]=useState<Detail>(),[page,turn]=useState(0);
  const [topic,choose]=useState(''),[nonce,renew]=useState<string>(()=>crypto.randomUUID()),[notice,inform]=useState('');
  async function call<T>(action:string,data?:object):Promise<T>{
    const r=await fetch('/api/support/'+slug+'/'+action,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{});
    const value=await r.json();
    if(!r.ok){
      if(r.status===401||r.status===403||r.status===404){list([]);show(undefined);setSite(undefined);}
      throw Error(value.error);
    }
    return value;
  }
  async function act(task:()=>Promise<void>){
    if(busy)return;
    lock(true);warn('');inform('');
    try{await task();}catch(e){warn((e as Error).message);}finally{lock(false);}
  }
  async function load(requestedTopic=''){
    const info=await call<Site>('site');
    document.title=info.title+' | NounIQ support';
    document.documentElement.dataset.accent=info.accent;
    const [tickets,saved]=info.signedIn?await Promise.all([call<Ticket[]>('tickets',{}),call<Draft[]>('drafts',{})]):[[],[]];
    // Commit session and private data together. A signed-in form must never
    // mount blank while we are still finding a customer's existing draft.
    setSite(info);
    list(tickets);setDrafts(saved);resume(undefined);confirmDiscard('');search('');selectFilter('all');
    show(undefined);choose('');respond({});pick([]);challenge(false);setCode('');
    if(requestedTopic&&info.signedIn&&info.forms.some(f=>f.topic===requestedTopic))
      start(requestedTopic,saved.find(d=>d.topic===requestedTopic&&d.form_revision===info.revision));
  }
  useEffect(()=>{void act(load);},[]);
  useEffect(()=>{
    if(sent)document.querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')?.focus();
    else if(ticket||topic)document.getElementById('support-task')?.focus();
  },[sent,ticket?.run,topic,site?.signedIn]);
  async function open(run:string,n=0){
    show(await call<Detail>('ticket',{run,page:n}));turn(n);choose('');respond({});pick([]);
  }
  const send=async()=>{
    await call('code',{email});challenge(true);setCode('');inform('Code sent. Check your inbox.');
  };
  function submit(e:FormEvent<HTMLFormElement>,action:string,extra:object){
    e.preventDefault();
    const form=e.currentTarget;
    const data=Object.fromEntries(new FormData(form));
    void act(async()=>{
      const upload=action==='submit'?{responses,files:await Promise.all(files.map(encodeFile))}:
        action==='attach'?{file:await encodeFile(files[0])}:{};
      const result=await call<Detail>(action,{...data,id:nonce,...extra,...upload});
      if(action==='attach')pick([]);
      if(action==='submit'){setDrafts(current=>current.filter(d=>d.id!==nonce));resume(undefined);}
      renew(crypto.randomUUID());form.reset();
      if(action==='submit'||action==='follow'){await open(result.run);inform('Ticket submitted.');}
      else{show(result);turn(0);inform(action==='attach'?'File attached.':'Reply sent.');}
    });
  }
  function start(topic:string,saved?:Draft){
    choose(topic);show(undefined);resume(saved);respond(saved?.responses??{});pick([]);renew(saved?.id??crypto.randomUUID());warn('');inform('');
  }
  const matches=items.filter(t=>{
    const closed=['cancelled','completed','rejected'].includes(t.state);
    return (filter==='all'||(filter==='reply'?t.respond&&!closed:filter==='closed'?closed:filter==='open'?!closed:t.closure_kind===filter))&&
      [t.run,t.topic,t.subject].join(' ').toLowerCase().includes(term.trim().toLowerCase());
  });
  const selected=site?.forms.find(f=>f.topic===topic);
  const feedback=<>{error&&<Alert color="error">{error}</Alert>}{notice&&<p role="status">{notice}</p>}</>;
  if(!site)return <section className="finder stack"><h1>Customer support</h1>{feedback}
    {error?<><Button onClick={()=>void act(load)}>Try again</Button><a href="/support">Find another portal</a></>:<p>Loading portal...</p>}</section>;
  return <><section className="portal-title">
    <div className="bar"><p className="eyebrow"><LifeBuoy size={18}/> Customer support</p>
      {site.signedIn&&<Button variant="outline" disabled={busy} onClick={()=>void act(async()=>{
        await call('logout',{});location.reload();
      })}>Sign out</Button>}</div>
    {site.branded&&<img className="portal-mark" src={'/api/support/'+slug+'/logo'} alt={site.identityLabel||site.title}/>}
    {site.identityLabel&&<strong className="org-name">{site.identityLabel}</strong>}
    <h1>{site.title}</h1><p>{site.intro}</p>
  </section>
  {site.articles?.length?<div className="bar">
    <a href="#knowledge">Browse help articles</a>
    {site.articles.length===1&&!site.signedIn&&!topic&&<a href={'#article-'+site.articles[0].id}>{site.articles[0].title}</a>}
  </div>:null}
  <div className="support-grid" id="contact-support">
    <aside className="stack"><h2>How can we help?</h2>
      {site.forms.map(f=><Button variant={topic===f.topic?'soft':'outline'} color="primary" key={f.topic} disabled={busy}
        onClick={()=>{if(topic!==f.topic)start(f.topic,drafts.find(d=>d.topic===f.topic&&d.form_revision===site.revision));}}>
        <Plus size={18}/>{f.topic}</Button>)}
      <Button disabled={busy} variant="ghost" onClick={()=>void act(async()=>{await load();requestAnimationFrame(()=>document.getElementById("support-task")?.focus());})}>My tickets <ArrowRight size={16}/></Button>
      <a href={(document.querySelector<HTMLMetaElement>('meta[name="platform"]')?.content??'')+'/support'}>Find another portal</a>
    </aside>
    <Card><CardBody><div id="support-task" tabIndex={-1} className="stack" aria-busy={busy}>{feedback}
      {!site.signedIn?<><h2>{topic||'Submit or track a ticket'}</h2>
        <p>Verify your email to keep your tickets private. You won&apos;t need a workspace account.</p>
        <form className="stack" onSubmit={e=>{e.preventDefault();void act(sent?async()=>{
          await call('verify',{email,code});
          try{await load(topic);}catch(e){setSite(undefined);throw e;}
        }:send);}}>
          <label>Email address<Input type="email" autoComplete="email" required readOnly={sent} value={email} onChange={e=>setEmail(e.target.value)}/></label>
          {sent&&<><label>Verification code<Input autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{8}" required maxLength={8}
            value={code} onChange={e=>setCode(e.target.value)}/></label><small>Use the latest eight-digit code within 10 minutes.</small></>}
          <Button type="submit" color="primary" disabled={busy}><MailCheck size={18}/>{sent?'Verify email':'Send verification code'}</Button>
          {sent&&<div className="bar"><Button type="button" disabled={busy} variant="ghost" onClick={()=>void act(send)}>Resend code</Button>
            <Button type="button" disabled={busy} variant="ghost" onClick={()=>{challenge(false);setCode('');inform('');warn('');}}>Change email</Button></div>}
        </form></>:
      selected?<form key={nonce} className="stack" onSubmit={e=>submit(e,'submit',{revision:site.revision,topic,draftRevision:draft?.revision})}>
        <h2>{topic}</h2><label>Subject<Input name="subject" defaultValue={draft?.subject} disabled={busy} required maxLength={120}/></label>
        <label>{selected.prompt}<Textarea name="details" defaultValue={draft?.details} disabled={busy} required maxLength={760} rows={6}/></label>
        {visibleQuestions(selected.questions??[],responses).map(q=><AnswerInput key={q.id} q={q} value={responses[q.id]??''} change={value=>respond({...responses,[q.id]:value})}/>)}
        <FilePicker multiple change={pick} disabled={busy}/>
        <small>Do not include passwords or other secrets. Drafts save your answers only. Attach files when you submit.</small>
        {site.draftDays&&<small>Drafts expire {site.draftDays} days after the last save.</small>}
        <Button type="button" variant="outline" disabled={busy} onClick={e=>{
          const form=e.currentTarget.closest('form')!;
          const values=Object.fromEntries(new FormData(form));
          void act(async()=>{
            await call('save-draft',{...values,id:nonce,revision:site.revision,draftRevision:draft?.revision??0,topic,responses});
            await load();inform('Draft saved. Attach files when you submit.');
          });
        }}>Save draft</Button>
        <Button type="submit" color="primary" disabled={busy}>Submit ticket</Button></form>:
      ticket?<div className="stack" key={ticket.run}>
        <div className="bar"><Button variant="ghost" disabled={busy} onClick={()=>void act(load)}><ArrowLeft size={16}/>All tickets</Button>
          <Button variant="outline" disabled={busy} onClick={()=>void act(()=>open(ticket.run))}><RefreshCw size={16}/>Refresh</Button></div>
        <h2>{ticket.subject}</h2>
        <div className="bar"><small>#{ticket.run.slice(0,8)} &middot; {date(ticket.queued_at)}</small>
          <Status item={{...ticket,respond:ticket.questions.some(q=>!q.answer)}}/></div>
        <p className="copy">{ticket.details}</p>
        {ticket.links.map(l=><Button key={l.run} variant="link" onClick={()=>void act(()=>open(l.run))}>Related ticket - {l.subject}</Button>)}
        {['completed','rejected','cancelled'].includes(ticket.state)&&<RequestRating disabled={busy} value={ticket.rating} save={async input=>{
          lock(true);
          try{
            const rating=await call<Rating>('rate',{run:ticket.run,...input});
            show({...ticket,rating});return rating;
          }finally{lock(false);}
        }}/>}
        {['completed','rejected','cancelled'].includes(ticket.state)&&<form className="stack" onSubmit={e=>submit(e,'follow',{run:ticket.run})}>
          <label>Still need help? Describe what remains<Textarea name="details" required maxLength={760}/></label>
          <Button type="submit" disabled={busy}>Create follow-up</Button>
        </form>}
        <SubmittedAnswers answers={ticket.responses}/>
        <h3>Attachments</h3>
        {!ticket.files.length&&<small>No attachments yet.</small>}
        {ticket.files.map(f=>f.quarantined?<strong key={f.id}>{f.name} - Quarantined</strong>:<a key={f.id} href={'/api/support/'+slug+'/files/'+ticket.run+'/'+f.id} download>{f.name} ({Math.ceil(f.size/1024)} KiB)</a>)}
        {ticket.files.length<5&&['ready','waiting'].includes(ticket.state)&&<form className="stack" onSubmit={e=>submit(e,'attach',{run:ticket.run})}>
          <FilePicker change={pick} disabled={busy}/><Button type="submit" variant="outline" disabled={!files.length||busy}>Attach file</Button>
        </form>}
        {ticket.questions.map(q=><section key={q.id} className="stack question">
          <h3>{q.confirmation?'Confirm the resolution':'Support asked'}</h3><p className="copy">{q.question}</p>
          {q.answer?<p className="copy"><strong>Your reply {q.verdict==='confirmed'?'(confirmed)':q.verdict?'(needs work)':''}</strong> {q.answer}</p>:
            <form className="stack" onSubmit={e=>submit(e,'answer',{run:ticket.run,id:q.id})}>
              {q.confirmation&&<label>Was this resolved?<NativeSelect name="verdict" required defaultValue=""><option value="">Choose an outcome</option>
                <option value="confirmed">Yes, resolved</option><option value="needs_work">No, I still need help</option></NativeSelect></label>}
              <label>Your reply<Textarea required name="answer" maxLength={1000}/></label>
              <Button color="primary" type="submit" disabled={busy}>Send reply</Button>
            </form>}
        </section>)}
        <h3>Conversation</h3>
        {ticket.messages.map(m=><div className="message" key={m.id}><small>{m.mine?'You':'Support'} &middot; {date(m.sent_at)}</small><p className="copy">{m.body}</p></div>)}
        <div className="bar">{ticket.more&&<Button disabled={busy} variant="outline" onClick={()=>void act(()=>open(ticket.run,page+1))}>Older messages</Button>}
          {page>0&&<Button disabled={busy} variant="outline" onClick={()=>void act(()=>open(ticket.run,page-1))}>Newer messages</Button>}</div>
        {ticket.revision?<form className="stack" onSubmit={e=>submit(e,'message',{run:ticket.run,node:ticket.node,revision:ticket.revision})}>
          <label>Message support<Textarea required name="body" maxLength={1000}/></label>
          <Button disabled={busy} type="submit" color="primary">Send message</Button>
        </form>:<p>{['ready','waiting'].includes(ticket.state)?'You can message support once someone picks up your ticket.':'This ticket is closed.'}</p>}
      </div>:<>
        <div className="bar"><h2>My tickets</h2><Button disabled={busy} variant="outline" onClick={()=>void act(load)}><RefreshCw size={16}/>Refresh</Button></div>
        {drafts.length>0&&<section className="stack" aria-label="Saved drafts"><h3>Saved drafts</h3>
          {drafts.map(d=><article className="ticket stack" key={d.id}>
            <strong>{d.subject||d.topic}</strong><small>{d.topic} / {date(d.updated_at)}</small>
            {d.expires_at&&<small>Expires {date(d.expires_at)}</small>}
            {d.form_revision===site.revision?<Button variant="outline" disabled={busy} onClick={()=>start(d.topic,d)}>Resume draft</Button>:
              <><p>This form changed. Start a new ticket and review the current questions.</p>
                <p className="copy">{d.details}</p>{Object.values(d.responses).map((v,i)=><p key={i} className="copy">{v}</p>)}</>}
            {discard!==d.id?<Button variant="ghost" disabled={busy} onClick={()=>confirmDiscard(d.id)}>Discard draft</Button>:
              <div className="bar"><Button disabled={busy} color="error" onClick={()=>void act(async()=>{
                await call('discard-draft',{id:d.id,draftRevision:d.revision});await load();inform('Draft discarded.');
              })}>Confirm discard</Button><Button variant="ghost" disabled={busy} onClick={()=>confirmDiscard('')}>Keep draft</Button></div>}
          </article>)}
        </section>}
        {!!items.length&&<><label>Search tickets<Input type="search" placeholder="Subject, topic or reference" value={term} onChange={e=>search(e.target.value)}/></label>
          <label>Ticket status<NativeSelect value={filter} onChange={e=>selectFilter(e.target.value)}>
            <option value="all">All tickets</option><option value="open">Open</option>
            <option value="reply">Needs my reply</option><option value="closed">Closed</option>
            <option value="failed">Failed fulfillment</option><option value="no_reply">Closed without reply</option>
          </NativeSelect></label>
          {!matches.length&&<p>No tickets match your search.</p>}
          {(term||filter!=='all')&&<Button variant="ghost" onClick={()=>{search('');selectFilter('all');}}>Clear ticket filters</Button>}
        </>}
        {!items.length&&<p>No tickets yet. Choose a topic to send your first request.</p>}
        {matches.map(item=><article className="ticket stack" key={item.run}>
          <div className="bar"><small>{item.topic}</small><Status item={item}/></div>
          <h3>{item.subject}</h3><div className="bar"><small>#{item.run.slice(0,8)} &middot; {date(item.queued_at)}</small>
            <Button variant="outline" color="primary" disabled={busy} onClick={()=>void act(()=>open(item.run))}>View ticket</Button>
          </div></article>)}
      </>}
    </div></CardBody></Card>
  </div><Knowledge articles={site.articles??[]}/>{site.footer&&<p className="portal-footer">{site.footer}</p>}</>;
}
