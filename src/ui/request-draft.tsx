import {Guidance,type Feed} from './advisories.tsx';
import { Button } from '@wizeworks/silicaui-react';
import {SimilarRequests} from './similar-requests.tsx';
import {writeRoute} from './workspace-route.ts';
import { useEffect, useRef, useState } from 'react';
import { collectAnswers, visibleQuestions, type DirectoryRecord, type Question } from '../intake.ts';
import { AnswerInput, SubmittedAnswers } from './intake.tsx';
import { api, ApiError, Feedback, useAction, useResource } from './common.tsx';
import { FilePicker, encodeFile, type PickedFile } from './files.tsx';

type FileInfo = {id:string;name:string;size:number};
type Draft = {request_type?:'asset'|'place'|'custom'|'general'|null;id:string;definition:string;version:number;revision:number;eligible:boolean;questions:Question[];
  answers:Record<string,string>;files:FileInfo[]};
type Props = {feed:Feed;base:string;id:string;services?:{definition:string;version:number}[];
  onDirty:(dirty:boolean)=>void; close:(message?:string,run?:string)=>void};
type Edits = {answers:Record<string,string>;files?:PickedFile[]};

export function RequestDraft(props:Props) {
  const [load,setLoad]=useState(0);
  const [review,setReview]=useState(()=>{
    const value=Number(new URLSearchParams(location.search).get('review'));
    return Number.isSafeInteger(value) && value>0 ? value : null;
  });
  function changePage(revision:number|null) {
    const url=new URL(location.href);
    if (revision===null) url.searchParams.delete('review');
    else url.searchParams.set('review',String(revision));
    writeRoute(url,true);
    setReview(revision);
    setLoad(n=>n+1);
  }
  return <LoadDraft key={load} {...props} review={review} changePage={changePage}/>;
}
function LoadDraft(props:Props & {review:number|null;changePage:(revision:number|null)=>void}) {
  const {data,error,reload}=useResource<{draft:Draft}|{run:string}>(props.base+'intake/'+props.id);
  if (!data || 'run' in data) return <section className="card">
    <Feedback error={error} message={data?'Request already submitted.':!error?'Opening request draft…':''}/>
    {error && <Button color="primary" onClick={()=>void reload()}>Retry loading</Button>}
    <Button color="primary" variant="link" onClick={()=>props.close(undefined,data && 'run' in data?data.run:undefined)}>Back to requests</Button>
  </section>;
  return <>
    {!data.draft.request_type&&<Guidance feed={props.feed} definition={data.draft.definition}/>}
    {props.review!==null?<Review {...props} draft={data.draft} revision={props.review} edit={()=>props.changePage(null)}/>:
      <Editor {...props} draft={data.draft} reopen={()=>props.changePage(null)} reviewDraft={props.changePage}/>}
  </>;
}

