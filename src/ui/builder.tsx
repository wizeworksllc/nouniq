import {Alert,Button,DropdownMenu,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,DropdownMenuLabel,DropdownMenuTrigger,Input,NativeSelect,SearchInput,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {ArrowLeft,CircleAlert,CircleCheck,Plus} from 'lucide-react';
import {useEffect,useEffectEvent,useRef,useState,type ReactNode} from 'react';
import {flushSync} from 'react-dom';
import {maxWorkflowSteps,type Definition,type Step} from '../definition.ts';
import type {Question} from '../intake.ts';
import {compareSteps,orderedSteps,sameSteps,type Publication} from '../version-comparison.ts';
import {learnNumbers} from './version-numbers.ts';
import {decidingQuestions,pathOf,pathTime,sampleAnswers} from '../workflow-path.ts';
import {checkDraft,plainIssue} from './builder-validation.ts';
import {api,ApiError,Feedback,useAction,useResource,type Person} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import type {Organization} from './organization.tsx';
import {numberWords,Sheet} from './parts.tsx';
import {StepBox} from './step-box.tsx';
import {boxWords,newSteps,StepShape,whoWords,type Middle,type Names} from './steps.tsx';
import {TestRun} from './test-run.tsx';
import {Differences} from './version-history.tsx';

export type Draft={definition:string;revision:number;graph:Definition;published:number|null;numbers?:Record<string,number>|null;run_count:number};
export type StudioData={drafts:Draft[];people:Person[]};
export const graphOf=(steps:Step[]):Definition=>({nodes:steps,edges:steps.slice(1).map((s,i)=>({from:steps[i].id,to:s.id}))});

export type Loaded={draft:Draft;drafts:Draft[];people:Person[];organization:Organization;versions:Publication[]};
// Everything that the builder and the page of changes need about one workflow.
export function useWorkflow(base:string,name:string){
  const studio=useResource<StudioData>(base+'studio'),versions=useResource<Publication[]>(base+'versions?definition='+encodeURIComponent(name)),organization=useResource<Organization>(base+'organization');
  if(studio.data)learnNumbers(studio.data.drafts);
  const draft=studio.data?.drafts.find(d=>d.definition===name);
  const loaded:Loaded|undefined=studio.data&&draft&&versions.data&&organization.data?{draft,...studio.data,versions:versions.data,organization:organization.data}:undefined;
  return {loaded,missing:!!studio.data&&!draft,error:studio.error||versions.error||organization.error,reload:async()=>{await Promise.all([studio.reload(),versions.reload()]);},versions:versions.reload};
}
export function Builder({base,name,go,onDirty}:{base:string;name:string;go:Go;onDirty:(dirty:boolean)=>void}){
  const all=useWorkflow(base,name);
  if(!all.loaded)return <div className="flex flex-col items-start gap-4 p-panel">
    <Button variant="ghost" color="primary" onClick={()=>go({role:'designer',view:'Workflows'})}><ArrowLeft size={18}/>Workflows</Button>
    <Feedback error={all.error}/>{!all.error&&<p role="status" className="m-0">{all.missing?'This workflow is not here anymore.':'One moment…'}</p>}</div>;
  return <Editor key={name} base={base} {...all.loaded} reload={all.versions} go={go} onDirty={onDirty}/>;
}

type EditorProps=Loaded&{base:string;reload:()=>Promise<void>;go:Go;onDirty:(dirty:boolean)=>void};
function Editor({base,draft,drafts,people,organization,versions,reload,go,onDirty}:EditorProps){
  const title=draft.definition,groups=organization.approvalGroups??[],names:Names={people,teams:organization.teams,groups};
  const [steps,setSteps]=useState<Step[]>(()=>orderedSteps(draft.graph,true)),[revision,setRevision]=useState(draft.revision);
  const [dirty,setDirty]=useState(false),[saving,setSaving]=useState(false),[saved,setSaved]=useState(false),[problem,setProblem]=useState(''),[conflict,setConflict]=useState(false);
  const [selected,setSelected]=useState(''),[pane,setPane]=useState('steps'),[testing,setTesting]=useState(false);
  const a=useAction(),count=useRef(0),live=versions[0],fresh=!live||!sameSteps(orderedSteps(live.graph),steps);
  const issues=checkDraft(title,graphOf(steps),people,groups),stepIssues=new Map(issues.flatMap(i=>i.target==='step'?[[i.stepId,plainIssue(i.message)] as const]:[]));
  const general=issues.find(i=>i.target==='graph')?.message,next=(live?.number??0)+1,full=steps.length>=maxWorkflowSteps;
  useEffect(()=>{onDirty(dirty);return ()=>onDirty(false);},[dirty,onDirty]);
  useEffect(()=>{
    const guard=(e:BeforeUnloadEvent)=>{if(dirty)e.preventDefault();};
    window.addEventListener('beforeunload',guard);return ()=>window.removeEventListener('beforeunload',guard);
  },[dirty]);
  function change(list:Step[]){count.current++;setProblem('');setTesting(false);setSteps(list);setDirty(true);}
  const edit=(id:string,patch:object)=>change(steps.map(s=>s.id===id?Object.fromEntries(Object.entries({...s,...patch}).filter(([,v])=>v!==undefined)) as Step:s));
  function move(from:number,to:number){
    if(from<1||to<1||from>=steps.length-1||to>=steps.length-1||from===to)return;
    const list=[...steps],step=steps[from],key=document.activeElement instanceof HTMLElement?document.activeElement.dataset.move:undefined;list.splice(to,0,list.splice(from,1)[0]);flushSync(()=>change(list));
    // The box goes to a new place, so the keyboard must go with it.
    if(key){const box=document.getElementById('step-'+step.id),same=box?.querySelector<HTMLElement>('[data-move="'+key+'"]:not(:disabled)')??box?.querySelector<HTMLElement>('[data-move]:not(:disabled)');box?.scrollIntoView({block:'nearest'});same?.focus({preventScroll:true});}
  }
  function remove(i:number){
    flushSync(()=>{change(steps.filter((_,n)=>n!==i));setSelected('');});
    document.getElementById('add-'+i)?.focus();
  }
  function show(id:string){
    flushSync(()=>{setSelected(id);setPane('steps');});
    const box=document.getElementById('step-'+id);
    box?.scrollIntoView({block:'nearest'});box?.querySelector<HTMLElement>('select,input,textarea,button')?.focus({preventScroll:true});
  }
  function add(type:Middle,index:number){
    if(full)return;
    const id=crypto.randomUUID(),worker=people.find(p=>p.roles.includes('provider'))?.actor??'',team=organization.teams.length===1?organization.teams[0].id:'';
    const made:Record<Middle,()=>Step>={
      humanTask:()=>team?{id,type:'humanTask',assignment:'team',assignee:team,instructions:''}:{id,type:'humanTask',assignee:worker,instructions:''},
      approval:()=>({id,type:'approval',assignment:'requesterManager',assignee:'',instructions:'Is this a good idea?',onReject:'Your manager said no.'}),
      condition:()=>({id,type:'condition',question:'',equals:'',matchTarget:''}),delay:()=>({id,type:'delay',minutes:1440}),signal:()=>({id,type:'signal',name:'Ready'}),
      notify:()=>({id,type:'notify',message:'We work on your request.'}),children:()=>({id,type:'children',workflows:[]}),setValue:()=>({id,type:'setValue',key:'',value:''}),
      entraGroup:()=>({id,type:'entraGroup',group:'',fallback:worker}),issueReceipt:()=>({id,type:'issueReceipt',scenario:'normal'})};
    flushSync(()=>{change([...steps.slice(0,index),made[type](),...steps.slice(index)]);setSelected(id);});
    const box=document.getElementById('step-'+id);box?.scrollIntoView({block:'nearest'});
    return box?.querySelector<HTMLElement>('select,input,textarea,button')??undefined;
  }
  // Every save has the number of the version it started from. A newer version on the server stops the save.
  async function write<T>(path:string,body:unknown):Promise<T|undefined>{
    try{return await api<T>(base+path,body);}
    catch(e){if(!(e instanceof ApiError&&e.status===409&&e.message==='Stale draft revision'))throw e;setConflict(true);}
  }
  async function save():Promise<number|undefined>{
    const at=count.current;
    setSaving(true);setProblem('');
    try{
      const r=await write<{revision:number}>('drafts',{definition:title,revision,graph:graphOf(steps)});
      if(!r)return;
      setRevision(r.revision);setDirty(count.current!==at);setSaved(true);changed();
      return r.revision;
    }catch(e){setProblem((e as Error).message);}finally{setSaving(false);}
  }
  const autosave=useEffectEvent((at:number)=>{if(dirty&&!conflict&&!problem&&!a.busy&&count.current===at)void a.act(async()=>{await save();});});
  useEffect(()=>{
    if(!dirty||conflict||problem||a.busy)return;
    const at=count.current,timer=window.setTimeout(()=>autosave(at),1500);return ()=>clearTimeout(timer);
  },[steps,dirty,conflict,problem,a.busy]);
  const leave=(view:string,query?:string)=>void a.act(async()=>{
    if(dirty&&!conflict&&!await save())return;
    onDirty(false);go({role:'designer',view,query});
  });
  const publish=()=>void a.act(async()=>{
    const at=dirty?await save():revision;
    if(!at)return;
    const r=await write<{version:number;number:number|null}>('publish',{definition:title,revision:at});
    if(!r)return;
    await reload();changed();return 'Version '+(r.number??r.version)+' is live. New requests use it now.';
  });
  async function copy(name:string){
    try{await api(base+'drafts',{definition:name,revision:0,graph:graphOf(steps)});}
    catch(e){throw e instanceof ApiError&&e.status===409?Error('There is a workflow with this name already. Pick a different name.'):e;}
    setDirty(false);onDirty(false);go({role:'designer',view:'Build',query:name});
  }
  function load(theirs:Draft){setSteps(orderedSteps(theirs.graph,true));setRevision(theirs.revision);setDirty(false);setConflict(false);setSelected('');}
  function toFix(){
    const i=issues.find(x=>x.target==='step');
    if(i?.target==='step')return show(i.stepId);
    flushSync(()=>setPane('steps'));document.getElementById('not-ready')?.scrollIntoView({block:'center'});
  }
  const state=saving?'Saving…':conflict?'Somebody else changed it.':problem?'Not saved.':dirty?'Not saved yet.':saved?'Saved just now.':'Saved.';
  return <div className="flex min-h-dvh flex-col">
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-base-100 px-4 py-4 md:px-8">
      <Button variant="ghost" className="btn-square -mr-1" aria-label="Back to workflows" disabled={saving} onClick={()=>leave('Workflows')}><ArrowLeft size={21}/></Button>
      <img src="/branding/nouniq-symbol-color.svg" alt="" className="h-9.5 max-sm:hidden"/>
      <div className="min-w-0 flex-[1_1_12rem]"><h1 className="m-0 text-section font-bold wrap-anywhere">{title}</h1>
        <p role="status" className="m-0 text-sm text-muted">{fresh?'Version '+next+', not live yet. ':'Version '+live.number+' is live. '}{state}</p></div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {issues.length?<Button variant="link" color="neutral" className="p-0" onClick={toFix}><CircleAlert size={20} className="text-warning" aria-hidden="true"/>{numberWords(issues.length)} {issues.length===1?'thing':'things'} to finish</Button>:
          fresh&&<span className="inline-flex items-center gap-2 font-semibold text-primary max-sm:hidden"><CircleCheck size={20} aria-hidden="true"/>Ready to publish</span>}
        <Button variant="outline" disabled={saving||conflict} onClick={()=>leave('Changes',title)}>{live&&fresh?'See changes':'Versions'}</Button>
        <Button color="primary" disabled={a.busy||!!issues.length||conflict||!fresh} onClick={publish}>Publish</Button></div></header>
    {(a.error||a.message||problem)&&<div className="flex flex-wrap items-center gap-3 bg-base-100 px-4 pb-4 md:px-8"><Feedback error={problem?'We could not save it. '+problem:a.error} message={a.message}/>
      {problem&&<Button variant="outline" onClick={()=>void a.act(async()=>{await save();})}>Try again</Button>}
      {/service review/i.test(a.error)&&<Button variant="outline" onClick={()=>leave('Administration','Services')}>Look at the service</Button>}</div>}
    <div className="border-b border-base-300 bg-base-100 px-4 pb-3 lg:hidden"><ToggleGroup aria-label="What you see" value={[pane]} onValueChange={v=>v[0]&&setPane(v[0])}>
      <ToggleGroupItem value="steps">Steps</ToggleGroupItem><ToggleGroupItem value="try">Try it</ToggleGroupItem></ToggleGroup></div>
    <div className="grid flex-1 lg:grid-cols-2">
      <section aria-label="Steps" className={'m-0 flex min-w-0 flex-col gap-5 px-3 pt-6 pb-16 md:px-10 md:pt-9 '+(pane==='steps'?'':'max-lg:hidden')}>
        {conflict&&<Conflict base={base} title={title} steps={steps} names={names} copy={copy} load={load}/>}
        {steps.length>10&&<FindStep steps={steps} names={names} title={title} show={show}/>}
        {general&&<Alert id="not-ready" color="note" role="note" className="m-0">{general}</Alert>}
        <ol className="m-0 flex list-none flex-col p-0">{steps.map((s,i)=><li key={s.id}>
          <StepBox step={s} i={i} steps={steps} names={names} title={title} base={base} people={people} organization={organization} drafts={drafts} open={selected===s.id} issue={stepIssues.get(s.id)}
            toggle={()=>setSelected(selected===s.id?'':s.id)} select={()=>setSelected(s.id)} edit={patch=>edit(s.id,patch)} move={move} remove={()=>remove(i)}/>
          {i<steps.length-1&&<AddStep id={'add-'+(i+1)} label={'Add a step after step '+(i+1)} full={full} add={t=>add(t,i+1)}/>}</li>)}</ol>
        {full&&<p className="m-0 text-muted">A workflow can have {maxWorkflowSteps} steps. This one is full.</p>}</section>
      <section aria-label="Try it" className={'m-0 flex min-w-0 flex-col gap-7 bg-sand px-5 pt-7 pb-12 md:px-10 '+(pane==='try'?'':'max-lg:hidden')}>
        {testing?<TestRun base={base} steps={steps} names={names} title={title} close={()=>{flushSync(()=>setTesting(false));document.getElementById('try-each')?.focus();}}/>:<>
          <TryIt steps={steps} names={names} title={title} selected={selected}/>
          <div className="mt-auto flex flex-col items-start gap-4"><Button id="try-each" color="paper" disabled={!!issues.length} onClick={()=>setTesting(true)}>Try each step yourself</Button>
            <p className="m-0 max-w-prose text-muted">{openWords(live,fresh,next)}</p></div></>}</section>
    </div></div>;
}
function openWords(live:Publication|undefined,fresh:boolean,next:number){
  if(!live)return 'Nobody can ask for this yet. People see it after you publish.';
  const after=fresh?' New ones use version '+next+' after you publish.':'';
  if(!live.open)return 'No requests are open on version '+live.number+' now.'+after;
  return (live.open===1?'One request is open now. It finishes':live.open+' requests are open now. They finish')+' on version '+live.number+'.'+after;
}

function FindStep({steps,names,title,show}:{steps:Step[];names:Names;title:string;show:(id:string)=>void}){
  const [term,setTerm]=useState(''),look=term.trim().toLowerCase();
  const found=look?steps.filter((s,i)=>/^\d+$/.test(look)?i+1===Number(look):boxWords(s,names,title).join(' ').toLowerCase().includes(look)).slice(0,6):[];
  return <div className="flex flex-col gap-2"><SearchInput aria-label="Find a step" placeholder={'Find one of '+steps.length+' steps'} value={term} onValueChange={setTerm} onKeyDown={e=>{if(e.key==='Enter'&&found[0]){e.preventDefault();show(found[0].id);}}}/>
    {look&&<div className="flex flex-wrap items-center gap-2" role="group" aria-label="Steps that match">
      {found.map(s=><Button key={s.id} size="sm" color="paper" onClick={()=>show(s.id)}>{steps.indexOf(s)+1}. {boxWords(s,names,title)[0]}</Button>)}
      {!found.length&&<p role="status" className="m-0 text-muted">No step has these words.</p>}</div>}</div>;
}
function AddStep({id,label,full,add}:{id:string;label:string;full:boolean;add:(type:Middle)=>HTMLElement|undefined}){
  const made=useRef<HTMLElement>(undefined);
  // The menu gives the focus to the new step when it closes. When the person is already somewhere else, such as in the next menu, the focus stays there.
  const land=()=>{
    const to=made.current,at=document.activeElement;made.current=undefined;
    return !at||at===document.body||at.id===id||at.closest('[role=menu]')?.getAttribute('aria-labelledby')===id?to??true:false;
  };
  return <div className="flex py-1.5 pl-5 md:pl-6.5"><DropdownMenu>
    <DropdownMenuTrigger><Button id={id} variant="outline" color="line" size="sm" className="btn-circle text-primary" aria-label={label} title={label} disabled={full}><Plus size={16}/></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start" finalFocus={land} className="max-h-96 overflow-y-auto">{newSteps.map(g=><DropdownMenuGroup key={g.group}><DropdownMenuLabel>{g.group}</DropdownMenuLabel>
      {g.types.map(([type,words])=><DropdownMenuItem key={type} onClick={()=>{made.current=add(type);}}><StepShape step={{type} as Step} title="" size="xs"/>{words}</DropdownMenuItem>)}</DropdownMenuGroup>)}</DropdownMenuContent></DropdownMenu></div>;
}

