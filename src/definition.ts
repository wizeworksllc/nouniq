import type {InputMapping} from './child-inputs.ts';
import { isCalendarDate, parseQuestions, type Question } from './intake.ts';
type Start = { id: string, type: 'start', ownerTeam?:string, questions?: Question[], summary?: string, searchPhrases?: string };
type Action = { id: string, type: 'setValue', key: string, value: string };
export type ReceiptScenario = 'normal' | 'recovery-drill';
type Receipt = { id: string, type: 'issueReceipt', scenario: ReceiptScenario };
export const deadlineZones = ['UTC','America/Los_Angeles','America/New_York','Europe/London','Europe/Berlin','Asia/Kolkata','Asia/Tokyo','Australia/Sydney'] as const;
export type Shift={opens:string;closes:string};
export const weekNames=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export function shiftSummary(shifts:Shift[]){
  return shifts.length?shifts.map(s=>s.opens+' to '+s.closes).join(', '):'Closed';
}
export function weeklyHours(policy:Deadline,day:number){
  return policy.hours?.[String(day)]??(day<=5?[{opens:policy.opens??'09:00',closes:policy.closes??'17:00'},...policy.extraShifts??[]]:[]);
}
export type Deadline = { extraShifts?:Shift[];hours?:Record<string,Shift[]>;minutes:number; calendar:'elapsed'|'weekdays'; zone:string;opens?:string;closes?:string;holidays?:string[];pauseOnReply?:boolean;onTimeout?:string };
export type ApprovalRule = { question:string; equals:string };
export const comparisonNames={equals:'Is exactly',different:'Is different from',contains:'Contains text',before:'Is before date',after:'Is after date'} as const;
export type Comparison=keyof typeof comparisonNames;
export function comparisonsFor(question?:Question):Comparison[]{
  if(question?.kind==='date')return ['equals','different','before','after'];
  if(!question?.kind || question.kind==='text' || question.kind==='context')return ['equals','different','contains'];
  return ['equals','different'];
}
export function matchesIntakeAnswer(rule:(ApprovalRule & {operator?:Comparison})|undefined,answers:{id:string;value:string}[]) {
  if(!rule)return false;
  const answer=answers.find(item=>item.id===rule.question)?.value;
  if(!answer)return false;
  switch(rule.operator){
    case 'different':return answer!==rule.equals;
    case 'contains':return answer.includes(rule.equals);
    case 'before':return answer<rule.equals;
    case 'after':return answer>rule.equals;
    default:return answer===rule.equals;
  }
}
const teamId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function skillList(input:unknown):string[]{
  if(!Array.isArray(input)||input.length>16)throw Error('Enter up to 16 skills.');
  const skills=input.map(value=>{
    if(typeof value!=='string'||!value.trim()||value.trim().length>48||/[\x00-\x1f,]/.test(value))
      throw Error('Use comma-separated skill names of 1 to 48 characters.');
    return value.trim().replace(/\s+/g,' ').toLowerCase();
  });
  return [...new Set(skills)].sort();
}
type Task = { requiredSkills?:string[]; requireConfirmation?:boolean; assignment?:'team'|'triage'; deadline?:Deadline; id: string, type: 'humanTask', assignee: string, instructions: string };
export const votingRules={
  both:{required:2,size:2,label:'Both of two managers'},
  majority:{required:2,size:3,label:'Two of three managers'},
  unanimous:{required:3,size:3,label:'All three managers'}
} as const;
export type Voting=keyof typeof votingRules;
export function voteOutcome(rule:Voting,yes:number,cast:number){
  const {required,size}=votingRules[rule];
  return yes>=required?'approved':yes+size-cast<required?'rejected':undefined;
}
type Approval = { voting?:Voting; assignment?:'requesterManager'|'approvalGroup'; bypassWhen?:ApprovalRule; deadline?:Deadline; id: string, type: 'approval', assignee: string, instructions: string, onReject: string };
type End = { id: string, type: 'end', outcome: string };
export type IntakePredicate=ApprovalRule & {operator?:Comparison};
export type AdditionalConditions={mode:'all'|'any';rules:IntakePredicate[];groups?:AdditionalConditions[]};
type Condition = IntakePredicate & {id:string;type:'condition';matchTarget:string;additional?:AdditionalConditions};
export function matchesCondition(step:Condition,answers:{id:string;value:string}[]){
  const matches=(rule:IntakePredicate)=>matchesIntakeAnswer(rule,answers);
  function evaluate(group:AdditionalConditions,includeFirst=false):boolean{
    const values=group.rules.map(matches);
    for(const child of group.groups??[])values.push(evaluate(child));
    if(includeFirst)values.unshift(matches(step));
    return group.mode==='all'?values.every(Boolean):values.some(Boolean);
  }
  return step.additional?evaluate(step.additional,true):matches(step);
}
export function conditionLeaves(group?:AdditionalConditions):IntakePredicate[]{
  return group?[...group.rules,...(group.groups??[]).flatMap(child=>conditionLeaves(child))]:[];
}
export type ChildRef={definition:string;version:number;inputs?:InputMapping[]};
type Coordination = {id:string;type:'delay';minutes:number} | {id:string;type:'signal';name:string} |
  {id:string;type:'children';workflows:ChildRef[]} | {id:string;type:'notify';message:string};
