import {Alert,AlertActions,AlertContent,Badge,Button,Card,CardBody,List,ListColGrow,ListRow,Step,Steps} from '@wizeworks/silicaui-react';
import {Armchair,BookOpen,Box,Building2,CalendarClock,Camera,Car,CircleHelp,DoorOpen,Droplets,FileText,Headphones,IdCard,KeyRound,
  Laptop,Lightbulb,LifeBuoy,Lock,Mail,MapPin,Monitor,Package,Phone,Plane,Presentation,Printer,Projector,Route,ScanBarcode,ShieldCheck,ShoppingCart,
  Smartphone,Thermometer,Truck,UserPlus,UserRound,Wallet,Warehouse,Wifi,Wrench,Zap,type LucideIcon} from 'lucide-react';
import {useEffect,useState,type CSSProperties,type ReactNode} from 'react';
import type {PathStep} from '../request-path.ts';

export type Noun='person'|'place'|'thing'|'process';
export type Picture={noun:Noun;Icon:LucideIcon};

export function initials(name?:string|null){
  const words=(name??'').trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0]??'')+(words.length>1?words[words.length-1][0]:'')).toUpperCase()||'?';
}
export const firstName=(name?:string|null)=>(name??'').trim().split(/\s+/)[0]||'Somebody';

// The silhouette says what kind of noun this is: person, place, thing or process.
export function Shape({noun,size=44,children,className=''}:{noun:Noun;size?:number;children?:ReactNode;className?:string}){
  return <span aria-hidden="true" className={'shape shape-'+noun+' '+className} style={{'--shape':size/16+'rem'} as CSSProperties}>{children}</span>;
}
export function Face({name,size=44}:{name?:string|null;size?:number}){
  return <Shape noun="person" size={size}>{name?initials(name):<UserRound/>}</Shape>;
}
const pictures:[RegExp,Noun,LucideIcon][]=[
  [/laptop|computer|macbook|notebook/i,'thing',Laptop],[/\bdock\b|monitor|display|screen/i,'thing',Monitor],
  [/phone|mobile|tablet/i,'thing',Smartphone],[/camera|photo/i,'thing',Camera],[/projector/i,'thing',Projector],[/print|toner/i,'thing',Printer],
  [/headset|headphone/i,'thing',Headphones],[/scanner|barcode/i,'thing',ScanBarcode],[/hardware|equipment|keyboard|mouse|device|asset/i,'thing',Package],
  [/wi-?fi|network|vpn|internet/i,'place',Wifi],[/tap\b|leak|water|sink|drain/i,'place',Droplets],[/too (cold|hot)|heat|air con|temperature/i,'place',Thermometer],
  [/light|lamp/i,'place',Lightbulb],[/power cut|electric|socket/i,'place',Zap],[/warehouse/i,'place',Warehouse],[/desk|chair|furniture/i,'place',Armchair],
  [/meeting room|\broom\b/i,'place',Presentation],[/door|badge|building access/i,'place',DoorOpen],[/facilit|building|office|repair|fix|broken|clean/i,'place',Wrench],
  [/onboard|on board|new (person|hire|starter|employee)|somebody new|starter/i,'person',UserPlus],[/leav|offboard|contact|people|person/i,'person',UserRound],
  [/access|permission|licen[cs]e|\bapp\b|software|account/i,'process',KeyRound],[/password|sign.?in|lock/i,'process',Lock],[/mail|e-?mail/i,'process',Mail],
  [/security|risk|alert|incident/i,'process',ShieldCheck],[/purchase|buy|order|procure/i,'process',ShoppingCart],[/expense|invoice|pay|budget/i,'process',Wallet],
  [/travel|trip|country|flight/i,'process',Plane],[/vehicle|\bcar\b|fleet/i,'thing',Car],[/ship|courier|deliver/i,'process',Truck],[/card|identity/i,'person',IdCard],
  [/problem|help|support|question/i,'process',LifeBuoy],[/document|contract|form|policy/i,'process',FileText],[/schedule|book|leave|time off/i,'process',CalendarClock]];
// The picture comes from the words people chose. It never changes what the request does.
export function pictureFor(text:string,kind?:string|null):Picture{
  const match=pictures.find(([words])=>words.test(text));
  if(kind==='asset')return {noun:'thing',Icon:match?.[1]==='thing'?match[2]:Box};
  if(kind==='place')return {noun:'place',Icon:match?.[1]==='place'?match[2]:MapPin};
  if(match)return {noun:match[1],Icon:match[2]};
  return {noun:'process',Icon:kind==='general'?CircleHelp:Route};
}
export function Pic({text,kind,size=44}:{text:string;kind?:string|null;size?:number}){
  const {noun,Icon}=pictureFor(text,kind);
  return <Shape noun={noun} size={size}><Icon/></Shape>;
}
export const nounIcons:Record<Noun,LucideIcon>={person:UserRound,place:MapPin,thing:Box,process:Route};
export {BookOpen,Building2,Phone};

