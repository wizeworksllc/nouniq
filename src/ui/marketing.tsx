import {useState,type FormEvent,type ReactNode} from 'react';
import {Alert,Button,Card,CardBody,Input,NativeSelect,SearchInput,Textarea} from '@wizeworks/silicaui-react';
import {ArrowRight,BookOpen,Building2,CheckCircle2,ClipboardCheck,Headphones,Layers,Monitor,Users,Workflow} from 'lucide-react';

export const pages:Record<string,string>={'/product':'Product','/solutions':'Solutions','/pricing':'Pricing','/docs':'Documentation','/contact':'Contact'};

function Intro({title,children}:{title:string;children:ReactNode}){
  return <div className="page-intro"><p className="eyebrow">{pages[location.pathname]}</p><h1>{title}</h1><p className="lede">{children}</p></div>;
}
function Invite(){
  return <section className="band"><div className="wrap bar"><h2>Start with one real request.</h2>
    <a href="/signup">Create your workspace <ArrowRight size={19}/></a></div></section>;
}
function Product({tour}:{tour:ReactNode}){
  return <><div className="hero"><div className="wrap split">
    <section><Intro title="One request, from intake to outcome.">Give the requester a clear answer and the team a record of who did what. Try the handoff with an example on this page.</Intro>
      <a href="/contact?topic=tour" className="btn btn-primary">Request a product tour <ArrowRight size={18}/></a>
    </section>{tour}</div></div>
    <section className="wrap block"><p className="eyebrow">Inside the workspace</p><h2>Build a process your team can follow.</h2>
    <div className="features">{[
      [Layers,'Service catalog','Publish services for employees. Collect the right details with required fields, conditional questions and file uploads.','intake'],
      [Workflow,'Workflow builder','Connect approvals, tasks and decisions. Validate the steps, simulate an outcome and publish a version.','workflows'],
      [ClipboardCheck,'My work','Take a team task, ask for missing information and record the outcome. Hand the work to another provider when needed.','queues'],
      [Monitor,'Asset records','Track equipment, locations and assigned custodians. Start a request from the record and follow its history.','assets'],
      [Headphones,'Customer support','Publish articles and support forms on a branded site. Let customers check tickets with their email address.','portal'],
      [CheckCircle2,'Operations','Follow active assignments and overdue steps. Use service reports to see where work is waiting.','operations']
    ].map(([Icon,title,copy,guide])=><article className="feature" key={String(guide)}><Icon aria-hidden="true"/><h3>{String(title)}</h3>
      <p>{String(copy)}</p><a href={'/docs#'+guide}>{String(title)} guide <ArrowRight size={16}/></a></article>)}</div></section><Invite/></>;
}

const teams=[
  {name:'IT services',icon:Monitor,title:'Get the right access to a new colleague.',intro:'A designer needs a license before their first project. IT needs a business reason, approval and a record of the handoff.',
    steps:['Ask which application and access level the designer needs.','Send the request to a manager for a decision.','Assign setup to IT and ask the designer to confirm access.'],guide:'workflows'},
  {name:'People operations',icon:Users,title:'Coordinate a first day across teams.',intro:'A new employee needs a laptop, an account and a place to work. Give each department its own assignment.',
    steps:['Collect the start date, location and hiring manager.','Start related requests for IT and facilities.','Check the remaining assignments before confirming onboarding.'],guide:'queues'},
  {name:'Facilities',icon:Building2,title:'Take a repair from report to resolution.',intro:'The conference room display has stopped working. Connect the initial report to the room and give the technician the details.',
    steps:['Start the request from Places and attach a photo.','Assign the repair to an available technician.','Ask the requester to test the display before closure.'],guide:'assets'},
  {name:'Customer support',icon:Headphones,title:'Give customers a place to come back to.',intro:'A customer needs help with an export. Show them relevant instructions, then keep follow-up on a single ticket.',
    steps:['Publish an article with the troubleshooting steps.','Route the report and its attachment to the right provider.','Share progress and ask the customer to confirm the fix.'],guide:'portal'}
];
function Solutions(){
  const [active,set]=useState(0);
  const team=teams[active];
  return <><section className="wrap block"><Intro title="How does your team work?">Choose a department to see how a common request moves through NounIQ.</Intro>
    <div className="guide-grid"><div className="stack">{teams.map(({name,icon:Icon},i)=>
      <Button key={name} aria-pressed={active===i} variant={active===i?undefined:'outline'} color="primary" onClick={()=>set(i)}><Icon size={20}/>{name}</Button>)}</div>
      <Card><CardBody><div className="stack" aria-live="polite"><p className="eyebrow">{team.name}</p><h2>{team.title}</h2><p>{team.intro}</p>
        <ol className="steps">{team.steps.map(step=><li key={step}>{step}</li>)}</ol>
        <a href={'/docs#'+team.guide}>Read the setup guide <ArrowRight size={16}/></a></div></CardBody></Card>
    </div></section><Invite/></>;
}

