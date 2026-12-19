import {Button,Checkbox,Fieldset,FieldsetLegend,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useEffect,useState} from 'react';
import {priorityNames} from '../priority.ts';
import type {Targets} from '../service-targets.ts';
import {BulkCatalog} from './bulk-catalog.tsx';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {DeadlineEditor,RegionalCalendars} from './deadline.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import type {Organization} from './organization.tsx';
import {BackLink,field,Heading,numberWords,Pic,RowItem,Rows,Sheet,span,Strip,Tag,tick,when} from './parts.tsx';
import {Wait} from './sentence-fields.tsx';
import {Fold} from './service-report.tsx';
import {row,SettingPage,wide} from './setting-page.tsx';

export type Service={targets:Targets|null;version:number|null;owner:string|null;issues:string[];id:string;definition:string;retired:boolean;child_only:boolean;audience:string|null;hours:string;review_on:string|null;revision:number};
type Unit={id:string;name:string};
const words:[RegExp,string][]=[[/owner/i,'No owner'],[/review due/i,'Check it'],[/schedule a review/i,'No date to check it'],[/hours/i,'No hours'],[/work que/i,'Nobody can do the work'],[/approval group/i,'Too few people decide'],[/inactive/i,'A person left'],[/paused/i,'Microsoft is off'],[/zero/i,'No room for jobs']];
export const issueWords=(issue:string)=>words.find(([look])=>look.test(issue))?.[1]??issue;

export function Services({base,go}:{base:string;go:Go}){
  const list=useResource<Service[]>(base+'catalog-settings'),org=useResource<Organization>(base+'organization'),[open,setOpen]=useState(''),[done,setDone]=useState('');
  const all=list.data??[],teams=org.data?.teams??[],live=all.filter(s=>s.version&&!s.retired&&!s.child_only),sick=live.filter(s=>s.issues.length),one=all.find(s=>s.id===open);
  useEffect(()=>{if(open)document.getElementById('one-service')?.focus();},[open]);
  const saved=async(text:string)=>{await list.reload();changed();setOpen('');setDone(text);};
  if(one)return <div className="flex flex-col gap-stack"><BackLink onClick={()=>setOpen('')}>Hours and promises</BackLink><Heading id="one-service" shape={<Pic text={one.definition} size="lg"/>} title={one.definition} lead={one.owner?one.owner+' looks after it.':'Nobody looks after it.'}>{!!one.version&&<Button variant="outline" onClick={()=>go({role:'designer',view:'Build',query:one.definition})}>Open the workflow</Button>}</Heading>
    <Policy key={one.id+one.revision} base={base} now={one} others={all} teams={teams} saved={()=>saved('We saved “'+one.definition+'”.')}/></div>;
  const line=(s:Service)=><RowItem key={s.id} shape={<Pic text={s.definition}/>} title={s.definition} detail={[s.hours.startsWith('Intake anytime')?'People can ask at any time':s.hours.replace(/\.$/,''),s.targets?'First answer in '+span(s.targets.response)+', done in '+span(s.targets.clock.minutes):'No promise',s.audience&&'Only for '+(teams.find(t=>t.id===s.audience)?.name??'one team')].filter(Boolean).join('. ')+'.'} open={()=>{setDone('');setOpen(s.id);}} label={'Change the hours and promises of '+s.definition}>
    {s.retired?<Tag>Not used</Tag>:s.child_only?<Tag>Only a part of others</Tag>:!s.version?<Tag>Not live</Tag>:s.issues.slice(0,2).map(i=><Tag key={i} tone="warning">{issueWords(i)}</Tag>)}</RowItem>;
  return <SettingPage go={go} title={!list.data?'Hours and promises':sick.length?numberWords(sick.length)+(sick.length===1?' needs a look.':' need a look.'):'Hours and promises'} lead="Who can ask, when you work on it, and how fast you promise to be."><Feedback error={list.error||org.error} message={done}/>
    {sick.length>0&&<><FillIn base={base} reload={async()=>{await list.reload();changed();}}/><Sheet title="Look at these" id="services-to-check"><Rows>{sick.map(line)}</Rows></Sheet></>}
    {list.data&&<Sheet title={sick.length?'The others':undefined} id="services-others" label="All of them">{all.length===sick.length?<p className="m-0 text-muted">{all.length?'There are no others.':'Make a workflow first.'}</p>:<Rows>{all.filter(s=>!sick.includes(s)).map(line)}</Rows>}</Sheet>}
    {all.length>1&&<Sheet label="Change many at the same time"><Fold title="Change many at the same time"><BulkCatalog base={base} services={all} teams={teams} refresh={async()=>{await list.reload();changed();}}/></Fold></Sheet>}</SettingPage>;
}

type Plan={token:string;changes:{name:string;version:number;owner:boolean;hours:string|null;review:string|null}[]};
// The computer can fill in only what is empty. A person sees the list first.
function FillIn({base,reload}:{base:string;reload:()=>Promise<void>}){
  const [plan,setPlan]=useState<Plan>(),a=useAction();
  return <Strip tone="primary" actions={plan?<><Button variant="ghost" disabled={a.busy} onClick={()=>setPlan(undefined)}>Cancel</Button><Button color="primary" disabled={a.busy} onClick={()=>void a.act(async()=>{try{await api(base+'catalog/defaults-apply',{token:plan.token});}finally{setPlan(undefined);await reload();}return 'Filled in.';})}>Yes, fill them in</Button></>:
      <Button variant="outline" disabled={a.busy} onClick={()=>void a.act(async()=>{const next=await api<Plan>(base+'catalog/defaults-preview',{});if(!next.changes.length)return 'There is nothing that we can fill in. Look at them one by one.';setPlan(next);})}>Show me</Button>}>
    {plan?<><strong>We fill in only what is empty:</strong><ul className="m-0 mt-1 pl-5">{plan.changes.map(c=><li key={c.name}>{c.name}: {[c.owner&&'the owner is the person who made it live',c.hours&&'“'+c.hours+'”',c.review&&'check it on '+when(c.review+'T12:00')].filter(Boolean).join(', ')}</li>)}</ul></>:a.error?<span role="alert">{a.error}</span>:a.notice||<><strong>We can fill in what is missing.</strong> You see the list first.</>}</Strip>;
}

