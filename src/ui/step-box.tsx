import {Button,Checkbox,Input,NativeSelect,Textarea} from '@wizeworks/silicaui-react';
import {ChevronDown,CircleAlert} from 'lucide-react';
import {useState} from 'react';
import {comparisonsFor,votingRules,type Deadline,type Step,type Voting} from '../definition.ts';
import {allowedWords,questionsOf,workday} from '../workflow-path.ts';
import {RuleGroup} from './additional-conditions.tsx';
import type {Draft} from './builder.tsx';
import {ChildInputs} from './child-inputs.tsx';
import {worksOn,type Person} from './common.tsx';
import {DeadlineEditor} from './deadline.tsx';
import {Questions} from './intake.tsx';
import type {Organization} from './organization.tsx';
import {field,tick} from './parts.tsx';
import {Answer,Ask,Pick,Type,Wait} from './sentence-fields.tsx';
import {compareWords,shortStep,StepShape,votingWords,whoWords,type Names} from './steps.tsx';
import {homeZone} from './team-tools.tsx';
import {versionNumber} from './version-numbers.ts';

type Edit=(patch:object)=>void;
type BoxProps={step:Step;i:number;steps:Step[];names:Names;title:string;base:string;people:Person[];organization:Organization;drafts:Draft[];
  open:boolean;issue?:string;toggle:()=>void;select:()=>void;edit:Edit;move:(from:number,to:number)=>void;remove:()=>void};
// Closed: only the sentence. Open: a white box with everything that you can change in this step.
export function StepBox(p:BoxProps){
  const {step,i,steps,title,open,issue}=p,middle=i>0&&i<steps.length-1,key='application/x-nouniq-step';
  return <div id={'step-'+step.id} role="group" aria-label={'Step '+(i+1)+' of '+steps.length}
      className={'flex items-start gap-3 rounded-box border-2 p-3 md:gap-5 md:p-4 '+(open?'border-neutral bg-base-100':'border-transparent')}
      onFocusCapture={e=>{if(!open&&e.target.matches('select,input,textarea'))p.select();}}
      onDragOver={e=>{if(middle&&e.dataTransfer.types.includes(key))e.preventDefault();}}
      onDrop={e=>{const from=steps.findIndex(s=>s.id===e.dataTransfer.getData(key));if(from>0){e.preventDefault();p.move(from,i);}}}>
    <span draggable={middle} className={middle?'cursor-grab':undefined} onDragStart={e=>e.dataTransfer.setData(key,step.id)}><StepShape step={step} title={title} size="fit"/></span>
    <div className="flex min-w-0 flex-1 flex-col gap-3 wrap-anywhere">
      <div className="text-ask leading-[1.95] font-medium sm:text-section"><Words {...p}/></div>
      {issue&&<p className="m-0 flex items-start gap-2 text-note-content"><CircleAlert size={18} className="mt-0.5 flex-none" aria-hidden="true"/>{issue}</p>}
      {open&&<div className="flex flex-col gap-5"><Details {...p}/>
        {middle&&<div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" data-move="up" disabled={i===1} onClick={()=>p.move(i,i-1)}>Move it up</Button>
          <Button variant="outline" size="sm" data-move="down" disabled={i===steps.length-2} onClick={()=>p.move(i,i+1)}>Move it down</Button>
          <Button variant="ghost" size="sm" color="error" onClick={p.remove}>Take it out</Button></div>}</div>}
    </div>
    <Button variant="ghost" size="sm" className="btn-square" aria-expanded={open} aria-label={(open?'Close':'Open')+' step '+(i+1)} onClick={p.toggle}>
      <ChevronDown size={18} className={open?'rotate-180':''}/></Button></div>;
}

