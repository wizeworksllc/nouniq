import { Fieldset, FieldsetLegend, Button, Input, NativeSelect } from '@wizeworks/silicaui-react';
import {comparisonNames,comparisonsFor,conditionLeaves,type AdditionalConditions,type IntakePredicate,type Comparison} from '../definition.ts';
import type {Question} from '../intake.ts';

type GroupProps={group?:AdditionalConditions;questions:Question[];change:(group?:AdditionalConditions)=>void};
export function RuleGroup(props:GroupProps){
  return <GroupEditor {...props} depth={1} total={conditionLeaves(props.group).length}/>;
}
function GroupEditor({group,questions,change,depth,total}:GroupProps & {depth:number;total:number}){
  const rules=group?.rules??[],mode=group?.mode??'all';
  const groups=group?.groups??[];
  function write(nextRules:IntakePredicate[],nextGroups:AdditionalConditions[],nextMode=mode){
    change(nextRules.length||nextGroups.length?{mode:nextMode,rules:nextRules,...(nextGroups.length?{groups:nextGroups}:{})}:undefined);
  }
  function update(index:number,patch:Partial<IntakePredicate>){
    write(rules.map((r,i)=>i===index?{...r,...patch}:r),groups);
  }
  return <div>{group && <label>{depth===1?'Route when':'Group matches when'}<NativeSelect aria-label={depth===1?'Route when':'Group matches when'} value={mode} onChange={e=>write(rules,groups,e.target.value==='any'?'any':'all')}>
    <option value="all">All comparisons match</option><option value="any">Any comparison matches</option></NativeSelect></label>}
    {rules.map((r,i)=><Fieldset key={i}><FieldsetLegend>Comparison {i+(depth===1?2:1)}</FieldsetLegend>
      <label>Intake question<NativeSelect value={r.question} onChange={e=>update(i,{question:e.target.value,operator:'equals',equals:''})}>
        <option value="">Choose a question</option>{questions.map(q=><option key={q.id} value={q.id}>{q.label}</option>)}</NativeSelect></label>
      <label>Comparison operator<NativeSelect value={r.operator??'equals'} onChange={e=>update(i,{operator:e.target.value as Comparison})}>
        {comparisonsFor(questions.find(q=>q.id===r.question)).map(op=><option key={op} value={op}>{comparisonNames[op]}</option>)}</NativeSelect></label>
      <label>Compare with<Input type={r.operator==='before'||r.operator==='after'?'date':'text'} maxLength={256} value={r.equals} onChange={e=>update(i,{equals:e.target.value})}/></label>
      <Button variant="ghost" onClick={()=>{const remaining=rules.filter((_,j)=>i!==j);write(remaining,groups);}}>Remove comparison</Button>
    </Fieldset>)}
    <Button variant="outline" disabled={rules.length>=7||total>=15||!questions.length} onClick={()=>write([...rules,{question:questions[0].id,equals:''}],groups)}>Add comparison</Button>
    {groups.map((child,i)=><Fieldset key={i}><FieldsetLegend>Comparison group {i+1}</FieldsetLegend>
      <GroupEditor group={child} depth={depth+1} total={total} questions={questions} change={value=>{
        const next=groups.slice();if(value)next[i]=value;else next.splice(i,1);write(rules,next);
      }}/>
      <Button variant="ghost" onClick={()=>write(rules,groups.filter((_,j)=>j!==i))}>Remove group</Button>
    </Fieldset>)}
    {depth<3 && <Button variant="outline" disabled={groups.length>=4||total>=15||!questions.length} onClick={()=>write(rules,
      [...groups,{mode:'any',rules:[{question:questions[0].id,equals:''}]}])}>Add comparison group</Button>}
  </div>;
}
