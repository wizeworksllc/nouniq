import {Alert,Button,Fieldset,FieldsetLegend,Input,NativeSelect,Radio,SearchInput,Textarea} from '@wizeworks/silicaui-react';
import {ArrowRight,Box,Building2,Check,CircleCheck,Headphones,History,Hourglass,Inbox,Laptop,Layers,Monitor,PackageCheck,Route,UserRound,Users,Wrench,type LucideIcon} from 'lucide-react';
import {useEffect,useState,type FormEvent,type ReactNode} from 'react';
import {Face,field,LinkButton,Pair,Shape} from './parts.tsx';
import {Pretend,StartBand,Token} from './site.tsx';

function Title({children,lead,width='max-w-[15ch]'}:{children:ReactNode;lead?:string;width?:string}){
  return <><h1 className={'m-0 text-display font-bold text-balance '+width}>{children}</h1>{lead&&<p className="mt-5 mb-0 max-w-[46ch] text-lead text-muted">{lead}</p>}</>;
}

// Product: one request, five steps, one picture for each.
const Picture=({children}:{children:ReactNode})=><div className="flex w-full max-w-140 flex-col gap-4.5 rounded-box bg-base-200 p-panel text-base-content">{children}</div>;
const Says=({children}:{children:ReactNode})=><strong className="text-sheet">{children}</strong>;
const Todo=({done,children}:{done?:boolean;children:ReactNode})=><li className={'flex items-center gap-3 '+(done?'text-muted':'')}><span className={'inline-flex size-6 flex-none items-center justify-center rounded-md '+(done?'bg-primary text-primary-content':'border-2 border-line')}>{done&&<Check size={15} strokeWidth={3} aria-label="Done"/>}</span>{children}</li>;
const walk:{Icon:LucideIcon;title:string;detail:string;paint:string;picture:ReactNode}[]=[
  {Icon:UserRound,title:'Maya asks',detail:'Maya types it the way people talk. NounIQ asks only what it needs.',paint:'bg-night',picture:<><Says>What do you need?</Says><p className="m-0 rounded-2xl border-2 border-base-content bg-base-100 px-4.5 py-3.5 text-lg">my laptop is too slow for video</p><Pair shape={<Shape noun="thing"><Laptop/></Shape>} label="A faster laptop" value="Maya, Denver floor 3. We know this already."/><div><Pretend>Ask for this</Pretend></div></>},
  {Icon:CircleCheck,title:'Elena decides',detail:'Elena sees the price, the rule and the reason on one card.',paint:'bg-warning',picture:<><Pair shape={<Face name="Maya Okafor"/>} label="Maya needs a laptop" value="$1,899, above the $1,500 limit"/><p className="m-0 text-lg">“Video projects stop and start on my old one.”</p><p className="m-0 rounded-2xl bg-note px-4 py-3.5">Maya’s laptop is 4 years and 9 months old.</p><div className="flex flex-wrap gap-2.5"><Pretend>Yes</Pretend><Pretend plain>No, say why</Pretend></div></>},
  {Icon:Wrench,title:'Theo does it',detail:'Theo gets one next step, not a form with forty fields.',paint:'bg-primary',picture:<><Says>Put Maya’s apps on it</Says><ul className="m-0 flex list-none flex-col gap-3 p-0"><Todo done>Take one from the shelf</Todo><Todo done>Scan the number</Todo><Todo>Put the apps on it</Todo><Todo>Send it to floor 3</Todo></ul><div><Pretend>Apps are on it</Pretend></div></>},
  {Icon:PackageCheck,title:'Maya says it works',detail:'The request stays open until the person has what they need.',paint:'bg-night',picture:<><Pair shape={<Shape noun="thing"><Laptop/></Shape>} label="Your laptop is here" value="At your desk, Tuesday 10:15 AM"/><Says>Does it work?</Says><div className="flex flex-wrap gap-2.5"><Pretend>Yes, it works</Pretend><Pretend plain>No, something is wrong</Pretend></div></>},
  {Icon:Hourglass,title:'You fix the slow part',detail:'See where requests wait. Change the rule in a sentence.',paint:'bg-secondary',picture:<><Says>Laptops wait 4.3 days for a yes.</Says><div role="img" aria-label="1.1 days of work, 4.3 days of waiting" className="flex h-6.5 gap-0.5"><span className="w-1/5 rounded-l-sm bg-primary"/><span className="flex-1 rounded-r-sm bg-warning"/></div><p className="m-0 flex flex-wrap justify-between gap-x-4 text-sm"><span>Work, 1.1 days</span><span>Waiting, 4.3 days</span></p><p className="m-0 text-lg leading-loose">If it costs more than <Token>$1,500</Token>, a manager decides.</p></>}
];
const inTheBox:[LucideIcon,string,string,string][]=[[Layers,'A list of what people can ask for','The right questions, with files and photos.','intake'],[Route,'A builder that reads like a sentence','Test it before you make it live.','workflows'],[Inbox,'One queue for the team','Take a job, ask a question, hand it over.','queues'],
  [Box,'Records of people, places and things','Open a thing and see its whole story.','assets'],[Headphones,'A support page for your customers','They sign in with a code from their email.','portal'],[History,'A list of who changed what','Nobody can edit it.','operations']];
