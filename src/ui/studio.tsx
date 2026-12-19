import {votingRules,type Voting} from '../definition.ts';
import { Alert, Fieldset, FieldsetLegend, Badge, Button, SearchInput, Checkbox, Input, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {Collection} from './collection.tsx';
import {DisplaySwitch} from './display.tsx';
import {Plus,UserRound,UserPlus,Pencil} from 'lucide-react';
import {SavedViews} from './saved-views.tsx';
import {Onboarding} from './onboarding.tsx';
import {ChildInputs} from './child-inputs.tsx';
import {writeRoute} from './workspace-route.ts';
import {RequestReference} from './common.tsx';
import {executionFilter,historyFilters} from '../execution-filter.ts';
import { compareSteps, orderedSteps, stepNames as captions } from '../version-comparison.ts';
import { StepDifferences, VersionHistory } from './version-history.tsx';
import { TestRun } from './test-run.tsx';
import { ImpactReview } from './publication-impact.tsx';
import { checkDraft, type BuilderIssue } from './builder-validation.ts';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowRight, Box, ChevronRight, CirclePlay, GitBranch, Grid2X2, Laptop, MapPin, Settings, Users, Workflow } from 'lucide-react';
import { revealSelection, stepIcons, StepLibrary, WorkflowCanvas } from './workflow-canvas.tsx';
import { Insights, greeting, serviceIcon } from './dashboards.tsx';
import { comparisonNames, comparisonsFor, maxWorkflowSteps, type Definition, type Step } from '../definition.ts';
import { templates, templateSteps } from './templates.ts';
import {QueueHealth} from './queue-health.tsx';
import {Retention} from './retention.tsx';
import {FileControls} from './file-controls.tsx';
import {PortalAdmin} from './portal-settings.tsx';
import {Webhooks} from './webhooks.tsx';
import {MemberAccess} from './member-access.tsx';
import {RuleGroup} from './additional-conditions.tsx';
import {WorkflowTransfer} from './workflow-transfer.tsx';
import {Schedules} from './schedules.tsx';
import {AuditHistory} from './audit-history.tsx';
import { DirectoryAdmin } from './directory.tsx';
import { OrganizationSettings,type Organization } from './organization.tsx';
import { DeadlineEditor } from './deadline.tsx';
import { Questions } from './intake.tsx';
import { MailHistory } from './mail.tsx';
import {Deliveries} from './deliveries.tsx';
import {
  api,
  ApiError,
  Empty,
  Feedback,
  Status,
  roleNames,
  time,
  useAction,
  useResource,
  type Person,
  type Role,
  type Run,
  type Task,
} from './common.tsx';

type Draft = { definition: string; revision: number; graph: Definition; published: number | null;run_count:number };
type StudioData = { drafts: Draft[]; people: Person[]; runs: Run[] };
type Middle = Extract<Step, { type: 'setValue' | 'humanTask' | 'approval' | 'issueReceipt' | 'condition' | 'delay' | 'signal' | 'children' | 'notify' | 'entraGroup' }>;

function DraftConflict({base,title,steps,people,revision,load,saveCopy}:{
  base:string; title:string; steps:Step[]; people:Person[]; revision:number;
  load:(saved:Draft,path:Step[])=>void; saveCopy:(name:string)=>Promise<void>;
}) {
  const {data,error,reload}=useResource<StudioData>(base+'studio');
  const saved=data?.drafts.find(d=>d.definition===title);
  const savedSteps=saved && orderedSteps(saved.graph,true);
  const changes=savedSteps && compareSteps(savedSteps,steps);
  const action=useAction();
  const [name,setName]=useState(title.slice(0,93)+' (copy)');
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  return <section className="data-panel version-comparison" aria-labelledby="conflict-title">
    <h2 id="conflict-title" tabIndex={-1} ref={heading}>Review conflicting drafts</h2>
    <p>{revision?'The saved workflow changed after you opened revision '+revision+'.':'A workflow with this name already exists.'} Your edits are still in this tab.</p>
    <Feedback error={error}/>
    {!data && !error && <p role="status">Loading the saved draft…</p>}
    {data && !saved && <p role="status">The saved draft is unavailable.</p>}
    {saved && savedSteps && changes && <>
      <StepDifferences people={people} changes={changes} before={'Saved revision '+saved.revision} after="This tab"/>
      <Button variant="outline" disabled={action.busy} onClick={()=>{
        if(!changes.length || confirm('Replace the steps in this tab with saved revision '+saved.revision+'?')) load(saved,savedSteps);
      }}>Load revision {saved.revision}</Button>
    </>}
    <Button variant="link" disabled={action.busy} onClick={()=>void reload()}>Refresh saved draft</Button>
    <label>New draft name<Input maxLength={100} disabled={action.busy} value={name} onChange={e=>setName(e.target.value)}/></label>
    <Button color="primary" disabled={action.busy || !name.trim() || name.trim()===title} onClick={()=>void action.act(()=>saveCopy(name.trim()))}>Save as separate draft</Button>
    {action.notice}
  </section>;
}

