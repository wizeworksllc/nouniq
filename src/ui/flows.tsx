import {Button,CardBody,Input,NativeSelect,SearchInput,SelectableCard} from '@wizeworks/silicaui-react';
import {ChevronRight,Plus,TriangleAlert,Upload} from 'lucide-react';
import {useState} from 'react';
import type {WorkflowRow} from '../admin-page.ts';
import {onboardingTeams} from '../onboarding.ts';
import {graphOf,type StudioData} from './builder.tsx';
import {api,ApiError,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import type {Organization} from './organization.tsx';
import {BackLink,field,Heading,numberWords,Pic,RowItem,Rows,Sheet,Strip,Tag,type Tone} from './parts.tsx';
import {templates,templateSteps} from './templates.ts';

const lost='Choose an owner team or republish with a responsible administrator';
function state(w:WorkflowRow):[string,Tone]{
  if(w.retired)return ['Not used anymore','neutral'];
  if(w.version===null)return ['Not live yet','warning'];
  if(w.issues.includes(lost))return ['No owner','warning'];
  if(w.changed)return ['Not live yet, version '+w.draft,'warning'];
  if(w.issues.length)return ['Needs a look','warning'];
  if(w.child_only)return ['Part of others','neutral'];
  if(w.review_on&&Date.parse(w.review_on)-Date.now()<45*864e5)return ['Look at it in '+new Date(w.review_on+'T00:00').toLocaleDateString(undefined,{month:'long'}),'neutral'];
  return ['Live','primary'];
}
// Things that need somebody come first. Then the ones that people ask for most.
const rank=(w:WorkflowRow)=>w.retired?3:state(w)[1]==='warning'?0:w.child_only?2:1;

export function Workflows({base,go}:{base:string;go:Go}){
  const list=useResource<WorkflowRow[]>(base+'workflow-list',30000),a=useAction(),[term,setTerm]=useState(''),[all,setAll]=useState(false);
  const rows=list.data,live=rows?.filter(w=>w.version!==null&&!w.retired&&!w.child_only).length??0,alone=rows?.filter(w=>!w.retired&&w.version!==null&&w.issues.includes(lost))??[];
  const look=term.trim().toLowerCase(),found=rows?.filter(w=>(w.definition+' '+w.summary+' '+(w.owner??'')).toLowerCase().includes(look)).sort((a,b)=>rank(a)-rank(b)||b.asked-a.asked||a.definition.localeCompare(b.definition))??[];
  const shown=all||look?found:found.slice(0,9),own=(w:WorkflowRow)=>void a.act(async()=>{await api(base+'service-owner',{id:w.id,revision:w.revision});await list.reload();changed();return 'You look after “'+w.definition+'” now.';});
  return <div className="flex flex-col gap-stack"><Heading title={!rows?'Workflows':live?numberWords(live)+(live===1?' thing':' things')+' people can ask for.':'Nobody can ask for anything yet.'} lead="Each one has a workflow: the steps from “I need” to “I have it”.">
      <Button variant="outline" onClick={()=>go({role:'designer',view:'Import'})}><Upload size={18}/>Bring one in</Button><Button color="primary" onClick={()=>go({role:'designer',view:'New'})}><Plus size={18}/>Make a new one</Button></Heading>
    <Feedback error={list.error}/>{a.notice}
    {alone.length>0&&<Strip icon={TriangleAlert} actions={alone.length===1&&<Button color="paper" disabled={a.busy} onClick={()=>own(alone[0])}>I look after it</Button>}><p className="m-0">{alone.length===1?<><strong>“{alone[0].definition}” has no owner.</strong> Somebody must look after it.</>:<><strong>{numberWords(alone.length)} workflows have no owner.</strong> Open one, and pick a team in its first step.</>}</p></Strip>}
    {(rows?.length??0)>9&&<SearchInput className="w-full sm:max-w-96" aria-label="Find a workflow" placeholder={'Find one of '+rows!.length} value={term} onValueChange={setTerm}/>}
    {rows&&<Sheet label="Workflows">{!found.length&&<p className="m-0 text-muted">{look?'No workflow has these words.':'Make the first one. Start with an example, and change the words.'}</p>}
      <Rows>{shown.map(w=>{const [label,tone]=state(w);return <RowItem key={w.id} big shape={<Pic text={w.definition}/>} title={w.definition} detail={w.owner?w.owner+' looks after it':w.version===null?w.summary||'Nobody sees it yet':'Nobody looks after it'}
          label={'Open '+w.definition} open={()=>go({role:'designer',view:'Build',query:w.definition})}><span className="max-sm:hidden md:mr-6">{w.asked?w.asked+' in 90 days':''}</span><Tag tone={tone}>{label}</Tag><ChevronRight size={20} aria-hidden="true" className="max-sm:hidden"/></RowItem>;})}</Rows>
      {found.length>shown.length&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>setAll(true)}>Show {found.length-shown.length} more</Button>}</Sheet>}</div>;
}

