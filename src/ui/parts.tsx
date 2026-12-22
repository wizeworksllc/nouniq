import {Alert,AlertActions,AlertContent,Badge,Button,Card,CardBody,List,ListColGrow,ListRow,Step,Steps} from '@wizeworks/silicaui-react';
import {Armchair,ArrowLeft,BookOpen,Box,Building2,CalendarClock,Camera,Car,CircleHelp,DoorOpen,Droplets,FileText,Headphones,IdCard,KeyRound,
  Laptop,Lightbulb,LifeBuoy,Lock,Mail,MapPin,Monitor,Package,Phone,Plane,Plug,Presentation,Printer,Projector,Route,ScanBarcode,Settings,ShieldCheck,ShoppingCart,
  Smartphone,Thermometer,Truck,UserPlus,UserRound,Wallet,Warehouse,Wifi,Wrench,Zap,type LucideIcon} from 'lucide-react';
import {Fragment,useEffect,useState,type ComponentProps,type ReactNode} from 'react';
import type {PathStep} from '../request-path.ts';

export type Noun='person'|'place'|'thing'|'process';
export type Picture={noun:Noun;Icon:LucideIcon};

export function initials(name?:string|null){
  const words=(name??'').trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0]??'')+(words.length>1?words[words.length-1][0]:'')).toUpperCase()||'?';
}
// A title says small numbers in words, like people do.
const small=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'];
export const numberWords=(n:number)=>small[n]??String(n);
export const listOf=(names:string[])=>names.length>3?names.slice(0,2).join(', ')+' and '+(names.length-2)+' others':names.length>1?names.slice(0,-1).join(', ')+' and '+names[names.length-1]:names[0]??'';
export const firstName=(name?:string|null)=>(name??'').trim().split(/\s+/)[0]||'Somebody';

