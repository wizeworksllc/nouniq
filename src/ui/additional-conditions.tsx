import {Button} from '@wizeworks/silicaui-react';
import {X} from 'lucide-react';
import {comparisonsFor,conditionLeaves,type AdditionalConditions,type Comparison,type IntakePredicate} from '../definition.ts';
import type {Question} from '../intake.ts';
import {Answer,Pick} from './sentence-fields.tsx';
import {compareWords} from './steps.tsx';

type GroupProps={group?:AdditionalConditions;questions:Question[];change:(group?:AdditionalConditions)=>void};
// More rules for the same step. Each rule is one sentence, like the first one.
export function RuleGroup(props:GroupProps){
  return <GroupEditor {...props} depth={1} total={conditionLeaves(props.group).length}/>;
}
function GroupEditor({group,questions,change,depth,total}:GroupProps&{depth:number;total:number}){
  const rules=group?.rules??[],groups=group?.groups??[],mode=group?.mode??'all',full=total>=15||!questions.length,first=():IntakePredicate=>({question:questions[0].id,equals:''});
  function write(nextRules:IntakePredicate[],nextGroups:AdditionalConditions[],nextMode=mode){
    change(nextRules.length||nextGroups.length?{mode:nextMode,rules:nextRules,...(nextGroups.length?{groups:nextGroups}:{})}:undefined);
  }
  const update=(index:number,patch:Partial<IntakePredicate>)=>write(rules.map((r,i)=>i===index?{...r,...patch}:r),groups);
  return <div role="group" aria-label={depth===1?'More rules':'A group of rules'} className={'flex flex-col gap-3 '+(depth>1?'rounded-2xl border border-base-300 p-3.5':'')}>
    {group&&<div className="flex flex-wrap items-center gap-2"><Pick label={depth===1?'How many rules must match':'How many rules of this group must match'} value={mode} change={v=>write(rules,groups,v==='any'?'any':'all')}>
      <option value="all">All rules</option><option value="any">One rule</option></Pick> must match.{depth===1&&' This counts the first rule too.'}</div>}
    {rules.map((r,i)=>{
      const q=questions.find(x=>x.id===r.question);
      return <div key={i} role="group" aria-label={'Rule '+(i+1)} className="flex flex-wrap items-center gap-2">
        <Pick label="Question" value={r.question} change={question=>update(i,{question,operator:'equals',equals:''})}><option value="">a question</option>{questions.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</Pick>
        <Pick label="How to compare" value={r.operator??'equals'} change={v=>update(i,{operator:v as Comparison})}>{comparisonsFor(q).map(op=><option key={op} value={op}>{compareWords[op]}</option>)}</Pick>
        <Answer label="Answer" question={q} operator={r.operator} value={r.equals} change={equals=>update(i,{equals})}/>
        <Button variant="ghost" size="sm" className="btn-square" aria-label={'Take out rule '+(i+1)} onClick={()=>write(rules.filter((_,j)=>i!==j),groups)}><X size={17}/></Button></div>;
    })}
    {groups.map((child,i)=><GroupEditor key={i} group={child} depth={depth+1} total={total} questions={questions} change={value=>write(rules,value?groups.map((g,j)=>j===i?value:g):groups.filter((_,j)=>j!==i))}/>)}
    <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={rules.length>=7||full} onClick={()=>write([...rules,first()],groups)}>{depth===1?'Add a rule':'Add a rule to this group'}</Button>
      {depth<3&&(depth>1||rules.length>0)&&<Button variant="ghost" size="sm" disabled={groups.length>=4||full} onClick={()=>write(rules,[...groups,{mode:'any',rules:[first()]}])}>Add a group of rules</Button>}</div></div>;
}