const plainNames:Record<string,[string,string]>={'Monitoring incident':['A system raises an alarm','Somebody looks at it. It closes when the system works again.'],'Routed software access':['Get an app, with a short way','The normal apps need no yes. Other apps go to the manager.']};
const start=['Nothing','three-teams'] as const;
export function NewWorkflow({base,go}:{base:string;go:Go}){
  const studio=useResource<StudioData>(base+'studio'),a=useAction(),[pick,setPick]=useState<string>(start[0]),[name,setName]=useState('');
  const worker=studio.data?.people.find(p=>p.roles.includes('provider'))?.actor??'',template=templates.find(t=>t.name===pick),teams=pick===start[1];
  const choose=(value:string,title:string)=>{if(!name||templates.some(t=>t.name===name)||name==='Employee onboarding')setName(title);setPick(value);};
  async function make(){
    const steps=template?templateSteps(template,worker):[{id:'start',type:'start' as const,questions:[]},{id:'task1',type:'humanTask' as const,assignee:worker,instructions:''},{id:'end',type:'end' as const,outcome:'Done'}];
    try{await api(base+'drafts',{definition:name.trim(),revision:0,graph:graphOf(steps)});}
    catch(e){throw e instanceof ApiError&&e.status===409?Error('There is a workflow with this name already. Pick a different name.'):e;}
    changed();go({role:'designer',view:'Build',query:name.trim()});
  }
  const card=(value:string,title:string,detail:string,fill='')=><SelectableCard key={value} name="start" value={value} checked={pick===value} onChange={()=>choose(value,fill)} className="m-0"><CardBody className="flex-row items-start gap-4 text-left"><Pic text={title}/><span className="min-w-0"><span className="block font-semibold">{title}</span><span className="block text-sm font-normal text-muted">{detail}</span></span></CardBody></SelectableCard>;
  return <div className="flex flex-col gap-stack"><BackLink onClick={()=>go({role:'designer',view:'Workflows'})}>Workflows</BackLink><Heading title="What can people ask for?" lead="Start with an example. You can change each step. Nobody sees it before you publish."/><Feedback error={studio.error}/>
    <div role="radiogroup" aria-label="Start with" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">{card(start[0],'Start with nothing','One question, one job, done.')}
      {templates.map(t=>{const [title,detail]=plainNames[t.name]??[t.name,t.summary];return card(t.name,title,detail,t.name);})}
      {card(start[1],'A new person starts, with three teams','People operations, IT and Facilities work at the same time.','Employee onboarding')}</div>
    {teams?<ThreeTeams base={base} people={studio.data?.people??[]} name={name} setName={setName} go={go}/>:<Sheet label="Name"><form className="m-0 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();void a.act(make);}}>
      <label className={field+' min-w-0 flex-[1_1_16rem]'}>The name that people see<Input required maxLength={100} placeholder="New laptop" value={name} onChange={e=>setName(e.target.value)}/></label>
      <Button type="submit" color="primary" disabled={a.busy||!studio.data||!name.trim()}>Make it</Button></form>{a.notice}</Sheet>}</div>;
}
// One request for a new person, and three workflows behind it. They go live together.
function ThreeTeams({base,people,name,setName,go}:{base:string;people:StudioData['people'];name:string;setName:(name:string)=>void;go:Go}){
  const groups=useResource<Organization>(base+'organization'),a=useAction(),[owners,setOwners]=useState(['','','']),[manager,setManager]=useState('reporting'),[key,setKey]=useState(()=>crypto.randomUUID());
  return <Sheet title="Who does each part?" id="three-teams" lead="This makes four workflows and publishes them at once. The manager looks at it when all three teams are done."><form className="m-0 flex flex-col gap-5" onChange={()=>setKey(crypto.randomUUID())} onSubmit={e=>{e.preventDefault();void a.act(async()=>{
      await api(base+'workflows/onboarding',{key,name,owners,manager});changed();go({role:'designer',view:'Workflows'});});}}>
    <div className="grid gap-4 sm:grid-cols-2"><label className={field}>The name that people see<Input required maxLength={70} value={name} onChange={e=>setName(e.target.value)}/></label>
      {onboardingTeams.map((team,i)=><label key={team} className={field}>{team}<NativeSelect aria-label={'Who does the part of '+team} required value={owners[i]} onChange={e=>setOwners(owners.map((o,n)=>n===i?e.target.value:o))}><option value="">Pick a team or a person</option>
        {groups.data?.teams.map(g=><option key={g.id} value={'team/'+g.id}>{g.name}, the team</option>)}{people.filter(p=>p.roles.includes('provider')).map(p=><option key={p.actor} value={'provider/'+p.actor}>{p.name}</option>)}</NativeSelect></label>)}
      <label className={field}>Who says that all is ready<NativeSelect value={manager} onChange={e=>setManager(e.target.value)}><option value="reporting">The manager of the person who asks</option>{people.filter(p=>p.roles.includes('manager')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label></div>
    <Feedback error={groups.error}/><Button type="submit" color="primary" className="self-start" disabled={a.busy||!name.trim()||owners.some(o=>!o)}>Make them and publish</Button>{a.notice}</form></Sheet>;
}
