import {Alert,Button,Fieldset,FieldsetLegend,Input,Kbd,NativeSelect,Radio,SearchInput,Textarea} from '@wizeworks/silicaui-react';
import {ArrowRight,Building2,Check,Headphones,Monitor,Play,Users,type LucideIcon} from 'lucide-react';
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {field,LinkButton} from './parts.tsx';
import {guides,groups,type Guide} from './site-guides.ts';
import {StartBand} from './site.tsx';
import {Facts,H2,Next,Part,productPages,Shot,Text,Title,type Screen} from './site-parts.tsx';
import {Fit,Moving} from './site-plain.tsx';
import {productViews} from './site-product.tsx';
import {teamViews} from './site-teams.tsx';

// Product: one request, five steps, and the screen of each person.
const walk:{title:string;detail:string;paint:string;shot:Screen;alt:string}[]=[
  {title:'Maya asks',detail:'She types it the way she would say it. NounIQ shows what fits.',paint:'bg-night',shot:'ask',alt:'Maya typed “my laptop is slow”. NounIQ shows New laptop, Report a problem, and an option to send the words as written.'},
  {title:'Elena decides',detail:'The laptop that Maya picked needs a yes. Elena gets a card with the reason on it.',paint:'bg-warning',shot:'stuck',alt:'Two cards for Elena with the buttons yes, go ahead, and no.'},
  {title:'Theo does it',detail:'The next step is open, with everything that the person wrote.',paint:'bg-primary',shot:'job',alt:'The page My work with one job open and a button to mark it done.'},
  {title:'They say it works',detail:'The request stays open until the person who asked taps yes.',paint:'bg-night',shot:'works',alt:'The question “Does it work?” with two answers.'},
  {title:'You fix the slow part',detail:'A month later you see that laptops wait 1.7 days for a yes. You change that rule.',paint:'bg-secondary',shot:'time',alt:'A chart that shows how many days each kind of request takes, and how much of it is waiting.'}
];
function Product(){
  const [on,set]=useState(0),now=walk[on];
  return <><section className="px-page py-10 md:py-14"><Title width="max-w-[17ch]" lead="Follow a laptop through five pairs of hands. These are the screens that each person sees.">One request, from “I&nbsp;need” to “I&nbsp;have&nbsp;it”</Title></section>
    <section aria-label="Follow a request" className="px-page pb-section"><div className="grid overflow-hidden rounded-box bg-base-100 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.1fr)]"><div role="group" aria-label="Steps" className="flex min-w-0 flex-col gap-1.5 p-3 md:p-4.5">{walk.map(({title,detail},i)=>
        <Button key={title} variant={on===i?'solid':'ghost'} color={on===i?'shell':undefined} aria-pressed={on===i} onClick={()=>set(i)} className="flex h-auto flex-auto items-center justify-start gap-4.5 rounded-2xl px-4.5 py-3.5 text-left leading-snug font-normal whitespace-normal"><span className="w-6 flex-none text-section font-bold" aria-hidden="true">{i+1}</span>
          <span><span className="block text-ask font-semibold">{title}</span>{on===i&&<span className="block pt-1 text-muted">{detail}</span>}</span></Button>)}</div>
      <div aria-live="polite" className={'flex min-w-0 items-center justify-center p-[clamp(1rem,3vw,2.5rem)] '+now.paint}><Shot key={now.shot} soon name={now.shot} alt={now.alt} className="w-full"/></div></div></section>
    <Part className="bg-base-100"><H2>The parts</H2><ul className="m-0 grid list-none gap-x-16 p-0 pt-6 lg:grid-cols-2">{productPages.map(({href,name,detail})=><li key={href} className="border-t border-base-300"><a href={href} className="flex min-h-24 items-center gap-5 py-5 text-base-content no-underline"><span className="min-w-0 flex-1"><span className="block text-band font-semibold">{name}</span><span className="text-muted">{detail}</span></span><ArrowRight size={22} className="flex-none text-primary" aria-hidden="true"/></a></li>)}</ul></Part>
    <Part><div className="grid gap-x-20 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"><div className="min-w-0"><H2 width="max-w-[13ch]">Four jobs, four menus</H2><Text className="pt-5"><p>A person sees only the pages for what they do. Elena leads a team and also asks for things, so she has two menus and changes between them.</p></Text></div>
      <Facts head={['Your job','Your pages']} rows={[['Ask for things','Ask, your requests, your things, help'],['Do the work','My work, team queue, people, places, things, guides'],['Lead the team','Blocked requests, your team, all open work, guides, things on loan, where time goes, what people say, cover'],['Set up NounIQ','Workflows, settings, who changed what, people, places, things']]}/></div></Part>
    <Part className="bg-base-100"><H2>On any screen, with or without a mouse</H2><Text className="pt-5"><p>NounIQ runs in the browser of a phone, a tablet or a computer. Every page works with the keyboard, and <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> finds a page, a request, a person or a thing. We test the pages with a tool for accessibility before each release.</p><p><a href="/accessibility">What we test, and what we don’t know yet</a></p></Text></Part>
    <Next href="/product/asking" title="Start with asking">A search box that you can try.</Next></>;
}