function Review({base,draft,services,close,revision,edit}:Props & {draft:Draft;revision:number;edit:()=>void}) {
  const records=useResource<DirectoryRecord[]>(base+'records/initiator');
  const action=useAction();
  const title=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{title.current?.focus();},[]);
  const [conflict,setConflict]=useState(false);
  const currentVersion=draft.request_type?draft.version:services?.find(s=>s.definition===draft.definition)?.version;
  const stale=conflict || draft.revision!==revision;
  let validation='';
  try { collectAnswers(draft.questions,draft.answers); }
  catch (error) { validation=(error as Error).message; }
  const eligible=draft.eligible && !!currentVersion;
  const answers=visibleQuestions(draft.questions,draft.answers).map(q=>{
    const value=Object.hasOwn(draft.answers,q.id)?draft.answers[q.id].trim():'';
    const linked=value && ['asset','place','custom','context'].includes(q.kind??'');
    const record=linked?records.data?.find(r=>r.id===value&&!r.archived):undefined;
    return {id:q.id,label:q.label,value:value||'No answer',unavailable:!!linked&&!record,
      display:linked ? record ? record.reference+' \u00b7 '+record.title
        : records.data||records.error?'Record unavailable':'Loading record\u2026' : undefined};
  });
  const missing=answers.some(a=>a.unavailable);
  return <section className="card intake-form request-review" aria-labelledby="review-title">
    <SimilarRequests base={base} subject={draft.request_type?draft.answers.subject:''} context={draft.request_type?draft.answers.context:''} service={draft.request_type?'':draft.definition}/>
    <header>
      <h2 id="review-title" ref={title} tabIndex={-1}>Review your request</h2>
      <p>{draft.definition} · Version {draft.version}</p>
      {currentVersion && currentVersion!==draft.version && <small>Version {currentVersion} is now available. This request uses version {draft.version}.</small>}
    </header>
    {stale ? <p role="alert">This draft changed after you opened the review. Reopen the saved draft to check the latest answers and files.</p> :
      <>
        {draft.questions.length>0 && <section><h3>Answers</h3>
          <SubmittedAnswers answers={answers}/>
          {missing && <Feedback error={records.error || (records.data?'Edit your request and choose an available record.':'')}/>}
          {missing && records.error && <Button variant="outline" onClick={()=>void records.reload()}>Retry loading records</Button>}
        </section>}
        <section><h3>Attachments</h3>{draft.files.length ? <ul>{draft.files.map(f=><li key={f.id}>
          <a href={base+'intake/'+draft.id+'/files/'+revision+'/'+f.id} download>{f.name}</a> · {Math.ceil(f.size/1024)} KiB
        </li>)}</ul> : <p>No attachments</p>}</section>
        <Feedback error={validation || (services && !eligible?'This service is no longer available to you.':'')}/>
      </>}
    {action.notice}
    <div className="buttons">
      {!stale && <Button color="primary" disabled={action.busy || missing || !eligible || !!validation} onClick={()=>void action.act(async()=>{
        try {
          const {run}=await api<{run:string}>(base+'intake/submit',{id:draft.id,revision});
          close('Request submitted.',run);
        } catch(e) {
          if (e instanceof ApiError && (e.status===404 || e.status===409)) {setConflict(true);return;}
          throw e;
        }
      })}>Submit request</Button>}
      <Button color="primary" variant="outline" disabled={action.busy} onClick={edit}>{stale?'Reopen saved draft':'Edit request'}</Button>
      <Button color="primary" variant="link" disabled={action.busy} onClick={()=>close()}>Back to requests</Button>
    </div>
  </section>;
}