function Product(){
  const [on,set]=useState(0);
  return <><section className="px-page py-10 md:py-14"><Title width="max-w-[17ch]" lead="Follow a laptop through five hands. Tap a step.">One request, from “I&nbsp;need” to “I&nbsp;have&nbsp;it”.</Title></section>
    <section aria-label="Follow a request" className="px-page pb-section"><div className="grid overflow-hidden rounded-box bg-base-100 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"><div role="group" aria-label="Steps" className="flex min-w-0 flex-col gap-1.5 p-3 md:p-4.5">{walk.map(({title,detail},i)=>
        <Button key={title} variant={on===i?'solid':'ghost'} color={on===i?'shell':undefined} aria-pressed={on===i} onClick={()=>set(i)} className="flex h-auto flex-auto items-center justify-start gap-4.5 rounded-2xl px-4.5 py-3.5 text-left leading-snug font-normal whitespace-normal"><span className="w-6 flex-none text-section font-bold" aria-hidden="true">{i+1}</span>
          <span><span className="block text-ask font-semibold">{title}</span>{on===i&&<span className="block pt-1 text-muted">{detail}</span>}</span></Button>)}</div>
      <div aria-live="polite" className={'flex min-w-0 items-center justify-center p-[clamp(1.25rem,4vw,3.5rem)] lg:min-h-130 '+walk[on].paint}><Picture>{walk[on].picture}</Picture></div></div></section>
    <section className="grid gap-x-18 gap-y-7 px-page pb-section lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]"><h2 className="m-0 text-title">What is in the box</h2><ul className="m-0 list-none p-0">{inTheBox.map(([Icon,title,detail,guide],i)=><li key={title} className={i?'border-t border-base-300':''}>
      <a href={'/docs#'+guide} className="flex min-h-20 items-center gap-5 py-3 text-base-content no-underline"><Icon size={26} className="flex-none text-primary" aria-hidden="true"/><span className="flex-1"><span className="block text-ask font-semibold">{title}</span><span className="text-muted">{detail}</span></span><ArrowRight size={20} className="flex-none text-muted" aria-hidden="true"/></a></li>)}</ul></section><StartBand/></>;
}