// Everything below is SilicaUI with the spacing and words of the approved boards.
export function Heading({title,lead,children,id,shape}:{title:ReactNode;lead?:ReactNode;children?:ReactNode;id?:string;shape?:ReactNode}){
  return <header className="flex flex-wrap items-end gap-x-6 gap-y-4">{shape}<div className="min-w-0 flex-[1_1_20rem]"><h1 id={id} tabIndex={-1} className="m-0 text-4xl font-bold tracking-tight md:text-5xl">{title}</h1>
    {lead&&<p className="mt-2 mb-0 max-w-[64ch] text-lg text-muted">{lead}</p>}</div>{children&&<div className="flex flex-wrap items-center gap-2">{children}</div>}</header>;
}
export function Sheet({title,actions,children,className='',id,label,lead}:{title?:ReactNode;actions?:ReactNode;children?:ReactNode;className?:string;id?:string;label?:string;lead?:ReactNode}){
  return <Card role="region" className={className} aria-label={label} aria-labelledby={!label&&id&&title?id:undefined}><CardBody>
    {(title||actions)&&<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">{title&&<h2 id={id} tabIndex={-1} className="m-0 text-xl font-semibold">{title}</h2>}{actions}</div>}
    {lead&&<p className="m-0 text-muted">{lead}</p>}{children}</CardBody></Card>;
}
const words=(title:ReactNode,detail:ReactNode)=><><span className="block font-semibold">{title}</span>{detail&&<span className="block text-sm text-muted">{detail}</span>}</>;
export function Rows({children,label}:{children:ReactNode;label?:string}){
  return <List role="list" aria-label={label}>{children}</List>;
}
export function RowItem({shape,title,detail,children,open,current,label}:{shape?:ReactNode;title:ReactNode;detail?:ReactNode;children?:ReactNode;open?:()=>void;current?:boolean;label?:string}){
  const body=<>{shape}<ListColGrow className="text-left wrap-anywhere">{words(title,detail)}</ListColGrow></>;
  return <ListRow role="listitem" className="flex-wrap px-0">{open?<Button variant="ghost" className="flex h-auto min-w-0 flex-[1_1_15rem] items-center justify-start gap-4 p-2 font-normal whitespace-normal" aria-current={current?'true':undefined} aria-label={label} onClick={open}>{body}</Button>:
    <div className="flex min-w-0 flex-[1_1_15rem] items-center gap-4 p-2">{body}</div>}{children&&<div className="flex flex-wrap items-center gap-2 text-sm text-muted">{children}</div>}</ListRow>;
}
export type Tone='neutral'|'primary'|'secondary'|'warning'|'error';
export function Tag({tone='neutral',children}:{tone?:Tone;children:ReactNode}){
  return <Badge variant="soft" color={tone}>{children}</Badge>;
}
export function Strip({icon:Icon,tone='warning',children,actions,role='note',label}:{icon?:LucideIcon;tone?:'warning'|'primary'|'error';children:ReactNode;actions?:ReactNode;role?:string;label?:string}){
  return <Alert variant="soft" color={tone} role={role} aria-label={label} className="m-0 flex-wrap items-center text-base-content">{Icon&&<Icon aria-hidden="true"/>}<AlertContent className="min-w-[min(100%,16rem)]">{children}</AlertContent>{actions&&<AlertActions>{actions}</AlertActions>}</Alert>;
}
export function Pair({label,value,shape}:{label:ReactNode;value?:ReactNode;shape?:ReactNode}){
  return <div className="flex min-w-0 items-center gap-3.5">{shape}<div className="min-w-0 wrap-anywhere">{words(label,value)}</div></div>;
}

const clock=(d:Date)=>d.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
const days=(d:Date)=>Math.round((new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime()-new Date(new Date().toDateString()).getTime())/864e5);
// Dates in words people say: 3:00 PM, Yesterday, Tuesday, January 4.
export function when(value:string|null|undefined,full=false){
  if(!value)return '';
  const d=new Date(value),far=days(d);
  const day=far===0?'':far===-1?'Yesterday':far===1?'Tomorrow':far>1&&far<7||far<-1&&far>-7?d.toLocaleDateString(undefined,{weekday:'long'}):
    d.toLocaleDateString(undefined,{month:'long',day:'numeric',...(d.getFullYear()===new Date().getFullYear()?{}:{year:'numeric'})});
  return far===0?(full?'Today, ':'')+clock(d):full?day+', '+clock(d):day;
}
export function dueWords(value:string|null|undefined){
  if(!value)return '';
  const d=new Date(value);
  if(d.getTime()<Date.now())return 'Late since '+when(value);
  return 'Due '+(days(d)===0?clock(d):when(value));
}
export const isLate=(value:string|null|undefined)=>!!value&&new Date(value).getTime()<Date.now();
export function When({value,full=false}:{value:string;full?:boolean}){
  return <time dateTime={value} title={new Date(value).toLocaleString()}>{when(value,full)}</time>;
}
export function span(minutes:number|null|undefined){
  if(minutes===null||minutes===undefined)return 'Not known yet';
  if(minutes<1)return 'Less than a minute';
  if(minutes<60)return Math.round(minutes)+(Math.round(minutes)===1?' minute':' minutes');
  if(minutes<60*36){const h=Math.round(minutes/6)/10;return h+(h===1?' hour':' hours');}
  const d=Math.round(minutes/144)/10;return d+(d===1?' day':' days');
}

export function stepWords(step:PathStep):string{
  const who=step.me?'You':step.who?firstName(step.who):step.team;
  switch(step.type){
    case 'start':return (who??'Somebody')+' asked';
    case 'approval':
      if(step.state==='stopped')return step.result==='late'?'No answer in time':step.result==='no'?(who??'A manager')+' said no':'Stopped here';
      if(step.state==='done')return (who??'A manager')+' said yes';
      if(step.state==='now')return who?who+(step.me?' decide':' decides'):'A manager decides';
      return (who??'A manager')+' decides';
    case 'task':
      if(step.state==='stopped')return 'Stopped here';
      if(step.state==='done')return (who??'The team')+(step.me?' are done':' is done');
      if(step.state==='now')return step.who||step.me?who+(step.me?' have it':' has it'):step.team?'Waits for '+step.team:'Waits for a person';
      return who?'Then '+(step.me?'you':who):'Then somebody does it';
    case 'confirm':return step.state==='done'?who+(step.me?' said it works':' said it works'):step.me?'You say it works':who+' says it works';
    case 'related':return step.state==='done'?'Related work is done':step.state==='stopped'?'Related work stopped':'Related work';
    case 'wait':return step.state==='done'?'The wait is over':step.state==='stopped'?'Stopped here':'We wait';
    default:return step.state==='done'?'Checked':step.state==='stopped'?'Stopped here':'A quick check';
  }
}
export function stepTime(step:PathStep){
  if(step.state==='now')return step.due?dueWords(step.due):'Now';
  if(step.at&&step.state!=='next')return when(step.at);
  return step.state==='next'?'Next':'';
}
const marks={done:'\u2713',now:'',next:' ',stopped:'\u2715'};
const stepColor={done:'primary',now:'neutral',next:undefined,stopped:'error'} as const;
function useNarrow(){
  const [narrow,setNarrow]=useState(()=>matchMedia('(max-width:46.25rem)').matches);
  useEffect(()=>{const m=matchMedia('(max-width:46.25rem)'),on=()=>setNarrow(m.matches);m.addEventListener('change',on);return ()=>m.removeEventListener('change',on);},[]);
  return narrow;
}
// SilicaUI Steps. The person who has it now gets the person shape, see step-now in silica.css.
export function Path({steps,label='Who has it now'}:{steps:PathStep[];label?:string}){
  const narrow=useNarrow();
  if(!steps.length)return null;
  return <Steps vertical={narrow} aria-label={label}>{steps.map(step=><Step key={step.id} color={stepColor[step.state]} className={step.state==='now'?'step-now':undefined} aria-current={step.state==='now'?'step':undefined}
    data-content={step.state==='now'?initials(step.who??step.team):marks[step.state]}><span className="wrap-anywhere">{words(stepWords(step),stepTime(step))}</span></Step>)}</Steps>;
}
export function MiniPath({steps}:{steps:PathStep[]}){
  const at=steps.findIndex(s=>s.state==='now'||s.state==='stopped'),step=steps[at];
  return <span className="inline-flex items-center gap-2">{step?.state==='now'&&<Face name={step.who??step.team} size={28}/>}{at<0?'All steps done':'Step '+(at+1)+' of '+steps.length}</span>;
}
export const stepNow=(steps:PathStep[]|undefined)=>steps?.find(s=>s.state==='now'||s.state==='stopped');
