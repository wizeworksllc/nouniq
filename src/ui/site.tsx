import {Button,DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator,DropdownMenuTrigger,Navbar,NavbarEnd,Range} from '@wizeworks/silicaui-react';
import {ArrowRight,BellRing,Box,Check,CircleHelp,DoorOpen,Eye,Laptop,Lock,MapPin,Menu,Presentation,Route,UserPlus,UserRound,Warehouse,Wrench,type LucideIcon} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import {Face,LinkButton,PathLines,Shape,type Noun,type PathLine} from './parts.tsx';

// The frame of the website: the same top and bottom on each page.
export const pages:[string,string][]=[['/product','Product'],['/solutions','Your team'],['/pricing','Price'],['/docs','Guides'],['/contact','Talk to us']];
export function SiteTop({path}:{path:string}){
  return <Navbar role="banner" className="gap-x-6 bg-transparent px-page py-4 md:py-5"><a href="/" className="flex-none"><img className="h-9.5" src="/branding/nouniq-horizontal-color.svg" alt="NounIQ home"/></a>
    <nav aria-label="Main" className="flex flex-1 gap-1 max-lg:hidden">{pages.map(([href,name])=>href===path?<LinkButton key={href} href={href} color="sand" className="px-3" aria-current="page">{name}</LinkButton>:
      <LinkButton key={href} href={href} variant="ghost" className="px-3 font-medium">{name}</LinkButton>)}</nav>
    <NavbarEnd className="gap-x-2"><LinkButton href="/login" variant="ghost" className="px-3 font-medium max-lg:hidden">Sign in</LinkButton><LinkButton href="/signup" color="primary" className="max-sm:hidden">Create a workspace</LinkButton>
      <DropdownMenu><DropdownMenuTrigger><Button variant="ghost" className="btn-square lg:hidden" aria-label="Menu"><Menu/></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
        {pages.map(([href,name])=><DropdownMenuItem key={href} render={<a href={href} aria-current={href===path?'page':undefined}/>} className="text-base-content no-underline">{name}</DropdownMenuItem>)}<DropdownMenuSeparator/>
        {[['/login','Sign in'],['/signup','Create a workspace']].map(([href,name])=><DropdownMenuItem key={href} render={<a href={href}/>} className="text-base-content no-underline">{name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu></NavbarEnd></Navbar>;
}
export function SiteFoot(){
  return <footer className="flex flex-wrap items-center gap-x-8 gap-y-4 bg-night px-page py-9 text-night-content"><img className="h-8.5" src="/branding/nouniq-horizontal-ivory.svg" alt="NounIQ"/><span className="flex-[1_1_12rem] opacity-85">People, places, things and the work between them.</span>
    {[['/login','Sign in'],['/support','Get support']].map(([href,name])=><a key={href} href={href} className="inline-flex min-h-11 items-center text-night-content no-underline hover:underline">{name}</a>)}</footer>;
}
export function StartBand(){
  return <section className="flex flex-wrap items-center justify-between gap-6 bg-primary px-page py-16 text-white"><h2 className="m-0 text-shout">Start with one real request.</h2><LinkButton href="/signup" color="paper" size="lg">Create a workspace</LinkButton></section>;
}
// A button in a picture. You cannot press it.
export function Pretend({children,plain}:{children:ReactNode;plain?:boolean}){
  return <span className={'btn pointer-events-none '+(plain?'btn-outline bg-base-100':'btn-primary')}>{children}</span>;
}

const step=(id:string,state:PathLine['state'],words:string,time='',face?:string):PathLine=>({id,state,words,time,face});
const examples=[
  {who:'Maya',thing:'a laptop',place:'Denver',say:'Elena says yes, Theo sets it up, and Maya can see every step.',path:[step('1','done','Maya asks','Thursday'),step('2','done','Elena says yes','Friday, 9:02 AM'),step('3','now','Theo sets it up','Has it now','Theo Lindqvist'),step('4','next','Arrives in Denver','Tuesday'),step('5','next','Maya says it works')]},
  {who:'Omar',thing:'a monitor',place:'Boise',say:'It costs more than $300, so Elena decides first.',path:[step('1','done','Omar asks','9:40 AM'),step('2','now','Elena decides','Has it now','Elena Brandt'),step('3','next','Theo sends it','2 days'),step('4','next','Arrives in Boise'),step('5','next','Omar says it works')]},
  {who:'Jonah',thing:'a desk',place:'Austin',say:'Facilities gets the desk ready before day one.',path:[step('1','done','Sales asks','Monday'),step('2','done','Sam picks a desk','Tuesday'),step('3','now','Sam sets it up','Has it now','Sam Duarte'),step('4','next','Jonah starts','January 4'),step('5','next','Jonah says it works')]}
];
const wordColor={person:'night',thing:'warning',place:'primary',process:'secondary'} as const;
function Word({noun,Icon,children,next}:{noun:Noun;Icon:LucideIcon;children:ReactNode;next:()=>void}){
  return <Button color={wordColor[noun]} className={'word word-'+noun} title="Show another example" onClick={next}><Icon aria-hidden="true"/>{children}</Button>;
}

const Line=({noun,Icon,title,detail,end}:{noun:Noun;Icon:LucideIcon;title:string;detail:string;end:string})=><li className="flex items-center gap-4 border-t border-base-300 py-3.5"><Shape noun={noun}><Icon/></Shape>
  <span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-muted">{detail}</span></span><span className="text-sm font-semibold text-note-content">{end}</span></li>;
const Big=({children}:{children:ReactNode})=><h3 className="m-0 text-sheet">{children}</h3>;
const jobs:{noun:Noun;Icon:LucideIcon;title:string;detail:string;picture:ReactNode}[]=[
  {noun:'person',Icon:UserRound,title:'You ask',detail:'Say it in your own words. See who has it and when it comes.',picture:<><Big>Theo is setting up your laptop</Big><p className="m-0 text-lg text-muted">It should reach your desk on Tuesday.</p>
    <div className="flex flex-col gap-3.5 rounded-box bg-note p-panel"><p className="m-0 text-section font-semibold">Do you want to keep your old dock?</p><div className="flex flex-wrap gap-2.5"><Pretend>Keep my dock</Pretend><Pretend plain>Send a new one</Pretend></div></div></>},
  {noun:'thing',Icon:Wrench,title:'You do the work',detail:'One list. The next job is on top, with everything you need.',picture:<><Big>2 things to do today</Big><ul className="m-0 list-none p-0"><Line noun="place" Icon={Warehouse} title="VPN drops at the Boise warehouse" detail="Call Boise and test the new route" end="Noon"/><Line noun="thing" Icon={Laptop} title="Laptop for Maya" detail="Set it up and pack it" end="3:00 PM"/></ul>
    <p className="m-0 flex gap-3 rounded-2xl rounded-tl-sm bg-note px-4.5 py-3.5"><Lock size={18} className="mt-1 flex-none text-note-content" aria-hidden="true"/><span><strong className="font-semibold">Priya, team only.</strong> The backup is clean, so I would switch.</span></p></>},
  {noun:'process',Icon:CircleHelp,title:'You decide',detail:'See what it costs, why you were asked, and say yes or no.',picture:<><Big>Maya wants Figma for $45 a month</Big><p className="m-0 rounded-2xl rounded-tl-sm bg-base-100 px-5 py-4 text-lg">I am joining the packaging redesign on Monday.</p><p className="m-0 text-muted">You get this because paid seats need a manager’s yes.</p><div className="flex flex-wrap gap-2.5"><Pretend>Yes, go ahead</Pretend><Pretend plain>No</Pretend><Pretend plain>Ask Maya</Pretend></div></>},
  {noun:'place',Icon:Eye,title:'You keep it moving',detail:'See what is stuck and who can free it.',picture:<><Big>Three requests are stuck</Big><ul className="m-0 list-none p-0"><Line noun="person" Icon={UserPlus} title="Desk for Jonah" detail="Nobody has it yet" end="4 days"/><Line noun="place" Icon={DoorOpen} title="Badge reader, lobby" detail="The supplier has not sent the part" end="3 days"/><Line noun="place" Icon={Presentation} title="Screen in room 4B" detail="Lena has not picked a time" end="2 days"/></ul></>}
];
function OneRequest(){
  const [on,set]=useState(0);
  return <section className="on-night bg-night px-page py-section text-night-content"><h2 className="m-0 mb-10 max-w-[17ch] text-shout md:mb-12">One request. Everyone sees their own part.</h2>
    <div className="grid items-stretch gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]"><div role="group" aria-label="What do you do?" className="flex min-w-0 flex-col gap-1">{jobs.map(({noun,Icon,title,detail},i)=>
      <Button key={title} color={on===i?'dusk':'night'} aria-pressed={on===i} onClick={()=>set(i)} className="h-auto items-start justify-start gap-4.5 rounded-box p-5 text-left font-normal whitespace-normal"><Shape noun={noun} size="lg"><Icon/></Shape>
        <span className="min-w-0"><span className="block text-section font-semibold">{title}</span><span className="block pt-1 text-base leading-snug opacity-85 md:text-lg">{detail}</span></span></Button>)}</div>
      <div aria-live="polite" className="flex min-h-100 min-w-0 flex-col justify-center gap-4.5 rounded-box bg-base-200 p-[clamp(1.25rem,3vw,2.75rem)] text-base-content">{jobs[on].picture}</div></div></section>;
}

const money=(n:number)=>'$'+n.toLocaleString('en-US');
export const Token=({children,who}:{children:ReactNode;who?:boolean})=><span className={'rounded-[.28em] px-[.28em] pt-[.02em] pb-[.06em] font-semibold whitespace-nowrap '+(who?'bg-mist':'bg-note')}>{children}</span>;
function Rule(){
  const [limit,set]=useState(1500);
  return <section className="px-page py-section"><h2 className="m-0 max-w-[16ch] text-shout">If you can say the rule, you can build it.</h2><div className="grid gap-x-18 gap-y-10 pt-10 md:pt-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"><div className="min-w-0">
      <p className="m-0 text-say font-medium">If a laptop costs more than <Token>{money(limit)}</Token>, ask <Token who>their manager</Token> first.</p>
      <p id="limit" className="mt-9 mb-3 font-semibold">Move the limit</p><Range aria-labelledby="limit" className="max-w-120" min={1000} max={2500} step={100} value={limit} onValueChange={v=>set(Number(v))}/></div>
    <ul aria-live="polite" className="m-0 flex min-w-0 list-none flex-col gap-3 p-0">{([['Everyday',1150],['Power',1899],['Studio',2400]] as const).map(([name,price])=><li key={name} className="flex items-center gap-4 rounded-box bg-base-100 px-5 py-4.5"><Shape noun="thing" size="lg"><Laptop/></Shape>
      <span className="min-w-0"><span className="block text-lg font-semibold">{name}, {money(price)}</span><span className={'block font-semibold '+(price>limit?'text-note-content':'text-primary')}>{price>limit?'A manager says yes first':'Goes straight to the service desk'}</span></span></li>)}</ul></div></section>;
}

function Tile({look,title,lead,big,children}:{look:string;title:string;lead:string;big?:boolean;children:ReactNode}){
  return <li className={'flex min-w-0 flex-col gap-6 rounded-box p-panel md:p-7.5 '+look}><div><h3 className={'m-0 font-semibold '+(big?'text-sheet md:text-[length:var(--text-title)]':'text-band')}>{title}</h3><p className={'mt-2 mb-0 max-w-[48ch] opacity-90 '+(big?'text-lg':'')}>{lead}</p></div><div className="mt-auto">{children}</div></li>;
}
const Lane=({name,count,words,now}:{name:string;count:number;words:string;now?:boolean})=><div className={'flex flex-wrap items-center gap-x-4.5 gap-y-3 rounded-2xl px-5 py-4.5 '+(now?'bg-base-200 text-base-content':'bg-white/15')}><span className="flex-[1_1_10.5rem]"><span className="block text-lg font-semibold">{name}</span><span className="text-sm">{words}</span></span>
  <span className="flex gap-2">{Array.from({length:count},(_,i)=><Shape key={i} noun="thing"><Laptop/></Shape>)}</span></div>;
const did:[LucideIcon,string,string][]=[[UserRound,'Maya asked','Thursday, 4:10 PM'],[Route,'The rule','Over $1,500, ask a manager'],[Check,'Elena said yes','Friday, 9:02 AM'],[Wrench,'Theo started','Friday, 9:40 AM']];
function Bento(){
  return <section className="bg-base-100 px-page py-section"><h2 className="m-0 mb-10 text-shout md:mb-12">Enterprise without the complexity.</h2><ul className="m-0 grid list-none gap-3.5 p-0 sm:grid-cols-2 lg:auto-rows-[minmax(16.25rem,auto)] lg:grid-cols-4">
    <Tile look="bg-secondary text-white sm:col-span-2 lg:row-span-2" big title="Safe to change" lead="Open requests finish on the rules they started with. New ones use the new rules."><p className="mt-0 mb-5 text-band leading-[1.7] font-medium">You move the limit from <span className="rounded-lg bg-white/15 px-2.5 pt-0.5 pb-1 font-semibold whitespace-nowrap">$1,500</span> to <span className="rounded-lg bg-base-200 px-2.5 pt-0.5 pb-1 font-semibold whitespace-nowrap text-base-content">$2,000</span></p>
      <div className="flex flex-col gap-2.5"><Lane name="Version 4" count={3} words="3 open requests finish here"/><Lane name="Version 5" count={1} words="New requests start here" now/></div></Tile>
    <Tile look="bg-warning text-[#1b252d] sm:col-span-2" title="Deadlines that speak up" lead="When time runs out, a manager hears about it. The work stays with the person who has it."><div className="flex items-center gap-3.5 rounded-2xl bg-note px-4 py-3.5"><Face name="Elena Brandt"/><span className="flex-1"><strong className="font-semibold">Elena was told at 3:00 PM.</strong> Theo still has the laptop.</span><BellRing size={22} className="flex-none" aria-hidden="true"/></div></Tile>
    <Tile look="bg-night text-night-content" title="Notes stay private" lead="Team notes look different from replies."><div className="flex flex-col items-start gap-2 text-sm"><span className="rounded-2xl rounded-tl-sm bg-dusk px-3.5 py-2.5">It ships today.</span><span className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-note px-3.5 py-2.5 text-base-content"><Lock size={16} aria-hidden="true"/>Team only: use the backup</span></div></Tile>
    <Tile look="bg-base-200" title="Cover for time off" lead="Pick who decides for you, and for how long."><div className="flex items-center gap-2.5"><Face name="Nadia Karim" size="lg"/><ArrowRight size={22} className="text-muted" aria-hidden="true"/><Face name="Elena Brandt" size="lg"/><span className="pl-1 text-sm leading-snug font-semibold">Until<br/>Dec 28</span></div></Tile>
    <Tile look="bg-primary text-white sm:col-span-2 lg:col-span-3" title="A full record" lead="See who did what, when, and which rule sent it to them."><ol className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 xl:grid-cols-4">{did.map(([Icon,who,at])=><li key={who} className="flex min-w-0 flex-col gap-2.5 rounded-2xl bg-black/20 p-4 text-sm"><Icon size={22} aria-hidden="true"/><span><strong className="block font-semibold">{who}</strong>{at}</span></li>)}</ol></Tile>
    <Tile look="bg-night text-night-content sm:col-span-2 lg:col-span-1" title="Customers can ask too" lead="They follow their request with a code by email."><div role="img" aria-label="An example code with eight numbers" className="flex gap-1">{[...'48210735'].map((n,i)=><span key={i} className="inline-flex h-10.5 max-w-7.5 flex-1 items-center justify-center rounded-lg bg-base-200 text-lg font-semibold text-base-content">{n}</span>)}</div></Tile></ul></section>;
}

export function Home(){
  const [at,set]=useState(0),now=examples[at],next=()=>set((at+1)%examples.length);
  return <main><section className="px-page pt-8 pb-section md:pt-16"><h1 className="m-0 text-poster font-bold"><Word noun="person" Icon={UserRound} next={next}>{now.who}</Word> needs <Word noun="thing" Icon={Box} next={next}>{now.thing}</Word> in <Word noun="place" Icon={MapPin} next={next}>{now.place}</Word>.</h1>
      <div className="flex flex-wrap items-end gap-x-16 gap-y-6 pt-7 pb-10 md:pt-9 md:pb-14"><p className="m-0 max-w-[34ch] flex-[1_1_20rem] text-lead">Start with what you need. NounIQ brings in the right people and shows everyone what happens next.</p>
        <div className="flex flex-wrap gap-3"><LinkButton href="/signup" color="primary" size="lg">Create a workspace</LinkButton><Button variant="outline" size="lg" className="bg-base-100" onClick={next}>Show another example</Button></div></div>
      <div aria-live="polite" className="flex flex-col gap-6 rounded-box bg-base-100 px-panel py-panel md:px-9 md:pt-8"><p className="m-0 text-ask font-semibold">{now.say}</p><PathLines lines={now.path} label="An example request"/></div></section>
    <OneRequest/><Rule/><Bento/>
    <section className="flex flex-wrap items-end justify-between gap-10 bg-primary px-page py-section text-white"><h2 className="m-0 max-w-[13ch] flex-[1_1_20rem] text-display">What do your people need?</h2><LinkButton href="/signup" color="paper" size="lg">Create a workspace</LinkButton></section></main>;
}