// Your team: the panel takes the color of the noun.
const teams:{name:string;Icon:LucideIcon;paint:string;dot:string;title:string;lead:string;steps:string[]}[]=[
  {name:'IT',Icon:Monitor,paint:'bg-night text-white',dot:'bg-white text-night',title:'Give a new colleague the right access.',lead:'A designer needs an app before the first project.',steps:['Ask which app, and why','Elena says yes or no','IT gives access','The designer opens it']},
  {name:'People team',Icon:Users,paint:'bg-secondary text-white',dot:'bg-white text-secondary',title:'Make the first day work.',lead:'Jonah needs a laptop, an account and a desk by January 4.',steps:['Tell us the name, date and place','IT and facilities start at the same time','You see what is missing','Jonah walks in']},
  {name:'Facilities',Icon:Building2,paint:'bg-primary text-white',dot:'bg-white text-primary',title:'Fix it, and say when.',lead:'The screen in room 4B is dark. Lena sends a photo from the room.',steps:['Choose the room, add the photo','Sam picks a time','Sam fixes it','Lena tries the screen']},
  {name:'Customer support',Icon:Headphones,paint:'bg-warning text-[#1b252d]',dot:'bg-[#1b252d] text-white',title:'One place for every question.',lead:'Two boxes are missing from a shop’s order.',steps:['The shop reads a guide, or asks','The right person gets it','Both see the same messages','The shop says it is solved']}
];
function Teams(){
  const [on,set]=useState(0),t=teams[on];
  return <><section className="px-page pt-10 pb-8 md:pt-14 md:pb-10"><Title width="max-w-[14ch]">What does your team do?</Title><div role="group" aria-label="Team" className="flex flex-wrap gap-2.5 pt-7 md:pt-8.5">{teams.map(({name,Icon},i)=>
      <Button key={name} size="lg" variant={on===i?'solid':'outline'} color={on===i?'neutral':undefined} className={on===i?'':'bg-base-100'} aria-pressed={on===i} onClick={()=>set(i)}><Icon size={22}/>{name}</Button>)}</div></section>
    <section aria-live="polite" className="px-page pb-section"><div className={'flex flex-col justify-between gap-[clamp(2.5rem,6vw,5.5rem)] rounded-box p-[clamp(1.5rem,5vw,4.5rem)] lg:min-h-118 '+t.paint}><div className="flex flex-wrap items-end gap-x-16 gap-y-5"><h2 className="m-0 max-w-[16ch] flex-[2_1_min(32rem,100%)] text-shout text-balance">{t.title}</h2><p className="m-0 flex-[1_1_17rem] text-ask">{t.lead}</p></div>
      <ol className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-4">{t.steps.map((step,i)=><li key={step} className="flex flex-col gap-3.5"><span className="flex items-center gap-3" aria-hidden="true"><span className={'inline-flex size-11 flex-none items-center justify-center rounded-full text-lg font-bold '+t.dot}>{i===3?<Check size={22} strokeWidth={3}/>:i+1}</span>{i<3&&<span className="h-0.5 flex-1 bg-current opacity-45"/>}</span><span className="text-ask leading-snug font-semibold">{step}</span></li>)}</ol></div></section><StartBand/></>;
}

