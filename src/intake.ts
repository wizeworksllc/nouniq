export type FieldKind='text'|'choice'|'date'|'asset'|'place'|'custom'|'context';
export const prefillNames={requester:'Requester name',manager:'Reporting manager name',assigned:'Only personally assigned record'} as const;
export type Prefill=keyof typeof prefillNames;
export function prefillOptions(kind?:FieldKind):Prefill[]{
  if(!kind||kind==='text')return ['requester','manager'];
  return kind==='asset'||kind==='place'?['assigned']:[];
}
export type Question = { providerOnly?:boolean;id:string; label:string; required:boolean; kind?:FieldKind; options?:string[]; prefill?:Prefill; when?:{question:string;equals:string} };
export type Answer = { providerOnly?:boolean;id:string; label:string; value:string; display?:string };
export type DirectoryRecord={on_loan?:boolean|null;id:string;kind:'asset'|'place'|'custom';reference:string;title:string;custodian:string|null;archived:boolean;revision:number};
export function isCalendarDate(value:string){
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}
export class InvalidAnswers extends Error {}

export function parseQuestions(input:unknown,draft:boolean):Question[] {
  if(!Array.isArray(input) || input.length>12) throw Error('Use up to 12 intake questions.');
  const ids=new Set<string>(),restricted=new Set<string>();
  return input.map(q=>{
    if(!q || typeof q!=='object' || Object.keys(q).some(k=>!['id','label','required','kind','options','when','prefill','providerOnly'].includes(k))
      || typeof q.id!=='string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(q.id) || ids.has(q.id)
      || typeof q.label!=='string' || (!draft && !q.label.trim()) || q.label.length>120 || q.label.includes('\0')
      || typeof q.required!=='boolean') throw Error('Give each question a unique ID, label and requirement.');
    if(q.kind!==undefined && !['text','choice','date','asset','place','custom','context'].includes(q.kind)) throw Error('Choose a supported answer type.');
    if(q.prefill!==undefined && !prefillOptions(q.kind).includes(q.prefill))throw Error('Choose a starting value supported by this question.');
    if(q.kind==='choice'){
      if(!Array.isArray(q.options) || q.options.length>32 || !draft && !q.options.length ||
        q.options.some((o:unknown)=>typeof o!=='string' || o.length>120 || o.includes('\0') || (!draft && !o.trim())) ||
        (!draft && new Set(q.options.map((o:string)=>o.trim())).size!==q.options.length)) throw Error('Give each choice a unique answer.');
    }else if(q.options!==undefined) throw Error('Only choice questions accept options.');
    if(q.when!==undefined && (!q.when || typeof q.when!=='object' || Object.keys(q.when).length!==2 ||
      typeof q.when.question!=='string' || (!draft && !ids.has(q.when.question)) ||
      typeof q.when.equals!=='string' || q.when.equals.length>256 || (!draft && !q.when.equals.trim()))) throw Error('Choose an earlier question and matching answer.');
    if(q.providerOnly!==undefined&&typeof q.providerOnly!=='boolean')throw Error('Check the answer visibility.');
    if(q.providerOnly){
      if(q.prefill||!['text','date','choice'].includes(q.kind??'text')||q.id==='context')
        throw Error('Restricted answers require text, dates or choices without prefill.');
      restricted.add(q.id);
    }
    if(q.when&&restricted.has(q.when.question))throw Error('Restricted answers cannot control question visibility.');
    ids.add(q.id);
    return {id:q.id,...(q.providerOnly?{providerOnly:true}:{}),label:q.label.trim(),required:q.required,...(q.kind?{kind:q.kind}:{}),
      ...(q.prefill?{prefill:q.prefill}:{}),...(q.options?{options:q.options.map((o:string)=>o.trim())}:{}),...(q.when?{when:{question:q.when.question,equals:q.when.equals.trim()}}:{})};
  });
}

export function visibleQuestions(questions:Question[],values:Record<string,string>) {
  const included=new Set<string>();
  return questions.filter(q=>{
    if(q.when && (!included.has(q.when.question) || !Object.hasOwn(values,q.when.question) || values[q.when.question]?.trim()!==q.when.equals)) return false;
    included.add(q.id);return true;
  });
}

export function collectAnswers(questions:Question[], input:unknown,partial=false):Answer[] {
  if(!input || typeof input!=='object' || Array.isArray(input)) throw new InvalidAnswers('Send answers as an object.');
  const values=input as Record<string,string>, permitted=new Set(questions.map(q=>q.id));
  for(const [id,value] of Object.entries(values)){
    if(!permitted.has(id)) throw new InvalidAnswers('An answer does not match this version of the form.');
    if(typeof value!=='string' || value.length>1000 || value.includes('\0')) throw new InvalidAnswers('Use up to 1,000 text characters for an answer.');
  }
  const answers:Answer[]=[];
  for(const q of visibleQuestions(questions,values)){
    const value=Object.hasOwn(values,q.id)?values[q.id].trim():'';
    if(!partial && q.required && !value) throw new InvalidAnswers('Answer the required question: '+q.label);
    if(!partial && value && q.kind==='choice' && !q.options?.includes(value)) throw new InvalidAnswers('Choose a listed answer for '+q.label);
    if(!partial && value && q.kind==='date' && !isCalendarDate(value)) throw new InvalidAnswers('Choose a valid date for '+q.label);
    if(value) answers.push({id:q.id,label:q.label,value,...(q.providerOnly?{providerOnly:true}:{})});
  }
  return answers;
}
