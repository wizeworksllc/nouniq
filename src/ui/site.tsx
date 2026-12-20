import {Button,DropdownMenu,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger,NativeSelect,Navbar,NavbarEnd,NavigationMenu,NavigationMenuContent,NavigationMenuItem,NavigationMenuLink,NavigationMenuTrigger} from '@wizeworks/silicaui-react';
import {ArrowRight,BellRing,Box,Check,CircleHelp,Eye,Laptop,Lock,MapPin,Menu,Route,UserRound,Wrench,type LucideIcon} from 'lucide-react';
import {Fragment,useRef,useState,type ReactNode} from 'react';
import {matchesIntakeAnswer} from '../definition.ts';
import {Face,LinkButton,PathLines,Shape,type Noun,type PathLine} from './parts.tsx';
import {H2,Part,productPages,Shot,teamPages,Text,Token,type Linked,type Screen} from './site-parts.tsx';

// The frame of the website: the same top and bottom on each page.
const menus:[name:string,all:string,href:string,pages:Linked[],about:string][]=[['Product','How it works','/product',productPages,'One request in five screens'],['Your team','All teams','/solutions',teamPages,'What each team builds first']];
const single:[string,string][]=[['/pricing','Price'],['/docs','Guides'],['/contact','Talk to us']];
const item='flex h-auto flex-col items-start gap-0 rounded-2xl px-4 py-3 font-normal text-base-content no-underline hover:bg-base-200 aria-[current=page]:bg-base-200';
export function SiteTop({path}:{path:string}){
  const here=(href:string)=>href===path?'page' as const:undefined,opened=useRef(0);
  return <Navbar role="banner" className="gap-x-6 bg-transparent px-page py-4 md:py-5"><a href="/" className="flex-none"><img className="h-9.5" src="/branding/nouniq-horizontal-color.svg" alt="NounIQ home"/></a>
    <NavigationMenu aria-label="Main" align="start" onValueChange={(value,change)=>{
        // The mouse opens a list before the click comes. That click must not close it again.
        if(value!=null)opened.current=Date.now();else if(change.reason==='trigger-press'&&Date.now()-opened.current<600)change.cancel();
      }} className="flex-1 max-lg:hidden">{menus.map(([name,all,href,pages,about])=><NavigationMenuItem key={name} className="flex"><NavigationMenuTrigger className={path.startsWith(href)?'font-semibold':'font-medium'}>{name}</NavigationMenuTrigger>
        <NavigationMenuContent className="max-w-none p-2"><div className={'grid gap-x-2 '+(pages.length>4?'w-[min(46rem,90vw)] grid-cols-2':'w-[min(24rem,90vw)]')}><NavigationMenuLink href={href} aria-current={here(href)} className={item+' bg-sand '+(pages.length>4?'col-span-2 mb-1':'mb-1')}><span className="font-semibold">{all}</span><span className="text-sm text-muted">{about}</span></NavigationMenuLink>
          {pages.map(p=><NavigationMenuLink key={p.href} href={p.href} aria-current={here(p.href)} className={item}><span className="font-semibold">{p.name}</span><span className="text-sm text-muted">{p.detail}</span></NavigationMenuLink>)}</div></NavigationMenuContent></NavigationMenuItem>)}
      {single.map(([href,name])=><NavigationMenuItem key={href} className="flex"><LinkButton href={href} variant={here(href)?'solid':'ghost'} color={here(href)&&'sand'} aria-current={here(href)} className="px-3 font-medium">{name}</LinkButton></NavigationMenuItem>)}</NavigationMenu>
    <NavbarEnd className="gap-x-2"><LinkButton href="/login" variant="ghost" className="px-3 font-medium max-lg:hidden">Sign in</LinkButton><LinkButton href="/signup" color="primary" className="max-sm:hidden">Create a workspace</LinkButton>
      <DropdownMenu><DropdownMenuTrigger><Button variant="ghost" className="btn-square lg:hidden" aria-label="Menu"><Menu/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-h-[80dvh] overflow-y-auto">
        {menus.map(([name,all,href,pages])=><Fragment key={name}><DropdownMenuGroup><DropdownMenuLabel>{name}</DropdownMenuLabel>{[{href,name:all},...pages].map(p=><DropdownMenuItem key={p.href} render={<a href={p.href} aria-current={here(p.href)}/>} className="text-base-content no-underline">{p.name}</DropdownMenuItem>)}</DropdownMenuGroup><DropdownMenuSeparator/></Fragment>)}
        {[...single,['/login','Sign in'],['/signup','Create a workspace']].map(([href,name])=><DropdownMenuItem key={href} render={<a href={href} aria-current={here(href)}/>} className="text-base-content no-underline">{name}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu></NavbarEnd></Navbar>;
}
export function StartBand(){
  return <section className="flex flex-wrap items-center justify-between gap-6 bg-primary px-page py-16 text-white"><h2 className="m-0 text-shout">Start with one real request</h2><LinkButton href="/signup" color="paper" size="lg">Create a workspace</LinkButton></section>;
}
const step=(id:string,state:PathLine['state'],words:string,time='',face?:string):PathLine=>({id,state,words,time,face});
const examples=[
  {who:'Maya',thing:'a laptop',place:'Denver',say:'Elena says yes, Theo sets it up, and Maya can see every step.',path:[step('1','done','Maya asks','Thursday'),step('2','done','Elena says yes','Friday, 9:02 AM'),step('3','now','Theo sets it up','Has it now','Theo Lindqvist'),step('4','next','Arrives in Denver','Tuesday'),step('5','next','Maya says it works')]},
  {who:'Omar',thing:'a monitor',place:'Boise',say:'It is the second one for his desk, so Elena decides first.',path:[step('1','done','Omar asks','9:40 AM'),step('2','now','Elena decides','Has it now','Elena Brandt'),step('3','next','Theo sends it','2 days'),step('4','next','Arrives in Boise'),step('5','next','Omar says it works')]},
  {who:'Jonah',thing:'a desk',place:'Austin',say:'Facilities gets the desk ready before day one.',path:[step('1','done','Sales asks','Monday'),step('2','done','Sam picks a desk','Tuesday'),step('3','now','Sam sets it up','Has it now','Sam Duarte'),step('4','next','Jonah starts','January 4'),step('5','next','Jonah says it works')]}
];
const wordColor={person:'night',thing:'warning',place:'primary',process:'secondary'} as const;
function Word({noun,Icon,children,next}:{noun:Noun;Icon:LucideIcon;children:ReactNode;next:()=>void}){
  return <Button color={wordColor[noun]} className={'word word-'+noun} title="Show another example" onClick={next}><Icon aria-hidden="true"/>{children}</Button>;
}

const jobs:{noun:Noun;Icon:LucideIcon;title:string;detail:string;shot:Screen;alt:string}[]=[
  {noun:'person',Icon:UserRound,title:'You ask',detail:'Type it in your own words. NounIQ finds the right form.',shot:'ask',alt:'The page What do you need? Somebody typed “my laptop is slow”, and the page shows New laptop and Report a problem.'},
  {noun:'thing',Icon:Wrench,title:'You do the work',detail:'One list. The next job is on top, with everything you need.',shot:'job',alt:'The page My work with a laptop for Omar and the button Mark it done.'},
  {noun:'process',Icon:CircleHelp,title:'You decide',detail:'Read why it came to you, and say yes or no.',shot:'stuck',alt:'Two requests that need a yes, with the buttons Yes, go ahead, and No.'},
  {noun:'place',Icon:Eye,title:'You keep it moving',detail:'See where requests wait, and for what.',shot:'time',alt:'A chart of the days from ask to done. New laptop takes 2.8 days, and 1.8 of them are waiting.'}
];
function OneRequest(){
  const [on,set]=useState(0);
  return <section className="on-night bg-night px-page py-section text-night-content"><h2 className="m-0 mb-10 max-w-[17ch] text-shout md:mb-12">One request, and everyone sees their own part</h2>
    <div className="grid items-stretch gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)]"><div role="group" aria-label="What do you do?" className="flex min-w-0 flex-col gap-1">{jobs.map(({noun,Icon,title,detail},i)=>
      <Button key={title} color={on===i?'dusk':'night'} aria-pressed={on===i} onClick={()=>set(i)} className="h-auto items-start justify-start gap-4.5 rounded-box p-5 text-left font-normal whitespace-normal"><Shape noun={noun} size="lg"><Icon/></Shape>
        <span className="min-w-0"><span className="block text-section font-semibold">{title}</span><span className="block pt-1 text-base leading-snug opacity-85 md:text-lg">{detail}</span></span></Button>)}</div>
      <div aria-live="polite" className="min-w-0 self-center"><Shot key={jobs[on].shot} name={jobs[on].shot} alt={jobs[on].alt}/></div></div></section>;
}

const laptops=['Everyday, 13 inch','Power, 14 inch','Studio, 16 inch'];
// The app has the same rule: one answer can skip the step.
function Rule(){
  const [free,set]=useState(laptops[0]);
  return <section className="px-page py-section"><h2 className="m-0 max-w-[16ch] text-shout">If you can say the rule, you can build it</h2><div className="grid gap-x-18 gap-y-10 pt-10 md:pt-12 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"><div className="min-w-0">
      <p className="m-0 text-say leading-[1.8] font-medium">If somebody wants a laptop that is not the <NativeSelect aria-label="Laptop that needs no yes" className="choice field-shell" value={free} onChange={e=>set(e.target.value)}>{laptops.map(l=><option key={l}>{l}</option>)}</NativeSelect>, ask <Token who>their manager</Token> first.</p>
      <p className="mt-7 mb-0 max-w-[46ch] text-lg text-muted">Change the laptop in the sentence. <a href="/product/workflows">See a whole workflow</a></p></div>
    <ul aria-live="polite" className="m-0 flex min-w-0 list-none flex-col gap-3 p-0">{laptops.map(name=>{const skips=matchesIntakeAnswer({question:'laptop',equals:free},[{id:'laptop',value:name}]);return <li key={name} className="flex items-center gap-4 rounded-box bg-base-100 px-5 py-4.5"><Shape noun="thing" size="lg"><Laptop/></Shape>
      <span className="min-w-0"><span className="block text-lg font-semibold">{name}</span><span className={'block font-semibold '+(skips?'text-primary':'text-note-content')}>{skips?'Goes straight to the service desk':'A manager says yes first'}</span></span></li>;})}</ul></div></section>;
}

function Tile({look,title,lead,big,children}:{look:string;title:string;lead:string;big?:boolean;children:ReactNode}){
  return <li className={'flex min-w-0 flex-col gap-6 rounded-box p-panel md:p-7.5 '+look}><div><h3 className={'m-0 font-semibold '+(big?'text-sheet md:text-[length:var(--text-title)]':'text-band')}>{title}</h3><p className={'mt-2 mb-0 max-w-[48ch] opacity-90 '+(big?'text-lg':'')}>{lead}</p></div><div className="mt-auto">{children}</div></li>;
}
const Lane=({name,count,words,now}:{name:string;count:number;words:string;now?:boolean})=><div className={'flex flex-wrap items-center gap-x-4.5 gap-y-3 rounded-2xl px-5 py-4.5 '+(now?'bg-base-200 text-base-content':'bg-white/15')}><span className="flex-[1_1_10.5rem]"><span className="block text-lg font-semibold">{name}</span><span className="text-sm">{words}</span></span>
  <span className="flex gap-2">{Array.from({length:count},(_,i)=><Shape key={i} noun="thing"><Laptop/></Shape>)}</span></div>;
const did:[LucideIcon,string,string][]=[[UserRound,'Maya asked','Thursday, 4:10 PM'],[Route,'The rule','Power laptop, ask a manager'],[Check,'Elena said yes','Friday, 9:02 AM'],[Wrench,'Theo started','Friday, 9:40 AM']];
function Bento(){
  return <section className="bg-base-100 px-page py-section"><h2 className="m-0 mb-10 text-shout md:mb-12">Enterprise without the complexity</h2><ul className="m-0 grid list-none gap-3.5 p-0 sm:grid-cols-2 lg:auto-rows-[minmax(16.25rem,auto)] lg:grid-cols-4">
    <Tile look="bg-secondary text-white sm:col-span-2 lg:row-span-2" big title="Safe to change" lead="Open requests finish on the rules they started with. New ones use the new rules."><p className="mt-0 mb-5 text-band leading-[1.7] font-medium">You give managers <span className="rounded-lg bg-base-200 px-2.5 pt-0.5 pb-1 font-semibold whitespace-nowrap text-base-content">2 days</span> to answer. It was <span className="rounded-lg bg-white/15 px-2.5 pt-0.5 pb-1 font-semibold whitespace-nowrap">4 days</span></p>
      <div className="flex flex-col gap-2.5"><Lane name="Version 4" count={3} words="3 open requests finish here"/><Lane name="Version 5" count={1} words="New requests start here" now/></div></Tile>
    <Tile look="bg-warning text-[#1b252d] sm:col-span-2" title="Deadlines that speak up" lead="When time runs out, a manager hears about it. The work stays with the person who has it."><div className="flex items-center gap-3.5 rounded-2xl bg-note px-4 py-3.5"><Face name="Elena Brandt"/><span className="flex-1"><strong className="font-semibold">Elena was told at 3:00 PM.</strong> Theo still has the laptop.</span><BellRing size={22} className="flex-none" aria-hidden="true"/></div></Tile>
    <Tile look="bg-night text-night-content" title="Notes stay private" lead="Team notes look different from replies."><div className="flex flex-col items-start gap-2 text-sm"><span className="rounded-2xl rounded-tl-sm bg-dusk px-3.5 py-2.5">It ships today.</span><span className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm bg-note px-3.5 py-2.5 text-base-content"><Lock size={16} aria-hidden="true"/>Team only: use the backup</span></div></Tile>
    <Tile look="bg-base-200" title="Cover for time off" lead="Pick who decides for you, and for how long."><div className="flex items-center gap-2.5"><Face name="Nadia Karim" size="lg"/><ArrowRight size={22} className="text-muted" aria-hidden="true"/><Face name="Elena Brandt" size="lg"/><span className="pl-1 text-sm leading-snug font-semibold">Until<br/>Dec 28</span></div></Tile>
    <Tile look="bg-primary text-white sm:col-span-2 lg:col-span-3" title="A full record" lead="See who did what, when, and which rule sent it to them."><ol className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 xl:grid-cols-4">{did.map(([Icon,who,at])=><li key={who} className="flex min-w-0 flex-col gap-2.5 rounded-2xl bg-black/20 p-4 text-sm"><Icon size={22} aria-hidden="true"/><span><strong className="block font-semibold">{who}</strong>{at}</span></li>)}</ol></Tile>
    <Tile look="bg-night text-night-content sm:col-span-2 lg:col-span-1" title="Customers can ask too" lead="They follow their request with a code by email."><div role="img" aria-label="An example code with eight numbers" className="flex gap-1">{[...'48210735'].map((n,i)=><span key={i} className="inline-flex h-10.5 max-w-7.5 flex-1 items-center justify-center rounded-lg bg-base-200 text-lg font-semibold text-base-content">{n}</span>)}</div></Tile></ul></section>;
}

// Every part of the product in one list. Each line opens its page.
function Inside(){
  return <Part><div className="grid gap-x-20 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]"><div className="min-w-0"><H2 width="max-w-[12ch]">Everything that is in NounIQ</H2><Text className="pt-5"><p>The pages show real screens, the limits, and what is still missing.</p></Text></div>
    <ul className="m-0 list-none p-0">{productPages.map(({href,name,detail})=><li key={href} className="border-b border-base-300 first:border-t"><a href={href} className="group grid items-baseline gap-x-8 py-4.5 text-base-content no-underline sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]"><span className="text-band font-semibold group-hover:underline">{name}</span><span className="text-lg text-muted">{detail}</span></a></li>)}</ul></div></Part>;
}
const teamInk=['text-base-content','text-secondary','text-primary','text-note-content'];
function Who(){
  return <section className="bg-sand px-page py-section"><h2 className="m-0 pb-6 text-lg font-semibold">Who uses it</h2><p className="m-0 max-w-[24ch] text-shout font-semibold text-balance sm:max-w-none">The people who look after {[['laptops','/solutions/it'],['first days','/solutions/people'],['buildings','/solutions/facilities'],['customers','/solutions/customers']].map(([word,href],i)=><Fragment key={href}>{i===3?' and ':i?', ':''}<a href={href} className={'underline decoration-[.08em] underline-offset-[.14em] hover:decoration-[.14em] '+teamInk[i]}>{word}</a></Fragment>)}.</p>
    <p className="mt-7 mb-0 max-w-[56ch] text-lead">They are often four teams with four lists. In NounIQ a request can cross from one to the next, and the person who asked still sees one page.</p></section>;
}
function Honest(){
  return <Part className="bg-base-100"><div className="grid items-start gap-x-20 gap-y-8 lg:grid-cols-2"><H2 width="max-w-[17ch]">What you won’t find here yet</H2><div><Text><p>NounIQ is new. It has no company login (SSO), no SOC 2 report, no phone line and no import of old tickets. A list of famous customers is missing as well, because we don’t have one.</p><p>If that is fine for you, you can have a first workflow running this afternoon.</p></Text><div className="flex flex-wrap gap-3 pt-7"><LinkButton href="/fit" variant="outline" size="lg">Is it right?</LinkButton><LinkButton href="/moving" variant="ghost" size="lg">How to move</LinkButton></div></div></div></Part>;
}

export function Home(){
  const [at,set]=useState(0),now=examples[at],next=()=>set((at+1)%examples.length);
  return <main><section className="px-page pt-8 pb-section md:pt-16"><h1 className="m-0 text-poster font-bold"><Word noun="person" Icon={UserRound} next={next}>{now.who}</Word> needs <Word noun="thing" Icon={Box} next={next}>{now.thing}</Word> in <Word noun="place" Icon={MapPin} next={next}>{now.place}</Word>.</h1>
      <div className="flex flex-wrap items-end gap-x-16 gap-y-6 pt-7 pb-10 md:pt-9 md:pb-14"><p className="m-0 max-w-[34ch] flex-[1_1_20rem] text-lead">Start with what you need. NounIQ brings in the right people and shows everyone what happens next.</p>
        <div className="flex flex-wrap gap-3"><LinkButton href="/signup" color="primary" size="lg">Create a workspace</LinkButton><Button variant="outline" size="lg" className="bg-base-100" onClick={next}>Show another example</Button></div></div>
      <div aria-live="polite" className="flex flex-col gap-6 rounded-box bg-base-100 px-panel py-panel md:px-9 md:pt-8"><p className="m-0 text-ask font-semibold">{now.say}</p><PathLines lines={now.path} label="An example request"/></div></section>
    <OneRequest/><Rule/><Bento/><Inside/><Who/><Honest/>
    <section className="flex flex-wrap items-end justify-between gap-10 bg-primary px-page py-section text-white"><h2 className="m-0 max-w-[13ch] flex-[1_1_20rem] text-display">What do your people need?</h2><LinkButton href="/signup" color="paper" size="lg">Create a workspace</LinkButton></section></main>;
}