type EntraGroup={id:string;type:'entraGroup';group:string;fallback:string};
export type Step = EntraGroup | Coordination | Condition | Start | Action | Receipt | Task | Approval | End;
export const maxWorkflowSteps = 128;
export type Definition = { nodes: Step[], edges: { from: string, to: string }[] };

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function fields(value: Record<string, unknown>, names: string[], location: string) {
  if (Object.keys(value).length !== names.length || names.some(key => !Object.hasOwn(value, key))) {
    throw new Error(`${location} requires exactly: ${names.join(', ')}`);
  }
}
function label(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 256 || value.includes('\0')) {
    throw new Error(`Supply 1–256 text characters for ${field}`);
  }
  return value;
}
function parseConditionGroup(group:unknown,draft:boolean,depth:number):AdditionalConditions {
  if(depth>3)throw Error('Use up to three levels of comparison groups.');
  if(!object(group)||(group.mode!=='all'&&group.mode!=='any')||!Array.isArray(group.rules)||group.rules.length>7)
    throw Error('Choose all or any and up to seven comparisons per group.');
  const nested=Object.hasOwn(group,'groups');
  fields(group,nested?['mode','rules','groups']:['mode','rules'],'Comparison group');
  const children=nested?group.groups:[];
  if(!Array.isArray(children)||children.length>4||!group.rules.length&&!children.length)
    throw Error('Add a comparison or a group and use up to four subgroups.');
  const rules=group.rules.map(rule=>{
    if(!object(rule))throw Error('Choose a question and comparison.');
    fields(rule,['question','equals',...('operator' in rule?['operator']:[])],'Comparison');
    if('operator' in rule && (typeof rule.operator!=='string'||!Object.hasOwn(comparisonNames,rule.operator)))throw Error('Choose a supported comparison');
    const text=(key:string)=>draft&&rule[key]===''?'':label(rule[key],key);
    return {question:text('question'),equals:text('equals'),...(rule.operator?{operator:rule.operator as Comparison}:{})};
  });
  return {mode:group.mode,rules,...(children.length?{groups:children.map(child=>parseConditionGroup(child,draft,depth+1))}:{})};
}
export function validateStep(value: unknown, options: {draft?: boolean; scopedFields?: boolean} = {}): Step {
  if (!object(value)) throw new Error('Provide a node object');
  const id = label(value.id, 'node ID');
  const type = value.type;
  const setting = (key: string, field = key) => options.draft && value[key] === ''
    ? '' : label(value[key], options.scopedFields ? id + '.' + key : field);
  switch (type) {
    case 'start': {
      const optional = ['questions','summary','searchPhrases','ownerTeam'].filter(key => Object.hasOwn(value,key));
      fields(value, ['id','type',...optional], id);
      const start: Start = { id, type };
      if ('ownerTeam' in value) {
        if(typeof value.ownerTeam!=='string' || !teamId.test(value.ownerTeam)) throw Error('Choose a service owner team');
        start.ownerTeam=value.ownerTeam;
      }
      if ('questions' in value) start.questions = parseQuestions(value.questions, options.draft === true);
      if ('summary' in value) {
        if (typeof value.summary !== 'string' || value.summary.length > 240 || value.summary.includes('\0'))
          throw Error('Use up to 240 characters for the service description.');
        start.summary = value.summary;
      }
      if ('searchPhrases' in value) {
        const phrases = value.searchPhrases;
        if (typeof phrases !== 'string' || phrases.length > 810 || phrases.includes('\0') ||
            phrases.split('\n').length > 10 || phrases.split('\n').some(line => line.length > 80))
          throw Error('Use up to 10 search phrases of 80 characters each, one per line.');
        start.searchPhrases = phrases;
      }
      return start;
    }
    case 'entraGroup':
      fields(value,['id','type','group','fallback'],id);
      if(!(options.draft && value.group==='') && !teamId.test(String(value.group))) throw Error('Enter an Entra group object ID');
      return {id,type,group:setting('group'),fallback:setting('fallback')};
    case 'delay':
      fields(value,['id','type','minutes'],id);
      if(typeof value.minutes!=='number'||!Number.isSafeInteger(value.minutes)||value.minutes<1||value.minutes>525600) throw Error('Choose a delay of 1–525600 minutes');
      return {id,type,minutes:value.minutes};
    case 'signal':
      fields(value,['id','type','name'],id);
      return {id,type,name:setting('name')};
    case 'notify':
      fields(value,['id','type','message'],id);
      return {id,type,message:setting('message')};
    case 'children': {
      fields(value,['id','type','workflows'],id);
      if(!Array.isArray(value.workflows)||value.workflows.length>8||(!options.draft&&!value.workflows.length)) throw Error('Choose one to eight published workflows');
      const workflows=value.workflows.map(child=>{
        if(!object(child)) throw Error('Choose a published workflow');
        fields(child,['definition','version',...('inputs' in child?['inputs']:[])],id);
        if(typeof child.version!=='number'||!Number.isSafeInteger(child.version)||child.version<1) throw Error('Choose a published version');
        let inputs:InputMapping[]|undefined;
        if('inputs' in child){
          const identifier=(s:unknown)=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(s);
          if(!Array.isArray(child.inputs)||child.inputs.length>12)throw Error('Choose up to twelve child inputs.');
          inputs=child.inputs.map(entry=>{
            if(!object(entry)||!identifier(entry.to)||entry.from!==null&&!identifier(entry.from))throw Error('Choose valid parent and child questions.');
            fields(entry,['to','from'],'Child input');
            return {to:String(entry.to),from:entry.from===null?null:String(entry.from)};
          });
          if(new Set(inputs.map(i=>i.to)).size!==inputs.length)throw Error('Map each child question only once.');
        }
        return {definition:label(child.definition,'workflow'),version:child.version,...(inputs?{inputs}:{})};
      });
      if(new Set(workflows.map(c=>c.definition)).size!==workflows.length) throw Error('Choose each child workflow once');
      return {id,type,workflows};
    }
    case 'condition':{
      const operator=value.operator;
      if(operator!==undefined && (typeof operator!=='string'||!Object.hasOwn(comparisonNames,operator)))throw Error('Choose a supported comparison');
      fields(value,['id','type','question','equals','matchTarget',...(operator!==undefined?['operator']:[]),...('additional' in value?['additional']:[])],id);
      let additional:AdditionalConditions|undefined;
      if('additional' in value){
        additional=parseConditionGroup(value.additional,!!options.draft,1);
        if(conditionLeaves(additional).length>15)throw Error('Use up to sixteen comparisons in a condition.');
      }
      return {id,type,question:setting('question'),equals:setting('equals'),matchTarget:setting('matchTarget'),...(operator?{operator:operator as Comparison}:{}),...(additional?{additional}:{})};
    }
    case 'setValue':
      fields(value, ['id','type','key','value'], id);
      return { id, type, key: setting('key','the field name'), value: setting('value') };
    case 'issueReceipt':
      fields(value, ['id','type','scenario'], id);
      if (value.scenario !== 'normal' && value.scenario !== 'recovery-drill') throw new Error('Choose a local receiver behavior');
      return { id, type, scenario: value.scenario };
    case 'humanTask':
    case 'approval': {
      const names = ['id','type','assignee','instructions'];
      if(type==='humanTask'&&Object.hasOwn(value,'requireConfirmation')){
        names.push('requireConfirmation');if(typeof value.requireConfirmation!=='boolean')throw Error('Choose whether the requester must confirm completion.');
      }
      if(type==='humanTask'&&Object.hasOwn(value,'requiredSkills')){
        if(value.assignment!=='team')throw Error('Choose a team queue before requiring skills.');
        names.push('requiredSkills');
      }
      if (type === 'approval') names.push('onReject');
      if(type==='approval'&&Object.hasOwn(value,'voting')){
        names.push('voting');
        if(value.assignment!==undefined&&value.assignment!=='approvalGroup'||typeof value.voting!=='string'||!Object.hasOwn(votingRules,value.voting))
          throw Error('Choose a named first manager or an approval group and a voting rule.');
      }
      if (Object.hasOwn(value,'assignment')) names.push('assignment');
      if (type==='approval' && Object.hasOwn(value,'bypassWhen')) names.push('bypassWhen');
      if (Object.hasOwn(value,'deadline')) names.push('deadline');
      fields(value,names,id);
      const mode=value.assignment;
      if(mode!==undefined && !(type==='approval' && mode==='approvalGroup') && !(type==='humanTask' && mode==='triage') && mode!==(type==='approval'?'requesterManager':'team')) throw Error('Choose a valid assignment method');
      if(mode==='approvalGroup'&&!teamId.test(String(value.assignee)))throw Error('Choose an approval group.');
      if(mode==='team' && !(options.draft && value.assignee==='') && !teamId.test(String(value.assignee))) throw Error('Choose a team');
      if(mode==='requesterManager' && value.assignee!=='') throw Error('A reporting-line approval cannot have a fixed approver');
      const settings = { assignee:mode==='requesterManager' || mode==='triage'?'':setting('assignee'),instructions:setting('instructions') };
      let bypassWhen:ApprovalRule|undefined;
      if ('bypassWhen' in value) {
        const rule=value.bypassWhen;
        if(!object(rule)) throw Error('Choose an approval condition');
        fields(rule,['question','equals'],'Approval condition');
        const readRule=(key:string)=>options.draft && rule[key]===''?'':label(rule[key],key);
        bypassWhen={question:readRule('question'),equals:readRule('equals')};
      }
      const d = value.deadline;
      let deadline: Deadline | undefined;
      if (d !== undefined) {
        if (!object(d)) throw Error('Choose a deadline policy.');
        fields(d,['minutes','calendar','zone',...['opens','closes','holidays','extraShifts','hours','pauseOnReply','onTimeout'].filter(k=>Object.hasOwn(d,k))],'Deadline');
        if (typeof d.minutes!=='number' || !Number.isInteger(d.minutes) || d.minutes<1 || d.minutes>43200 ||
            (d.calendar!=='weekdays' && d.calendar!=='elapsed') || !deadlineZones.some(z=>z===d.zone))
          throw Error('Choose a valid deadline, calendar and time zone.');
        deadline = {minutes:d.minutes,calendar:d.calendar,zone:String(d.zone)};
        if(d.opens!==undefined||d.closes!==undefined){
          const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
          if(d.calendar!=='weekdays'||typeof d.opens!=='string'||typeof d.closes!=='string'||!clock.test(d.opens)||!clock.test(d.closes)||d.closes<=d.opens)
            throw Error('Choose a weekday shift that ends after it starts.');
          deadline.opens=d.opens;deadline.closes=d.closes;
        }
        if(d.onTimeout!==undefined){
          if(type!=='approval')throw Error('Only an approval can decline automatically at its deadline.');
          deadline.onTimeout=options.draft&&d.onTimeout===''?'':label(d.onTimeout,'the outcome if approval expires');
        }
        if(d.holidays!==undefined){
          if(d.calendar!=='weekdays'||!Array.isArray(d.holidays)||d.holidays.length>50||new Set(d.holidays).size!==d.holidays.length ||
            d.holidays.some(v=>typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))
            throw Error('Choose distinct holiday dates on a weekday calendar.');
          deadline.holidays=[...d.holidays].sort();
        }
        if(d.hours!==undefined||d.extraShifts!==undefined){
          if(d.calendar!=='weekdays')throw Error('Choose a working calendar for custom hours.');
          const shifts=(input:unknown,after=''):Shift[]=>{
            if(!Array.isArray(input)||input.length>(after?3:4))throw Error('Use at most four shifts in one day.');
            return input.map(v=>{
              if(!object(v))throw Error('Choose working hours.');
              fields(v,['opens','closes'],'Shift');
              const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
              if(typeof v.opens!=='string'||typeof v.closes!=='string'||!clock.test(v.opens)||!clock.test(v.closes)||
                v.opens<after||v.closes<=v.opens)throw Error('Enter non-overlapping shifts in time order within the same day.');
              after=v.closes;
              return {opens:v.opens,closes:v.closes};
            });
          };
          if(d.extraShifts!==undefined)deadline.extraShifts=shifts(d.extraShifts,deadline.closes??'17:00');
          if(d.hours!==undefined){
            if(!object(d.hours)||Object.keys(d.hours).length>57)throw Error('Check your calendar exceptions.');
            deadline.hours={};
            const keys=Object.keys(d.hours).sort();
            if(keys.filter(k=>k.length>1).length>50)throw Error('Use up to 50 date exceptions.');
            for(const key of keys){
              if(!/^[1-7]$/.test(key)&&(!isCalendarDate(key)||deadline.holidays?.includes(key)))throw Error('Choose a valid date that is not a holiday.');
              deadline.hours[key]=shifts(d.hours[key]);
            }
          }
          const minutes=(s:string)=>60*Number(s.slice(0,2))+Number(s.slice(3));
          const total=Array.from({length:7},(_,i)=>weeklyHours(deadline!,i+1)).flat()
            .reduce((n,s)=>n+minutes(s.closes)-minutes(s.opens),0);
          if(total<60)throw Error('Keep at least one hour of weekly working time on custom calendars.');
        }
        if(d.pauseOnReply!==undefined){if(type!=='humanTask'||typeof d.pauseOnReply!=='boolean')throw Error('Choose a provider task to pause on requester replies.');
          deadline.pauseOnReply=d.pauseOnReply;}
      }
      const policy = deadline ? {deadline} : {};
      return type === 'approval' ? {id,type,...settings,...policy,...(value.voting?{voting:value.voting as Voting}:{}),onReject:setting('onReject','the outcome if declined'),...(mode==='requesterManager'||mode==='approvalGroup'?{assignment:mode}:{}),...(bypassWhen?{bypassWhen}:{})} : {id,type,...settings,...policy,...(Object.hasOwn(value,'requiredSkills')?{requiredSkills:skillList(value.requiredSkills)}:{}),...(value.requireConfirmation===true?{requireConfirmation:true}:{}),...(mode==='team' || mode==='triage'?{assignment:mode}:{})};
    }
    case 'end':
      fields(value, ['id','type','outcome'], id);
      return { id, type, outcome: setting('outcome') };
    default: throw new Error(`Unsupported step at ${id}`);
  }
}