// The silhouette says what kind of noun this is: person, place, thing or process.
export type Size='xs'|'sm'|'fit'|'md'|'lg'|'xl';
export function Shape({noun,size='md',children}:{noun:Noun;size?:Size;children?:ReactNode}){
  return <span aria-hidden="true" className={'shape shape-'+noun+' shape-'+size}>{children}</span>;
}
export function Face({name,size}:{name?:string|null;size?:Size}){
  return <Shape noun="person" size={size}>{name?initials(name.replace(/ \(agent\)$/i,'')):<UserRound/>}</Shape>;
}
const pictures:[RegExp,Noun,LucideIcon][]=[
  [/\bdock\b/i,'thing',Plug],[/laptop|computer|macbook|notebook/i,'thing',Laptop],[/monitor|display|screen/i,'thing',Monitor],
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
export function Pic({text,kind,size}:{text:string;kind?:string|null;size?:Size}){
  const {noun,Icon}=pictureFor(text,kind);
  return <Shape noun={noun} size={size}><Icon/></Shape>;
}
export const nounIcons:Record<Noun,LucideIcon>={person:UserRound,place:MapPin,thing:Box,process:Settings};
export {BookOpen,Building2,Phone};

// Everything below is SilicaUI with the spacing and words of the approved boards.
// A link that looks like a button.
export function LinkButton({href,className='',children,variant,...more}:{href:string}&ComponentProps<typeof Button>){
  return <Button variant={variant} className={'no-underline '+className} render={<a href={href}/>} {...more}>{children}</Button>;
}
// A band goes from edge to edge. Its content keeps the width of the page.
export function Band({children,sheet=false,className='',labelledby}:{children:ReactNode;sheet?:boolean;className?:string;labelledby?:string}){
  return <section aria-labelledby={labelledby} className={'m-0 flex flex-col px-page '+(sheet?'flex-1 bg-base-100 pt-8 pb-28 md:pt-11 md:pb-14 ':'')+className}>{children}</section>;
}
export function Page({children}:{children:ReactNode}){
  return <div className="flex flex-1 flex-col gap-stack px-page pt-5 pb-28 md:pt-7 md:pb-16">{children}</div>;
}
// On a phone the end of the page is one white band, down to the bottom.
export const tail='flex flex-col gap-stack max-md:-mx-page max-md:-mb-28 max-md:flex-1 max-md:bg-base-100 max-md:px-page max-md:pb-28';
// A phone has no title bar on inner pages, so it gets an arrow.
export function Back({to,onClick}:{to:string;onClick:()=>void}){
  return <div className="-mb-2 md:hidden"><Button variant="ghost" className="btn-square -ml-3" aria-label={'Back to '+to} onClick={onClick}><ArrowLeft size={22}/></Button></div>;
}
// The boards show where the page came from, in words, on every screen.
export function BackLink({children,onClick}:{children:ReactNode;onClick:()=>void}){
  return <Button variant="ghost" color="primary" className="-mb-3 -ml-3 self-start" onClick={onClick}><ArrowLeft size={18}/>{children}</Button>;
}
export const sides='grid items-start gap-4 lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]';
export function Heading({title,lead,children,id,shape,big=false}:{title:ReactNode;lead?:ReactNode;children?:ReactNode;id?:string;shape?:ReactNode;big?:boolean}){
  return <header className={'flex flex-wrap gap-x-4 gap-y-4 md:gap-x-6 '+(shape?'items-center':'items-end')}>{shape}<div className="min-w-0 flex-[1_1_16rem]"><h1 id={id} tabIndex={-1} className={'m-0 font-bold text-balance '+(big?'text-headline':'text-title')}>{title}</h1>
    {lead&&<p className="mt-2 mb-0 max-w-prose text-lg leading-snug text-muted md:mt-2.5">{lead}</p>}</div>{children&&<div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:has-[.input-group]:w-full">{children}</div>}</header>;
}
export function Section({title,id,actions,band}:{title:ReactNode;id?:string;actions?:ReactNode;band?:boolean}){
  return <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2"><h2 id={id} tabIndex={-1} className={'m-0 font-semibold '+(band?'text-band':'text-section')}>{title}</h2>{actions}</div>;
}
export function Sheet({title,actions,children,className='',id,label,lead}:{title?:ReactNode;actions?:ReactNode;children?:ReactNode;className?:string;id?:string;label?:string;lead?:ReactNode}){
  return <Card role="region" className={'border-0 max-md:-mx-page max-md:rounded-none '+className} aria-label={label} aria-labelledby={!label&&id&&title?id:undefined}><CardBody className={'gap-3 px-page py-panel md:px-panel '+(title?'':'[&_.list-row:first-child]:pt-0 [&_.list-row:last-child]:pb-0')}>
    {title?<Section title={title} id={id} actions={actions}/>:actions}
    {lead&&<p className="m-0 text-muted">{lead}</p>}{children}</CardBody></Card>;
}
// One field of a form: the name is above the box, and a hint can be under it.
export const field='m-0 flex flex-col gap-1.5 font-semibold [&>small]:font-normal [&>small]:text-muted [&_:is(input,textarea,select)]:font-normal',tick='m-0 flex items-start gap-3 font-normal';
const words=(title:ReactNode,detail:ReactNode,big=false)=><><span className={'block font-semibold '+(big?'md:text-lg':'')}>{title}</span>{detail&&<span className={'block text-muted '+(big?'text-sm md:text-base':'text-sm')}>{detail}</span>}</>;
// The words beside the colors of a chart. A color is never the only sign.
export function Legend({items}:{items:[paint:string,label:string][]}){
  return <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 text-sm">{items.map(([paint,label])=><li key={label} className="inline-flex items-center gap-2"><span aria-hidden="true" className={'size-3 rounded-xs '+paint}/>{label}</li>)}</ul>;
}
// A table with the lines and spaces of the boards. It becomes a list on a small screen.
export const tableLook='[&_th]:text-base [&_thead_th]:text-sm [&_thead_th]:font-semibold [&_thead_th]:text-muted! [&_thead_th]:wrap-normal [&_tr]:border-base-300 @2xl:[&_:is(th,td)]:py-3 [&_:is(th,td):first-child]:pl-0 [&_:is(th,td):last-child]:pr-0 @max-2xl:[&_td]:pl-0';
export function Rows({children,label}:{children:ReactNode;label?:string}){
  return <List role="list" aria-label={label}>{children}</List>;
}
// The button is the name. Its click area covers the row, so the whole row opens.
export function RowItem({shape,title,detail,children,open,current,label,big,below,wide}:{wide?:boolean;big?:boolean;below?:ReactNode;shape?:ReactNode;title:ReactNode;detail?:ReactNode;children?:ReactNode;open?:()=>void;current?:boolean;label?:string}){
  const body=<>{shape}<ListColGrow className="text-left wrap-anywhere">{words(title,detail,big)}</ListColGrow></>,line='flex min-w-0 flex-[1_1_12rem] items-center justify-start gap-4';
  return <ListRow role="listitem" className={'relative flex-wrap gap-x-5 gap-y-2.5 border-base-300 px-0 '+(big?'py-3.5 md:py-5':'py-3.5')}>{open?<Button variant="link" color="neutral" className={line+" static h-auto p-0 leading-snug font-normal whitespace-normal no-underline after:absolute after:inset-0 after:content-[''] active:transform-none"} aria-current={current?'true':undefined} aria-label={label} onClick={open}>{body}</Button>:
    <div className={line}>{body}</div>}{children&&<div className={'flex flex-wrap items-center gap-x-5 gap-y-2 text-muted [&_.btn]:relative [&_.btn]:z-1 '+(wide?'max-md:w-full':'')}>{children}</div>}{below&&<div className={'relative z-1 w-full '+(big?'max-md:hidden':'')}>{below}</div>}</ListRow>;
}
export type Tone='neutral'|'primary'|'secondary'|'warning'|'error';
// The colors are in the theme, in silica.css. SilicaUI makes the parts from them.
const tones={neutral:'shell',primary:'calm',secondary:'secondary',warning:'note',error:'alarm'};
export function Tag({tone='neutral',children}:{tone?:Tone;children:ReactNode}){
  return <Badge size="sm" color={tones[tone]}>{children}</Badge>;
}
export function Strip({icon:Icon,tone='warning',children,actions,role='note',label}:{icon?:LucideIcon;tone?:'warning'|'primary'|'error';children:ReactNode;actions?:ReactNode;role?:string;label?:string}){
  return <Alert color={tones[tone]} role={role} aria-label={label} className="m-0 flex-wrap items-center gap-x-4 gap-y-3 p-4 md:px-5 [&>svg]:transform-none">{Icon&&<Icon aria-hidden="true"/>}<AlertContent className="flex-[1_1_14rem] text-base-content">{children}</AlertContent>{actions&&<AlertActions className="m-0 max-w-full shrink flex-wrap">{actions}</AlertActions>}</Alert>;
}
export function Pair({label,value,shape}:{label:ReactNode;value?:ReactNode;shape?:ReactNode}){
  return <div className="flex min-w-0 items-center gap-4">{shape}<div className="min-w-0 wrap-anywhere">{words(label,value)}</div></div>;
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
const far=(value:string)=>days(new Date(value));
// The day alone, for a fact or a table: Today, Yesterday, January 4.
export const theDay=(value:string)=>far(value)===0?'Today':when(value);
// Inside a sentence: at 3:00 PM, yesterday, on Tuesday.
export const onDay=(value:string)=>far(value)===0?'at '+when(value):far(value)===-1?'yesterday':far(value)===1?'tomorrow':'on '+when(value);
export const sinceDay=(value:string)=>far(value)===0?'today':far(value)===-1?'yesterday':when(value);
export const exact=(value:string)=>when(value,far(value)!==0).replace('Yesterday','yesterday');
export function dueWords(value:string|null|undefined){
  if(!value)return '';
  const d=new Date(value);
  if(d.getTime()<Date.now())return 'Late since '+when(value).replace('Yesterday','yesterday');
  return 'Due '+(days(d)===0?clock(d):when(value).replace('Tomorrow','tomorrow'));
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
  // A customer has no name here. "A customer" stays whole, so it does not turn into "A".
  const who=step.me?'You':step.who==='A customer'?'The customer':step.who?firstName(step.who):step.team;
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
  return step.state==='next'&&step.type==='confirm'?'Then we close it':'';
}
// The same step before anything is sent.
export function planWords(step:PathStep){
  const who=step.who?firstName(step.who):step.team;
  switch(step.type){
    case 'approval':return {title:(step.me?'You say':(who??'A manager')+' says')+' yes or no',detail:'The work starts after a yes.'};
    case 'task':return {title:(step.me?'You do':(who??'Somebody')+' does')+' the work',detail:step.who||step.team?undefined:'A manager picks the person.'};
    case 'confirm':return {title:'You say it works',detail:'Nothing closes until you do.'};
    case 'related':return {title:'Related work starts',detail:'Other people help with a part.'};
    case 'wait':return {title:'We wait for the right time',detail:undefined};
    default:return {title:'A quick check',detail:'It happens by itself.'};
  }
}
const marks={done:'\u2713',now:'',next:' ',stopped:'\u2715'};
const stepColor={done:'primary',now:undefined,next:undefined,stopped:'error'} as const;
function useMedia(query:string){
  const [on,set]=useState(()=>matchMedia(query).matches);
  useEffect(()=>{const m=matchMedia(query),look=()=>set(m.matches);look();m.addEventListener('change',look);return ()=>m.removeEventListener('change',look);},[query]);
  return on;
}
const useNarrow=()=>useMedia('(max-width:47.99rem)');
// Wide enough to show a list and the one you picked next to each other.
export const useTwoSides=()=>useMedia('(min-width:64rem)');
// SilicaUI Steps. The rules for the marks are under path in silica.css.
export type PathLine={id:string;state:PathStep['state'];words:string;time?:string;face?:string|null};
export function PathLines({lines,label,tall=false}:{lines:PathLine[];label:string;tall?:boolean}){
  const narrow=useNarrow()||tall||lines.length>6;
  if(!lines.length)return null;
  return <Steps vertical={narrow} className="path" aria-label={label}>{lines.map(l=><Step key={l.id} color={stepColor[l.state]} className={l.state==='now'?'step-now':l.state==='next'?'step-next':undefined} aria-current={l.state==='now'?'step':undefined}
    data-content={l.state==='now'?initials(l.face):marks[l.state]}><span className={'wrap-anywhere '+(narrow?'flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3':'')}>
      <span className={'block '+(l.state==='now'?'font-semibold':l.state==='next'?'text-muted':'font-medium')}>{l.words}</span><span className="block text-sm text-muted">{l.time}</span></span></Step>)}</Steps>;
}
export function Path({steps,label='Who has it now'}:{steps:PathStep[];label?:string}){
  return <PathLines label={label} lines={steps.map(s=>({id:s.id,state:s.state,words:stepWords(s),time:stepTime(s),face:s.who??s.team}))}/>;
}
// The same path in one line: filled dots are done, the face has it now, empty dots are next.
export function MiniPath({steps}:{steps:PathStep[]}){
  const at=steps.findIndex(s=>s.state==='now'||s.state==='stopped'),step=steps[at],words=at<0?'All steps done':'Step '+(at+1)+' of '+steps.length;
  const face=step&&<Face name={step.who??step.team} size="xs"/>;
  if(steps.length>7)return <span className="inline-flex items-center gap-2">{face}{words}</span>;
  return <span role="img" aria-label={words} className="inline-flex items-center gap-1.5">{steps.map((s,i)=><Fragment key={s.id}>
    {i>0&&<span className={'h-0.5 w-3 max-md:hidden '+(s.state==='next'?'bg-base-300':'bg-primary')}/>}
    {s===step?face:<span className={'size-2.5 rounded-full max-md:hidden '+(s.state==='done'?'bg-primary':'border-2 border-line')}/>}</Fragment>)}</span>;
}
export const stepNow=(steps:PathStep[]|undefined)=>steps?.find(s=>s.state==='now'||s.state==='stopped');
