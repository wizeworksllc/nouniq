import {Button,Input,Textarea} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {visibleQuestions} from '../intake.ts';
import type {SupportForm} from '../support.ts';
import {encodeFile,FilePicker,type PickedFile} from './files.tsx';
import {AskField} from './intake.tsx';
import {BackTo} from './knowledge.tsx';
import {goTo,News,PageTitle,paper,Steps,twoSides,type Draft,type Work} from './support-parts.tsx';

export function AskForm({work,form,draft,reload}:{work:Work;form:SupportForm;draft?:Draft;reload:()=>Promise<void>}){
  const {act,busy,call,site}=work,[id]=useState<string>(()=>draft?.id??crypto.randomUUID());
  const [subject,setSubject]=useState(draft?.subject??''),[details,setDetails]=useState(draft?.details??''),[answers,answer]=useState<Record<string,string>>(draft?.responses??{}),[files,pick]=useState<PickedFile[]>([]);
  const send=()=>act(async()=>{
    const {run}=await call<{run:string}>('submit',{id,topic:form.topic,subject,details,responses:answers,revision:site.revision,draftRevision:draft?.revision,files:await Promise.all(files.map(encodeFile))});
    await reload();goTo('question/'+run);
  });
  const keep=()=>act(async()=>{
    await call('save-draft',{id,topic:form.topic,subject,details,responses:answers,revision:site.revision,draftRevision:draft?.revision??0});
    await reload();return files.length?'We keep your words. Add the files again when you send it.':'We keep your words. You can go on later.';
  });
  const label='m-0 flex flex-col gap-3.5 text-section font-semibold';
  return <main className="flex flex-1 flex-col gap-5 px-page"><BackTo/><div className={twoSides}><div className={paper}><PageTitle small>{form.topic}</PageTitle><form className="m-0 flex flex-col gap-7" onSubmit={e=>{e.preventDefault();void send();}}>
    <label className={label}>Say it in a few words<Input className="font-normal" required maxLength={120} disabled={busy} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
    <label className={label}>{form.prompt}<Textarea className="w-full text-base font-normal" rows={5} required maxLength={760} disabled={busy} value={details} onChange={e=>setDetails(e.target.value)}/></label>
    {visibleQuestions(form.questions??[],answers).map(q=><AskField key={q.id} q={q} disabled={busy} value={answers[q.id]??''} change={value=>answer({...answers,[q.id]:value})}/>)}
    <div className="flex flex-col gap-1.5"><FilePicker multiple change={pick} disabled={busy}/></div><p className="m-0 text-muted">Do not write a password here.{site.draftDays?' If you keep it for later, we delete it after '+site.draftDays+' days.':''}</p>
    <News error={work.error} notice={work.notice}/><div className="flex flex-wrap gap-2.5"><Button type="submit" size="lg" color="primary" disabled={busy}>Send it</Button><Button size="lg" variant="outline" disabled={busy||!subject&&!details} onClick={()=>void keep()}>Keep it for later</Button></div></form></div>
    <Steps title="What happens next" items={['You send it','We find the right person','We answer you here. You can write back.','You say if it is right, then we close it']}/></div></main>;
}
