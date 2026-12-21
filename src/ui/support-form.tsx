import {Button,FileInput,Input} from '@wizeworks/silicaui-react';
import {FileText,X} from 'lucide-react';
import {useEffect,useState} from 'react';
import {visibleQuestions} from '../intake.ts';
import {fileRefs} from '../rich-text.ts';
import type {SupportForm} from '../support.ts';
import {encodeFile,fileSize} from './files.tsx';
import {AskField} from './intake.tsx';
import {BackTo} from './knowledge.tsx';
import {RichEditor} from './rich-text.tsx';
import {goTo,News,PageTitle,paper,Steps,twoSides,type Draft,type Work} from './support-parts.tsx';

// A file that waits to go out with the question.
type Waiting={id:string;name:string;type:string;size:number};
const most=10,biggest=10*1024*1024,kinds=/\.(txt|pdf|png|jpe?g)$/i;

export function AskForm({work,form,draft,reload}:{work:Work;form:SupportForm;draft?:Draft;reload:()=>Promise<void>}){
  const {act,busy,call,site,slug}=work,[id]=useState<string>(()=>draft?.id??crypto.randomUUID());
  const [subject,setSubject]=useState(draft?.subject??''),[details,setDetails]=useState(draft?.details??''),[answers,answer]=useState<Record<string,string>>(draft?.responses??{});
  const [files,setFiles]=useState<Waiting[]>([]),[adding,setAdding]=useState(''),[problem,setProblem]=useState(''),[ready,setReady]=useState(!draft);
  // A kept question keeps its files. They come back with it.
  useEffect(()=>{if(draft)void call<Waiting[]>('uploads',{draft:id}).then(setFiles,()=>{}).finally(()=>setReady(true));},[]);
  const src=(file:string)=>files.some(f=>f.id===file)?'/api/support/'+slug+'/picture/'+file:null;
  const inText=fileRefs(details);
  async function upload(file:File){
    if(files.length>=most){setProblem('You can add up to ten files.');return null;}
    if(!kinds.test(file.name)||!file.size||file.size>biggest){setProblem(file.name+': pick a text, PDF, PNG or JPEG file up to 10 MB.');return null;}
    setProblem('');setAdding(file.name);
    try{
      const fileId=crypto.randomUUID(),list=await call<Waiting[]>('upload',{draft:id,file:await encodeFile({id:fileId,file})});
      setFiles(list);return {id:fileId,name:file.name,url:'/api/support/'+slug+'/picture/'+fileId};
    }catch(e){setProblem(e instanceof Error?e.message:'We could not add the file.');return null;}
    finally{setAdding('');}
  }
  const drop=(file:string)=>void act(async()=>{setFiles(await call<Waiting[]>('drop-upload',{draft:id,id:file}));});
  const send=()=>act(async()=>{
    if(!details.trim())throw Error('Tell us what is wrong in the big box.');
    const {run}=await call<{run:string}>('submit',{id,topic:form.topic,subject,details,responses:answers,revision:site.revision,draftRevision:draft?.revision,files:files.map(f=>f.id)});
    await reload();goTo('question/'+run);
  });
  const keep=()=>act(async()=>{
    await call('save-draft',{id,topic:form.topic,subject,details,responses:answers,revision:site.revision,draftRevision:draft?.revision??0});
    await reload();return files.length?'We keep your words and your files. You can go on later.':'We keep your words. You can go on later.';
  });
  const label='m-0 flex flex-col gap-3.5 text-section font-semibold',wait=busy||!!adding;
  return <main className="flex flex-1 flex-col gap-5 px-page"><BackTo/><div className={twoSides}><div className={paper}><PageTitle small>{form.topic}</PageTitle><form className="m-0 flex flex-col gap-7" onSubmit={e=>{e.preventDefault();void send();}}>
    <label className={label}>Say it in a few words<Input className="font-normal" required maxLength={120} disabled={busy} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
    {ready&&<div className="text-section [&_.rich-text-editor]:text-base [&_small]:font-normal"><RichEditor label={form.prompt} value={details} change={setDetails} src={src} pictures={files.map(f=>f.id)} disabled={busy} addPicture={upload}
      hint="Use the buttons for bold, headings and lists. Add a picture with the picture button, or paste it into the text."/></div>}
    {visibleQuestions(form.questions??[],answers).map(q=><AskField key={q.id} q={q} disabled={busy} value={answers[q.id]??''} change={value=>answer({...answers,[q.id]:value})}/>)}
    <div className="flex flex-col gap-3"><span className="text-section font-semibold">Files</span>
      {files.length>0&&<ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Files that go with your question">{files.map(f=><li key={f.id} className="flex items-center gap-3 rounded-field border border-base-300 bg-base-100 p-2">
        {/^image\//.test(f.type)?<img src={src(f.id)!} alt="" className="size-12 flex-none rounded-field bg-line object-cover"/>:<span className="grid size-12 flex-none place-items-center rounded-field bg-base-200"><FileText size={22} className="text-muted"/></span>}
        <span className="flex min-w-0 flex-1 flex-col"><span className="truncate font-semibold">{f.name}</span><span className="text-sm text-muted">{fileSize(f.size)}{inText.includes(f.id)?', in the text':''}</span></span>
        <Button type="button" variant="ghost" size="sm" shape="square" aria-label={'Take out '+f.name} disabled={wait} onClick={()=>drop(f.id)}><X size={18}/></Button></li>)}</ul>}
      {files.length<most&&<label className="m-0 flex flex-col gap-1.5">Add photos or files<FileInput multiple accept=".txt,.pdf,.png,.jpg,.jpeg" disabled={wait} onChange={e=>{const picked=[...e.target.files??[]];e.target.value='';
        void (async()=>{for(const f of picked)if(!(await upload(f)))break;})();}}/></label>}
      <small className="text-sm text-muted">Up to ten files: text, PDF, PNG or JPEG, up to 10 MB each.</small>
      <p role="status" className="m-0 text-sm empty:hidden">{adding?'We add '+adding+'…':''}</p>{problem&&<p role="alert" className="m-0 text-sm text-error">{problem}</p>}</div>
    <p className="m-0 text-muted">Do not write a password here.{site.draftDays?' If you keep it for later, we delete it after '+site.draftDays+' days.':''}</p>
    <News error={work.error} notice={work.notice}/><div className="flex flex-wrap gap-2.5"><Button type="submit" size="lg" color="primary" disabled={wait}>Send it</Button><Button size="lg" variant="outline" disabled={wait||!subject&&!details} onClick={()=>void keep()}>Keep it for later</Button></div></form></div>
    <Steps title="What happens next" items={['You send it','We find the right person','We answer you here. You can write back.','You say if it is right, then we close it']}/></div></main>;
}