function Editor({
  initialTemplate,
  base,
  draft,
  people,
  actor,
  onBack,
  reload,
  onDirty,
}: {
  base: string;
  initialTemplate?: typeof templates[number];
  draft?: Draft;
  people: Person[];
  actor: string;
  onBack: () => void;
  reload: () => Promise<void>;
  onDirty: (v: boolean) => void;
}) {
  const organization=useResource<Organization>(base+'organization');
  const publications=useResource<StudioData>(base+'studio');
  const teams=organization.data?.teams??[];
  const groups=organization.data?.approvalGroups??[];
  const [title, setTitle] = useState(draft?.definition ?? initialTemplate?.name ?? 'Equipment handoff');
  const [steps, setSteps] = useState<Step[]>(
    draft
      ? orderedSteps(draft.graph,true)
      : initialTemplate ? templateSteps(initialTemplate, people.some(p => p.actor === actor && p.roles.includes('provider')) ? actor : '') : [
          { id: 'start', type: 'start' },
          {
            id: 'verify',
            type: 'humanTask',
            assignee: actor,
            instructions: 'Confirm that the equipment was received.',
          },
          { id: 'end', type: 'end', outcome: 'Equipment received' },
        ]
  );
  const [revision, setRevision] = useState(draft?.revision ?? 0),
    [published, setPublished] = useState(draft?.published);
  const [dirty, setDirty] = useState(!draft),
    [selected, setSelected] = useState(steps[1].id);
  const a = useAction(),
    node = steps.find((n) => n.id === selected)!;
  const SelectedIcon = stepIcons[node.type];
  const [testSteps,setTestSteps]=useState<Step[]>();
  const [reviewImpact,setReviewImpact]=useState(false);
  const [conflict,setConflict]=useState(false);
  const [saving,setSaving]=useState(false);
  const [saveError,setSaveError]=useState('');
  const [showValidation,setShowValidation]=useState(false);
  const validationHeading=useRef<HTMLHeadingElement>(null);
  const [pane,setPane]=useState('Steps');
  const [tools,setTools]=useState(false);
  function switchPane(value:string){
    setPane(value);
    requestAnimationFrame(()=>{
      if(!matchMedia('(max-width: 62rem)').matches)return;
      if(value==='Steps')revealSelection(canvasViewport.current);
      if(value==='Edit')inspectorHeading.current?.focus();
      else document.getElementById('editor-navigation')?.focus();
    });
  }
  const inspectorHeading=useRef<HTMLHeadingElement>(null);
  const canvasViewport=useRef<HTMLDivElement>(null);
  const changeNumber=useRef(0);
  const [preview, setPreview] = useState(false),
    [scenario, setScenario] = useState('');
  const stop=scenario.slice(1);
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);
  function change(next: Step[]) {
    changeNumber.current++;
    setSaveError('');
    setPreview(false);
    setReviewImpact(false);
    setTestSteps(undefined);
    setSteps(next);
    setDirty(true);
  }
  function edit(patch: Partial<Step>) {
    change(steps.map((n) => (n.id === selected ? (Object.fromEntries(Object.entries({...n,...patch}).filter(([,value])=>value!==undefined)) as Step) : n)));
  }
  function move(from: number, to: number) {
    if (from < 1 || from >= steps.length - 1 || to < 1 || to >= steps.length - 1 || from === to) return;
    const next = [...steps];
    next.splice(to, 0, next.splice(from, 1)[0]);
    change(next);
  }
  function insert(type: Middle['type'], index:number) {
    if (steps.length>=maxWorkflowSteps || index<1 || index>=steps.length) return;
    const id = crypto.randomUUID();
    const s: Middle =
      type==='entraGroup'?{id,type,group:'',fallback:people.find(p=>p.roles.includes('provider'))?.actor??''}:
      type==='delay'?{id,type,minutes:60}:type==='signal'?{id,type,name:'Confirmation received'}:
      type==='notify'?{id,type,message:'Your request is progressing.'}:type==='children'?{id,type,workflows:[]}:
      type==='condition'?{id,type,question:'',equals:'',matchTarget:''}:type === 'issueReceipt' ? {id,type,scenario:'normal'} : type === 'setValue'
        ? { id, type, key: 'stage', value: 'prepared' }
        : type === 'humanTask'
          ? {
              id,
              type,
              assignee: people.find((p) => p.roles.includes('provider'))?.actor || '',
              instructions: '',
            }
          : {
              id,
              type,
              assignee: people.find((p) => p.roles.includes('manager'))?.actor || '',
              instructions: 'Review this request.',
              onReject: 'Request declined',
            };
    flushSync(()=>{
      change([...steps.slice(0,index),s,...steps.slice(index)]);
      setSelected(id);setPane('Edit');
    });
    inspectorHeading.current?.focus();
  }
  const graph = () => ({
    nodes: steps,
    edges: steps.slice(1).map((n, i) => ({ from: steps[i].id, to: n.id })),
  });
  function showConflict() {
    setConflict(true);
    setReviewImpact(false);
    setTestSteps(undefined);
  }
  async function writeRevision<T>(path:string,body:unknown) {
    try {return await api<T>(base+path,body);}
    catch(error) {
      if(!(error instanceof ApiError && error.status===409 && error.message==='Stale draft revision')) throw error;
      showConflict();
    }
  }
  async function saveDraft() {
    if (!title.trim()) throw Error('Enter a workflow name.');
    const savingChange=changeNumber.current;
    setSaving(true);
    setSaveError('');
    try {
      const saved=await writeRevision<{revision:number}>('drafts',{
        definition:title.trim(), revision, graph:graph(),
      });
      if(!saved) return;
      setTitle(title.trim());
      setRevision(saved.revision);
      setDirty(changeNumber.current!==savingChange);
      await reload();
    } catch(error) {
      setSaveError(error instanceof Error ? error.message : 'The draft could not be saved.');
    } finally {
      setSaving(false);
    }
  }
  const autosave=useEffectEvent((scheduledChange:number)=>{
    if (dirty && revision && !conflict && !saveError && !a.busy && changeNumber.current===scheduledChange)
      void a.act(saveDraft);
  });
  useEffect(()=>{
    if(!revision || !dirty || conflict || saveError || a.busy) return;
    const scheduledChange=changeNumber.current;
    const timer=window.setTimeout(()=>autosave(scheduledChange),1500);
    return ()=>window.clearTimeout(timer);
  },[steps,revision,dirty,conflict,saveError,a.busy]);
  async function saveCopy(name:string) {
    const savingChange=changeNumber.current;
    try {
      const copy=await api<{revision:number}>(base+'drafts',{definition:name,revision:0,graph:graph()});
      setTitle(name);
      setRevision(copy.revision);
      setPublished(null);
      setDirty(changeNumber.current!==savingChange);
      setConflict(false);
      await reload();
    } catch(error) {
      if(error instanceof ApiError && error.status===409) throw Error('A workflow already uses that name. Choose another name for your copy.');
      throw error;
    }
  }
  const issues=showValidation ? checkDraft(title,graph(),people,organization.data?.approvalGroups) : [];
  const stepIssues=new Map(issues.flatMap(issue=>issue.target==='step'?[[issue.stepId,issue.message] as const]:[]));
  function check(showResult=false) {
    const valid=(showValidation ? issues : checkDraft(title,graph(),people,organization.data?.approvalGroups)).length===0;
    if (showResult || !valid) {
      flushSync(()=>setShowValidation(true));
      validationHeading.current?.focus();
    }
    return valid;
  }
  function openIssue(issue:BuilderIssue) {
    if(issue.target==='name') document.getElementById('workflow-name')?.focus();
    if(issue.target==='step') {
      flushSync(()=>{setSelected(issue.stepId);setPane('Edit');});
      revealSelection(canvasViewport.current);
      inspectorHeading.current?.focus();
    }
  }
  return (
    <>
      <header className="builder-bar">
      <div className="builder-location"><Button color="primary"
        variant="link"
        disabled={saving}
        onClick={() => {
          if (!dirty || confirm('Discard unsaved changes?')) onBack();
        }}
      >
        ← Workflows
      </Button>
      <h1>Workflow builder</h1></div>
      <label>
        Workflow name
        <Input
          id="workflow-name"
          maxLength={100}
          disabled={revision > 0 || a.busy || conflict}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setSaveError('');
            changeNumber.current++;
            setPreview(false);
            setTestSteps(undefined);
            setDirty(true);
          }}
        />
      </label>
      <div className="builder-toolbar actions" data-tools={tools}>
        <small role="status">
          {saving ? 'Saving draft…' : conflict ? 'Draft needs review' : saveError ? 'Draft changes unsaved'
            : dirty ? (revision ? 'Changes pending autosave' : 'Save once to enable autosave')
            : published === revision
              ? 'Published version ' + revision
              : 'Draft revision ' + revision}
        </small>
        <div className="buttons">
          <Button className="mobile-tools" variant="outline" aria-expanded={tools} onClick={()=>setTools(!tools)}>Workflow tools</Button>
          {/* These controls operate on the current editor state, even during an autosave. */}
          <Button color="primary" id="validate-workflow" aria-expanded={showValidation}
            variant="outline" onClick={()=>check(true)}>Validate</Button>
          <Button color="primary" variant="outline" aria-expanded={preview}
            onClick={()=>{if(preview||check())setPreview(!preview);}}>Preview path</Button>
          <Button id="test-run-button" variant="outline" color="primary" aria-expanded={!!testSteps}
            onClick={()=>{
              if(testSteps)setTestSteps(undefined);
              else if(check())setTestSteps(orderedSteps(graph()));
            }}>Test run</Button>
          <Button color="primary" className="save-workflow"
            variant="outline"
            disabled={a.busy || !dirty || conflict}
            onClick={()=>void a.act(saveDraft)}
          >
            Save draft
          </Button>
          <Button id="impact-button" variant="outline" color="primary" aria-expanded={reviewImpact}
            disabled={dirty || !revision || a.busy || published===revision || conflict}
            onClick={()=>setReviewImpact(!reviewImpact)}>Review impact</Button>
          <Button color="primary"
            disabled={a.busy || dirty || !revision || published === revision || conflict}
            onClick={() =>
              void a.act(async () => {
                if(!check()) return;
                const r = await writeRevision<{ version: number }>('publish', {
                  definition: title,
                  revision,
                });
                if(!r) return;
                setPublished(r.version);
                setReviewImpact(false);
                await reload();
                return 'Version ' + r.version + ' published.';
              })
            }
          >
            Publish
          </Button>
        </div>
      </div>
      </header>
      {saveError && <Feedback error={'Draft save failed. '+saveError+' Use Save draft to retry.'}/>}
      {showValidation && <section className="data-panel builder-validation" aria-labelledby="validation-title">
        <div className="panel-title"><h2 id="validation-title" ref={validationHeading} tabIndex={-1}>Workflow validation</h2>
          <Button variant="ghost" onClick={()=>{
            setShowValidation(false);
            document.getElementById('validate-workflow')?.focus();
          }}>Close validation</Button></div>
        <p role="status">{issues.length ? issues.length+' '+(issues.length===1?'issue':'issues')+' to resolve' : 'Workflow is valid.'}</p>
        {issues.length>0 && <ul>{issues.map(issue=>{
          const index=issue.target==='step' ? steps.findIndex(step=>step.id===issue.stepId) : -1;
          const label=index>=0 ? 'Step '+(index+1)+' · '+captions[steps[index].type] : 'Workflow name';
          return <li key={issue.target==='step'?'step/'+issue.stepId:issue.target}>
            {issue.target!=='graph' && <Button color="primary" variant="link" onClick={()=>openIssue(issue)}>{label}</Button>}
            <span>{issue.message}</span></li>;
        })}</ul>}
      </section>}
      {conflict && <DraftConflict base={base} title={title.trim()} revision={revision} steps={steps} people={people} saveCopy={saveCopy}
        load={(saved,path)=>{
          setTitle(saved.definition);
          setRevision(saved.revision);
          setPublished(saved.published);
          setSteps(path);
          setSelected(path[0].id);
          setDirty(false);
          setConflict(false);
          setPreview(false);
          setTestSteps(undefined);
          void reload();
        }}/>}
      {reviewImpact && <ImpactReview base={base} title={title} revision={revision} onConflict={showConflict} close={()=>{
        setReviewImpact(false);document.getElementById('impact-button')?.focus();
      }}/>}
      {testSteps && <TestRun base={base} groups={groups} steps={testSteps} people={people} close={()=>{
        setTestSteps(undefined);document.getElementById('test-run-button')?.focus();
      }}/>}
      <div className="buttons editor-navigation" id="editor-navigation" tabIndex={-1} role="group" aria-label="Workflow editor">
        {['Steps','Add','Edit'].map(label=><Button key={label} color="primary" variant={pane===label?'solid':'outline'}
          aria-pressed={pane===label} onClick={()=>switchPane(label)}>{label==='Edit'?'Edit step':label==='Add'?'Add step':label}</Button>)}
      </div>
      <div className="editor" data-pane={pane}>
        <StepLibrary count={steps.length} insert={insert}/>
        <WorkflowCanvas steps={steps} selected={selected} select={setSelected} edit={()=>{if(matchMedia('(max-width: 62rem)').matches)switchPane('Edit')}} move={move} insert={insert} issues={stepIssues} viewport={canvasViewport}/>
        <section className="card inspector"><small className="editor-index">Step {steps.findIndex(s=>s.id===selected)+1} of {steps.length}</small>
          <div className={'inspector-heading n-'+node.type}><i className="node-icon" aria-hidden="true"><SelectedIcon size={22}/></i><h2 ref={inspectorHeading} tabIndex={-1}
            aria-describedby={stepIssues.has(node.id)?'inspector-issue':undefined}>{captions[node.type]}</h2></div>
          {stepIssues.has(node.id) && <Alert id="inspector-issue" color="warning" variant="soft">{stepIssues.get(node.id)}</Alert>}
          {node.type==='entraGroup' && <><label>Entra group object ID<Input value={node.group} onChange={e=>edit({group:e.target.value.trim()})}/></label>
            <label>Fallback provider<NativeSelect aria-label="Fallback provider" value={node.fallback} onChange={e=>edit({fallback:e.target.value})}><option value="">Choose a provider</option>
              {people.filter(p=>p.roles.includes('provider')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label>
            <p>If the directory cannot confirm membership, this provider receives a task to verify access.</p></>}
          {node.type==='delay' && <label>Wait in minutes<Input type="number" min={1} max={525600} value={node.minutes} onChange={e=>edit({minutes:Number(e.target.value)})}/></label>}
          {node.type==='signal' && <label>Signal to wait for<Input maxLength={256} value={node.name} onChange={e=>edit({name:e.target.value})}/></label>}
          {node.type==='notify' && <label>Requester update<Textarea aria-label="Requester update" maxLength={256} value={node.message} onChange={e=>edit({message:e.target.value})}/></label>}
          {node.type==='children' && <Fieldset><FieldsetLegend>Published workflows to run together</FieldsetLegend>
            <p>This step waits for every selected workflow. Each selection keeps its published version.</p>
            {(publications.data?.drafts??[]).filter(d=>d.published).map(d=><label key={d.definition}><Checkbox color="primary" checked={node.workflows.some(c=>c.definition===d.definition)}
            onChange={e=>edit({workflows:e.target.checked?[...node.workflows,{definition:d.definition,version:d.published!}]:node.workflows.filter(c=>c.definition!==d.definition)})}/>
            {d.definition} · version {node.workflows.find(c=>c.definition===d.definition)?.version??d.published}</label>)}
            {node.workflows.map(child=><ChildInputs key={child.definition+'/'+child.version} base={base} child={child} parent={steps[0].type==='start'?steps[0].questions??[]:[]}
              change={inputs=>edit({workflows:node.workflows.map(item=>item===child?{...item,inputs}:item)})}/>)}</Fieldset>}
          {node.type==='condition' && <>
            <label>Question to evaluate<NativeSelect value={node.question} onChange={e=>edit({question:e.target.value,operator:undefined})}><option value="">Choose an intake question</option>
              {steps[0].type==='start' && steps[0].questions?.filter(q=>!q.providerOnly).map(q=><option key={q.id} value={q.id}>{q.label}</option>)}</NativeSelect></label>
            <label>Comparison<NativeSelect aria-label="Comparison" value={node.operator??'equals'} onChange={e=>edit({operator:e.target.value as keyof typeof comparisonNames})}>
              {comparisonsFor(steps[0].type==='start'?steps[0].questions?.find(q=>q.id===node.question):undefined).map(key=><option key={key} value={key}>{comparisonNames[key]}</option>)}</NativeSelect></label>
            <label>{node.operator && node.operator!=='equals'?'Comparison value':'Exact answer'}<Input type={node.operator==='before'||node.operator==='after'?'date':'text'} value={node.equals} maxLength={256} onChange={e=>edit({equals:e.target.value})}/></label>
            <RuleGroup group={node.additional} questions={steps[0].type==='start'?steps[0].questions?.filter(q=>!q.providerOnly)??[]:[]} change={additional=>edit({additional})}/>
            <label>Matched · go to<NativeSelect value={node.matchTarget} onChange={e=>edit({matchTarget:e.target.value})}><option value="">Choose a later step</option>
              {steps.slice(steps.indexOf(node)+2).map(s=><option key={s.id} value={s.id}>{steps.indexOf(s)+1}. {captions[s.type]}{'instructions' in s?' · '+s.instructions:''}</option>)}</NativeSelect></label>
            <p>Otherwise, continue at the next step.</p></>}
          {node.type==='issueReceipt' && <><p>Wait for a receipt from the local service before advancing.</p>
            <label>Local receiver behavior<NativeSelect value={node.scenario} onChange={e=>edit({scenario:e.target.value==='normal'?'normal':'recovery-drill'})}>
              <option value="normal">Confirm receipt</option><option value="recovery-drill">Recovery drill · withhold three confirmations</option>
            </NativeSelect></label>{node.scenario==='recovery-drill' && <p>The service records one receipt. After three unsuccessful confirmations, an administrator can retry from Deliveries.</p>}</>}
          {node.type === 'start' && (
            <>
              <label>Service owner team<NativeSelect aria-label="Service owner team" value={node.ownerTeam??''} onChange={e=>edit({ownerTeam:e.target.value||undefined})}><option value="">Publishing administrator</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></label>
              <small>Without an owner team, the publishing administrator is accountable. New services default to anytime intake, fulfillment by arrangement and a 90-day review. Change these in Administration.</small>
              <label>Service description<Textarea maxLength={240} value={node.summary ?? ''}
                onChange={e => edit({ summary: e.target.value })}/></label>
              <label>Search phrases<Textarea maxLength={810} aria-describedby="phrase-help"
                value={node.searchPhrases ?? ''} onChange={e => edit({ searchPhrases: e.target.value })}/></label>
              <small id="phrase-help">Add up to 10 phrases people use for this service, one per line.</small>
              <Questions questions={node.questions ?? []} change={questions => edit({ questions })}/>
            </>
          )}
          {(node.type === 'humanTask' || node.type === 'approval') && (
            <>
              <label>
                Assigned to
                <NativeSelect aria-label="Assigned to" value={node.assignment==='requesterManager'?'manager':node.assignment==='approvalGroup'?'group/'+node.assignee:node.assignment==='team'?'team/'+node.assignee:node.assignee}
                  onChange={e=>{const v=e.target.value;
                    if(v==='manager') edit({assignment:'requesterManager',assignee:'',voting:undefined});
                    else if(v.startsWith('group/')) edit({assignment:'approvalGroup',assignee:v.slice(6)});
                    else if(v.startsWith('team/')) edit({assignment:'team',assignee:v.slice(5)});
                    else edit({assignment:undefined,assignee:v,requiredSkills:undefined});
                  }}>
                  <option value="">Choose an owner</option>
                  {node.type==='approval' && <option value="manager">Requester's reporting manager</option>}
                  {node.type==='approval'&&groups.filter(g=>!g.retired||g.id===node.assignee).map(g=><option key={g.id} disabled={g.retired} value={'group/'+g.id}>{g.name} / Approval group{g.retired?' (retired)':''}</option>)}
                  {node.type==='humanTask' && teams.map(t=><option value={'team/'+t.id} key={t.id}>{t.name} · Team queue</option>)}
                  {people.filter(p=>p.roles.includes(node.type==='approval'?'manager':'provider')).map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}
                </NativeSelect>
              </label>
              {node.type==='approval' && <>
                {node.assignment!=='requesterManager'&&<label>Decision rule<NativeSelect aria-label="Decision rule" value={node.voting??''}
                  onChange={e=>edit({voting:e.target.value as Voting||undefined})}>
                  <option value="">One manager</option>{Object.entries(votingRules).map(([key,v])=><option key={key} value={key}>{v.label}</option>)}
                </NativeSelect></label>}
                {node.assignment==='approvalGroup'&&<p>Only active members of this group can decide. The least busy eligible manager receives each vote. The requester and previous voters are excluded.</p>}
                {node.voting&&!node.assignment&&<p>The named manager votes first. Other workspace managers with the fewest pending approvals vote in turn until the result is decided. The requester cannot vote. All votes share one deadline.</p>}
                <label>Approval policy<NativeSelect value={node.bypassWhen?'conditional':'always'} onChange={e=>edit({bypassWhen:e.target.value==='conditional'?{question:'',equals:''}:undefined})}>
                <option value="always">Always require approval</option><option value="conditional">Skip for an exact intake answer</option></NativeSelect></label>
                {node.bypassWhen && <><label>Intake question<NativeSelect value={node.bypassWhen.question} onChange={e=>edit({bypassWhen:{question:e.target.value,equals:node.bypassWhen!.equals}})}>
                  <option value="">Choose a question</option>{steps[0].type==='start' && steps[0].questions?.filter(q=>!q.providerOnly).map(q=><option key={q.id} value={q.id}>{q.label}</option>)}</NativeSelect></label>
                  <label>Answer that skips approval<Input maxLength={256} value={node.bypassWhen.equals} onChange={e=>edit({bypassWhen:{question:node.bypassWhen!.question,equals:e.target.value}})}/></label><p>Every other answer requires approval.</p></>}</>}
              {node.type==='humanTask'&&node.assignment==='team'&&<label>Required team skills
                <Input value={node.requiredSkills?.join(',')??''} maxLength={800} placeholder="Networking, hardware"
                  onChange={e=>edit({requiredSkills:e.target.value?e.target.value.split(','):undefined})}/>
                <small>Enter up to 16 skills separated by commas. A provider must have all of them to take this task.</small></label>}
              {node.type==='humanTask'&&<label><Checkbox color="primary" checked={!!node.requireConfirmation}
                onChange={e=>edit({requireConfirmation:e.target.checked||undefined})}/>Require requester confirmation before completion</label>}
              <DeadlineEditor provider={node.type==='humanTask'} policy={node.deadline} change={deadline=>edit({deadline})}/>
              <label>
                Instructions
                <Textarea
                  maxLength={256}
                  value={node.instructions}
                  onChange={(e) => edit({ instructions: e.target.value })}
                />
              </label>
            </>
          )}
          {node.type === 'approval' && (
            <label>
              Outcome if declined
              <Input
                maxLength={256}
                value={node.onReject}
                onChange={(e) => edit({ onReject: e.target.value })}
              />
            </label>
          )}
          {node.type === 'setValue' && (
            <>
              <label>
                Field
                <Input
                  value={node.key}
                  maxLength={256}
                  onChange={(e) => edit({ key: e.target.value })}
                />
              </label>
              <label>
                Value
                <Input
                  value={node.value}
                  maxLength={256}
                  onChange={(e) => edit({ value: e.target.value })}
                />
              </label>
            </>
          )}
          {node.type === 'end' && (
            <label>
              Successful outcome
              <Input
                value={node.outcome}
                maxLength={256}
                onChange={(e) => edit({ outcome: e.target.value })}
              />
            </label>
          )}
          {node.type !== 'start' && node.type !== 'end' && (
            <div className="buttons">
              <Button color="primary"
                variant="outline"
                disabled={steps.indexOf(node) === 1}
                onClick={() => move(steps.indexOf(node), steps.indexOf(node) - 1)}
              >
                Move up
              </Button>
              <Button color="primary"
                variant="outline"
                disabled={steps.indexOf(node) === steps.length - 2}
                onClick={() => move(steps.indexOf(node), steps.indexOf(node) + 1)}
              >
                Move down
              </Button>
              <Button color="primary"
                variant="link"
                onClick={() => {
                  change(steps.filter((s) => s.id !== selected));
                  setSelected(steps[0].id);
                }}
              >
                Remove step
              </Button>
            </div>
          )}
        </section>
      </div>
      {a.notice}
      {preview && (
        <section className="card panel">
          <h3>Path preview</h3>
          <label>
            Scenario
            <NativeSelect value={scenario} onChange={(e) => setScenario(e.target.value)}>
              <option value="">All steps succeed</option>
              {steps
                .filter((s) => s.type === 'approval')
                .flatMap(s=>[
                  <option key={'d'+s.id} value={'d'+s.id}>Decline: {s.instructions}</option>,
                  s.deadline?.onTimeout&&<option key={'t'+s.id} value={'t'+s.id}>Deadline passed · {s.instructions}</option>
                ])}
            </NativeSelect>
          </label>
          <ol>
            {steps
              .slice(
                0,
                stop && steps.some((s) => s.id === stop)
                  ? steps.findIndex((s) => s.id === stop) + 1
                  : steps.length
              )
              .map((s) => (
                <li key={s.id}>
                  {s.type === 'approval' && s.id === stop
                    ? scenario.startsWith('t')?s.deadline?.onTimeout:s.onReject
                    : s.type === 'end'
                      ? s.outcome
                      : s.type === 'humanTask' || s.type === 'approval'
                        ? s.instructions
                        : s.type === 'setValue'
                          ? s.key + ' = ' + s.value
                          : s.type==='condition'?'Match → '+s.matchTarget+' · Otherwise → next step':s.type==='issueReceipt' ? 'Wait for the receipt service to confirm delivery' : captions.start}
                </li>
              ))}
          </ol>
        </section>
      )}
      {revision > 0 && (
        <VersionHistory
          key={title}
          base={base}
          title={title}
          published={published}
          steps={steps}
          people={people}
          restore={(path) => {
            if (dirty && !confirm('Replace unsaved edits with this version?')) return;
            change(path);
            setSelected(path[0].id);
            setPreview(false);
          }}
        />
      )}
    </>
  );
}

function Team({base,people,manage,allowed}:{base:string;people:Person[];manage:(actor:string)=>void;allowed:Set<string>}) {
  const [role, setRole] = useState<Role>('initiator'),
    [code, setCode] = useState(''),
    a = useAction();
  const [page,setPage]=useState(0),[codeId,setCodeId]=useState('');
  const invites=useResource<{rows:{id:string;role:Role;expires_at:string;issuer:string;recipient:string|null;status:string}[];more:boolean}>(base+'invites?page='+page,true);
  return (
    <>
      <Collection title="Workspace members" label="Person" column="Roles" searchLabel="Find a person"
        filter={{name:'Filter by role',all:'All roles',options:Object.values(roleNames)}}
        empty="No members in this workspace."
        rows={people.map(p=>({id:p.actor,name:p.name,icon:UserRound,groups:p.roles.map(r=>roleNames[r]),
          value:p.roles.map(r=>roleNames[r]).join(', ')||'No active roles',
          actions:allowed.has(p.actor)?<Button variant="outline" color="primary" aria-label={'Manage '+p.name} onClick={()=>manage(p.actor)}>Manage</Button>:<small>Protected</small>
        }))}/>
      <section className="data-panel">
        <h2 id="invite-person" tabIndex={-1}>Invite a person</h2>
        <p>Share the single-use code with the person joining your workspace. It expires in 24 hours.</p>
        <label>
          Role
          <NativeSelect
            value={role}
            onChange={(e) => {
              setCode('');
              setRole(e.target.value as Role);
            }}
          >
            {(['initiator', 'provider', 'manager'] as const).map((r) => (
              <option key={r} value={r}>
                {roleNames[r]}
              </option>
            ))}
          </NativeSelect>
        </label>
        <Button color="primary"
          disabled={a.busy}
          onClick={() =>
            void a.act(async () => {
              const issued=await api<{code:string;id:string}>(base+'invites',{role});
              setCode(issued.code);setCodeId(issued.id);
              if(page===0)await invites.reload();else setPage(0);
            })
          }
        >
          Create invitation
        </Button>
        {code && (
          <label>
            Invitation code
            <Input readOnly value={code} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <h3>Invitations</h3><Feedback error={invites.error}/>
        {invites.data?.rows.length===0 && <p>No invitations on this page.</p>}
        {invites.data?.rows.map(item=><article className="row" key={item.id}><div><strong>{roleNames[item.role]} invitation</strong>
          <p>{item.status}{item.recipient?' · '+item.recipient:''} · Issued by {item.issuer} · Expires {time(item.expires_at)}</p></div>
          {item.status==='Pending' && <Button variant="outline" disabled={a.busy} onClick={()=>void a.act(async()=>{
            await api(base+'invites/revoke',{id:item.id});if(codeId===item.id)setCode('');await invites.reload();return 'Invitation revoked.';
          })}>Revoke invitation</Button>}</article>)}
        {(page>0||invites.data?.more) && <nav aria-label="Invitation pages"><Button disabled={page===0} onClick={()=>setPage(page-1)}>Previous</Button>
        <span>Page {page+1}</span><Button disabled={!invites.data?.more} onClick={()=>setPage(page+1)}>Next</Button></nav>}
        {a.notice}
      </section>
    </>
  );
}

function AssignmentNote({ cause,people }: { cause:string; people:Person[] }) {
  const change = JSON.parse(cause) as { from:string; to:string; reason:string };
  const name = (id:string) => people.find(p=>p.actor===id)?.name || id;
  return <p>{name(change.from)} → {name(change.to)} · {change.reason}</p>;
}

function Trace({ base, run, people }: { base: string; run: string; people: Person[] }) {
  const { data, error } = useResource<{
    definition: string;
    version: number;
    state: string;
    outcome: string | null;
    history: { seq: string; event: string; actor: string; cause:string; occurred_at: string }[];
  }>(base + 'history/' + run, true);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[run]);
  return (
    <section className="card panel">
      <h3 ref={heading} tabIndex={-1}>Execution history</h3>
      <RequestReference run={run}/>
      <Feedback error={error} />
      {data && (
        <>
          <p>
            {data.definition} · Version {data.version} · {data.outcome || data.state}
          </p>
          <ol className="timeline">
            {data.history.map((e) => (
              <li key={e.seq}>
                <strong>{e.event.replaceAll('.', ' ')}</strong>
                {e.event === 'task.reassigned' && <AssignmentNote cause={e.cause} people={people}/>}
                {e.event === 'delivery.retry_requested' && <p>{e.cause}</p>}
                <small>
                  {people.find((p) => p.actor === e.actor)?.name || e.actor} · {time(e.occurred_at)}
                </small>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
function StudioAssignments({base,open}:{base:string;open:(run?:string)=>void}) {
  const {data,error}=useResource<Task[]>(base+'tasks',true);
  return <section className="data-panel home-work"><div className="panel-title"><h2>My Work</h2>
    <Button color="primary" variant="link" onClick={()=>open()}>View all <ArrowRight size={14}/></Button></div>
    <Feedback error={error}/>
    {data?.length===0 && <Empty>You have no assigned provider tasks.</Empty>}
    {data?.slice(0,4).map(task=>{const Icon=serviceIcon(task.definition);return <Button variant="ghost" className="home-record" key={task.run} onClick={()=>open(task.run)}><i><Icon size={21}/></i>
      <span><strong>{task.definition}</strong><small>{task.requester ?? task.instructions}</small></span><b className="work-tag">Task</b>
      <small>{task.due_at?'Due '+new Date(task.due_at).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'No deadline'}</small></Button>;})}</section>;
}
export function Studio({
  base,
  actor,
  onDirty,
  openQueue,
  name,tab,setTab,openService,initialDefinition,initialMember,historyFilter,
}: {
  base: string;
  actor: string;
  onDirty: (v: boolean) => void;
  openQueue?:(run?:string)=>void;
  initialDefinition?:string;initialMember:string;historyFilter:string;name:string;tab:string;setTab:(v:string,q?:string)=>void;openService?:(query:string)=>void;
}) {
  const { data, error, reload } = useResource<StudioData>(base + 'studio',tab==='History' || tab==='Overview');
  const settings=[
    ['Portal','Public support portal','Branding, intake forms and knowledge articles'],
    ['Services','Service policies','Availability, audiences, calendars and bulk updates'],
    ['Directory','Equipment and locations','Directory records, loans and CSV import'],
    ['Records','Workspace record types','Fields, visibility and relationships'],
    ['Identities','Microsoft Entra identities','Member mapping and directory dispatch'],
    ['Safety','Retention and attachments','Data retention, backups, holds and file scanning'],
    ['Automation','Automation','Scheduled requests and outbound webhooks'],
    ['Health','Operations and audit','Queue health and audit history']
  ];
  const [area,selectArea]=useState(()=>settings.some(([key])=>key===initialMember)?initialMember:'');
  const [settingsSearch,searchSettings]=useState('');
  const filtered=settings.filter(row=>row.join(' ').toLowerCase().includes(settingsSearch.toLowerCase().trim()));
  function openArea(key:string){
    const url=new URL(location.href);
    if(key)url.searchParams.set('q',key);else url.searchParams.delete('q');
    writeRoute(url,true);selectArea(key);
    requestAnimationFrame(()=>document.getElementById('admin-section')?.focus());
  }
  const recovery=useAction();
  const filter=executionFilter(historyFilter)?historyFilter:'all';
  const [page,setPage]=useState(0);
  const history=useResource<{rows:(Run & {duration:number|null;parent:string|null})[];more:boolean}>(tab==='History'?base+'executions?'+new URLSearchParams({filter,page:String(page)}):null,true);
  useEffect(()=>{setPage(0);},[filter,tab]);
  const [templateName, setTemplateName] = useState('');
  const traceId=tab==='History'?new URLSearchParams(location.search).get('trace')||historyFilter:'';
  const [editing, setEditing] = useState<Draft | null | undefined>(),
    [run, setRun] = useState(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(traceId)?traceId:'');
  function inspect(id:string){
    const url=new URL(location.href);
    if(!executionFilter(historyFilter))url.searchParams.delete('q');
    if(id)url.searchParams.set('trace',id);else url.searchParams.delete('trace');
    writeRoute(url,true);setRun(id);
  }
  const autoOpen=useRef(initialDefinition);
  useEffect(()=>{
    if(!autoOpen.current || !data)return;
    const selected=data.drafts.find(d=>d.definition===autoOpen.current);
    autoOpen.current='';if(selected)setEditing(selected);
  },[data]);
  const directory=tab==='Workflows'||tab==='People';
  const sections=editing === undefined && tab!=='Overview' && (
        <nav className="tabs" aria-label="Studio sections">
          {['Deliveries', 'Email', 'History'].map((t) => (
            <Button color="primary"
              variant={tab === t ? 'soft' : 'ghost'}
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setRun('');setTab(t);
                void reload();
              }}
            >
              {t}
            </Button>
          ))}
        </nav>
      );
  return (
    <>
      {editing===undefined && (tab==='Overview'?<header className="home-hero"><p>{greeting(name)}</p>
        <h1>Workflows that keep<br/>people, places, things, and processes moving.</h1><span className="brand-stripe" aria-hidden="true"/></header>:
        <div className="page-heading">
          <div><h1>{tab==='Workflows'?'Workflow studio':tab}</h1>
            {tab==='Workflows'&&<p>Build workflows and manage published versions.</p>}
            {tab==='People'&&<p>Manage workspace access, roles and teams.</p>}
          </div>
          {tab==='Workflows'&&data&&<div className="collection-create">
            <label>Starting point
              <NativeSelect value={templateName} onChange={e=>setTemplateName(e.target.value)}>
                <option value="">Equipment handoff</option>{templates.map(t=><option key={t.name}>{t.name}</option>)}
              </NativeSelect>
            </label>
            <Button color="primary" onClick={()=>setEditing(null)}><Plus size={17}/>Create workflow</Button>
          </div>}
          {tab==='People'&&data&&<Button color="primary" onClick={()=>document.getElementById('invite-person')?.focus()}>
            <UserPlus size={17}/>Invite person</Button>}
        </div>)}
      <Feedback error={error} />
      {!directory && sections}
      {!data ? (
        <p>Loading studio…</p>
      ) : editing !== undefined ? (
        <Editor
          base={base}
          actor={actor}
          draft={editing || undefined}
          initialTemplate={templates.find(t => t.name === templateName)}
          people={data.people}
          reload={reload}
          onDirty={onDirty}
          onBack={() => setEditing(undefined)}
        />
      ) : tab==='Overview' ? <>
        {!data.drafts.some(d=>d.published)&&<section className="data-panel setup-actions">
          <h2>Set up your workspace</h2><p>Create a service, invite the people who will deliver it and publish when ready.</p>
          <div className="buttons"><Button color="primary" onClick={()=>setTab('Workflows')}>Set up a workflow</Button>
          <Button variant="outline" onClick={()=>setTab('People')}>Invite teammates</Button>
          <Button variant="outline" onClick={()=>setTab('Administration')}>Configure support</Button></div>
        </section>}
        <Insights base={base} role="designer" openHistory={filter=>{setRun('');setPage(0);setTab('History',filter);}}>{openQueue ? <StudioAssignments base={base} open={openQueue}/> :
          <section className="data-panel"><div className="panel-title"><h2>Recent executions</h2><GitBranch size={18}/></div>
            {data.runs.length===0 && <Empty>Published workflows appear here when they run.</Empty>}
            {data.runs.slice(0,4).map(r=><Button variant="ghost" className="library-row" key={r.run} onClick={()=>{setRun(r.run);setTab('History',r.run);}}>
              <CirclePlay size={20}/><strong>{r.definition}</strong><Status run={r}/></Button>)}
          </section>}</Insights>
        <div className="home-grid home-bottom"><section className="data-panel"><h2>Quick Actions</h2>
          <div className="home-shortcuts">{[
            {title:'Request Software',q:'software',icon:Laptop,template:'Request software'},
            {title:'Onboard Employee',q:'onboard',icon:Users,template:'Onboard employee'},
            {title:'Request Equipment',q:'equipment',icon:Box,template:'Request equipment'},
            {title:'Facility Request',q:'facilities',icon:MapPin,template:'Facilities repair'},
          ].map(({title,q,icon:Icon,template})=><Button variant="ghost" key={title} onClick={()=>{
            if(openService) openService(q);else {setTemplateName(template);setTab('Workflows');setEditing(null);}
          }}><Icon/>{openService?title:template+' template'}</Button>)}
          <Button variant="ghost" onClick={()=>setTab('Workflows')}><Settings/>Change Process</Button>
          <Button variant="ghost" onClick={()=>openService?openService(''):setTab('Workflows')}><Grid2X2/>{openService?'Browse All Services':'All Workflows'}</Button></div>
        </section><section className="data-panel active-workflows"><div className="panel-title"><h2>Active Workflows</h2>
          <Button color="primary" variant="link" onClick={()=>setTab('Workflows')}>View all <ArrowRight size={15}/></Button></div>
          {data.drafts.filter(d=>d.published).slice(0,4).map(d=>{const Icon=serviceIcon(d.definition);return <Button variant="ghost" className="home-record" key={d.definition} onClick={()=>{setTab('Workflows');setEditing(d);}}><i><Icon size={20}/></i>
            <strong>{d.definition}</strong><b className="active-tag">Active</b><small>{d.run_count} {d.run_count===1?'run':'runs'}</small></Button>;})}
          {!data.drafts.some(d=>d.published) && <><Empty>Publish a workflow to make it available here.</Empty><Button color="primary" variant="link" onClick={()=>{setTab('Workflows');setEditing(null);}}>Create workflow</Button></>}
        </section></div></> : tab==='Administration'?<>
          <section className="data-panel" id="admin-section" tabIndex={-1}>
            {area?<div className="section-picker"><Button variant="outline" onClick={()=>openArea('')}>All settings</Button>
              <label>Settings area<NativeSelect value={area} onChange={e=>openArea(e.target.value)}>
                {settings.map(([key,title])=><option key={key} value={key}>{title}</option>)}</NativeSelect></label>
              {(area==='Health'||area==='Safety')&&<DisplaySwitch/>}</div>:<>
              <h2>Workspace administration</h2>
              <SearchInput aria-label="Find a setting" placeholder="Search settings, policies or tools" value={settingsSearch} onValueChange={searchSettings}/>
              <div className="request-kinds">{filtered.map(([key,title,tip])=><Button key={key} variant="outline" aria-label={title} onClick={()=>openArea(key)}>
                <strong>{title}</strong><span>{tip}</span></Button>)}</div>
              {!filtered.length&&<p role="status">No settings match. <Button variant="link" onClick={()=>searchSettings('')}>Clear search</Button></p>}
              <div className="admin-links">{['People','Deliveries','Email','History'].map(t=><Button key={t} color="primary" variant="outline" onClick={()=>setTab(t)}>{t==='People'?'Manage members':'View '+t.toLowerCase()}</Button>)}</div>
            </>}
          </section>
          {area==='Portal'&&<PortalAdmin key={base} base={base} people={data.people}/>}
          {area==='Health'&&<><QueueHealth base={base} navigate={setTab}/><AuditHistory base={base}/></>}
          {area==='Safety'&&<><Retention key={base+"/retention"} base={base}/><FileControls key={base+"/files"} base={base}/></>}
          {['Services','Records','Identities','Directory'].includes(area)&&<DirectoryAdmin openService={openService} area={area} base={base} people={data.people}/>}
          {area==='Automation'&&<><Schedules base={base}/><Webhooks base={base} workflows={data.drafts}/></>}
        </> : tab === 'Email' ? <MailHistory base={base}/> : tab === 'Deliveries' ? <Deliveries base={base}/> : tab === 'People' ? (
        <><MemberAccess directory={(manage,members)=><Team base={base} people={data.people} manage={manage} allowed={new Set(members.map(m=>m.actor))}/>} initialMember={initialMember} base={base} people={data.people} reload={reload}/><OrganizationSettings key={JSON.stringify(data.people.map(p=>p.actor))} base={base} people={data.people}/></>
      ) : tab === 'History' ? (
        <>
          {recovery.notice}
          <label>Execution filter<NativeSelect aria-label="Execution filter" value={filter} onChange={e=>{setRun('');setPage(0);setTab('History',e.target.value);}}>
            {Object.entries(historyFilters).map(([key,label])=><option key={key} value={key}>{label}</option>)}</NativeSelect></label>
          <SavedViews base={base} role="designer" filters={{filter}} apply={v=>{setRun('');setPage(0);setTab('History',v.filter);}}/>
          <Collection title="Recent executions" label="Workflow" column="Status" searchLabel="Find on this page"
            error={history.error} empty="No executions match this filter."
            rows={history.data?.rows.map(r=>({
              id:r.run, name:r.definition, terms:r.run, icon:GitBranch,
              detail:<>{r.blocked_reason&&<p>{r.blocked_reason}</p>}Version {r.version} · {time(r.queued_at)}
                {filter.startsWith('period-')&&r.duration!==null&&' · Resolved in '+Math.round(r.duration)+' seconds'}</>,
              value:<Status run={r}/>,
              actions:<>{(r.waiting_signal||r.blocked_reason)&&<Button disabled={recovery.busy} onClick={()=>void recovery.act(async()=>{
                await api(base+'workflow/resume',{run:r.run,node:r.node,signal:r.waiting_signal??null});await reload();return 'Workflow resumed.';
              })}>{r.waiting_signal?'Confirm '+r.waiting_signal:'Retry child workflows'}</Button>}
                {r.node&&r.state==='waiting'&&(r.blocked_reason||r.delivery==='blocked')&&<RecoveryReview branch={!!r.parent} key={r.run+r.node} base={base} run={r.run} node={r.node}/>}
                <Button color="primary" variant="outline" onClick={()=>inspect(r.run)}>Inspect</Button></>
            }))}/>
          {(page>0||history.data?.more) && <div className="buttons"><Button disabled={!page} onClick={()=>{inspect('');setPage(page-1);}}>Previous executions</Button>
            <Button disabled={!history.data?.more} onClick={()=>{inspect('');setPage(page+1);}}>Next executions</Button></div>}
          {run && <Trace key={run} base={base} run={run} people={data.people} />}
        </>
      ) : (
        <>
          <Collection title="Workflow definitions" label="Workflow" column="Publication" searchLabel="Find a workflow"
            filter={{name:'Publication status',all:'All statuses',options:['Published','Awaiting publication']}}
            empty="Create your first workflow, then publish it to make it available to requesters."
            rows={data.drafts.map(d=>({
              id:d.definition,name:d.definition,icon:Workflow,groups:[d.published?'Published':'Awaiting publication'],
              detail:<>Draft {d.revision} · {d.run_count} {d.run_count===1?'run':'runs'}</>,
              value:<Badge variant="soft" color={d.published?'success':'neutral'}>
                {d.published?'Published version '+d.published:'Awaiting publication'}</Badge>,
              actions:<Button color="primary" variant="outline" onClick={()=>setEditing(d)}><Pencil size={15}/>Edit</Button>
            }))}/>
          <div className="workflow-tools">
            <Onboarding base={base} people={data.people} reload={reload}/>
            <WorkflowTransfer people={data.people} base={base} workflows={data.drafts} reload={reload}/>
          </div>
        </>
      )}
      {directory && sections}
    </>
  );
}

function RecoveryReview({base,run,node,branch}:{branch:boolean;base:string;run:string;node:string}){
  const [reason,set]=useState(''),[id]=useState(()=>crypto.randomUUID()),[open,show]=useState(false),a=useAction();
  return open?<div className="intake-form">{branch&&<p>A manager will review the whole request. Closing it stops all unfinished branches. Completed work stays in history.</p>}
    <label>Reason shared with manager and requester<Textarea value={reason} maxLength={500} onChange={e=>set(e.target.value)}/></label>
    <Button disabled={a.busy||!reason.trim()} onClick={()=>void a.act(async()=>{
      await api(base+'workflow/recovery',{run,node,id,reason});
      return 'Sent to manager withdrawal reviews. Work stays open pending review.';
    })}>Send to manager</Button><Button variant="ghost" onClick={()=>show(false)}>Cancel</Button>{a.notice}</div>:
    <Button variant="outline" onClick={()=>show(true)}>Review failed work</Button>;
}