// The right side. Pick an answer, and see the way that one request goes.
function TryIt({steps,names,title,selected}:{steps:Step[];names:Names;title:string;selected:string}){
  const asks=decidingQuestions(steps).slice(0,4),[picked,setPicked]=useState<Record<string,string>>({});
  const value=(q:Question)=>picked[q.id]??sampleAnswers(steps,q)[0]??'',set=(q:Question,v:string)=>setPicked({...picked,[q.id]:v});
  const path=pathOf(steps,asks.map(q=>({id:q.id,value:value(q)}))),yes=path.filter(s=>s.type==='approval'),time=pathTime(path);
  const needs=!yes.length?'Nobody has to say yes.':(asks.length?'This one needs ':'It needs ')+(yes.length===1?'a yes from '+whoWords(yes[0],names).replace('their manager','a manager'):numberWords(yes.length).toLowerCase()+' people to say yes')+'.';
  return <><div className="flex flex-col gap-4">
      {asks.map(q=>{
        const some=sampleAnswers(steps,q).filter(Boolean),id='try-'+q.id;
        return <div key={q.id} className="flex flex-wrap items-center gap-x-4 gap-y-2"><span id={id} className="font-semibold">{asks.length>1||q.kind!=='choice'?q.label:'Try it with'}</span>
          {q.kind==='choice'&&some.length<5&&some.join('').length<60?<ToggleGroup color="neutral" aria-labelledby={id} value={[value(q)]} onValueChange={v=>v[0]&&set(q,v[0])}>{some.map(o=><ToggleGroupItem key={o} value={o}>{o}</ToggleGroupItem>)}</ToggleGroup>:
            q.kind==='choice'?<NativeSelect className="w-auto max-w-full" aria-labelledby={id} value={value(q)} onChange={e=>set(q,e.target.value)}>{some.map(o=><option key={o}>{o}</option>)}</NativeSelect>:
            <Input className="w-auto min-w-0 flex-[0_1_16rem]" type={q.kind==='date'?'date':'text'} aria-labelledby={id} value={value(q)} onChange={e=>set(q,e.target.value)}/>}</div>;})}
      <p role="status" className="m-0 text-band font-semibold">{needs}{time&&' At most '+time+'.'}</p></div>
    <ol className="m-0 flex list-none flex-col p-0" aria-label="The way it goes">{path.map(s=>{
      const [head,detail]=boxWords(s,names,title);
      return <PathBox key={s.id} shape={<StepShape step={s} title={title} size="sm"/>} head={head} detail={detail} on={s.id===selected} no={s.type==='approval'?s.onReject||'Stop and tell them why':undefined}
        after={s.type==='humanTask'&&s.requireConfirmation?['Does it work?','Ask the person who asked']:undefined}/>;})}</ol></>;
}
const joint="not-first:before:mx-[clamp(3rem,9.1rem,50%)] not-first:before:h-6 not-first:before:w-0.5 not-first:before:bg-line not-first:before:content-['']";
function PathBox({shape,head,detail,on,no,after}:{shape:ReactNode;head:string;detail:string;on:boolean;no?:string;after?:[string,string]}){
  return <><li className={'grid items-center xl:grid-cols-[18.25rem_minmax(0,1fr)] xl:not-first:before:col-span-2 '+joint}>
      <div className={'flex items-center gap-3.5 rounded-box border-2 bg-base-100 px-4 py-3 max-xl:max-w-92 '+(on?'border-neutral':'border-primary')}>{shape}
        <span className="min-w-0 wrap-anywhere"><span className="line-clamp-2 font-semibold">{head}</span><span className="line-clamp-2 text-sm text-muted">{detail}</span></span></div>
      {no!==undefined&&<div className="flex items-center max-xl:mt-2 max-xl:ml-6"><span aria-hidden="true" className="h-0.5 w-6 bg-line xl:flex-1"/><span className="px-2 text-sm font-semibold">No</span><span aria-hidden="true" className="h-0.5 w-4 bg-line xl:flex-1"/>
        <span className="max-w-42 rounded-2xl bg-alarm px-3.5 py-2.5 text-sm font-medium wrap-anywhere"><span className="line-clamp-3">{no}</span></span></div>}</li>
    {after&&<PathBox shape={<StepShape step={{type:'approval'} as Step} title="" size="sm"/>} head={after[0]} detail={after[1]} on={false}/>}</>;
}