function Policy({base,now,others,teams,saved}:{base:string;now:Service;others:Service[];teams:Unit[];saved:()=>Promise<void>}){
  const [audience,setAudience]=useState(now.audience??''),[hours,setHours]=useState(now.hours),[review,setReview]=useState(now.review_on??''),[use,setUse]=useState(now.retired?'retired':now.child_only?'child':'all'),[targets,setTargets]=useState<Targets|null>(now.targets),a=useAction();
  const same=others.filter(s=>s.id!==now.id&&s.targets),level=(n:number,next?:NonNullable<Targets['byPriority']>[string])=>{if(!targets)return;const byPriority={...targets.byPriority};if(next)byPriority[n]=next;else delete byPriority[n];setTargets({...targets,byPriority});};
  return <form className="m-0 flex flex-col gap-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'catalog-settings',{id:now.id,revision:now.revision,retired:use==='retired',childOnly:use==='child',audience:audience||null,hours,review:review||null,targets});await saved();});}}>
    {now.issues.length>0&&!!now.version&&!now.retired&&!now.child_only&&<Strip><strong>Look at this:</strong> {now.issues.map(issueWords).join(', ').toLowerCase()}.</Strip>}
    <Sheet title="Who can ask, and when" id="who-can-ask"><div className={row}><label className={field+wide}>How people use it<NativeSelect value={use} onChange={e=>setUse(e.target.value)}><option value="all">People can ask for it</option><option value="child">Only another workflow can start it</option><option value="retired">Nobody uses it anymore</option></NativeSelect></label>
        {use==='all'&&<label className={field+wide}>Who can ask<NativeSelect value={audience} onChange={e=>setAudience(e.target.value)}><option value="">Everybody here</option>{teams.map(t=><option key={t.id} value={t.id}>Only {t.name}</option>)}</NativeSelect></label>}</div>
      <div className={row}><label className={field+wide}>Hours, in your words<Input maxLength={240} placeholder="Monday to Friday, 9 to 5" value={hours} onChange={e=>setHours(e.target.value)}/></label><label className={field}>Check it again on<Input type="date" value={review} onChange={e=>setReview(e.target.value)}/></label></div>{use==='retired'&&<p className="m-0 text-muted">Open requests go on to the end.</p>}</Sheet>
    <Sheet title="What we promise" id="what-we-promise">{!targets&&same.length>0&&<label className={field+' self-start'}>Use the same promise as<NativeSelect value="" onChange={e=>{const from=same.find(s=>s.id===e.target.value);if(from)setTargets(from.targets);}}><option value="">Pick one</option>{same.map(s=><option key={s.id} value={s.id}>{s.definition}</option>)}</NativeSelect></label>}
      <DeadlineEditor service provider policy={targets?.clock} change={clock=>setTargets(clock?{...targets,clock,response:Math.min(clock.minutes,targets?.response??30)}:null)}/>
      {targets&&<><RegionalCalendars label="Done" policy={targets.clock} change={clock=>setTargets({...targets,clock})}/>
        <div role="group" aria-label="First answer" className="flex flex-wrap items-center gap-2.5"><span className="font-semibold">First answer in at most</span><Wait label="First answer" most={targets.clock.minutes} minutes={targets.response} change={response=>setTargets({...targets,response})}/></div>
        <Fold title="Other hours for the first answer"><DeadlineEditor service provider response policy={targets.responseClock} change={responseClock=>setTargets({...targets,responseClock})}/><RegionalCalendars label="First answer" policy={targets.responseClock} change={responseClock=>setTargets({...targets,responseClock})}/></Fold>
        <Fold title="Other promises when it matters more or less"><p className="m-0 text-muted">When somebody changes how much a request matters, the clock still counts from the start.</p>{[0,2,3].map(n=>{const name=priorityNames[n],own=targets.byPriority?.[n];return <Fieldset key={n} className="m-0 flex flex-col gap-3"><FieldsetLegend className="sr-only">{name}</FieldsetLegend><label className={tick}><Checkbox color="primary" checked={!!own} onChange={e=>level(n,e.target.checked?{response:targets.response,resolution:targets.clock.minutes}:undefined)}/>{name}: another promise</label>
          {own&&<div className="flex flex-col gap-3 rounded-2xl bg-shell p-4"><div className="flex flex-wrap items-center gap-2.5">First answer in <Wait label={name+': first answer'} most={own.resolution} minutes={own.response} change={response=>level(n,{...own,response})}/>, done in <Wait label={name+': done'} most={43200} minutes={own.resolution} change={resolution=>level(n,{...own,resolution,response:Math.min(own.response,resolution)})}/></div>
            <label className={tick}><Checkbox color="primary" checked={!!own.alwaysOn} onChange={e=>level(n,{...own,alwaysOn:e.target.checked})}/>The clock runs day and night, also on free days</label></div>}</Fieldset>;})}</Fold></>}</Sheet>
    <div className="flex items-center gap-3"><Button type="submit" color="primary" disabled={a.busy}>Save it</Button></div>{a.notice}</form>;
}
