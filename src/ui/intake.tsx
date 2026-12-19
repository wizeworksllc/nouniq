import { Checkbox,Fieldset, FieldsetLegend, Button, Input, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {prefillNames,prefillOptions,type Prefill} from '../intake.ts';
import type { Answer, DirectoryRecord, Question } from '../intake.ts';

export function Questions({ questions, change, external=false }: { external?:boolean; questions: Question[]; change: (next: Question[]) => void }) {
  const update = (id: string, patch: Partial<Question>) => change(questions.map(q => q.id === id ? { ...q, ...patch } : q));
  const choices=['text','choice','date','asset','place','custom'] as const;
  return <section><h4>Requester questions</h4>
    {questions.map((q, i) => <Fieldset className="question" key={q.id}><FieldsetLegend>Question {i + 1}</FieldsetLegend>
      <label>Question text<Input maxLength={120} value={q.label} onChange={e => update(q.id, { label: e.target.value })}/></label>
      <label>Answer type<NativeSelect aria-label={'Answer type for question '+(i+1)} value={q.kind??'text'} onChange={e=>{
        const kind=e.target.value as Question['kind'];update(q.id,{kind,prefill:undefined,options:kind==='choice'?[]:undefined});
      }}>{choices.filter(t=>(!external&&!q.providerOnly)||['text','date','choice'].includes(t)).map(t=><option key={t} value={t}>{({text:'Text',choice:'Multiple choice',date:'Date',asset:'Available equipment',place:'Available location',custom:'Workspace record'})[t]}</option>)}</NativeSelect></label>
      {['text','choice','date'].includes(q.kind??'text')&&<label><Checkbox color="primary" checked={!!q.providerOnly}
        aria-label={'Restrict answer for question '+(i+1)} onChange={e=>update(q.id,{providerOnly:e.target.checked||undefined,prefill:undefined})}/>
        Limit this answer to the requester and assigned providers</label>}
      {q.providerOnly&&<small>Hidden during triage and approval. This answer cannot control routing or other questions.</small>}
      {!q.providerOnly&&!external&&!!prefillOptions(q.kind).length && <label>Starting value<NativeSelect aria-label={'Starting value for question '+(i+1)} value={q.prefill??''}
        onChange={e=>update(q.id,{prefill:e.target.value?e.target.value as Prefill:undefined})}><option value="">Blank</option>
        {prefillOptions(q.kind).map(key=><option key={key} value={key}>{prefillNames[key]}</option>)}</NativeSelect></label>}
      {q.kind==='choice' && <label>Choices, one per line<Textarea value={q.options?.join('\n')??''} onChange={e=>update(q.id,{options:e.target.value.split('\n')})}/></label>}
      {i>0 && <label>Show question when<NativeSelect aria-label={'Show question '+(i+1)+' when'} value={q.when?.question??''} onChange={e=>update(q.id,{when:e.target.value?{question:e.target.value,equals:''}:undefined})}>
        <option value="">Always</option>{questions.slice(0,i).filter(q=>!q.providerOnly).map((prior,j)=><option key={prior.id} value={prior.id}>{prior.label||'Question '+(j+1)}</option>)}</NativeSelect></label>}
      {q.when && <label>Matching answer<Input value={q.when.equals} maxLength={256} onChange={e=>update(q.id,{when:{question:q.when!.question,equals:e.target.value}})}/></label>}
      <label>Answer requirement<NativeSelect value={q.required ? 'required' : 'optional'}
        onChange={e => update(q.id, { required: e.target.value === 'required' })}>
        <option value="required">Required</option><option value="optional">Optional</option></NativeSelect></label>
      <Button type="button" variant="link" color="primary" onClick={() => change(questions.filter(field => field.id !== q.id).map(field=>field.when?.question===q.id?{...field,when:undefined}:field))}>Remove question {i + 1}</Button>
    </Fieldset>)}
    <Button type="button" variant="outline" color="primary" disabled={questions.length >= 12}
      onClick={() => change([...questions, { id: crypto.randomUUID(), label: '', required: true }])}>Add question</Button>
  </section>;
}

export function AnswerInput({q,value,change,disabled,focus,records=[]}:{q:Question;value:string;change:(s:string)=>void;disabled?:boolean;focus?:boolean;records?:DirectoryRecord[]}){
  const props={required:q.required,disabled,autoFocus:focus,'aria-label':q.label,value,onChange:(e:{target:{value:string}})=>change(e.target.value)};
  return <label>{q.label}{q.required?'':' (optional)'}{q.providerOnly&&<small> Only you and providers assigned to this work can see this answer in the request.</small>}{q.kind==='choice' || q.kind==='asset' || q.kind==='place' || q.kind==='custom' || q.kind==='context'?
    <NativeSelect {...props}><option value="">Choose an answer</option>{q.kind==='choice'?q.options?.map(o=><option key={o} value={o}>{o}</option>):
      records.filter(r=>!r.archived && (q.kind==='context'||q.kind===r.kind)).map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}</option>)}</NativeSelect>:
      q.kind==='date'?<Input type="date" {...props}/>:<Textarea maxLength={1000} {...props}/>}</label>;
}

export function SubmittedAnswers({ answers }: { answers?: Answer[] | null }) {
  if (!answers?.length) return null;
  return <dl className="submitted-answers">{answers.map(a => <div key={a.id}>
    <dt>{a.label}{a.providerOnly&&<small> (restricted answer)</small>}</dt><dd>{a.display??a.value}</dd></div>)}</dl>;
}
