import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import {Badge,Button,Card,CardBody,Collapse,CollapseContent,CollapseTitle,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {ArrowRight,ArrowDown,Check,CheckCircle2,Clock3,Inbox,LifeBuoy,Route,Users,Workflow} from 'lucide-react';
import {Marketing,pages} from './marketing.tsx';
import {Support} from './support-view.tsx';

const examples=[
  {label:'IT',subject:'Access to the design library',steps:['Maya requests access','Team lead approves','IT grants access'],owner:'IT operations'},
  {label:'People',subject:'New hire starting Monday',steps:['HR starts onboarding','IT prepares a laptop','Hiring manager confirms setup'],owner:'People operations'},
  {label:'Facilities',subject:'Conference room display offline',steps:['Sam reports an issue','Facilities inspects the screen','Technician replaces the cable'],owner:'Facilities'}
];
function Tour(){
  const [index,set]=useState(0),[step,advance]=useState(1);
  const item=examples[index];
  return <section className="demo" aria-label="Interactive workflow example">
    <div className="bar"><strong><Workflow aria-hidden="true" size={20}/>Try a workflow</strong>
      <ToggleGroup color="primary" size="sm" aria-label="Example department" value={[item.label]} onValueChange={([value])=>{
        const i=examples.findIndex(e=>e.label===value);if(i>=0){set(i);advance(0);}
      }}>{examples.map(e=><ToggleGroupItem value={e.label} key={e.label}>{e.label}</ToggleGroupItem>)}</ToggleGroup></div>
    <Card><CardBody>
      <div className="bar"><small>{item.owner}</small><Badge color={step===3?'success':'neutral'} variant="soft">{step===3?'Completed':'Step '+(step+1)+' of 3'}</Badge></div>
      <h2>{item.subject}</h2>
      <ol>{item.steps.map((s,i)=><li key={s} aria-current={step===i?'step':undefined} className={step>i?'done':''}>
        <span>{step>i?<Check size={20} aria-label="Done"/>:i+1}</span>{s}</li>)}</ol>
      <div className="bar"><small aria-live="polite">{step===3?'Request fulfilled':step+' of 3 complete'}</small>
        <Button color="primary" onClick={()=>advance((step+1)%4)}>{step===3?'Restart example':'Complete step'}<ArrowRight size={16}/></Button></div>
    </CardBody></Card>
  </section>;
}
function Home(){
  return <>
    <main>
      <div className="hero"><div className="wrap split">
        <section><p className="eyebrow">Service management &amp; workflows</p>
          <h1>Every request has a <em>next step.</em></h1>
          <p className="lede">Give people one place to ask for help. Route each request to the right team, track approvals and show everyone where things stand.</p>
          <div className="links"><a className="btn btn-primary" href="/signup">Create a workspace <ArrowRight size={18}/></a>
          <a href="#product">Explore NounIQ <ArrowDown size={16}/></a></div>
        </section><Tour/>
      </div></div>
      <section className="wrap block" id="product"><p className="eyebrow">How NounIQ works</p>
        <h2>Follow the work from start to finish.</h2>
        <div className="features">{[
          [Inbox,'Collect the right details','Offer a service catalog to employees and a branded support portal to customers. Ask a different question for each topic.'],
          [Route,'Assign the next action','Build steps for approvals, tasks and follow-up. Route work to a provider, a team queue or a manager for triage.'],
          [CheckCircle2,'Close the loop','Answer questions in the ticket, confirm the resolution and see which steps are slowing the team down.']
        ].map(([Icon,title,copy])=><article key={String(title)}><Icon aria-hidden="true"/><h3>{String(title)}</h3><p>{String(copy)}</p></article>)}</div>
      </section>
      <section className="band"><div className="wrap split">
        <div><p className="eyebrow">One shared history</p><h2>Each person sees the work they own.</h2></div>
        <div className="stack">{[[Users,'Requesters','Track progress, reply to questions and confirm fixes.'],
          [Clock3,'Providers and managers','Review assignments, due dates, escalations and approvals.'],
          [Workflow,'Administrators','Publish workflow versions and configure services and support.']].map(([Icon,title,copy])=>
          <article className="role" key={String(title)}><Icon aria-hidden="true"/><div><h3>{String(title)}</h3><p>{String(copy)}</p></div></article>)}</div>
      </div></section>
      <section id="questions" className="wrap split block">
        <div><p className="eyebrow">Common questions</p><h2>Getting started</h2></div>
        <div className="stack">{[
          ['How do I set up a workspace?','Create an account, name your workspace and open Workflows. Start with a template or build your own steps, then publish a version for your team.'],
          ['Can customers request help without a workspace account?','Yes. Enable the public support portal in Administration and share its address. Customers verify their email to create tickets and read replies.'],
          ['How do I check an existing ticket?','Open your organization\'s support link and verify the same email address you used to submit it. Employees can also track internal requests in their workspace.']
        ].map(([title,copy])=><Collapse key={title}><CollapseTitle>{title}</CollapseTitle><CollapseContent><p>{copy}</p></CollapseContent></Collapse>)}</div>
      </section>
    </main>
  </>;
}
function App(){
  const path=location.pathname,slug=document.querySelector<HTMLMetaElement>('meta[name="portal"]')?.content;
  const platform=document.querySelector<HTMLMetaElement>('meta[name="platform"]')?.content??'';
  useEffect(()=>{
    if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
  },[]);
  const portal=!!slug||path.startsWith('/support');
  return <><header><nav className="wrap bar" aria-label="Main">
    <a href={platform+'/'}><img src="/branding/nouniq-horizontal-color.svg" alt="NounIQ home"/></a>
    {!portal&&<div className="links navlinks">{Object.entries(pages).map(([url,name])=>
      <a key={url} href={url} aria-current={url===path?'page':undefined}>{name}</a>)}
      <a href="/support">Support</a></div>}
    <div className="links"><a href={platform+'/login'}>{portal?'Staff sign in':'Sign in'}</a>{!portal&&<a className="btn btn-primary" href="/signup">Get started</a>}</div>
  </nav></header>{portal?<Support slug={slug||path.split('/')[2]}/>:<>
    {path==='/'?<Home/>:<Marketing tour={<Tour/>}/>}
    <footer><div className="wrap bar"><strong>NounIQ</strong><a href="/#questions">FAQ</a>
      <a href="/support"><LifeBuoy size={18}/>Find your support portal</a><a href="/login">Sign in</a></div></footer>
  </>}</>;
}
createRoot(document.getElementById('app')!).render(<App/>);
