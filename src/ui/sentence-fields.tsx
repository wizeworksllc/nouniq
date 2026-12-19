import {Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState,type ReactNode} from 'react';
import type {Comparison,Step} from '../definition.ts';
import type {Question} from '../intake.ts';
import {questionsOf} from '../workflow-path.ts';

// A field inside a sentence. It is as wide as its words.
export const pill='field-shell inline-block align-baseline field-sizing-content h-auto min-h-0 w-auto max-w-full min-w-12 py-0.5 leading-[1.4] font-semibold text-[length:inherit]';

export function Pick({label,who,value,change,children}:{label:string;who?:boolean;value:string;change:(value:string)=>void;children:ReactNode}){
  return <NativeSelect aria-label={label} className={pill+(who?' field-who':'')} value={value} onChange={e=>change(e.target.value)}>{children}</NativeSelect>;
}
export function Type({label,value,change,max=256,hint,type='text'}:{label:string;value:string;change:(value:string)=>void;max?:number;hint?:string;type?:string}){
  return <Input aria-label={label} className={pill} type={type} maxLength={max} placeholder={hint} value={value} onChange={e=>change(e.target.value)}/>;
}
export function Answer({label,question,operator,value,change}:{label:string;question?:Question;operator?:Comparison;value:string;change:(value:string)=>void}){
  if(question?.kind==='choice'&&operator!=='contains')return <Pick label={label} value={value} change={change}><option value="">an answer</option>
    {question.options?.map(o=><option key={o} value={o}>{o}</option>)}{value&&!question.options?.includes(value)&&<option value={value}>{value}</option>}</Pick>;
  return <Type label={label} value={value} change={change} hint="an answer" type={question?.kind==='date'?'date':'text'}/>;
}
export function Ask({label,steps,value,change}:{label:string;steps:Step[];value:string;change:(value:string)=>void}){
  return <Pick label={label} value={value} change={change}><option value="">a question</option>
    {questionsOf(steps).filter(q=>!q.providerOnly).map(q=><option key={q.id} value={q.id}>{q.label||'A question without words'}</option>)}</Pick>;
}

// How long to wait. A person reads days, the app counts minutes.
export function Wait({minutes,change,label='How long',most=525600}:{minutes:number;change:(minutes:number)=>void;label?:string;most?:number}){
  const [unit,setUnit]=useState(minutes%1440===0?1440:minutes%60===0?60:1),n=Math.max(1,Math.round(minutes/unit));
  const set=(count:number,size:number)=>change(Math.min(most,Math.max(1,Math.round(count)*size)));
  return <><Input aria-label={label} type="number" min={1} max={Math.floor(most/unit)} className={pill} value={n} onChange={e=>set(Number(e.target.value)||1,unit)}/>{' '}
    <Pick label={label+', minutes, hours or days'} value={String(unit)} change={v=>{setUnit(+v);set(n,+v);}}>
      <option value="1">{n===1?'minute':'minutes'}</option><option value="60">{n===1?'hour':'hours'}</option><option value="1440">{n===1?'day':'days'}</option></Pick></>;
}
