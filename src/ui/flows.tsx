import {Button,CardBody,Input,NativeSelect,SelectableCard} from '@wizeworks/silicaui-react';
import {TriangleAlert} from 'lucide-react';
import {useState} from 'react';
import type {WorkflowRow} from '../admin-page.ts';
import {onboardingTeams} from '../onboarding.ts';
import {graphOf,type StudioData} from './builder.tsx';
import {worksOn,api,ApiError,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import type {Organization} from './organization.tsx';
import {BackLink,field,Heading,numberWords,Pic,Sheet,Strip,type Tone} from './parts.tsx';
import {cut,Filter,ListTitle,State,TableBox,useAddress} from './table.tsx';
import {To} from './task-sheet.tsx';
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

// A process is what people can ask for. Its workflow is the steps from “I need” to “I have it”.
const states:[string,string][]=[['live','Live'],['draft','Not live yet'],['look','Needs a look'],['part','Part of others'],['off','Not used anymore']];
const group=(w:WorkflowRow)=>w.retired?'off':state(w)[0].startsWith('Not live yet')?'draft':state(w)[1]==='warning'?'look':w.child_only?'part':'live';
const tones={live:'on',draft:'wait',look:'wait',part:'off',off:'off'} as const,size=12;
export function Workflows({base,go}:{base:string;go:Go}){
  const list=useResource<WorkflowRow[]>(base+'workflow-list',30000),a=useAction(),[f,set]=useAddress({find:'',status:'',owner:'',at:'0'}),narrow=(patch:Partial<typeof f>)=>set({...patch,at:'0'});
  const rows=list.data,alone=rows?.filter(w=>!w.retired&&w.version!==null&&w.issues.includes(lost))??[],owners=[...new Set(rows?.flatMap(w=>w.owner??[]))].sort();
  const look=f.find.trim().toLowerCase(),found=rows?.filter(w=>(w.definition+' '+w.summary+' '+(w.owner??'')).toLowerCase().includes(look)&&(!f.status||group(w)===f.status)&&(!f.owner||w.owner===f.owner)).sort((a,b)=>rank(a)-rank(b)||b.asked-a.asked||a.definition.localeCompare(b.definition))??[];
  const shown=cut(found,Math.max(0,parseInt(f.at)||0),size),own=(w:WorkflowRow)=>void a.act(async()=>{await api(base+'service-owner',{id:w.id,revision:w.revision});await list.reload();changed();return 'You look after “'+w.definition+'” now.';});
  return <div className="flex flex-col gap-4"><ListTitle title="Processes" count={rows?.length}><Button variant="outline" onClick={()=>go({role:'designer',view:'Import'})}>Import</Button><Button color="primary" onClick={()=>go({role:'designer',view:'New'})}>Add process</Button></ListTitle>
    <Feedback error={list.error}/>{a.notice}
    {alone.length>0&&<Strip icon={TriangleAlert} actions={alone.length===1&&<Button color="paper" disabled={a.busy} onClick={()=>own(alone[0])}>I look after it</Button>}><p className="m-0">{alone.length===1?<><strong>“{alone[0].definition}” has no owner.</strong> Somebody must look after it.</>:<><strong>{numberWords(alone.length)} processes have no owner.</strong> Open one, and pick a team in its first step.</>}</p></Strip>}
    <TableBox label="Processes" find="Search processes" term={f.find} search={find=>narrow({find})} filtered={!!(f.status||f.owner)} clear={()=>narrow({find:'',status:'',owner:''})} page={shown.page} size={size} matched={rows&&found.length} turn={n=>set({at:String(n)})}
      filters={<><Filter name="Status" value={f.status} change={status=>narrow({status})} options={states}/><Filter name="Owner" value={f.owner} change={owner=>narrow({owner})} options={owners.map(o=>[o,o] as const)}/></>}
      empty={<p className="m-0 text-muted">Nobody can ask for anything yet. Add the first process. Start with an example, and change the words.</p>} head={<><th scope="col">Name</th><th scope="col">Owner</th><th scope="col">Status</th><th scope="col">Open now</th><th scope="col">Asked in 90 days</th></>}>
      {shown.rows.map(w=><tr key={w.id}><th scope="row"><span className="flex items-center gap-2.5 wrap-anywhere"><Pic text={w.definition} size="xs"/><To onClick={()=>go({role:'designer',view:'Build',query:w.definition})}>{w.definition}</To></span></th><td data-label="Owner">{w.owner??<span className="text-muted">Nobody</span>}</td>
        <td data-label="Status"><State tone={tones[group(w)]}>{state(w)[0]}</State></td><td data-label="Open now">{w.open}</td><td data-label="Asked in 90 days">{w.asked}</td></tr>)}</TableBox></div>;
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
  return <div className="flex flex-col gap-stack"><BackLink onClick={()=>go({role:'designer',view:'Workflows'})}>Processes</BackLink><Heading title="What can people ask for?" lead="Start with an example. You can change each step. Nobody sees it before you publish."/><Feedback error={studio.error}/>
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
        {groups.data?.teams.map(g=><option key={g.id} value={'team/'+g.id}>{g.name}, the team</option>)}{people.filter(worksOn).map(p=><option key={p.actor} value={'provider/'+p.actor}>{p.name}</option>)}</NativeSelect></label>)}
      <label className={field}>Who says that all is ready<NativeSelect value={manager} onChange={e=>setManager(e.target.value)}><option value="reporting">The manager of the person who asks</option>{people.filter(p=>p.roles.includes('manager')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label></div>
    <Feedback error={groups.error}/><Button type="submit" color="primary" className="self-start" disabled={a.busy||!name.trim()||owners.some(o=>!o)}>Make them and publish</Button>{a.notice}</form></Sheet>;
}