// Your team: the panel takes the color of the noun.
const teams:{name:string;href:string;Icon:LucideIcon;paint:string;dot:string;title:string;lead:string;steps:string[]}[]=[
  {name:'IT',href:'/solutions/it',Icon:Monitor,paint:'bg-night text-white',dot:'bg-white text-night',title:'A designer needs an app on Monday',lead:'The seat costs money, so a manager has to agree first.',steps:['Ask which app, and why','Elena says yes or no','IT gives access','The designer opens it']},
  {name:'People team',href:'/solutions/people',Icon:Users,paint:'bg-secondary text-white',dot:'bg-white text-secondary',title:'Jonah starts on January 4',lead:'He needs a laptop, an account and a desk, and three teams have to do it.',steps:['Tell us the name, date and place','IT and facilities start at the same time','You see what is missing','Jonah walks in']},
  {name:'Facilities',href:'/solutions/facilities',Icon:Building2,paint:'bg-primary text-white',dot:'bg-white text-primary',title:'The screen in room 4B is dark',lead:'Lena sends a photo from the room. The next meeting is at two.',steps:['Choose the room, add the photo','Sam takes the job','Sam fixes it','Lena tries the screen']},
  {name:'Customer support',href:'/solutions/customers',Icon:Headphones,paint:'bg-warning text-warning-content',dot:'bg-[#1b252d] text-white',title:'Two boxes are missing',lead:'A shop opens its order and finds six boxes. It paid for eight.',steps:['The shop reads a guide, or asks','The right person gets it','Both see the same messages','The shop says it is solved']}
];
function Teams(){
  const [on,set]=useState(0),t=teams[on];
  return <><section className="px-page pt-10 pb-8 md:pt-14 md:pb-10"><Title width="max-w-[14ch]">What does your team do?</Title><div role="group" aria-label="Team" className="flex flex-wrap gap-2.5 pt-7 md:pt-8.5">{teams.map(({name,Icon},i)=>
      <Button key={name} size="lg" color={on===i?'neutral':'paper'} aria-pressed={on===i} onClick={()=>set(i)}><Icon size={22}/>{name}</Button>)}</div></section>
    <section aria-live="polite" className="px-page pb-section"><div className={'flex flex-col justify-between gap-[clamp(2.5rem,6vw,5.5rem)] rounded-box p-[clamp(1.5rem,5vw,4.5rem)] lg:min-h-118 '+t.paint}><div className="flex flex-wrap items-end gap-x-16 gap-y-5"><h2 className="m-0 max-w-[16ch] flex-[2_1_min(32rem,100%)] text-shout text-balance">{t.title}</h2><p className="m-0 flex-[1_1_17rem] text-ask">{t.lead}</p></div>
      <ol className="m-0 grid list-none gap-6 p-0 sm:grid-cols-2 lg:grid-cols-4">{t.steps.map((step,i)=><li key={step} className="flex flex-col gap-3.5"><span className="flex items-center gap-3" aria-hidden="true"><span className={'inline-flex size-11 flex-none items-center justify-center rounded-full text-lg font-bold '+t.dot}>{i===3?<Check size={22} strokeWidth={3}/>:i+1}</span>{i<3&&<span className="h-0.5 flex-1 bg-current opacity-45"/>}</span><span className="text-ask leading-snug font-semibold">{step}</span></li>)}</ol>
      <div><LinkButton href={t.href} color="paper" size="lg">{on===0?'More for IT':on===1?'More for HR':on===2?'More for facilities':'More for support'}</LinkButton></div></div></section>
    <Part className="bg-base-100"><H2 width="max-w-[22ch]">What teams build first</H2><Text className="pt-5"><p>You don’t need a plan for the whole company. Three services are enough to start, and you can add the next one on the day that somebody asks for it.</p></Text><div className="pt-8"><Facts head={['Team','Good first services','Often the second month']} rows={[[<a key="a" href="/solutions/it">IT</a>,'New laptop, get into an app, report a problem','Borrow something, phones, a check of old accounts each month'],[<a key="a" href="/solutions/people">People team</a>,'Bring someone on board, a letter','Somebody leaves, a change of name'],[<a key="a" href="/solutions/facilities">Facilities</a>,'Fix something here, open a door','Set up a room, a check that comes back each month'],[<a key="a" href="/solutions/customers">Customer support</a>,'An order is late or wrong, something else','Guides for the questions that come most']]}/></div></Part>
    <Part><H2 width="max-w-[20ch]">One workspace, separate lists</H2><Text className="pt-5"><p>All teams can share one workspace. Each one has its own queue, hours and limits. You decide who can see a service, so the form for HR letters can stay with HR.</p><p>A request can cross teams. When somebody starts, IT and facilities each get their part, and the person who asked sees one list.</p></Text></Part><StartBand/></>;
}

