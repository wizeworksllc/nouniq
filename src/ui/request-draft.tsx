import {Button,Collapse,CollapseContent,CollapseTitle} from '@wizeworks/silicaui-react';
import {Check,Paperclip,TriangleAlert} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {collectAnswers,visibleQuestions,type DirectoryRecord,type Question} from '../intake.ts';
import type {PathStep} from '../request-path.ts';
import {Guidance,type Feed} from './advisories.tsx';
import {api,ApiError,Feedback,useAction,useResource} from './common.tsx';
import {FilePicker,encodeFile,type PickedFile} from './files.tsx';
import {AskField} from './intake.tsx';
import {Face,Heading,Pic,planWords,Sheet,Strip} from './parts.tsx';
import {SimilarRequests} from './similar-requests.tsx';

type FileInfo = {id:string;name:string;size:number};
type Draft = {request_type?:'asset'|'place'|'custom'|'general'|null;id:string;definition:string;version:number;revision:number;eligible:boolean;questions:Question[];
  answers:Record<string,string>;files:FileInfo[];for_name?:string|null};
type Props = {feed:Feed;base:string;id:string;services?:{definition:string;version:number}[];
  onDirty:(dirty:boolean)=>void; close:(message?:string,run?:string)=>void};
type Edits = {answers:Record<string,string>;files?:PickedFile[]};

export function RequestDraft(props:Props) {
  const [load,setLoad]=useState(0);
  return <LoadDraft key={load} {...props} reopen={()=>setLoad(n=>n+1)}/>;
}
function LoadDraft(props:Props & {reopen:()=>void}) {
  const {data,error,reload}=useResource<{draft:Draft}|{run:string}>(props.base+'intake/'+props.id);
  if (!data || 'run' in data) return <Sheet>
    <Feedback error={error} message={data?'You sent this already.':!error?'Opening…':''}/>
    <div className="flex flex-wrap gap-2">{error && <Button color="primary" onClick={()=>void reload()}>Try again</Button>}
    <Button variant="outline" onClick={()=>props.close(undefined,data && 'run' in data?data.run:undefined)}>See your requests</Button></div>
  </Sheet>;
  return <Editor {...props} draft={data.draft}/>;
}
// The steps come from the workflow itself and from the answers so far.
function Plan({steps}:{steps?:PathStep[]}){
  const rows=steps?.map(s=>({s,words:planWords(s)})).filter((r,i,all)=>r.words.title!==all[i-1]?.words.title);
  if(!rows?.length)return null;
  return <aside data-theme="dark" aria-labelledby="plan" className="side flex flex-col gap-6 rounded-box rounded-tr-lg bg-base-100 p-panel text-base-content"><h2 id="plan" className="m-0 text-band font-semibold">What happens after you send it</h2>
    <ol className="m-0 list-none p-0">{rows.map(({s,words},i)=><li key={s.id} className="flex gap-4"><span className="flex flex-col items-center gap-1.5"><Face name={s.who??s.team}/>{i<rows.length-1&&<span aria-hidden="true" className="min-h-5 w-0.5 flex-1 bg-line"/>}</span>
      <span className="pt-1 pb-5"><span className="block font-semibold">{words.title}</span>{words.detail&&<span className="block text-sm text-muted">{words.detail}</span>}</span></li>)}</ol></aside>;
}

