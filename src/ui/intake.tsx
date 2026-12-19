import { Checkbox,Fieldset, FieldsetLegend, Button, Input, NativeSelect, CardBody, SelectableCard, Textarea } from '@wizeworks/silicaui-react';
import {field,Shape,nounIcons,tick,type Noun} from './parts.tsx';
import {prefillOptions,type Prefill} from '../intake.ts';
import type { Answer, DirectoryRecord, Question } from '../intake.ts';

const answerKinds:Record<string,string>={text:'Words',choice:'A list to pick from',date:'A date',asset:'A thing that is free',place:'A place',custom:'A record'};
const startWords:Record<Prefill,string>={requester:'The name of the person who asks',manager:'The name of their manager',assigned:'Their own thing or place, if they have only one'};
// The questions of one form: in a workflow, or on the support page for customers.
export function Questions({questions,change,external=false}:{external?:boolean;questions:Question[];change:(next:Question[])=>void}){
  const update=(id:string,patch:Partial<Question>)=>change(questions.map(q=>q.id===id?{...q,...patch}:q));
  const remove=(id:string)=>change(questions.filter(q=>q.id!==id).map(q=>q.when?.question===id?{...q,when:undefined}:q));
  return <div className="flex flex-col gap-4"><p className="m-0 font-semibold">What we ask</p>
    {questions.map((q,i)=>{
      const kind=q.kind??'text',open=questions.slice(0,i).filter(x=>!x.providerOnly),prior=open.find(x=>x.id===q.when?.question),starts=!q.providerOnly&&!external?prefillOptions(q.kind):[],n=i+1;
      return <Fieldset key={q.id} className="m-0 flex flex-col gap-3 rounded-2xl border border-base-300 p-4"><FieldsetLegend className="sr-only">Question {n}</FieldsetLegend>
        <div className="flex flex-wrap items-end gap-3"><label className={field+' min-w-0 flex-[3_1_14rem]'}>Question {n}<Input maxLength={120} value={q.label} placeholder="Which one do you need?" onChange={e=>update(q.id,{label:e.target.value})}/></label>
          <label className={field+' flex-[1_1_10rem]'}>Answer<NativeSelect aria-label={'Kind of answer for question '+n} value={kind} onChange={e=>{const kind=e.target.value as Question['kind'];update(q.id,{kind,prefill:undefined,options:kind==='choice'?[]:undefined});}}>
            {Object.keys(answerKinds).filter(t=>!external&&!q.providerOnly||['text','date','choice'].includes(t)).map(t=><option key={t} value={t}>{answerKinds[t]}</option>)}</NativeSelect></label></div>
        {kind==='choice'&&<label className={field}>The list<Textarea className="w-full" rows={3} aria-label={'The list for question '+n} value={q.options?.join('\n')??''} onChange={e=>update(q.id,{options:e.target.value.split('\n')})}/><small>One on each line.</small></label>}
        {(i>0||starts.length>0)&&<div className="flex flex-wrap items-end gap-3">
          {i>0&&<label className={field+' flex-[1_1_12rem]'}>Ask it<NativeSelect aria-label={'When we ask question '+n} value={q.when?.question??''} onChange={e=>update(q.id,{when:e.target.value?{question:e.target.value,equals:''}:undefined})}><option value="">Always</option>
            {open.map(x=><option key={x.id} value={x.id}>After one answer to: {x.label||'question '+(questions.indexOf(x)+1)}</option>)}</NativeSelect></label>}
          {q.when&&<label className={field+' flex-[1_1_10rem]'}>When the answer is{prior?.kind==='choice'?<NativeSelect value={q.when.equals} onChange={e=>update(q.id,{when:{question:q.when!.question,equals:e.target.value}})}><option value="">Pick one</option>{prior.options?.map(o=><option key={o}>{o}</option>)}</NativeSelect>:
            <Input maxLength={256} value={q.when.equals} onChange={e=>update(q.id,{when:{question:q.when!.question,equals:e.target.value}})}/>}</label>}
          {starts.length>0&&<label className={field+' flex-[1_1_12rem]'}>Fill it in with<NativeSelect aria-label={'What fills in question '+n} value={q.prefill??''} onChange={e=>update(q.id,{prefill:e.target.value?e.target.value as Prefill:undefined})}><option value="">Nothing</option>
            {starts.map(key=><option key={key} value={key}>{startWords[key]}</option>)}</NativeSelect></label>}</div>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><label className={tick}><Checkbox color="primary" checked={q.required} aria-label={'Question '+n+' needs an answer'} onChange={e=>update(q.id,{required:e.target.checked})}/>Needs an answer</label>
          {['text','choice','date'].includes(kind)&&<label className={tick}><Checkbox color="primary" checked={!!q.providerOnly} aria-label={'Keep the answer to question '+n+' private'} onChange={e=>update(q.id,{providerOnly:e.target.checked||undefined,prefill:undefined})}/>Private</label>}
          <Button type="button" variant="ghost" size="sm" color="error" className="ml-auto" aria-label={'Take out question '+n} onClick={()=>remove(q.id)}>Take it out</Button></div>
        {q.providerOnly&&<p className="m-0 text-sm text-muted">Only the person who asked and the people who do the work see this answer. It cannot change the way.</p>}</Fieldset>;})}
    <Button type="button" variant="outline" className="self-start" disabled={questions.length>=12} onClick={()=>change([...questions,{id:crypto.randomUUID(),label:'',required:true}])}>Add a question</Button></div>;
}

export function AnswerInput({q,value,change,disabled,focus,records=[]}:{q:Question;value:string;change:(s:string)=>void;disabled?:boolean;focus?:boolean;records?:DirectoryRecord[]}){
  const props={required:q.required,disabled,autoFocus:focus,'aria-label':q.label,value,onChange:(e:{target:{value:string}})=>change(e.target.value)};
  return <label>{q.label}{q.required?'':' (optional)'}{q.providerOnly&&<small> Only you and providers assigned to this work can see this answer in the request.</small>}{q.kind==='choice' || q.kind==='asset' || q.kind==='place' || q.kind==='custom' || q.kind==='context'?
    <NativeSelect {...props}><option value="">Choose an answer</option>{q.kind==='choice'?q.options?.map(o=><option key={o} value={o}>{o}</option>):
      records.filter(r=>!r.archived && (q.kind==='context'||q.kind===r.kind)).map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}</option>)}</NativeSelect>:
      q.kind==='date'?<Input type="date" {...props}/>:<Textarea maxLength={1000} {...props}/>}</label>;
}