// Price: two choices in one sentence. There is no price list, so there is no price here.
const sizes=['1 to 10','11 to 50','51 to 200','more than 200'],amounts=['under 500','500 to 2,000','2,001 to 10,000','more than 10,000','not sure how many'];
function Choice({label,value,change,options}:{label:string;value:string;change:(v:string)=>void;options:string[]}){
  return <NativeSelect aria-label={label} className="choice field-shell field-who" value={value} onChange={e=>change(e.target.value)}>{options.map(o=><option key={o}>{o}</option>)}</NativeSelect>;
}
const money:[string,string][]=[['What does it cost today?','Nothing. You can create a workspace and use it, and we don’t ask for a card.'],['Will you start to charge me one day?','Only after you and we agree on a price in writing. That is also in our terms.'],['Why is there no price list?','NounIQ is new and we haven’t decided yet how to count. We would like to hear what is fair for a team like yours before we write one.'],['Why do you ask for two numbers?','The number of people who do the work and the number of requests tell us how much your team will use. The people who only ask don’t matter for this, so leave them out.'],['Do you also help with the setup?','Yes. WizeWorks can write workflows or connect a system for you. That is separate work with its own price, and you know it before we start.'],['What if I stop?','You can stop at any time. Ask us for a copy of your data, and we delete the rest.']];
function Price(){
  const [team,size]=useState(sizes[1]),[volume,count]=useState(amounts[1]);
  return <><section className="px-page pt-10 pb-section md:pt-16"><h1 className="m-0 text-shout leading-[1.34] font-bold">We are <Choice label="People who do the work" options={sizes} value={team} change={size}/> people who help others, and we get <Choice label="Requests each month" options={amounts} value={volume} change={count}/> requests a month.</h1>
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4.5 pt-10 md:pt-12"><LinkButton color="primary" size="lg" href={'/contact?'+new URLSearchParams({topic:'pricing',team,volume})}>Ask for our price</LinkButton><p className="m-0 max-w-[52ch] flex-[1_1_18rem] text-lg text-muted">We have no price list yet. Tell us about your team and we talk about a price that fits. You pay nothing now.</p></div></section>
    <Part className="bg-base-100"><H2>Questions about money</H2><dl className="m-0 grid gap-x-16 pt-6 md:grid-cols-2">{money.map(([q,a])=><div key={q} className="border-t border-base-300 py-6"><dt className="text-section font-semibold">{q}</dt><dd className="m-0 max-w-[54ch] pt-2 text-lg">{a}</dd></div>)}</dl></Part>
    <Part><H2 width="max-w-[22ch]">Every workspace gets the same NounIQ</H2><Text className="pt-5"><p>No part is locked behind a bigger plan, because there are no plans. A few connections need a setup with us first.</p></Text><div className="grid gap-x-16 gap-y-10 pt-9 md:grid-cols-2">{[['Works at once','Workflows, approvals, deadlines and votes','Queues, shifts, skills and limits','Things, places, loans and your own kinds of records','Support pages, reports and the history'],['We switch it on with you','Email for codes and messages','The signed API and webhooks','Microsoft Entra groups','A web address of your own']].map(([title,...lines])=><div key={title}><h3 className="m-0 pb-4 text-band">{title}</h3><ul className="m-0 list-none p-0">{lines.map(l=><li key={l} className="border-t border-base-300 py-3.5 text-lg">{l}</li>)}</ul></div>)}</div></Part>
    <Next href="/fit" title="Is NounIQ right for you?">Check this before you ask for a price.</Next></>;
}

