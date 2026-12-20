import {Button,NativeSelect} from '@wizeworks/silicaui-react';
import {useEffect,useRef,useState} from 'react';
import {votingRules,type Step} from '../definition.ts';
import {collectAnswers,visibleQuestions,type Answer,type DirectoryRecord} from '../intake.ts';
import {simulate,type TestChoice} from '../simulation.ts';
import {allowedWords,questionsOf} from '../workflow-path.ts';
import {Feedback,useResource} from './common.tsx';
import {AskField} from './intake.tsx';
import {field,Rows,RowItem} from './parts.tsx';
import {boxWords,StepShape,whoWords,type Names} from './steps.tsx';

const outside:Record<string,[string,string][]>={
  entraGroup:[['','It works'],['retry-confirmed','It works after a second try'],['dispatch-paused','The connection is off'],['missing-identity','The person has no Microsoft account here'],['access-denied','Microsoft says no'],['unconfirmed','Microsoft does not answer'],['manual','A person must do it by hand']],
  children:[['','All of them finish'],['launch-blocked','They cannot start']],
};
// The events of the test, in the words of the app. Nothing is sent and nobody gets a job.
const said:Record<string,string>={'Request received':'Somebody asks','Requester notified':'The person gets a message','Waiting':'The request waits','Resumed':'The wait is over','Matched':'The rule matches','Otherwise':'The rule does not match',
  'Value recorded':'We write it down','Receipt blocked':'The receipt service does not answer','Delivery retried':'We try again','Receipt confirmed':'The receipt is here','Approval bypassed':'No yes is needed','Approval requested':'Somebody must say yes or no',
  'Task assigned':'Somebody gets the job','Approval deadline passed':'Nobody answered in time','Deadline escalated':'It is late. The managers hear about it','Approval declined':'The answer is no','Approval granted':'The answer is yes','More work requested':'It does not work yet',
  'Awaiting requester confirmation':'We ask if it works','Resolution confirmed':'It works','Task completed':'The job is done','Workflow completed':'The request closes','Directory dispatch paused':'The connection is off','Dispatch resumed':'The connection is on again',
  'Directory verification unavailable':'It did not work by itself','Provider verification required':'A person must do it by hand','Manual verification unsuccessful':'It did not work by hand','Manual verification completed':'A person did it by hand','Directory retry':'The first try did not work',
  'Group membership verified':'The person is in the group','Child launch blocked':'The other workflows cannot start','Child workflows retried':'We start them again','Related work declined':'One of the other workflows stopped'};
const quiet=['Approval granted','Task completed','Otherwise','Request received','Resumed'];