function Editor({base,draft,services,onDirty,close,reopen,feed}:Props & {draft:Draft;reopen:()=>void}) {
  const currentVersion=draft.request_type?draft.version:services?.find(s=>s.definition===draft.definition)?.version;
  const [answers,setAnswers]=useState(draft.answers), [files,setFiles]=useState(draft.files);
  const [phase,setPhase]=useState<'saved'|'saving'|'failed'|'conflict'>('saved');
  const [error,setError]=useState(''), [picker,setPicker]=useState(0), [revision,setRevision]=useState(draft.revision);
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
        s.revision=result.revision;setRevision(result.revision);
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
  const plan=useResource<PathStep[]>(base+'intake/'+draft.id+'/path'),{reload:replan}=plan;
  // A saved answer can change who says yes, so look at the steps again.
  useEffect(()=>{if(phase==='saved')void replan();},[phase,replan]);
  const questions=visibleQuestions(draft.questions,answers),n=questions.length;
  const offered=draft.eligible&&!!currentVersion;
  return <div className="grid items-start gap-x-[clamp(2rem,5vw,4.5rem)] gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)]"><form className="m-0 flex min-w-0 flex-col gap-9" onSubmit={e=>{
    e.preventDefault();
    void action.act(async()=>{
      await flush();
      collectAnswers(draft.questions,state.current.edits.answers);
      try {
        const {run}=await api<{run:string}>(base+'intake/submit',{id:draft.id,revision:state.current.revision});
        close('We have your request.',run);
      } catch(e) {
        if (e instanceof ApiError && (e.status===404 || e.status===409)) setPhase('conflict');
        throw e;
      }
    });
  }}>
    <Heading shape={<Pic text={draft.definition} kind={draft.request_type} size="xl"/>} title={draft.definition} lead={(draft.for_name?'This is for '+draft.for_name+'. ':'')+(n?(['','One short question','Two short questions','Three short questions','Four short questions'][n]??n+' short questions')+'. ':'')+'We save what you type.'}/>
    {currentVersion && currentVersion!==draft.version && <p className="m-0 text-muted">There is a newer form. You can still send this one.</p>}
    {services && !offered && <Strip tone="error" icon={TriangleAlert}><p className="m-0">You cannot ask for this any more. You can throw this draft away.</p></Strip>}
    {questions.map((q,i)=><AskField key={q.id} q={q} focus={i===0} disabled={locked} records={directory.data}
      value={Object.hasOwn(answers,q.id)?answers[q.id]:''} change={value=>{
        const values={...state.current.edits.answers,[q.id]:value};
        const next=Object.fromEntries(visibleQuestions(draft.questions,values).filter(f=>Object.hasOwn(values,f.id)).map(f=>[f.id,values[f.id]]));
        setAnswers(next);edit({answers:next});
      }}/>)}
    <SimilarRequests base={base} subject={draft.request_type?answers.subject:''} context={draft.request_type?answers.context:''} service={draft.request_type?'':draft.definition}/>
    <Collapse ghost open={files.length>0||undefined}><CollapseTitle><span className="inline-flex items-center gap-2 text-primary"><Paperclip size={18}/>Add a file</span></CollapseTitle><CollapseContent>
      <FilePicker key={picker} multiple keepOnInvalid disabled={locked} change={choose}/>
      {files.length>0 && <><ul aria-label="Files you added">{files.map(f=><li key={f.id}>{phase==='saved'?<a href={base+'intake/'+draft.id+'/files/'+revision+'/'+f.id} download>{f.name}</a>:f.name} · {Math.ceil(f.size/1024)} KiB</li>)}</ul>
        <small>If you pick again, the new files replace these.</small>
        <Button variant="link" disabled={locked} onClick={()=>{choose([]);setPicker(n=>n+1);}}>Remove the files</Button></>}</CollapseContent></Collapse>
    <Feedback error={error}/>{action.notice}
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3"><Button type="submit" size="lg" color="primary" disabled={locked || !offered}>Send request</Button>
      <span role="status" className="inline-flex items-center gap-2 text-muted">{phase==='saved'?<><Check className="text-primary" size={18}/>Draft saved. You can leave and come back.</>:phase==='saving'?'We save it…':'We could not save your last change.'}</span>
      {phase==='failed' && <Button variant="outline" disabled={action.busy} onClick={()=>void flush().catch(()=>{})}>Save again</Button>}
      {phase==='conflict' && <Button variant="outline" onClick={reopen}>Open the saved draft</Button>}
      <Button variant="ghost" color="primary" disabled={action.busy} onClick={()=>void action.act(async()=>{
        if (!window.confirm('Throw this draft and its files away?')) return;
        await writing.current?.catch(()=>{});
        try {await api(base+'intake/discard',{id:draft.id,revision:state.current.revision});}
        catch(e) {
          if (e instanceof ApiError && [404,409].includes(e.status)) setPhase('conflict');
          throw e;
        }
        close('The draft is gone.');
      })}>Throw it away</Button></div>
  </form>
  <div className="flex min-w-0 flex-col gap-4"><Plan steps={plan.data}/>{!draft.request_type&&feed.rows.some(p=>p.definition===draft.definition)&&<Sheet label="Good to know"><Guidance feed={feed} definition={draft.definition}/></Sheet>}</div></div>;
}
