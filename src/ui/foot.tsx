import {Button,Link,SearchInput,Status} from '@wizeworks/silicaui-react';
import {ArrowRight,ArrowUp,Ban,BookOpen,Building2,Cookie,Eye,Headphones,HeartPulse,History,KeyRound,Laptop,MapPin,MessageCircle,Route,Scale,ShieldCheck,Trash2,UserPlus,UserRound,Users,Wallet,type LucideIcon} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {company} from '../company.ts';
import {Shape,type Noun} from './parts.tsx';
import {productPages,teamPages} from './site-parts.tsx';

type Place={href:string;title:string;detail:string;noun:Noun;Icon:LucideIcon;words:string};
// What people look for at the end of a page. The words are only for the search.
const places:Place[]=[
  {href:'/privacy#see',title:'Who can see my data',detail:'Your company, and the few that help us',noun:'person',Icon:Eye,words:'who see read share privacy private personal data my request people'},
  {href:'/privacy#rights',title:'Delete my data',detail:'Or see it, fix it, or take a copy',noun:'thing',Icon:Trash2,words:'delete remove erase forget export copy download gdpr ccpa rights close account data'},
  {href:'/pricing',title:'The price',detail:'Tell us about your team',noun:'thing',Icon:Wallet,words:'price pricing cost pay money plan quote free trial buy'},
  {href:'/signup',title:'Create a workspace',detail:'Two questions, then you are in',noun:'place',Icon:Building2,words:'create start new workspace sign up signup register try begin account join'},
  {href:'/login',title:'Sign in',detail:'Go to your workspace',noun:'person',Icon:KeyRound,words:'sign in login log password forgot reset account'},
  {href:'/support',title:'Follow my question',detail:'Find the support page of the company',noun:'person',Icon:Headphones,words:'support help question ticket customer follow order track answer status case'},
  {href:'/status',title:'Does NounIQ work now?',detail:'A live check',noun:'process',Icon:HeartPulse,words:'status down outage broken work works slow error uptime online'},
  {href:'/security',title:'How we keep it safe',detail:'And what we do not have yet',noun:'process',Icon:ShieldCheck,words:'security safe secure protect encryption soc iso hack password backup audit sso'},
  {href:'/contact?topic=security',title:'Report a security problem',detail:'We want to know',noun:'process',Icon:ShieldCheck,words:'report security problem bug vulnerability hole leak abuse'},
  {href:'/data-agreement',title:'Data agreement',detail:'For the lawyers of your company',noun:'process',Icon:Scale,words:'dpa data processing agreement contract legal lawyer gdpr'},
  {href:'/subprocessors',title:'Who helps us',detail:'Four companies, and what they see',noun:'place',Icon:MapPin,words:'subprocessor sub-processor vendor azure microsoft cloudflare resend google email hosting where data stored country region'},
  {href:'/terms',title:'Terms',detail:'What we expect from each other',noun:'process',Icon:Scale,words:'terms rules legal conditions use agreement law'},
  {href:'/terms#special',title:'Data that does not belong here',detail:'Health records and card numbers',noun:'process',Icon:Scale,words:'hipaa health medical records card pci payment special'},
  {href:'/terms#copyright',title:'Somebody copied my work',detail:'How to tell us',noun:'thing',Icon:Scale,words:'copyright dmca copied copy stolen picture text takedown infringement'},
  {href:'/cookies',title:'Cookies',detail:'No ads and no trackers',noun:'thing',Icon:Cookie,words:'cookie cookies tracker tracking ads analytics consent'},
  {href:'/accessibility',title:'For everybody',detail:'Keyboard, screen reader and large text',noun:'person',Icon:UserRound,words:'accessibility accessible wcag screen reader keyboard blind contrast large text ada vpat'},
  {href:'/contact',title:'Talk to us',detail:'A person reads it',noun:'person',Icon:MessageCircle,words:'contact talk call email phone message sales demo tour people human'},
  {href:'/about',title:'Who we are',detail:company.name+', '+company.place,noun:'person',Icon:Users,words:'about company who made makes team wizeworks address'},
  {href:'/product/asking',title:'How people ask',detail:'Try the search box',noun:'person',Icon:MessageCircle,words:'ask form forms search intake question file photo draft catalog portal employee'},
  {href:'/product/work',title:'How the work gets done',detail:'A list, a queue and notes',noun:'thing',Icon:Laptop,words:'queue job ticket tickets agent assign skill skills shift note private technician'},
  {href:'/product/decisions',title:'Who says yes',detail:'Approvals, votes and holidays',noun:'process',Icon:Scale,words:'approval approvals approve vote manager deadline holiday cover delegate sla'},
  {href:'/product/workflows',title:'Build a workflow',detail:'Try one for a laptop',noun:'process',Icon:Route,words:'workflow workflows builder rule automation steps condition itsm process version'},
  {href:'/product/records',title:'Things, places and loans',detail:'Who has the camera?',noun:'place',Icon:MapPin,words:'asset assets inventory cmdb device equipment loan location laptop import'},
  {href:'/product/support-pages',title:'A page for your customers',detail:'Guides, topics and a code',noun:'person',Icon:Headphones,words:'customer portal knowledge base article external domain brand helpdesk'},
  {href:'/product/reports',title:'Where time goes',detail:'Reports and the history',noun:'thing',Icon:History,words:'report reports chart analytics metrics csat rating forecast capacity csv time audit'},
  {href:'/product/connections',title:'Connect another system',detail:'API, webhooks and email',noun:'process',Icon:Route,words:'api webhook webhooks integration integrations connect slack teams entra azure microsoft email openapi developer'},
  {href:'/solutions/it',title:'NounIQ for IT',detail:'Laptops, apps and Wi-Fi',noun:'thing',Icon:Laptop,words:'it itsm helpdesk servicedesk service desk computer wifi access'},
  {href:'/solutions/people',title:'NounIQ for people teams',detail:'First days and last days',noun:'person',Icon:UserPlus,words:'hr onboarding offboarding hire employee first day joiner leaver'},
  {href:'/solutions/facilities',title:'NounIQ for facilities',detail:'Doors, taps and rooms',noun:'place',Icon:Building2,words:'facilities facility building repair maintenance office room door badge'},
  {href:'/solutions/customers',title:'NounIQ for customer support',detail:'Orders, invoices, products',noun:'person',Icon:Headphones,words:'customer support service orders returns shop'},
  {href:'/fit',title:'Is NounIQ right for you?',detail:'And what it does not have',noun:'process',Icon:Scale,words:'compare comparison alternative servicenow jira atlassian zendesk freshservice missing sso soc versus vs right fit'},
  {href:'/moving',title:'Move from another tool',detail:'A plan for four weeks',noun:'process',Icon:ArrowRight,words:'move moving migrate migration import switch replace export leave old tickets'},
  {href:'/product',title:'See how it works',detail:'One request in five steps',noun:'thing',Icon:Laptop,words:'product how works feature features tour demo laptop'},
  {href:'/docs#workflows',title:'Make a workflow live',detail:'A short guide',noun:'process',Icon:Route,words:'workflow builder rule rules automate approval publish guide'},
  {href:'/docs#start',title:'Bring your team in',detail:'A short guide',noun:'person',Icon:UserPlus,words:'invite team member role access add people guide'},
  {href:'/docs#operations',title:'See what is stuck',detail:'A short guide',noun:'process',Icon:History,words:'stuck late slow waiting report manager guide'},
  {href:'/docs',title:'All guides',detail:'One short page for each job',noun:'thing',Icon:BookOpen,words:'guide guides docs documentation manual learn help how'}
];
const skip=new Set('a an and are can do does for from how i in is it me my of on or our the to we what where who why with you your want need please'.split(' '));
export function findPlaces(text:string){
  const words=text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(w=>w.length>1&&!skip.has(w))??[];
  if(!words.length)return [];
  return places.map(p=>{
    const title=p.title.toLowerCase().split(/[^\p{L}\p{N}]+/u),all=p.words.split(/[ -]/);
    const fits=(list:string[],w:string)=>list.includes(w)?2:list.some(x=>x.startsWith(w)||x.length>3&&w.startsWith(x))?1:0;
    return {p,score:words.reduce((n,w)=>n+fits(title,w)*3+fits(all,w)*2,0)};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.p);
}
const first=['Who can see my data','Delete my data','Does NounIQ work now?'].map(t=>places.find(p=>p.title===t)!);
function AskBox(){
  const [text,type]=useState(''),found=findPlaces(text),shown=text.trim()?found:first;
  return <form role="search" aria-label="Find a page" className="m-0 flex min-w-0 flex-col gap-4" onSubmit={e=>{e.preventDefault();if(text.trim())location.href=found[0]?.href??'/contact';}}>
    <h2 id="foot-ask" className="m-0 text-title">What do you need?</h2>
    <SearchInput size="lg" aria-labelledby="foot-ask" placeholder="Say it your way, like “delete my data”" value={text} onValueChange={type} autoComplete="off" maxLength={120}/>
    <ul aria-live="polite" aria-label={text.trim()?'What we found':'People often look for'} className="m-0 flex list-none flex-col p-0 lg:min-h-48">{shown.map(({href,title,detail,noun,Icon})=><li key={href} className="border-b border-white/15 last:border-0">
        <Link hover href={href} className="group flex min-h-16 items-center gap-4 py-2 text-base-content"><Shape noun={noun} size="sm"><Icon/></Shape><span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{detail}</span></span><ArrowRight size={20} aria-hidden="true" className="flex-none motion-safe:transition-transform group-hover:translate-x-1"/></Link></li>)}
      {!shown.length&&<li><Link hover href="/contact" className="flex min-h-16 items-center gap-4 py-2 text-base-content"><Shape noun="person" size="sm"><MessageCircle/></Shape><span><span className="block font-semibold">Ask a person</span><span className="block text-sm text-muted">We have no page with these words.</span></span></Link></li>}</ul></form>;
}

const columns:{title:string;noun:Noun;Icon:LucideIcon;links:[string,string][]}[]=[
  {title:'Product',noun:'thing',Icon:Laptop,links:[['/product','How it works'],...productPages.map(p=>[p.href,p.name] as [string,string])]},
  {title:'Teams',noun:'person',Icon:Users,links:[['/solutions','All teams'],...teamPages.map(p=>[p.href,p.name] as [string,string]),['/fit','Is it right for you?'],['/moving','Moving here'],['/pricing','Price']]},
  {title:'Help',noun:'place',Icon:MapPin,links:[['/docs','Guides'],['/support','Support pages'],['/status','Does it work now?'],['/accessibility','For everybody'],['/contact','Talk to us'],['/contact?topic=security','Report a problem'],['/signup','Create a workspace'],['/login','Sign in']]},
  {title:'Company',noun:'process',Icon:Scale,links:[['/about','Who we are'],['/subprocessors','Who helps us'],['/privacy','Privacy'],['/terms','Terms'],['/security','Safety'],['/cookies','Cookies'],['/data-agreement','Data agreement']]}
];
// Each of these is true for the code and the servers today. Change the line when that changes.
const facts:[LucideIcon,string,string][]=[[Ban,'No ads and no trackers','/cookies'],[MapPin,'Kept in the United States','/subprocessors'],[History,'The app cannot edit the history','/security#history'],[Scale,'We never sell your data','/privacy#never']];

export type Health={works:boolean;pages:boolean;worker:boolean;at:string}|null;
export function useHealth(wait=false){
  const [health,set]=useState<Health>(),[busy,lock]=useState(false);
  async function check(){
    lock(true);
    try{const r=await fetch('/api/status');if(!r.ok)throw Error();set(await r.json());}catch{set(null);}finally{lock(false);}
  }
  useEffect(()=>{if(!wait)void check();},[wait]);
  return {health,busy,check};
}
function Live(){
  const [seen,see]=useState(false),box=useRef<HTMLSpanElement>(null);
  // Nobody sees the end of the page at first, so we ask only when it comes near.
  useEffect(()=>{const watch=new IntersectionObserver(([e])=>{if(e.isIntersecting){see(true);watch.disconnect();}},{rootMargin:'200px'});if(box.current)watch.observe(box.current);return ()=>watch.disconnect();},[]);
  const {health}=useHealth(!seen);
  return <span ref={box}><Link hover href="/status" className="inline-flex min-h-11 items-center gap-2.5 font-semibold text-base-content"><Status aria-hidden="true" color={health?.works?'success':health===undefined?'line':'warning'}/>{health===undefined?'We check if NounIQ works…':health?.works?'NounIQ works now':'Something is wrong now'}</Link></span>;
}
export function SiteFoot(){
  return <footer data-theme="dark" className="on-night bg-night px-page pt-14 pb-8 text-base-content md:pt-18">
    <div className="grid gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]"><AskBox/>
      <nav aria-label="All pages" className="grid min-w-0 grid-cols-2 content-start gap-x-6 gap-y-10 md:grid-cols-4">{columns.map(({title,noun,Icon,links})=><div key={title}><h2 className="m-0 mb-3 flex items-center gap-2.5 text-base font-semibold"><Shape noun={noun} size="xs"><Icon/></Shape>{title}</h2>
        <ul className="m-0 list-none p-0">{links.map(([href,name])=><li key={href}><Link hover href={href} aria-current={location.pathname===href?'page':undefined} className="inline-flex min-h-10 items-center text-muted hover:text-base-content aria-[current=page]:font-semibold aria-[current=page]:text-base-content">{name}</Link></li>)}</ul></div>)}</nav></div>
    <ul aria-label="What we promise" className="m-0 mt-12 grid list-none gap-x-8 border-y border-white/15 p-0 py-3 sm:grid-cols-2 xl:grid-cols-4">{facts.map(([Icon,words,href])=><li key={words}><Link hover href={href} className="flex min-h-12 items-center gap-3 text-base-content"><Icon size={20} aria-hidden="true" className="flex-none text-primary"/>{words}</Link></li>)}</ul>
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4 pt-6"><a href="/" className="flex-none"><img className="h-8.5" src="/branding/nouniq-horizontal-ivory.svg" alt="NounIQ home"/></a>
      <p className="m-0 flex-[1_1_16rem] text-sm text-muted">People, places, things and the work between them.<br/>© {new Date().getFullYear()} {company.name}, {company.place}</p><Live/>
      <Button variant="outline" onClick={()=>{scrollTo({top:0});document.querySelector<HTMLElement>('header a, [role=banner] a')?.focus({preventScroll:true});}}><ArrowUp aria-hidden="true"/>Back to the top</Button></div></footer>;
}
