import {votingRules} from '../definition.ts';
import { Button, Collapse, CollapseContent, CollapseTitle, NativeSelect } from '@wizeworks/silicaui-react';
import { useEffect, useRef, useState } from 'react';
import type { Step } from '../definition.ts';
import { collectAnswers,visibleQuestions,type Answer,type DirectoryRecord } from '../intake.ts';
import { simulate,type TestChoice } from '../simulation.ts';
import { AnswerInput } from './intake.tsx';
import { useResource,Feedback,type Person } from './common.tsx';

export function TestRun({steps,people,close,base,groups}:{base:string;groups:{id:string;name:string}[];steps:Step[];people:Person[];close:()=>void}) {
  const directory=useResource<DirectoryRecord[]>(base+'records/designer');
  const [input,setInput]=useState<Record<string,string>>({});
  const [answers,setAnswers]=useState<Answer[]>();
  const [error,setError]=useState('');
  const [choices,setChoices]=useState(new Map<string,TestChoice>());
  const title=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{title.current?.focus();},[]);
  const questions=steps[0].type==='start'?steps[0].questions??[]:[];
  const result=answers && simulate(steps,choices,answers);
  const step=result?.current;
  const human=step?.type==='approval' || step?.type==='humanTask'?step:undefined;
  function choose(patch:TestChoice) {
    if(step) setChoices(previous=>new Map(previous).set(step.id,{...previous.get(step.id),...patch}));
  }
  const votes=step?choices.get(step.id)?.votes??[]:[];
  function decide(action:'approve'|'decline'){
    choose(human?.type==='approval'&&human.voting?{votes:[...votes,action]}:{action});
  }
  return <section id="workflow-test" className="data-panel workflow-test" aria-labelledby="workflow-test-title">
    <div className="panel-title"><h2 id="workflow-test-title" tabIndex={-1} ref={title}>Test run</h2>
      <Button variant="ghost" onClick={close}>Close test</Button></div>
    <p>Try this draft with sample answers. Tasks, deliveries, and notifications stay inside this simulation.</p>
    {!answers && <form onSubmit={event=>{
      event.preventDefault();
      try {setAnswers(collectAnswers(questions,input));setError('');}
      catch(e){setError((e as Error).message);}
    }}>
      {visibleQuestions(questions,input).map(q=><AnswerInput key={q.id} q={{...q,label:q.label+(q.required?' (required)':' (optional)')}} records={directory.data} value={input[q.id]??''} change={value=>setInput({...input,[q.id]:value})}/>)}
      {steps.some(s=>s.type==='entraGroup'||s.type==='children') && <Collapse ghost><CollapseTitle>Test external and related work outcomes</CollapseTitle><CollapseContent>
        {steps.filter(s=>s.type==='entraGroup'||s.type==='children').map(s=>{
          const label='Step '+(steps.indexOf(s)+1)+' · '+(s.type==='entraGroup'?'Directory access':'Related workflows')+' test outcome';
          return <label key={s.id}>{label}
          <NativeSelect aria-label={label} value={choices.get(s.id)?.declinedChild?'decline/'+choices.get(s.id)?.declinedChild:choices.get(s.id)?.external??''}
            onChange={e=>{const value=e.target.value;setChoices(prev=>new Map(prev).set(s.id,value.startsWith('decline/')?{declinedChild:value.slice(8)}:{external:value as TestChoice['external']}));}}>
            {s.type==='entraGroup'?<><option value="">Membership verified</option><option value="retry-confirmed">Transient error, then verified</option><option value="dispatch-paused">Workspace dispatch paused</option><option value="missing-identity">Requester identity missing</option>
              <option value="access-denied">Directory permission denied</option><option value="unconfirmed">Membership unconfirmed after retries</option>
              <option value="manual">Provider must verify manually</option></>:
            <><option value="">All related workflows complete</option><option value="launch-blocked">Child workflows blocked at launch</option>
            {s.workflows.map(w=><option key={w.definition+'/'+w.version} value={'decline/'+w.definition}>{w.definition} declines</option>)}</>}
          </NativeSelect></label>;})}</CollapseContent></Collapse>}
      <Feedback error={error}/>
      <Button color="primary" type="submit">Start simulation</Button>
    </form>}
    {result && <><div className="test-state" role="status">
      {result.status==='waiting' && human && <><h3>{human.type==='approval'?'Waiting for approval':'Waiting for task completion'}</h3>
        {human.type==='approval'&&human.voting&&<p>{votingRules[human.voting].label}. Simulate vote {votes.length+1} of {votingRules[human.voting].size}.</p>}
        <p>{human.instructions}</p><p>Assigned to {human.assignment==='requesterManager'?'Requester’s manager':human.assignment==='team'?'Team queue':human.assignment==='approvalGroup'?groups.find(g=>g.id===human.assignee)?.name??'Approval group':people.find(p=>p.actor===human.assignee)?.name??human.assignee}</p>
        {human.type==='humanTask'&&!!human.requiredSkills?.length&&<p>Required skills / {human.requiredSkills.join(', ')}</p>}
        {human.deadline && <p>{choices.get(human.id)?.deadlinePassed?'Deadline passed':'Time allowed'} · {human.deadline.minutes} min · {human.deadline.calendar==='elapsed'?'Around the clock':'Weekdays · '+human.deadline.zone}</p>}</>}
      {result.status==='waiting' && step?.type==='entraGroup' && (choices.get(step.id)?.external==='dispatch-paused'
        ? <><h3>Waiting for directory dispatch</h3><Button onClick={()=>choose({resumed:true})}>Simulate dispatch resuming</Button></>
        : <><h3>Waiting for provider verification</h3><Button onClick={()=>choose({action:'complete'})}>Complete manual verification</Button><Button variant="outline" onClick={()=>choose({action:'decline'})}>Simulate unavailable access</Button></>)}
      {result.status==='waiting' && !human && step?.type!=='entraGroup' && <><h3>{step?.type==='children'?'Waiting for child workflows':step?.type==='delay'?'Waiting for timer':'Waiting for signal'}</h3>
        <Button onClick={()=>choose(step?.type==='children'&&choices.get(step.id)?.external==='launch-blocked'?{action:'retry',resumed:true}:{action:'complete'})}>Simulate resumption</Button></>}
      {result.status==='blocked' && <><h3>{step?.type==='children'?'Related work could not start':'Waiting for delivery recovery'}</h3><p>Retry this step after resolving the simulated failure.</p></>}
      {result.outcome && <><h3>{result.status==='declined'?'Declined':'Completed'}</h3><p>{result.outcome}</p></>}
    </div>
    <div className="buttons">
      {result.status==='waiting' && human && <>
        {human.type==='approval'?<><Button color="primary" onClick={()=>decide('approve')}>Approve test</Button>
          <Button color="primary" variant="outline" onClick={()=>decide('decline')}>Decline test</Button></>:
          human.requireConfirmation&&choices.get(human.id)?.confirmation!=='confirmed'?<>
            <Button onClick={()=>choose({confirmation:'confirmed'})}>Simulate requester confirmation</Button>
            <Button variant="outline" onClick={()=>choose({confirmation:'needs_work'})}>Simulate more work requested</Button></>:
          <Button color="primary" onClick={()=>choose({action:'complete'})}>Complete test task</Button>}
        {human.deadline && !choices.get(human.id)?.deadlinePassed && <Button variant="outline" onClick={()=>choose({deadlinePassed:true})}>Simulate missed deadline</Button>}</>}
      {result.status==='blocked' && <Button color="primary" onClick={()=>choose({action:'retry'})}>{step?.type==='children'?'Retry child launch':'Retry test delivery'}</Button>}
      <Button variant="outline" onClick={()=>{setAnswers(undefined);setChoices(new Map());title.current?.focus();}}>Restart test</Button>
    </div>
    <h3>Execution trace</h3><ol className="test-trace">{result.trace.map((event,i)=><li key={i}><strong>{event.label}</strong> · {event.detail}</li>)}</ol>
    {!!answers?.length && <Collapse ghost><CollapseTitle>Sample answers</CollapseTitle><CollapseContent><dl>{answers.map(a=><div key={a.id}><dt>{a.label}</dt><dd>{a.value}</dd></div>)}</dl></CollapseContent></Collapse>}
    {!!result.facts.size && <Collapse ghost><CollapseTitle>Recorded values</CollapseTitle><CollapseContent><dl>{[...result.facts].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></CollapseContent></Collapse>}
    </>}
  </section>;
}