// The video of a guide. Nothing comes from YouTube before the person presses play. /privacy and /cookies say this.
// YouTube needs to know which site shows the video, so this frame sends the address of the site, but not of the page.
function GuideVideo({guide}:{guide:Guide&{video:string}}){
  const [playing,play]=useState(false);
  return <figure className="m-0 mb-8">
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-night">{playing?
      <iframe className="absolute inset-0 size-full border-0" src={'https://www.youtube-nocookie.com/embed/'+guide.video+'?autoplay=1&rel=0'} title={'Video: '+guide.title}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>:
      <><img className="absolute inset-0 size-full object-cover" src={'/pictures/video-'+guide.id+'.webp'} alt="" width={960} height={540}/>
        <div className="absolute inset-0 grid place-items-center"><Button color="primary" size="lg" iconStart={<Play size={22} fill="currentColor"/>} aria-label={'Play the video: '+guide.title} onClick={()=>play(true)}>Play video</Button></div></>}</div>
    <figcaption className="pt-2.5 text-sm text-muted">The video comes from YouTube. It loads when you press play. <a href="/cookies#not">Why we say this</a></figcaption>
  </figure>;
}

function Guides(){
  const [term,search]=useState(''),[hash,move]=useState(location.hash.slice(1));
  const paper=useRef<HTMLElement>(null);
  // On a phone the list is under the guide, so go up to the guide that the person picked.
  useEffect(()=>{const look=()=>{move(location.hash.slice(1));const top=paper.current?.getBoundingClientRect().top??0;if(top<0)paper.current?.scrollIntoView();};addEventListener('hashchange',look);return ()=>removeEventListener('hashchange',look);},[]);
  const found=guides.filter(g=>[g.title,g.why,...g.steps].join(' ').toLowerCase().includes(term.trim().toLowerCase())),now=found.find(g=>g.id===hash)??(term?found[0]:guides.find(g=>g.id===hash)??guides[0]);
  return <section className="px-page pt-8 pb-section md:pt-11"><div className="flex flex-wrap items-end justify-between gap-6 pb-8 md:pb-10"><Title>How do I…</Title><SearchInput className="w-full sm:max-w-100" aria-label="Search the guides" placeholder="Search the guides" value={term} onValueChange={search}/></div>
    <div className="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]"><nav aria-label="Guides" className="flex min-w-0 flex-col gap-5 max-lg:order-2">{groups.map(group=>{const list=found.filter(g=>g.group===group);return list.length>0&&<div key={group}><h2 className="m-0 px-4.5 pb-1.5 text-base font-semibold text-muted">{group}</h2><div className="flex flex-col gap-0.5">{list.map(g=><LinkButton key={g.id} href={'#'+g.id} variant={g===now?'solid':'ghost'} color={g===now?'neutral':undefined} aria-current={g===now?'true':undefined} className="h-auto min-h-11 justify-start rounded-2xl px-4.5 py-2 text-left font-medium whitespace-normal">{g.title}</LinkButton>)}</div></div>;})}
        {!found.length&&<p role="status" className="m-0 text-muted">No guide has these words.</p>}</nav>
      <article ref={paper} aria-live="polite" className="min-w-0 scroll-mt-6 rounded-box bg-base-100 p-[clamp(1.5rem,4vw,3.5rem)] lg:sticky lg:top-6">{now&&<div id={now.id}><h2 className="m-0 text-title">{now.title}</h2><p className="mt-4 mb-8 max-w-[54ch] text-lead text-muted">{now.why}</p>{now.video&&<GuideVideo key={now.id} guide={{...now,video:now.video}}/>}<ol className="m-0 flex list-none flex-col gap-5.5 p-0">{now.steps.map((s,i)=><li key={s} className="flex gap-4.5"><span aria-hidden="true" className="inline-flex size-8.5 flex-none items-center justify-center rounded-full bg-calm font-bold text-calm-content">{i+1}</span><span className="max-w-[54ch] pt-0.5 text-lg">{s}</span></li>)}</ol>
          {now.tip&&<p className="mt-8 mb-0 max-w-[58ch] rounded-2xl bg-note px-5 py-4">{now.tip}</p>}{now.go&&<LinkButton href={now.go[0]} color="primary" className="mt-7">{now.go[1]}</LinkButton>}</div>}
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
  return <section className="grid items-start gap-x-20 gap-y-12 px-page pt-10 pb-section md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"><div className="flex min-w-0 flex-col gap-9"><div><Title width="max-w-[9ch]" lead="Ask about the price, see NounIQ live, or tell us how your team works.">Talk to us</Title></div>
      <div><h2 className="m-0 text-section font-semibold">It helps if you tell us</h2><ul className="m-0 flex max-w-115 list-disc flex-col gap-2 pt-3 pl-5 marker:text-primary"><li>what people ask your team for most often</li><li>how they ask now, for example by chat or with another tool</li><li>what has to work on the first day</li></ul></div>
      <div className="flex max-w-115 flex-col items-start gap-3 rounded-box bg-calm p-5.5"><div><h2 className="m-0 text-section font-semibold">Do you follow a question already?</h2><p className="mt-1 mb-0">The company you asked has its own support page. Find it there.</p></div><LinkButton href="/support" color="paper">Find my support page</LinkButton></div></div>
    {reference?<div role="status" className={card+' items-start'}><div><h2 className="m-0 text-sheet">We have your message.</h2><p className="mt-2 mb-0">Keep this number. Use it if you write to us again.</p></div><p className="m-0 text-section font-semibold tabular-nums wrap-anywhere">{reference}</p><Button variant="outline" onClick={()=>done('')}>Write another one</Button></div>:
      <form onSubmit={send} className={'m-0 '+card}><Fieldset className="m-0 min-w-0 border-0 p-0"><FieldsetLegend className="mb-2 font-semibold">It is about</FieldsetLegend><div className="flex flex-wrap gap-2">{topics.map(([value,words],i)=><label key={value} className="inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-field bg-base-200 px-4 font-semibold"><Radio name="topic" color="primary" value={value} defaultChecked={i===about}/>{words}</label>)}</div></Fieldset>
        <div className="grid gap-4.5 sm:grid-cols-2"><label className={field}>Your name<Input name="name" required maxLength={100} autoComplete="name"/></label><label className={field}>Company<Input name="organization" required maxLength={120} autoComplete="organization"/></label></div>
        <label className={field}>Work email<Input type="email" name="email" required maxLength={254} autoComplete="email"/></label><label className={field}>Your message<Textarea className="w-full" rows={4} required name="message" maxLength={2000} defaultValue={asked(query)}/></label>
        {error&&<Alert color="alarm" role="alert" className="m-0">{error}</Alert>}<Button type="submit" size="lg" color="primary" className="self-start" disabled={busy}>{busy?'We send it…':'Send it'}</Button><p className="m-0 text-sm text-muted">We use this only to answer you. <a href="/privacy">How we keep your data</a></p></form>}</section>;
}
const basic:Record<string,()=>ReactNode>={'/product':Product,'/solutions':Teams,'/pricing':Price,'/docs':Guides,'/contact':Contact};
const whole:Record<string,()=>ReactNode>={...productViews,...teamViews,'/fit':Fit,'/moving':Moving};
export function Marketing({path}:{path:string}){
  const Whole=whole[path],View=basic[path];
  return Whole?<Whole/>:<main><View/></main>;
}