// Two people changed the same workflow. Nothing is lost: pick one side, or keep both.
function Conflict({base,title,steps,names,load,copy}:{base:string;title:string;steps:Step[];names:Names;load:(draft:Draft)=>void;copy:(name:string)=>Promise<void>}){
  const {data,error}=useResource<StudioData>(base+'studio'),a=useAction(),[name,setName]=useState(title.slice(0,90)+' (my copy)');
  const theirs=data?.drafts.find(d=>d.definition===title);
  useEffect(()=>{document.getElementById('two-changes')?.scrollIntoView({block:'center'});},[]);
  return <Sheet title="Somebody else changed this too" id="two-changes" lead="Your changes are still on this page. Pick what you want to keep."><Feedback error={error}/>
    {theirs&&<><Differences changes={compareSteps(orderedSteps(theirs.graph,true),steps)} names={names} before="Theirs" after="Yours"/>
      <Button variant="outline" className="self-start" disabled={a.busy} onClick={()=>load(theirs)}>Use theirs, and lose mine</Button></>}
    <form className="m-0 flex flex-wrap items-end gap-3" onSubmit={e=>{e.preventDefault();void a.act(()=>copy(name.trim()));}}>
      <label className="m-0 flex min-w-0 flex-[1_1_14rem] flex-col gap-1.5 font-semibold">Keep mine as a new workflow<Input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
      <Button type="submit" color="primary" disabled={a.busy||!name.trim()||name.trim()===title}>Keep mine too</Button></form>{a.notice}</Sheet>;
}