function Pricing(){
  const [team,size]=useState('1 to 10'),[volume,requests]=useState('Under 500');
  const query=new URLSearchParams({topic:'pricing',team,volume});
  return <section className="wrap split block">
    <div><Intro title="Plan for the work you handle.">Public rates have not been set. Tell us who handles requests and how much work comes in so we can discuss pricing for your organization.</Intro>
      <a href="/product">Explore the product <ArrowRight size={18}/></a></div>
    <Card><CardBody><div className="stack"><h2>Describe your team</h2>
      <label>People handling requests<NativeSelect value={team} onChange={e=>size(e.target.value)}>
        {['1 to 10','11 to 50','51 to 200','More than 200'].map(s=><option key={s}>{s}</option>)}</NativeSelect></label>
      <label>Monthly requests<NativeSelect value={volume} onChange={e=>requests(e.target.value)}>
        {['Under 500','500 to 2,000','2,001 to 10,000','Over 10,000','Unsure'].map(s=><option key={s}>{s}</option>)}</NativeSelect></label>
      <small>You can review these details before sending. No payment is collected.</small>
      <a className="btn btn-primary" href={'/contact?'+query}>Request pricing <ArrowRight size={18}/></a>
    </div></CardBody></Card>
  </section>;
}

const guides=[
  ['start','Create a workspace','Create an account and sign in. Choose Create workspace and give your organization a name.',
    'Open People to invite teammates. A requester submits work, a provider handles tasks and a manager reviews decisions.',
    'Use separate accounts for the person requesting a service and the person approving it.'],
  ['workflows','Publish a workflow','Open Workflows and create a workflow. Begin with a template or add a task to the start step.',
    'Choose a provider or a queue for each task. Connect every path to an outcome, including the declined path for approvals.',
    'Validate the workflow. Save the draft and use the test run to check decisions. Publish when each outcome looks right. Existing runs keep their version.'],
  ['intake','Request a service','Open New Request and choose Request a service. For a specific asset or place, choose the corresponding request type instead.',
    'Choose a service, answer its questions and add any supporting files. Text, PDF, PNG and JPEG files are accepted, up to 2 MiB each.',
    'Submit and open Requests to follow the status. Return here to answer questions from the assigned provider.'],
  ['queues','Work a task','Open My work to see your assignments. To take an available team task, claim it in Team queue.',
    'Use shared messages to update the requester. Use Ask requester for a required reply. Keep internal context in the handoff notes.',
    'Request resolution confirmation when the requester needs to check the result. Address any further work and complete the task.'],
  ['assets','Work with assets and places','Open Assets or Places and search for the equipment or location by name or reference.',
    'Switch between cards and table view to compare records. Use the request action on the relevant record.',
    'Describe the issue, attach supporting evidence and submit. Track the request in Requests.'],
  ['operations','Review work and performance','Open Reports with manager access. Check the assignment queue for work awaiting a provider.',
    'Choose a provider and include assignment instructions. Set a priority when the work needs attention.',
    'Review service performance for the date range you need. Check active work and deadlines to find items that need follow-up.'],
  ['portal','Publish customer support','Open Administration and expand Public support portal. The first save reserves the short address. Choose a title, accent and optional logo.',
    'Create topics and route each to a provider or manager triage. Add required or conditional questions. Save articles as drafts or check Publish article.',
    'Enable the portal and save. Use the share link to check the public articles and ticket forms without a workspace account.'],
  ['domain','Connect a custom domain','In Public support portal, enter a hostname such as help.example.com. Save the settings to generate your verification value.',
    'Add the displayed TXT record to DNS and choose Verify domain. For local testing choose Use local preview domain, save and verify.',
    'For an external host, arrange DNS routing and HTTPS separately. Clearing the domain and saving disconnects the hostname. The original support link remains available.'],
  ['tickets','Track a support ticket','Open the support address your organization provided. Search the knowledge base or choose a topic.',
    'Verify your email with the most recent eight-digit code. The code is valid for ten minutes. Select My tickets to see previous requests for that address.',
    'Open a ticket and refresh to see updates. Answer questions, attach a file, or let the provider know if the proposed fix worked.']
];
function Documentation(){
  const [term,set]=useState('');
  const visible=guides.filter(g=>g.join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  return <section className="wrap block"><Intro title="NounIQ guides">Set up a workspace, publish a service or check on a request.</Intro>
    <div className="guide-grid">
      <div className="stack guide-index"><SearchInput aria-label="Search guides" value={term} onValueChange={set} placeholder="Search guides"/>
        {visible.map(([id,title])=><a href={'#'+id} key={id}><BookOpen size={16}/>{title}</a>)}</div>
      <div className="stack">{!visible.length&&<><p role="status">No guides match your search.</p><Button onClick={()=>set('')}>Show all guides</Button></>}
        {visible.map(([id,title,...steps])=><article key={id} id={id} className="guide stack">
          <h2>{title}</h2><ol className="steps">{steps.map(step=><li key={step}>{step}</li>)}</ol>
          <a href={id==='tickets'?'/support':id==='start'?'/signup':'/workspace'}>{id==='tickets'?'Find your portal':id==='start'?'Create an account':'Open workspace'} <ArrowRight size={16}/></a>
        </article>)}
      </div>
    </div></section>;
}
function Contact(){
  const query=new URLSearchParams(location.search),pricing=query.get('topic')==='pricing';
  const message=pricing&&query.has('team')&&query.has('volume')?'We have '+query.get('team')+' people handling requests. Our monthly request range is '+query.get('volume')+'. Please share pricing information.':'';
  const [reference,done]=useState(''),[error,warn]=useState(''),[busy,lock]=useState(false);
  async function send(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    lock(true);warn('');
    try{
      const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});
      const value=await response.json();
      if(!response.ok)throw Error(value.error);
      done(value.reference);
    }catch(e){warn((e as Error).message);}finally{lock(false);}
  }
  return <section className="wrap split block">
    <div><Intro title="Talk to NounIQ">Ask about pricing, request a tour or tell us how your team works.</Intro>
      <h3>Need help with a ticket?</h3><p>Your organization handles service requests in its own portal.</p>
      <a href="/support">Find your support portal <ArrowRight size={18}/></a></div>
    <Card><CardBody>{reference?<div role="status" className="stack"><h2>Message received</h2><p>Keep this reference for follow-up.</p>
      <strong>{reference}</strong><Button onClick={()=>done('')}>Send another message</Button></div>:
      <form className="stack" onSubmit={send}><h2>Send a message</h2>
        <label>Topic<NativeSelect name="topic" defaultValue={pricing?'Pricing':query.get('topic')==='tour'?'Product tour':'General inquiry'}>
          <option>Pricing</option><option>Product tour</option><option>General inquiry</option></NativeSelect></label>
        <label>Name<Input name="name" required maxLength={100} autoComplete="name"/></label>
        <label>Work email<Input type="email" name="email" required maxLength={254} autoComplete="email"/></label>
        <label>Organization<Input name="organization" required maxLength={120} autoComplete="organization"/></label>
        <label>Message<Textarea rows={4} required name="message" maxLength={2000} defaultValue={message}/></label>
        {error&&<Alert color="error">{error}</Alert>}
        <Button type="submit" disabled={busy} color="primary">{busy?'Sending...':'Send message'}</Button>
      </form>}</CardBody></Card>
  </section>;
}
export function Marketing({tour}:{tour:ReactNode}){
  const path=location.pathname;
  document.title=pages[path]+' | NounIQ';
  return <main className="marketing">{path==='/product'?<Product tour={tour}/>:path==='/solutions'?<Solutions/>:
    path==='/pricing'?<Pricing/>:path==='/docs'?<Documentation/>:<Contact/>}</main>;
}