function Editor({base,draft,services,onDirty,close,reopen,reviewDraft}:Props & {draft:Draft;reopen:()=>void;reviewDraft:(revision:number)=>void}) {
  const currentVersion=draft.request_type?draft.version:services?.find(s=>s.definition===draft.definition)?.version;
  const [answers,setAnswers]=useState(draft.answers), [files,setFiles]=useState(draft.files);
  const [phase,setPhase]=useState<'saved'|'saving'|'failed'|'conflict'>('saved');
  const [error,setError]=useState(''), [picker,setPicker]=useState(0);
  const state=useRef({revision:draft.revision, edits:{answers:draft.answers} as Edits, generation:0, saved:0});
  // Keep an unacknowledged change intact so a retry after a lost response uses the same ID.
  const pending=useRef<{change:string;generation:number;edits:Edits}|undefined>(undefined);
  const writing=useRef<Promise<void>|undefined>(undefined);
  const action=useAction();
  const dirty=phase!=='saved';
  useEffect(()=>{
    onDirty(dirty);
    const guard=(e:BeforeUnloadEvent)=>{if (dirty) e.preventDefault();};
    window.addEventListener('beforeunload',guard);
    return ()=>{onDirty(false);window.removeEventListener('beforeunload',guard);};
  },[dirty,onDirty]);

  async function saveChanges() {
    const s=state.current;
    while (s.saved<s.generation) {
      const frame=pending.current ??= {change:crypto.randomUUID(),generation:s.generation,edits:s.edits};
      try {
        const uploads=frame.edits.files && await Promise.all(frame.edits.files.map(encodeFile));
        const result=await api<{revision:number}>(base+'intake/save',{id:draft.id,revision:s.revision,change:frame.change,
          answers:frame.edits.answers,files:uploads});
        s.revision=result.revision;
        s.saved=frame.generation;
        if (s.edits.files===frame.edits.files) s.edits={answers:s.edits.answers};
        pending.current=undefined;
      } catch (e) {
        if (e instanceof ApiError && e.status<500) pending.current=undefined;
        setError((e as Error).message);
        setPhase(e instanceof ApiError && (e.status===409 || e.status===404)?'conflict':'failed');
        throw e;
      }
    }
    setError('');setPhase('saved');
  }
  function flush() {
    if (!writing.current) {
      setPhase('saving');
      writing.current=saveChanges().finally(()=>{writing.current=undefined;});
    }
    return writing.current;
  }
  function edit(patch:Partial<Edits>) {
    const s=state.current;
    s.edits={...s.edits,...patch};
    s.generation++;
    void flush().catch(()=>{});
  }
  function choose(selected:PickedFile[]) {
    setFiles(selected.map(({file,id})=>({id,name:file.name,size:file.size})));
    edit({files:selected});
  }
  const directory=useResource<DirectoryRecord[]>(base+'records/initiator');
  const locked=action.busy || phase==='conflict';
  return <form className="card intake-form" onSubmit={e=>{
    e.preventDefault();
    void action.act(async()=>{
      await flush();
      collectAnswers(draft.questions,state.current.edits.answers);
      reviewDraft(state.current.revision);
    });
  }}>
    <h2>{draft.definition}</h2>
    <small>Draft · Version {draft.version}</small>
    {currentVersion && currentVersion!==draft.version && <p>Version {currentVersion} is now available. This draft will use version {draft.version}.</p>}
    {services && !currentVersion && <p>This service is no longer available to you. You can review or discard this draft.</p>}
    {visibleQuestions(draft.questions,answers).map((q,i)=><AnswerInput key={q.id} q={q} focus={i===0} disabled={locked} records={directory.data}
      value={Object.hasOwn(answers,q.id)?answers[q.id]:''} change={value=>{
        const values={...state.current.edits.answers,[q.id]:value};
        const next=Object.fromEntries(visibleQuestions(draft.questions,values).filter(f=>Object.hasOwn(values,f.id)).map(f=>[f.id,values[f.id]]));
        setAnswers(next);edit({answers:next});
      }}/>)}
    <SimilarRequests base={base} subject={draft.request_type?answers.subject:''} context={draft.request_type?answers.context:''} service={draft.request_type?'':draft.definition}/>
    <FilePicker key={picker} multiple keepOnInvalid disabled={locked} change={choose}/>
    {files.length>0 && <><ul aria-label="Draft attachments">{files.map(f=><li key={f.id}>{f.name} · {Math.ceil(f.size/1024)} KiB</li>)}</ul>
      <small>Choosing files replaces this list.</small>
      <Button variant="link" color="primary" disabled={locked} onClick={()=>{choose([]);setPicker(n=>n+1);}}>Clear attachments</Button></>}
    <p role="status">{phase==='saved'?'Draft saved':phase==='saving'?'Saving changes…':'Changes need attention'}</p>
    <Feedback error={error}/>{action.notice}
    {phase==='failed' && <Button color="primary" variant="outline" disabled={action.busy}
      onClick={()=>void flush().catch(()=>{})}>Retry save</Button>}
    {phase==='conflict' && <Button color="primary" variant="outline" onClick={()=>void reopen()}>Reopen saved draft</Button>}
    <div className="buttons">
      <Button type="submit" color="primary" disabled={locked || !currentVersion}>Review request</Button>
      <Button color="primary" variant="outline" disabled={locked} onClick={()=>void action.act(async()=>{
        await flush();close('Draft saved.');
      })}>Save and close</Button>
      <Button color="primary" variant="link" disabled={action.busy} onClick={()=>void action.act(async()=>{
        if (!window.confirm('Discard this request draft and its attachments?')) return;
        await writing.current?.catch(()=>{});
        try {await api(base+'intake/discard',{id:draft.id,revision:state.current.revision});}
        catch(e) {
          if (e instanceof ApiError && [404,409].includes(e.status)) setPhase('conflict');
          throw e;
        }
        close('Draft discarded.');
      })}>Discard draft</Button>
    </div>
  </form>;
}