// The ordered path supplies fallthrough edges. Conditions can jump forward to a named step.
export function validate(input: unknown, options: {draft?:boolean} = {}) {
  if (!object(input)) throw new Error('Provide a workflow object');
  fields(input, ['nodes','edges'], 'Workflow');
  if (!Array.isArray(input.nodes) || input.nodes.length < 2 || input.nodes.length > maxWorkflowSteps) {
    throw new Error('Provide 2–' + maxWorkflowSteps + ' steps');
  }
  const steps = input.nodes.map(node => validateStep(node, {draft: options.draft === true, scopedFields: true}));
  const nodes = new Map(steps.map(node => [node.id, node]));
  if (nodes.size !== steps.length) throw new Error('Give each step a unique ID');
  const starts = steps.filter(node => node.type === 'start');
  if (starts.length !== 1) throw new Error('Provide exactly one start');
  if (!options.draft) {
    for(const step of steps) if(step.type==='approval' && step.bypassWhen && !starts[0].questions?.some(q=>!q.providerOnly&&q.id===step.bypassWhen?.question))
      throw Error('Choose an existing intake question for the approval condition');
  }
  if (!Array.isArray(input.edges) || input.edges.length !== nodes.size - 1) throw new Error('Connect the linear workflow');
  const next = new Map<string, string>();
  for (const edge of input.edges) {
    if (!object(edge)) throw new Error('Provide a connection object');
    fields(edge, ['from','to'], 'Connection');
    const from = label(edge.from, 'connection source');
    const to = label(edge.to, 'connection target');
    if (!nodes.has(from) || !nodes.has(to)) throw new Error('Connection references a missing step');
    if (next.has(from)) throw new Error(`Multiple exits at ${from}`);
    next.set(from, to);
  }
  const visited = new Set<string>();
  let id: string | undefined = starts[0].id;
  while (id !== undefined) {
    if (visited.has(id)) throw new Error(`Cycle at ${id}`);
    visited.add(id);
    if ((nodes.get(id)!.type === 'end') === next.has(id)) throw new Error(`Invalid exit at ${id}`);
    id = next.get(id);
  }
  if (visited.size !== nodes.size) throw new Error('Some steps are unreachable from the start');
  if(!options.draft){
    const path=[...visited];
    for(const step of steps) if(step.type==='condition'){
      for(const rule of [step,...conditionLeaves(step.additional)]){
        const question=starts[0].questions?.find(q=>q.id===rule.question);
        if(!question)throw Error('Choose an existing question for the condition');
        if(question.providerOnly)throw Error('Restricted answers cannot control routing.');
        if(rule.operator&&!comparisonsFor(question).includes(rule.operator))throw Error('Choose a comparison supported by the intake question');
        if((rule.operator==='before'||rule.operator==='after')&&!isCalendarDate(rule.equals))throw Error('Choose a valid comparison date');
      }
      if(path.indexOf(step.matchTarget)<=path.indexOf(step.id)+1) throw Error('Choose a match destination beyond the next step');
    }
  }
  return { start: starts[0].id, nodes, next };
}