export function TestRun({steps,close,base,names,title}:{base:string;names:Names;title:string;steps:Step[];close:()=>void}){
  const records=useResource<DirectoryRecord[]>(base+'records/designer'),questions=questionsOf(steps);
  const [input,setInput]=useState<Record<string,string>>({}),[answers,setAnswers]=useState<Answer[]>(),[error,setError]=useState(''),[choices,setChoices]=useState(new Map<string,TestChoice>());
  const heading=useRef<HTMLHeadingElement>(null),result=answers&&simulate(steps,choices,answers),step=result?.current,own=step?choices.get(step.id):undefined;
  useEffect(()=>{heading.current?.focus();},[]);
  const choose=(patch:TestChoice)=>{if(step)setChoices(before=>new Map(before).set(step.id,{...before.get(step.id),...patch}));};
  const decide=(action:'approve'|'decline')=>choose(step?.type==='approval'&&step.voting?{votes:[...own?.votes??[],action]}:{action});
  const external=steps.filter(s=>s.type==='entraGroup'||s.type==='children'),late=step&&'deadline' in step&&!own?.deadlinePassed?step.deadline:undefined;
  const yes=(label:string,act:()=>void)=><Button color="primary" onClick={act}>{label}</Button>,no=(label:string,act:()=>void)=><Button color="paper" onClick={act}>{label}</Button>;
  return <section aria-labelledby="test-title" className="m-0 flex flex-col gap-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="test-title" ref={heading} tabIndex={-1} className="m-0 text-band font-semibold">Try each step yourself</h2><Button variant="ghost" onClick={close}>Stop the test</Button></div>
    {!result&&<form className="m-0 flex flex-col gap-6" onSubmit={e=>{e.preventDefault();try{setAnswers(collectAnswers(questions,input));setError('');}catch(x){setError((x as Error).message);}}}>
      <p className="m-0 text-muted">Nothing is sent. Nobody gets a job or a message.</p>
      {visibleQuestions(questions,input).map(q=><AskField key={q.id} q={q} records={records.data} value={input[q.id]??''} change={value=>setInput({...input,[q.id]:value})}/>)}
      {external.map(s=>{const own=choices.get(s.id);return <label key={s.id} className={field}>What happens at step {steps.indexOf(s)+1}, “{boxWords(s,names,title)[0]}”
        <NativeSelect value={own?.declinedChild?'decline/'+own.declinedChild:own?.external??''} onChange={e=>{const v=e.target.value;setChoices(before=>new Map(before).set(s.id,v.startsWith('decline/')?{declinedChild:v.slice(8)}:{external:v as TestChoice['external']}));}}>
          {outside[s.type].map(([v,label])=><option key={v} value={v}>{label}</option>)}{s.type==='children'&&s.workflows.map(w=><option key={w.definition} value={'decline/'+w.definition}>“{w.definition}” stops</option>)}</NativeSelect></label>;})}
      <Feedback error={error}/><Button type="submit" color="primary" className="self-start">Start the test</Button></form>}
    {result&&step&&<><div className="flex flex-col gap-4 rounded-box bg-base-100 p-panel" role="status">
        {result.outcome?<><p className="m-0 text-section font-semibold">{result.status==='declined'?'It stops here.':'Done.'}</p><p className="m-0">{result.outcome}</p></>:
          <div className="flex items-start gap-4"><StepShape step={step} title={title} size="fit"/><div className="min-w-0 wrap-anywhere"><p className="m-0 text-section font-semibold">{headline(step,own,names)}</p>
            {'instructions' in step&&<p className="m-0 text-muted">{step.instructions}</p>}
            {step.type==='humanTask'&&!!step.requiredSkills?.length&&<p className="m-0 text-muted">Only people with these skills can take it: {step.requiredSkills.join(', ')}.</p>}
            {step.type==='approval'&&step.voting&&<p className="m-0 text-muted">This is answer {(own?.votes?.length??0)+1} of {votingRules[step.voting].size}.</p>}
            {late&&<p className="m-0 text-muted">There is time: {allowedWords(late)}.</p>}</div></div>}
        <div className="flex flex-wrap gap-2">{result.status==='blocked'?yes('Try again',()=>choose({action:'retry'})):result.status==='waiting'&&<>
            {step.type==='approval'?<>{yes('Say yes',()=>decide('approve'))}{no('Say no',()=>decide('decline'))}</>:
              step.type==='humanTask'?step.requireConfirmation&&own?.confirmation!=='confirmed'?<>{yes('It works',()=>choose({confirmation:'confirmed',action:'complete'}))}{no('It does not work',()=>choose({confirmation:'needs_work'}))}</>:yes('The job is done',()=>choose({action:'complete'})):
              step.type==='entraGroup'?own?.external==='dispatch-paused'?yes('Turn the connection on',()=>choose({resumed:true})):<>{yes('A person did it',()=>choose({action:'complete'}))}{no('It is not possible',()=>choose({action:'decline'}))}</>:
              yes('Go on',()=>choose(step.type==='children'&&own?.external==='launch-blocked'?{action:'retry',resumed:true}:{action:'complete'}))}
            {late&&no('Nobody does it in time',()=>choose({deadlinePassed:true}))}</>}
          <Button variant={result.outcome?'outline':'ghost'} onClick={()=>{setAnswers(undefined);setChoices(new Map());heading.current?.focus();}}>Start again</Button></div></div>
      <div><h3 className="m-0 mb-1 text-section font-semibold">What happened</h3><Rows label="What happened">{result.trace.map((event,i)=>{const at=steps.find(s=>s.id===event.node)!;
        return <RowItem key={i} shape={<StepShape step={at} title={title} size="sm"/>} title={said[event.label]??event.label.replace('Manager vote','Answer')} detail={quiet.includes(event.label)?undefined:at.type==='condition'?'It goes to step '+(steps.findIndex(s=>s.id===at.matchTarget)+1)+'.':event.detail.replace('In favor','Yes').replace('Against','No')}/>;})}</Rows></div></>}</section>;
}
function headline(step:Step,own:TestChoice|undefined,names:Names){
  const who=whoWords(step,names),Who=who.charAt(0).toUpperCase()+who.slice(1);
  switch(step.type){
    case 'approval':return Who+' must say yes or no.';
    case 'humanTask':return step.requireConfirmation&&own?.confirmation!=='confirmed'?'The job is done. Does it work?':Who+' has the job.';
    case 'delay':return 'The request waits for the right time.';
    case 'signal':return 'The request waits for the signal “'+step.name+'”.';
    case 'children':return own?.external==='launch-blocked'&&own.action!=='retry'?'The other workflows cannot start.':'The other workflows are at work.';
    case 'entraGroup':return own?.external==='dispatch-paused'?'The connection to Microsoft is off.':Who+' must do it by hand.';
    default:return 'The receipt service does not answer.';
  }
}