function Who({step,people,organization,edit}:{step:Extract<Step,{type:'humanTask'|'approval'}>;people:Person[];organization:Organization;edit:Edit}){
  const yes=step.type==='approval';
  const value=step.assignment==='requesterManager'?'manager':step.assignment==='triage'?'triage':step.assignment?(step.assignment==='team'?'team/':'group/')+step.assignee:step.assignee;
  function pick(v:string){
    if(v==='manager')edit({assignment:'requesterManager',assignee:'',voting:undefined});
    else if(v==='triage')edit({assignment:'triage',assignee:'',requiredSkills:undefined});
    else if(v.startsWith('group/'))edit({assignment:'approvalGroup',assignee:v.slice(6)});
    else if(v.startsWith('team/'))edit({assignment:'team',assignee:v.slice(5)});
    else edit({assignment:undefined,assignee:v,requiredSkills:undefined});
  }
  return <Pick who label={yes?'Who says yes or no':'Who does it'} value={value} change={pick}>
    <option value="">somebody</option>
    {yes?<option value="manager">their manager</option>:<option value="triage">somebody that a manager picks</option>}
    {yes?(organization.approvalGroups??[]).filter(g=>!g.retired||g.id===step.assignee).map(g=><option key={g.id} value={'group/'+g.id} disabled={g.retired}>{g.name}{g.retired?', not used anymore':''}</option>)
      :organization.teams.map(t=><option key={t.id} value={'team/'+t.id}>{t.name}</option>)}
    {people.filter(p=>yes?p.roles.includes('manager'):worksOn(p)).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</Pick>;
}

const usual:[string,number,Deadline['calendar']][]=[['1 hour',60,'elapsed'],['4 hours',240,'elapsed'],['1 day',1440,'elapsed'],['2 days',2880,'elapsed'],['7 days',10080,'elapsed'],
  ['1 working day',1,'weekdays'],['2 working days',2,'weekdays'],['3 working days',3,'weekdays'],['5 working days',5,'weekdays'],['10 working days',10,'weekdays']];
function Time({label,policy,change}:{label:string;policy?:Deadline;change:(policy?:Deadline)=>void}){
  const now=policy?allowedWords(policy):'none';
  function pick(v:string){
    const hit=usual.find(u=>u[0]===v);
    if(!hit)return change(v==='none'?undefined:policy);
    const {pauseOnReply,onTimeout}=policy??{},keep={...(pauseOnReply===undefined?{}:{pauseOnReply}),...(onTimeout===undefined?{}:{onTimeout})},zone=policy?.zone??homeZone();
    if(hit[2]==='elapsed')return change({minutes:hit[1],calendar:'elapsed',zone,...keep});
    const week:Deadline=policy?.calendar==='weekdays'?policy:{minutes:1,calendar:'weekdays',zone,...keep};
    change({...week,minutes:Math.min(43200,hit[1]*workday(week))});
  }
  return <Pick label={label} value={now} change={pick}><option value="none">any time</option>
    {now!=='none'&&!usual.some(u=>u[0]===now)&&<option value={now}>{now}</option>}
    {usual.map(([words])=><option key={words} value={words}>{words}</option>)}</Pick>;
}
const said=(text:string,empty:string)=>text.trim()?<span className="block leading-normal">{text}</span>:<span className="block leading-normal text-muted">{empty}</span>;
function Words({step,steps,title,people,organization,edit}:BoxProps){
  const asks=questionsOf(steps);
  switch(step.type){
    case 'start':{
      const list=step.questions??[];
      return <>When somebody asks for <strong className="font-semibold">“{title}”</strong>, we ask {list.length===0?'nothing more':list.length===1?'one question':list.length+' questions'}.
        {list.length>0&&<span className="block text-base leading-relaxed font-normal text-muted">{list.map(q=>q.label.trim()||'…').join(' ')}</span>}</>;
    }
    case 'condition':{
      const q=asks.find(x=>x.id===step.question);
      return <>If <Ask label="Question" steps={steps} value={step.question} change={v=>edit({question:v,operator:undefined,equals:''})}/>{' '}
        <Pick label="How to compare" value={step.operator??'equals'} change={v=>edit({operator:v==='equals'?undefined:v})}>{comparisonsFor(q).map(c=><option key={c} value={c}>{compareWords[c]}</option>)}</Pick>{' '}
        <Answer label="Answer" question={q} operator={step.operator} value={step.equals} change={v=>edit({equals:v})}/>
        {step.additional&&(step.additional.mode==='all'?' and the other rules match':' or another rule matches')}, go to{' '}
        <Pick label="Where it goes" value={step.matchTarget} change={v=>edit({matchTarget:v})}><option value="">a later step</option>
          {steps.slice(steps.indexOf(step)+2).map(s=><option key={s.id} value={s.id}>{steps.indexOf(s)+1}. {shortStep(s).slice(0,60)}</option>)}</Pick>. If not, go on.</>;
    }
    case 'approval':{
      const skip=step.bypassWhen,late=step.deadline;
      return <>{skip?<>If <Ask label="Question that can skip this" steps={steps} value={skip.question} change={v=>edit({bypassWhen:{question:v,equals:''}})}/> is not{' '}
        <Answer label="Answer that skips this" question={asks.find(q=>q.id===skip.question)} value={skip.equals} change={v=>edit({bypassWhen:{question:skip.question,equals:v}})}/>, ask </>:'Ask '}
        <Who {...{step,people,organization,edit}}/> to say yes or no.
        <span className="block text-base leading-loose font-normal">{step.instructions&&<span className="block leading-normal text-muted">“{step.instructions}”</span>}
          If there is no answer in <Time label="Time to answer" policy={late} change={v=>edit({deadline:v})}/>{late&&<>,{' '}
            <Pick label="What happens then" value={late.onTimeout===undefined?'notify':'stop'} change={v=>{const {onTimeout,...rest}=late;edit({deadline:v==='notify'?rest:{...rest,onTimeout:onTimeout??'Nobody answered in time. Ask again if you still need it.'}});}}>
              <option value="notify">tell the managers and wait</option><option value="stop">stop</option></Pick></>}.
          <span className="block">If the answer is no, tell the person why and stop.</span></span></>;
    }
    case 'humanTask':return <><Who {...{step,people,organization,edit}}/> has <Time label="Time to do it" policy={step.deadline} change={v=>edit({deadline:v})}/> to do this:
      {said(step.instructions,'Write what to do.')}{step.requireConfirmation&&<span className="block text-base leading-relaxed font-normal text-muted">Then we ask the person who asked if it works.</span>}</>;
    case 'delay':return <>Wait <Wait minutes={step.minutes} change={minutes=>edit({minutes})}/> and go on.</>;
    case 'signal':return <>Wait until we get the signal <Type label="Name of the signal" value={step.name} change={name=>edit({name})} hint="a name"/>.</>;
    case 'notify':return <>Tell the person who asked:{said(step.message,'Write the message.')}</>;
    case 'children':return <>Start {step.workflows.length?step.workflows.map((w,n)=><span key={w.definition}>{n>0&&(n===step.workflows.length-1?' and ':', ')}<strong className="font-semibold">“{w.definition}”</strong></span>):'other workflows'}, and wait until {step.workflows.length===1?'it is':'they are'} done.</>;
    case 'setValue':return <>Write down that <Type label="What we write down" value={step.key} change={key=>edit({key})} hint="a name"/> is <Type label="The value" value={step.value} change={value=>edit({value})} hint="a value"/>.</>;
    case 'entraGroup':return <>Add the person to a Microsoft group. If that does not work,{' '}
      <Pick who label="Who does it by hand" value={step.fallback} change={fallback=>edit({fallback})}><option value="">somebody</option>{people.filter(p=>p.roles.includes('provider')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</Pick> does it.</>;
    case 'issueReceipt':return <>Ask the receipt service for a receipt, and wait for it.</>;
    case 'end':return <>Then it is done:{said(step.outcome,'Write how it ends.')}</>;
  }
}

function Long({label,value,change,note,max=256,rows=2}:{label:string;value:string;change:(value:string)=>void;note?:string;max?:number;rows?:number}){
  return <label className={field}>{label}<Textarea className="w-full" rows={rows} maxLength={max} value={value} onChange={e=>change(e.target.value)}/>{note&&<small>{note}</small>}</label>;
}
function Details({step,steps,base,drafts,organization,names,title,edit}:BoxProps){
  const deadline='deadline' in step?step.deadline:undefined;
  switch(step.type){
    case 'start':return <><Questions questions={step.questions??[]} change={questions=>edit({questions})}/>
      <Long label="A short line about it" max={240} value={step.summary??''} change={summary=>edit({summary})} note="People see it when they look for something."/>
      <Long label="Other words people use" max={810} rows={3} value={step.searchPhrases??''} change={searchPhrases=>edit({searchPhrases})} note="One on each line. Ten at most. They help people find it."/>
      <label className={field}>Who looks after it<NativeSelect value={step.ownerTeam??''} onChange={e=>edit({ownerTeam:e.target.value||undefined})}><option value="">The administrator who publishes it</option>
        {organization.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></label></>;
    case 'condition':return <RuleGroup group={step.additional} questions={questionsOf(steps).filter(q=>!q.providerOnly)} change={additional=>edit({additional})}/>;
    case 'approval':return <><Long label="What they decide" value={step.instructions} change={instructions=>edit({instructions})}/>
      <Long label="What the person reads after a no" value={step.onReject} change={onReject=>edit({onReject})}/>
      {step.assignment!=='requesterManager'&&<label className={field}>How many must say yes
        <NativeSelect value={step.voting??''} onChange={e=>edit({voting:e.target.value as Voting||undefined})}><option value="">One manager decides</option>{(Object.keys(votingRules) as Voting[]).map(k=><option key={k} value={k}>{votingWords[k]}</option>)}</NativeSelect>
        {step.assignment==='approvalGroup'?<small>Only people in this group can decide. The person with the least to decide gets it first. Nobody decides their own request.</small>:
          step.voting&&<small>{whoWords(step,names)} decides first. Then other managers decide, one after the other.</small>}</label>}
      <label className={tick}><Checkbox color="primary" checked={!!step.bypassWhen} disabled={!step.bypassWhen&&!questionsOf(steps).some(q=>!q.providerOnly)} onChange={e=>edit({bypassWhen:e.target.checked?{question:'',equals:''}:undefined})}/>One answer can skip this step</label>
      {deadline?.onTimeout!==undefined&&<Long label="What the person reads when nobody answers in time" value={deadline.onTimeout} change={onTimeout=>edit({deadline:{...deadline,onTimeout}})}/>}
      <Hours policy={deadline} change={d=>edit({deadline:d})}/></>;
    case 'humanTask':return <><Long label="What to do" value={step.instructions} change={instructions=>edit({instructions})}/>
      <label className={tick}><Checkbox color="primary" checked={!!step.requireConfirmation} onChange={e=>edit({requireConfirmation:e.target.checked||undefined})}/>Ask the person who asked if it works. The job closes after a yes.</label>
      {deadline&&<label className={tick}><Checkbox color="primary" checked={!!deadline.pauseOnReply} onChange={e=>edit({deadline:{...deadline,pauseOnReply:e.target.checked||undefined}})}/>Stop the clock when we wait for an answer of the person who asked</label>}
      {step.assignment==='team'&&<label className={field}>Skills for this job<Input maxLength={800} placeholder="networks, laptops" value={step.requiredSkills?.join(',')??''} onChange={e=>edit({requiredSkills:e.target.value?e.target.value.split(','):undefined})}/>
        <small>Put a comma between them. Only people with all of these skills can take it.</small></label>}
      <Hours policy={deadline} change={d=>edit({deadline:d})}/></>;
    case 'notify':return <Long label="The message" value={step.message} change={message=>edit({message})}/>;
    case 'children':return <Related {...{step,steps,base,drafts,title,edit}}/>;
    case 'signal':return <p className="m-0 text-muted">A connected system sends the signal, or an administrator does it by hand.</p>;
    case 'entraGroup':return <label className={field}>Number of the Microsoft group<Input maxLength={36} value={step.group} onChange={e=>edit({group:e.target.value.trim()})}/><small>You find it in Microsoft Entra as “Object ID”.</small></label>;
    case 'issueReceipt':return <label className={field}>What the receipt service does<NativeSelect value={step.scenario} onChange={e=>edit({scenario:e.target.value})}><option value="normal">Sends the receipt</option><option value="recovery-drill">A practice: it does not answer three times</option></NativeSelect>
      {step.scenario==='recovery-drill'&&<small>After three times an administrator tries again in “Connected systems”.</small>}</label>;
    case 'end':return <Long label="What the person reads at the end" value={step.outcome} change={outcome=>edit({outcome})}/>;
    default:return null;
  }
}
function Hours({policy,change}:{policy?:Deadline;change:(policy?:Deadline)=>void}){
  const [open,setOpen]=useState(false);
  if(!policy)return null;
  return open?<DeadlineEditor exact policy={policy} change={change}/>:<Button variant="link" color="primary" className="self-start p-0" onClick={()=>setOpen(true)}>Change the exact time and the working hours</Button>;
}
function Related({step,steps,base,drafts,title,edit}:{step:Extract<Step,{type:'children'}>;steps:Step[];base:string;drafts:Draft[];title:string;edit:Edit}){
  const options=drafts.filter(d=>d.published&&d.definition!==title);
  const pick=(d:Draft,on:boolean)=>edit({workflows:on?[...step.workflows,{definition:d.definition,version:d.published!}]:step.workflows.filter(w=>w.definition!==d.definition)});
  return <div className="flex flex-col gap-4"><div role="group" aria-label="Workflows to start" className="flex flex-col gap-2.5">{options.map(d=>{
      const on=step.workflows.find(w=>w.definition===d.definition);
      return <div key={d.definition}><label className={tick}><Checkbox color="primary" checked={!!on} disabled={!on&&step.workflows.length>=8} onChange={e=>pick(d,e.target.checked)}/>
        <span>{d.definition}<span className="block text-sm text-muted">Version {versionNumber(d.definition,on?.version??d.published!)}</span></span></label>
        {on&&on.version!==d.published&&<Button variant="link" color="primary" size="sm" className="ml-9 p-0" onClick={()=>edit({workflows:step.workflows.map(w=>w===on?{...w,version:d.published!}:w)})}>Use version {d.published}</Button>}</div>;
    })}{!options.length&&<p className="m-0 text-muted">No other workflow is live.</p>}</div>
    {step.workflows.map(w=><ChildInputs key={w.definition+'/'+w.version} base={base} child={w} parent={questionsOf(steps)} change={inputs=>edit({workflows:step.workflows.map(x=>x===w?{...x,inputs}:x)})}/>)}</div>;
}
