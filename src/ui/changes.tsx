import {Button,Card,NativeSelect} from '@wizeworks/silicaui-react';
import {useState,type ReactNode} from 'react';
import type {Step} from '../definition.ts';
import type {PublicationImpact} from '../kernel.ts';
import {compareSteps,orderedSteps,sameSteps} from '../version-comparison.ts';
import {checkDraft} from './builder-validation.ts';
import {graphOf,useWorkflow,type Loaded} from './builder.tsx';
import {api,ApiError,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {BackLink,Heading,numberWords,RowItem,Rows,Sheet,sides,sinceDay,Tag} from './parts.tsx';
import {sentence,type Names,type Part} from './steps.tsx';
import {labelOfField,stateWords,valueOfField,type Change} from './version-history.tsx';
import {saveCopy} from './workflow-transfer.tsx';

export function Changes({base,name,go}:{base:string;name:string;go:Go}){
  const all=useWorkflow(base,name);
  return all.loaded?<Review key={all.loaded.draft.revision} base={base} name={name} all={all.loaded} reload={all.reload} go={go}/>:<div className="flex flex-col gap-stack"><BackLink onClick={()=>go({role:'designer',view:'Workflows'})}>Workflows</BackLink><Feedback error={all.error}/>{!all.error&&<p role="status" className="m-0">{all.missing?'This workflow is not here anymore.':'One moment…'}</p>}</div>;
}
const moved='Somebody else changed this workflow. Load it again and look at it first.';
function Review({base,name,all,reload,go}:{base:string;name:string;all:Loaded;reload:()=>Promise<void>;go:Go}){
  const {draft,versions,people,organization}=all,names:Names={people,teams:organization.teams,groups:organization.approvalGroups??[]},a=useAction();
  const steps=orderedSteps(draft.graph,true),live=versions[0],liveSteps=live&&orderedSteps(live.graph),fresh=!live||!sameSteps(liveSteps,steps);
  const [left,setLeft]=useState<number>(),[right,setRight]=useState('now'),old=versions.find(v=>v.version===left),other=versions.find(v=>String(v.version)===right);
  const before=old?orderedSteps(old.graph):fresh?liveSteps:undefined,after=other?orderedSteps(other.graph):steps,changes=before?compareSteps(before,after):[];
  const issues=checkDraft(name,graphOf(steps),people,organization.approvalGroups??[]),impact=useResource<PublicationImpact>(fresh&&!issues.length?base+'publication-impact?'+new URLSearchParams({definition:name,revision:String(draft.revision)}):null);
  const send=async(path:string,body:object)=>{try{await api(base+path,{definition:name,revision:draft.revision,...body});}catch(e){throw e instanceof ApiError&&e.status===409?Error(moved):e;}changed();await reload();};
  const save=(list:Step[])=>send('drafts',{graph:graphOf(list)});
  const publish=()=>void a.act(()=>send('publish',{}));
  const title=old?'Version '+old.version+(other?' and version '+other.version:' and now')+'.':!live?'“'+name+'” is not live yet.':!fresh?'Version '+live.version+' of “'+name+'” is live.':numberWords(changes.length)+(changes.length===1?' change':' changes')+' to “'+name+'”.';
  const lead=old?(changes.length?numberWords(changes.length)+(changes.length===1?' step is different.':' steps are different.'):'There is no difference.'):!live?'Nobody can ask for it. Make it live when it is ready.':fresh?'Version '+draft.revision+' is not live yet. Version '+live.version+' is what people use now.':'There are no new changes.';
  return <div className="flex flex-col gap-stack"><BackLink onClick={()=>old?setLeft(undefined):go({role:'designer',view:'Build',query:name})}>{old?'Back to the changes':name}</BackLink>
    <Heading title={title} lead={lead}>{old?<label className="m-0 flex items-center gap-2 font-semibold">Next to<NativeSelect className="w-auto" value={right} onChange={e=>setRight(e.target.value)}><option value="now">{fresh?'The new version':'What is live now'}</option>{versions.filter(v=>v!==old).map(v=><option key={v.version} value={v.version}>Version {v.version}</option>)}</NativeSelect></label>:
      !fresh?<Button variant="outline" onClick={()=>go({role:'designer',view:'Build',query:name})}>Change it</Button>:<>{live&&<Button variant="outline" disabled={a.busy} onClick={()=>void a.act(()=>save(liveSteps))}>Throw it away</Button>}
        {issues.length?<Button color="primary" onClick={()=>go({role:'designer',view:'Build',query:name})}>Finish it first</Button>:<Button color="primary" disabled={a.busy} onClick={publish}>Make version {draft.revision} live</Button>}</>}</Heading>
    {a.notice}{a.error===moved&&<Button variant="outline" className="self-start" onClick={()=>void reload()}>Load it again</Button>}{/service review/i.test(a.error)&&<Button variant="outline" className="self-start" onClick={()=>go({role:'designer',view:'Administration',query:'Services'})}>Look at the service</Button>}
    <div className={sides}><ol className="m-0 flex list-none flex-col gap-3.5 p-0" aria-label="Steps">{merge(before,after).map(({step,n})=>{const c=changes.find(x=>x.id===step.id);return <li key={step.id}><StepCard n={n} change={c} step={step} before={before?.find(s=>s.id===step.id)} lists={[before??[],after]} names={names}/></li>;})}</ol>
      <div className="flex flex-col gap-4">{fresh&&!old&&<Sheet title="When you make it live" id="when-live"><Rows><RowItem title={'New requests use version '+draft.revision} detail="From the moment you tap."/>
            {live?.open?<RowItem title={(live.open===1?'One open request keeps':live.open+' open requests keep')+' version '+live.version} detail={live.open===1?'It finishes the way it started.':'They finish the way they started.'}/>:null}
            {impact.data&&<RowItem title={impact.data.eligible+(impact.data.eligible===1?' person can ask for it':' people can ask for it')} detail={[impact.data.gaining?impact.data.gaining+(live?' could not before.':' will see it for the first time.'):'',impact.data.losing?impact.data.losing+' cannot ask anymore.':''].filter(Boolean).join(' ')||'The same people as now.'}/>}
            {live&&<RowItem title="You can go back" detail={'Version '+live.version+' stays in the list below.'}/>}</Rows></Sheet>}
        {live&&<Sheet title={fresh?'Older versions':'All versions'} id="older"><Rows>{versions.map(v=><RowItem key={v.version} title={'Version '+v.version} detail={[v.publisher,v.published_at&&sinceDay(v.published_at)].filter(Boolean).join(', ')+(v!==live&&v.open?'. '+v.open+' open':'')}
              label={'See what is different in version '+v.version} open={v===live&&!fresh?undefined:()=>{setLeft(v.version);setRight('now');scrollTo({top:0});}}>{v===live?<Tag tone="primary">Live now</Tag>:<Button variant="outline" size="sm" disabled={a.busy} aria-label={'Use version '+v.version+' again'} onClick={()=>void a.act(async()=>{await save(orderedSteps(v.graph));})}>Use again</Button>}</RowItem>)}</Rows>
            <Button variant="link" color="primary" className="self-start p-0" disabled={a.busy} onClick={()=>void a.act(()=>saveCopy(base,name,live.version))}>Save a copy as a file</Button></Sheet>}</div></div></div>;
}
// The new steps in their order. A step that is not there anymore keeps its old place.
function merge(before:Step[]|undefined,after:Step[]){
  const rows:{step:Step;n?:number}[]=after.map((step,i)=>({step,n:i+1}));
  before?.forEach((step,i)=>{
    if(after.some(s=>s.id===step.id))return;
    const prior=i?rows.findIndex(r=>r.step.id===before[i-1].id):-1;
    rows.splice(prior+1,0,{step});
  });
  return rows;
}
// These parts are in the sentence already. Everything else is a line below it.
const inSentence=['Step type','Assigned to','Assignment method','Instructions','Time allowed','Comparison','Matches','Match destination','Approval bypass condition','Signal','Wait in minutes','Requester update','Child workflow versions','Field','Value','Group object ID','Fallback provider','Receiver behavior','Successful outcome','Intake question'];
function StepCard({n,step,before,change,lists,names}:{n?:number;step:Step;before?:Step;change?:Change;lists:[Step[],Step[]];names:Names}){
  const now=sentence(step,change?.status==='Removed'?lists[0]:lists[1],names),then=change?.status==='Changed'&&before?sentence(before,lists[0],names):undefined;
  const more=change?.status==='Changed'?change.fields.filter(f=>f.key.startsWith('question/')||!inSentence.includes(f.label)):[];
  return <Card className={'border-0 '+(!change?'':change.status==='Added'?'bg-calm':change.status==='Removed'?'bg-alarm':'bg-note')}><div className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-4 md:px-5">
    <span className="flex size-8 flex-none items-center justify-center rounded-full bg-base-content/10 text-sm font-semibold">{n??'×'}</span>
    <div className="min-w-0 flex-[1_1_12rem] text-lg leading-snug wrap-anywhere"><p className={'m-0 '+(change?.status==='Removed'?'line-through':'')}>{then?marked(then,now):now.map((p,i)=><span key={i}>{typeof p==='string'?p:p.v}</span>)}</p>
      {more.map(f=><p key={f.key} className="mt-1.5 mb-0 text-base">{labelOfField(f)}: {f.before!==undefined&&<del>{valueOfField(f,f.before,names,lists[0])}</del>}{f.before!==undefined&&f.after!==undefined&&' '}{f.after!==undefined?<ins className="font-semibold">{valueOfField(f,f.after,names,lists[1])}</ins>:''}</p>)}</div>
    {change&&<span className={'font-semibold '+(change.status==='Added'?'text-calm-content':change.status==='Removed'?'text-alarm-content':'text-note-content')}>{stateWords[change.status]}</span>}</div></Card>;
}
// Old words are crossed out, new words are bold and have a line under them.
function marked(then:Part[],now:Part[]):ReactNode[]{
  const old=new Map(then.flatMap(p=>typeof p==='string'?[]:[[p.k,p.v] as const])),keys=new Set(now.flatMap(p=>typeof p==='string'?[]:[p.k])),gone=[...old].filter(([k])=>!keys.has(k));
  return [...now.map((p,i)=>typeof p==='string'?<span key={i}>{p}</span>:old.get(p.k)===p.v?<span key={i}>{p.v}</span>:<span key={i}>{old.has(p.k)&&<><del className="text-muted">{old.get(p.k)}</del>{' '}</>}<ins className="font-semibold underline-offset-4">{p.v}</ins></span>),
    ...gone.map(([k,v])=><del key={k} className="text-muted"> {v}</del>)];
}