// One question on the page where a person asks for something.
export function AskField({q,value,change,disabled,focus,records=[]}:{q:Question;value:string;change:(s:string)=>void;disabled?:boolean;focus?:boolean;records?:DirectoryRecord[]}){
  const title=<span className="text-section font-semibold">{q.label}{!q.required&&<span className="font-normal text-muted"> You can skip this</span>}</span>;
  const note=q.providerOnly&&<small className="font-normal text-muted">Only you and the people who do this work can see your answer.</small>;
  const props={required:q.required,disabled,autoFocus:focus,'aria-label':q.label,value,onChange:(e:{target:{value:string}})=>change(e.target.value)};
  if(q.kind==='choice'&&(q.options?.length??0)<=8)return <div className="flex flex-col gap-3.5"><span id={'q-'+q.id}>{title}</span>{note}
    <div role="radiogroup" aria-labelledby={'q-'+q.id} className="flex flex-wrap gap-3.5">{q.options?.map(o=><SelectableCard key={o} name={q.id} value={o} required={q.required} disabled={disabled} checked={value===o} onChange={()=>change(o)}
      className="m-0 flex-[1_1_11rem]"><CardBody className="justify-center text-base font-semibold">{o}</CardBody></SelectableCard>)}</div></div>;
  const noun:Noun|undefined=q.kind==='place'?'place':q.kind==='asset'?'thing':undefined,Icon=noun&&nounIcons[noun];
  return <label className="m-0 flex flex-col gap-3.5 text-base font-normal">{title}{note}{q.kind==='date'?<Input type="date" className="sm:w-60" {...props}/>:
    !q.kind||q.kind==='text'?<Textarea rows={2} maxLength={1000} className="w-full" {...props}/>:
    <span className={'flex items-center gap-4 '+(noun?'rounded-2xl bg-base-100 p-3.5':'')}>{noun&&Icon&&<Shape noun={noun}><Icon/></Shape>}<NativeSelect className="min-w-0 flex-1" {...props}><option value="">Pick one</option>{q.kind==='choice'?q.options?.map(o=><option key={o} value={o}>{o}</option>):
      records.filter(r=>!r.archived&&(q.kind==='context'||q.kind===r.kind)).map(r=><option key={r.id} value={r.id}>{r.title} · {r.reference}</option>)}</NativeSelect></span>}</label>;
}

export function SubmittedAnswers({ answers }: { answers?: Answer[] | null }) {
  if (!answers?.length) return null;
  return <dl className="submitted-answers">{answers.map(a => <div key={a.id}>
    <dt>{a.label}{a.providerOnly&&<small> (restricted answer)</small>}</dt><dd>{a.display??a.value}</dd></div>)}</dl>;
}
