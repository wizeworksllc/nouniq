import {conditionLeaves,matchesCondition,matchesIntakeAnswer,weeklyHours,type Deadline,type Step} from './definition.ts';
import type {Question} from './intake.ts';

export const questionsOf=(steps:Step[]):Question[]=>steps[0]?.type==='start'?steps[0].questions??[]:[];
// The questions that change the way. The page lets a person try their answers.
export function decidingQuestions(steps:Step[]):Question[]{
  const ids=new Set(steps.flatMap(s=>s.type==='condition'?[s.question,...conditionLeaves(s.additional).map(r=>r.question)]:s.type==='approval'&&s.bypassWhen?[s.bypassWhen.question]:[]));
  return questionsOf(steps).filter(q=>ids.has(q.id));
}
// The answers that the rules compare with. For a text question these are the examples to try.
export function sampleAnswers(steps:Step[],question:Question):string[]{
  if(question.kind==='choice')return question.options??[];
  return [...new Set(steps.flatMap(s=>s.type==='condition'?[s,...conditionLeaves(s.additional)]:s.type==='approval'&&s.bypassWhen?[s.bypassWhen]:[])
    .filter(r=>r.question===question.id&&r.equals.trim()).map(r=>r.equals))];
}
// The steps that one request goes through when every person says yes. Nothing runs.
export function pathOf(steps:Step[],answers:{id:string;value:string}[]):Step[]{
  const path:Step[]=[];
  for(let i=0;i<steps.length;i++){
    const step=steps[i];
    if(step.type==='condition'){
      const to=steps.findIndex(s=>s.id===step.matchTarget);
      if(to>i&&matchesCondition(step,answers))i=to-1;
      continue;
    }
    if(step.type==='approval'&&matchesIntakeAnswer(step.bypassWhen,answers))continue;
    path.push(step);
  }
  return path;
}
const minutes=(clock:string)=>60*Number(clock.slice(0,2))+Number(clock.slice(3));
export function workday(d:Deadline){
  const days=[1,2,3,4,5,6,7].map(day=>weeklyHours(d,day).reduce((n,s)=>n+minutes(s.closes)-minutes(s.opens),0)).filter(Boolean);
  return days.length?Math.round(days.reduce((a,b)=>a+b,0)/days.length):480;
}
const count=(n:number,one:string)=>n+' '+one+(n===1?'':'s'),tidy=(n:number)=>Math.round(n*10)/10;
// "2 working days" or "4 hours". A person reads this, so small parts are rounded.
export function timeWords(total:number,work=0){
  if(total<60)return count(total,work?'working minute':'minute');
  const day=work||1440;
  return total<day?count(tidy(total/60),work?'working hour':'hour'):count(tidy(total/day),work?'working day':'day');
}
export const allowedWords=(d:Deadline)=>timeWords(d.minutes,d.calendar==='weekdays'?workday(d):0);
// The time limits of one path together. Without a limit on each step nobody can say how long it takes.
export function pathTime(path:Step[]):string|undefined{
  const people=path.filter(s=>s.type==='humanTask'||s.type==='approval'),limits=people.flatMap(s=>s.deadline?[s.deadline]:[]);
  if(!limits.length||limits.length<people.length||path.some(s=>s.type==='signal'||s.type==='children'||s.type==='entraGroup'))return undefined;
  const days=limits.reduce((n,d)=>n+d.minutes/(d.calendar==='weekdays'?workday(d):1440),0)+path.reduce((n,s)=>n+(s.type==='delay'?s.minutes/1440:0),0);
  return limits.every(d=>d.calendar==='weekdays')&&days>=1?count(tidy(days),'working day'):timeWords(Math.round(days*1440));
}
