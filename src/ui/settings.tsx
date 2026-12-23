import {Button,Card,CardBody,SearchInput} from '@wizeworks/silicaui-react';
import {Activity,AlarmClock,Archive,AtSign,CalendarOff,ChevronRight,Globe,KeyRound,ListChecks,Mail,Paperclip,Plug,Route,Shapes,Target,UserCog,UserPlus,Users,type LucideIcon} from 'lucide-react';
import {useState} from 'react';
import type {Settings as Data} from '../admin-page.ts';
import {atList} from '../email-domains.ts';
import {Feedback,useResource} from './common.tsx';
import type {Destination,Go} from './frame.tsx';
import {numberWords,onDay,Pic,RowItem,Rows,Section,Shape,Sheet,type Noun} from './parts.tsx';
import {ListTitle} from './table.tsx';

const at=(query:string):Destination=>({role:'designer',view:'Administration',query}),many=(n:number,one:string,more=one+'s')=>(n||'No')+' '+(n===1?one:more);
type Need={noun:Noun;icon:LucideIcon;title:string;detail:string;act:string;to:Destination;name?:string};
const problems:[RegExp,string,string][]=[[/owner/i,'has no owner','Pick a team in the first step, or say that you look after it.'],[/review/i,'needs a check','Look if it is still right. Then pick the next date.'],[/hours/i,'has no hours','Say when people can ask, and when the work starts.']];
// Only things that stop without an administrator are here. Each one opens the page that repairs it.
function cards({asks:a}:Data):Need[]{
  const list:Need[]=[],add=(on:unknown,noun:Noun,icon:LucideIcon,title:string,detail:string,act:string,to:Destination)=>{if(on)list.push({noun,icon,title,detail,act,to});};
  add(a.approvals,'person',Users,many(a.approvals,'decision has','decisions have')+' nobody to decide','The work waits until you pick a manager.','Pick somebody',at('Access'));
  for(const w of a.webhooks)list.push({noun:'process',icon:Plug,title:w.connection+' gets no messages',detail:many(w.count,'message')+' about “'+w.definition+'” did not arrive.',act:'Look at it',to:at('Connections')});
  add(a.receipts,'process',Plug,many(a.receipts,'receipt')+' did not come','The receipt service did not answer after three tries.','Look at it',at('Connections'));
  add(a.stopped,'process',Route,many(a.stopped,'request')+' stopped','A step could not start. Nobody else can repair it.','Repair it',{role:'designer',view:'Requests',query:''});
  add(a.mail,'process',Mail,many(a.mail,'email')+' did not go out','The address can be wrong, or the mail server said no.','Look at it',{role:'designer',view:'Email'});
  add(a.held,'process',Mail,many(a.held,'email waits','emails wait')+' for you','We do not know who sent it, or what it is about.','Read it',{role:'designer',view:'Email'});
  add(a.schedules,'process',AlarmClock,many(a.schedules,'planned request')+' could not start','The next one waits until you look at it.','Look at it',at('Automation'));
  add(a.paused,'person',KeyRound,'The Microsoft connection is off','Requests for access wait until you turn it on.','Look at it',at('Identities'));
  add(a.files,'thing',Paperclip,many(a.files,'file')+' can be dangerous','Nobody can open it now.','Look at it',at('Files'));
  add(a.backup==='late','thing',Archive,'The last backup is late','The plan says that there must be a newer one.','Look at it',at('Safety'));
  add(a.backup==='failed','thing',Archive,'The last backup did not work','The older backups are still there.','Look at it',at('Safety'));
  if(a.services.length>3)add(true,'process',Target,a.services.length+' workflows need a look','An owner, the hours or a check is missing.','Look at them',at('Services'));
  else for(const s of a.services){const hit=problems.find(([words])=>words.test(s.issue));list.push({noun:'process',icon:Target,name:s.definition,title:'“'+s.definition+'” '+(hit?.[1]??'needs a look'),detail:hit?.[2]??s.issue+'.',act:'Look at it',to:/owner/i.test(s.issue)?{role:'designer',view:'Build',query:s.definition}:at('Services')});}
  return list;
}
type Line=[icon:LucideIcon,title:string,detail:string,to:Destination,words:string];
function groups({facts:f,asks:a}:Data,manager:boolean):[string,Line[]][]{
  return [['People and access',[
      [UserCog,'Roles and access',many(f.administrators,'administrator')+', '+many(f.managers,'manager'),at('Access'),'role roles permission member suspend'],
      [UserPlus,'People',many(f.people,'person','people')+(f.invites?', '+many(f.invites,'invite')+' open':''),{role:'designer',view:'People'},'invite invitation code add import email phone directory'],
      [AtSign,'Whose email fits',!f.emails?'Anybody with a code':f.emails.length>2?atList(f.emails.slice(0,2))+' and '+(f.emails.length-2)+' more':'Only '+atList(f.emails),at('Emails'),'email domain address allowed list restrict sign up company'],
      [Users,'Teams',f.teams?many(f.teams,'team')+', '+many(f.workers,'person','people')+' do the work':'Make the first team',at('Teams'),'organization group queue approval reporting manager hours skills capacity'],
      [KeyRound,'Microsoft accounts',f.mapped?many(f.mapped,'person','people')+' connected':'Not connected',at('Identities'),'entra identity directory object id dispatch'],
      ...(manager?[[CalendarOff,'Out of office',f.covers?many(f.covers,'person','people')+' away now':'Nobody is away now',{role:'manager',view:'Cover'},'holiday delegate approval'] as Line]:[])]],
    ['Services',[
      [Route,'Processes',f.live+(f.live===1?' process live':' processes live'),{role:'designer',view:'Workflows'},'workflow catalog service builder template'],
      [Target,'Hours and promises','Who can ask, and how fast we answer',at('Services'),'service target policy review audience retire response resolution bulk'],
      [AlarmClock,'Requests that start by themselves',f.schedules?many(f.schedules,'plan')+' on':'None now',at('Automation'),'schedule automation timer recurring'],
      [Shapes,'Other kinds of things',f.types?many(f.types,'kind'):'Only places and things now',at('Records'),'record type noun custom field schema']]],
    ['Messages',[
      [Mail,'Email',f.mail?many(f.mail,'email')+' sent this week':'Nothing sent this week',{role:'designer',view:'Email'},'mail inbox delivery held'],
      [Globe,'Support page for customers',f.topics===null?'Off now':many(f.topics,'topic')+', live',at('Portal'),'portal website domain brand external']]],
    ['Data and safety',[
      [Archive,'Backups and how long we keep things',f.latest?'Last backup '+onDay(f.latest):a.backup==='none'?'No backup plan yet':'No backup yet',at('Safety'),'retention backup delete cleanup hold'],
      [Plug,'Connected systems',f.connections?many(f.connections,'connection')+' on':'None now',at('Connections'),'webhook subscription delivery receipt api'],
      [Paperclip,'Files',a.files?many(a.files,'file')+' to look at':'Who opened and sent files',at('Files'),'attachment scan quarantine download'],
      [ListChecks,'All requests','Each step of each request',{role:'designer',view:'Requests'},'execution run trace recovery history signal resume'],
      [Activity,'What works now','The parts behind the app',at('Health'),'queue health worker status']]]];
}
export function Settings({base,title,manager,go}:{base:string;title:string;manager:boolean;go:Go}){
  const {data,error}=useResource<Data>(base+'settings',30000),[term,setTerm]=useState(''),look=term.trim().toLowerCase();
  const asks=data?cards(data):[],found=data?groups(data,manager).map(([name,lines])=>[name,lines.filter(([,title,detail,,words])=>(name+' '+title+' '+detail+' '+words).toLowerCase().includes(look))] as const).filter(([,lines])=>lines.length):[];
  const first=data&&!data.facts.live;
  return <div className="flex flex-col gap-stack"><ListTitle title="Settings" note={data&&(asks.length?numberWords(asks.length)+(asks.length===1?' thing needs you.':' things need you.')+' Everything else in '+title+' is running.':'Everything in '+title+' is running.')}>
      <SearchInput className="w-full sm:w-72" aria-label="Search settings" placeholder="Search settings" value={term} onValueChange={setTerm}/></ListTitle><Feedback error={error}/>
    {!look&&asks.length>0&&<div className="grid gap-3.5 md:grid-cols-2" role="group" aria-label="Things that need you">{asks.map(c=><Card key={c.title} className="border-0 bg-note"><CardBody className="flex-row flex-wrap items-center gap-x-4 gap-y-3 p-4 md:px-5">{c.name?<Pic text={c.name}/>:<Shape noun={c.noun}><c.icon/></Shape>}
      <div className="min-w-0 flex-[1_1_11rem] wrap-anywhere"><h2 className="m-0 text-base font-semibold">{c.title}</h2><p className="m-0 text-sm">{c.detail}</p></div><Button variant="outline" aria-label={c.act+': '+c.title} onClick={()=>go(c.to)}>{c.act}</Button></CardBody></Card>)}</div>}
    {!look&&first&&<Sheet title="Start here" id="start-here" lead="Do these three things, and people can ask."><Rows>
      <RowItem shape={<Shape noun="process"><Route/></Shape>} title="Make the first thing that people can ask for" detail="Start with an example." open={()=>go({role:'designer',view:'New'})}><ChevronRight size={20} aria-hidden="true"/></RowItem>
      <RowItem shape={<Shape noun="person"><Users/></Shape>} title="Invite the people who do the work" detail={many(data.facts.workers,'person','people')+' now.'} open={()=>go({role:'designer',view:'People'})}><ChevronRight size={20} aria-hidden="true"/></RowItem>
      <RowItem shape={<Shape noun="place"><Users/></Shape>} title="Put them in a team" detail={many(data.facts.teams,'team')+' now.'} open={()=>go(at('Teams'))}><ChevronRight size={20} aria-hidden="true"/></RowItem></Rows></Sheet>}
    {data&&!found.length&&<p role="status" className="m-0 text-muted">No setting has these words.</p>}
    <div className="grid items-start gap-4 md:grid-cols-2">{found.map(([name,lines])=><Sheet key={name} label={name}><Section title={name}/><div className="flex flex-col">{lines.map(([Icon,title,detail,to])=><Button key={title} variant="ghost" className="-mx-3 flex h-auto justify-start gap-4 px-3 py-2.5 text-left leading-snug font-normal whitespace-normal" onClick={()=>go(to)}>
      <Icon size={22} className="flex-none text-primary" aria-hidden="true"/><span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{detail}</span></span><ChevronRight size={18} className="flex-none text-muted" aria-hidden="true"/></Button>)}</div></Sheet>)}</div></div>;
}