// Price: two choices in one sentence. There is no price list, so there is no price here.
const sizes=['1 to 10','11 to 50','51 to 200','more than 200'],amounts=['under 500','500 to 2,000','2,001 to 10,000','more than 10,000','not sure how many'];
function Choice({label,value,change,options}:{label:string;value:string;change:(v:string)=>void;options:string[]}){
  return <NativeSelect aria-label={label} className="choice field-shell field-who" value={value} onChange={e=>change(e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</NativeSelect>;
}
function Price(){
  const [team,size]=useState(sizes[1]),[volume,count]=useState(amounts[1]);
  return <section className="px-page pt-10 pb-section md:pt-16"><h1 className="m-0 text-shout leading-[1.34] font-bold">We are <Choice label="People who do the work" options={sizes} value={team} change={size}/> people who help others, and we get <Choice label="Requests each month" options={amounts} value={volume} change={count}/> requests a month.</h1>
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4.5 pt-10 md:pt-12"><LinkButton color="primary" size="lg" href={'/contact?'+new URLSearchParams({topic:'pricing',team,volume})}>Ask for our price</LinkButton><p className="m-0 max-w-[52ch] flex-[1_1_18rem] text-lg text-muted">We have no price list yet. Tell us about your team and we talk about a price that fits. You pay nothing now.</p></div>
    <div className="mt-14 grid gap-x-16 gap-y-7 border-t border-base-300 pt-7 md:mt-18 md:grid-cols-3">{[['How many people do the work?','Count the people who decide, fix and deliver. Do not count the people who ask.'],['How many requests come in?','A rough number is fine. You can say that you are not sure.'],['You see it before you send it','The next page shows your answers. You can change them there.']].map(([title,detail])=>
      <div key={title}><h2 className="m-0 mb-1.5 text-section font-semibold">{title}</h2><p className="m-0 text-muted">{detail}</p></div>)}</div></section>;
}

// The address of a guide, like /docs#workflows, is in old links and in old mail. Do not change it.
const guides:{id:string;title:string;steps:string[];go?:[string,string]}[]=[
  {id:'start',title:'Create a workspace',steps:['Make an account and sign in. Give your workspace a name.','Open Settings, then Who can do what, and invite your team.','Use two people for a test: one who asks and one who decides.'],go:['/signup','Create a workspace']},
  {id:'workflows',title:'Make a workflow live',steps:['Open Workflows. Start from a ready one, or from nothing.','Read each step like a sentence. Change the words in the colored boxes.','Say what happens when somebody says no.','Try it with a test request. Then make it live. Open requests keep the old rules.']},
  {id:'intake',title:'Ask for something',steps:['Say what you need, your way.','Answer the questions. Add a photo or a file if it helps. Each file can be up to 2 MB.','Send it. Open Your requests to see who has it now.']},
  {id:'queues',title:'Do a job',steps:['Open My work. The next step is at the top.','Take a free job from Team queue when you have time.','Ask the person if something is missing. Finish when they say it works.']},
  {id:'assets',title:'Keep track of things and places',steps:['Open Things or Places and find one by name, person or number.','Open it to see its whole story.','Tap Report a problem to start a request from there.']},
  {id:'operations',title:'See what is stuck',steps:['Open What is stuck. Each card says why.','Decide, give the job to somebody, or move a date.','Open Where time goes to see the slow steps.']},
  {id:'portal',title:'Open a support page',steps:['Open Settings, then Support page for customers.','Choose a title, a color and what people can ask. You can write guides too.','Turn it on and share the address. Customers need no account.']},
  {id:'domain',title:'Use your own web address',steps:['Open Settings, then Support page for customers. Write your address, like help.example.com, and save.','Add the line that we show you to your domain settings (DNS). Then tap Check it now.','Ask the person who looks after your network to send that address to NounIQ over HTTPS, the safe kind of connection.','Your old address keeps working.']},
  {id:'tickets',title:'Follow your question as a customer',steps:['Open the support page of the company.','Type your email. We send you a code with 8 numbers.','Open your question, answer, or add a photo.'],go:['/support','Find my support page']}
];
function Guides(){
  const [term,search]=useState(''),[hash,move]=useState(location.hash.slice(1));
  useEffect(()=>{const look=()=>move(location.hash.slice(1));addEventListener('hashchange',look);return ()=>removeEventListener('hashchange',look);},[]);
  const found=guides.filter(g=>[g.title,...g.steps].join(' ').toLowerCase().includes(term.trim().toLowerCase())),now=found.find(g=>g.id===hash)??(term?found[0]:guides.find(g=>g.id===hash)??guides[0]);
  return <section className="px-page pt-8 pb-section md:pt-11"><div className="flex flex-wrap items-end justify-between gap-6 pb-8 md:pb-10"><Title>How do I</Title><SearchInput className="w-full sm:max-w-100" aria-label="Search the guides" placeholder="Search the guides" value={term} onValueChange={search}/></div>
    <div className="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]"><nav aria-label="Guides" className="flex min-w-0 flex-col gap-1">{found.map(g=><LinkButton key={g.id} href={'#'+g.id} variant={g===now?'solid':'ghost'} color={g===now?'neutral':undefined} aria-current={g===now?'true':undefined} className="h-auto min-h-13 justify-start rounded-2xl px-4.5 py-2 text-left text-lg whitespace-normal">{g.title}</LinkButton>)}
        {!found.length&&<p role="status" className="m-0 text-muted">No guide has these words.</p>}</nav>
      <article aria-live="polite" className="min-w-0 rounded-box bg-base-100 p-[clamp(1.5rem,4vw,3.5rem)]">{now&&<div id={now.id}><h2 className="m-0 mb-7 text-title">{now.title}</h2><ol className="m-0 flex list-none flex-col gap-5.5 p-0">{now.steps.map((s,i)=><li key={s} className="flex gap-4.5"><span aria-hidden="true" className="inline-flex size-8.5 flex-none items-center justify-center rounded-full bg-calm font-bold text-calm-content">{i+1}</span><span className="max-w-[54ch] pt-0.5 text-lg">{s}</span></li>)}</ol>
          {now.go&&<LinkButton href={now.go[0]} color="primary" className="mt-7">{now.go[1]}</LinkButton>}</div>}
        <div className={'flex flex-wrap items-center gap-x-4 gap-y-2.5 '+(now?'mt-9 border-t border-base-300 pt-5.5':'')}><span className="text-muted">Still not clear?</span><LinkButton href="/contact" variant="outline">Talk to us</LinkButton></div></article></div></section>;
}

// The server knows these names. People read the words beside them.
const topics=[['Pricing','The price'],['Product tour','Seeing it live'],['Privacy','My privacy'],['Security','A security problem'],['General inquiry','Something else']] as const;
function asked(query:URLSearchParams){
  const team=query.get('team')?.toLowerCase(),volume=query.get('volume')?.toLowerCase();
  if(query.get('topic')!=='pricing'||!team||!volume)return '';
  return 'We are '+team+' people who help others. '+(/not sure|unsure/.test(volume)?'We are not sure how many requests we get.':'We get '+volume+' requests a month.')+' What is the price?';
}
function Contact(){
  const query=new URLSearchParams(location.search),about=query.get('topic')==='pricing'?0:query.get('topic')==='tour'?1:query.get('topic')==='privacy'?2:query.get('topic')==='security'?3:4;
  const [reference,done]=useState(''),[error,warn]=useState(''),[busy,lock]=useState(false);
  async function send(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    const body=JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)));lock(true);warn('');
    try{
      const response=await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body}),value=await response.json();
      if(!response.ok)throw Error(value.error);
      done(value.reference);
    }catch(e){warn((e as Error).message);}finally{lock(false);}
  }
  const card='flex flex-col gap-5 rounded-box bg-base-100 p-[clamp(1.375rem,3vw,2.5rem)]';
  return <section className="grid items-start gap-x-20 gap-y-12 px-page pt-10 pb-section md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"><div className="flex min-w-0 flex-col gap-9"><div><Title width="max-w-[9ch]" lead="Ask about the price, see NounIQ live, or tell us how your team works.">Talk to us.</Title></div>
      <div className="flex max-w-115 flex-col items-start gap-3 rounded-box bg-calm p-5.5"><div><h2 className="m-0 text-section font-semibold">Do you follow a question already?</h2><p className="mt-1 mb-0">The company you asked has its own support page. Find it there.</p></div><LinkButton href="/support" color="paper">Find my support page</LinkButton></div></div>
    {reference?<div role="status" className={card+' items-start'}><div><h2 className="m-0 text-sheet">We have your message.</h2><p className="mt-2 mb-0">Keep this number. Use it if you write to us again.</p></div><p className="m-0 text-section font-semibold tabular-nums wrap-anywhere">{reference}</p><Button variant="outline" onClick={()=>done('')}>Write another one</Button></div>:
      <form onSubmit={send} className={'m-0 '+card}><Fieldset className="m-0 min-w-0 border-0 p-0"><FieldsetLegend className="mb-2 font-semibold">It is about</FieldsetLegend><div className="flex flex-wrap gap-2">{topics.map(([value,words],i)=><label key={value} className="inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-field bg-base-200 px-4 font-semibold"><Radio name="topic" color="primary" value={value} defaultChecked={i===about}/>{words}</label>)}</div></Fieldset>
        <div className="grid gap-4.5 sm:grid-cols-2"><label className={field}>Your name<Input name="name" required maxLength={100} autoComplete="name"/></label><label className={field}>Company<Input name="organization" required maxLength={120} autoComplete="organization"/></label></div>
        <label className={field}>Work email<Input type="email" name="email" required maxLength={254} autoComplete="email"/></label><label className={field}>Your message<Textarea className="w-full" rows={4} required name="message" maxLength={2000} defaultValue={asked(query)}/></label>
        {error&&<Alert color="alarm" role="alert" className="m-0">{error}</Alert>}<Button type="submit" size="lg" color="primary" className="self-start" disabled={busy}>{busy?'We send it…':'Send it'}</Button><p className="m-0 text-sm text-muted">We use this only to answer you. <a href="/privacy">How we keep your data</a></p></form>}</section>;
}
const views:Record<string,()=>ReactNode>={'/product':Product,'/solutions':Teams,'/pricing':Price,'/docs':Guides,'/contact':Contact};
export function Marketing({path}:{path:string}){
  const View=views[path];
  return <main><View/></main>;
}
