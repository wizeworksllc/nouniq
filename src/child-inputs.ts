import type {Answer,Question} from './intake.ts';
export type InputMapping={to:string;from:string|null};
export function sourceQuestion(id:string,mapping:InputMapping[]=[]){
  const item=mapping.find(entry=>entry.to===id);
  return item?item.from:id;
}
export function childAnswers(questions:Question[],mapping:InputMapping[]|undefined,answers:Answer[]){
  const supplied=new Map(answers.map(a=>[a.id,a.value]));
  const result:Record<string,string>=Object.create(null);
  for(const q of questions){
    const id=sourceQuestion(q.id,mapping);
    if(id!==null&&supplied.has(id))result[q.id]=supplied.get(id)!;
  }
  return result;
}
export function validateChildInputs(parent:Question[],child:Question[],mapping:InputMapping[]=[]){
  for(const entry of mapping){
    if(!child.some(q=>q.id===entry.to)||entry.from!==null&&!parent.some(q=>q.id===entry.from))throw Error('A child input mapping references a missing question.');
  }
  for(const q of child){
    const source=parent.find(p=>p.id===sourceQuestion(q.id,mapping));
    if(!source){if(q.required)throw Error('Map the required child question '+q.label+'.');continue;}
    if(source.providerOnly&&!q.providerOnly)throw Error('Map restricted answers only to restricted child questions.');
    if(q.required&&(!source.required||source.when&&(!q.when||source.when.question!==sourceQuestion(q.when.question,mapping)||source.when.equals!==q.when.equals)))
      throw Error('The parent must supply '+q.label+' whenever the child requires it.');
    const from=source.kind??'text',to=q.kind??'text';
    const text=(kind:string)=>kind==='text'||kind==='context';
    if(from!==to && !(text(to)&&(text(from)||from==='choice'||from==='date')) ||
      to==='choice' && source.options?.some(choice=>!q.options?.includes(choice)))
      throw Error('Choose a compatible answer type for '+q.label+'.');
  }
}
