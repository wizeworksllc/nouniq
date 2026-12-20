import type {Definition,Step} from './definition.ts';
import type {Question} from './intake.ts';

// What people can ask for on the first day. The person who makes the workspace picks some of these.
// Each one is a short workflow: a few questions, one job for the person who made the workspace, done.
type First={key:string;name:string;summary:string;words:string[];questions:Question[];job:string;done:string;confirm?:boolean};
const ask=(id:string,label:string,more:Partial<Question>={}):Question=>({id,label,required:true,...more});
export const firstWorkflows:First[]=[
  {key:'laptop',name:'A laptop or phone',summary:'Get a laptop, a phone or a monitor for your work.',words:['new laptop','new phone','my computer is slow','monitor'],
    questions:[ask('what','What do you need?'),ask('why','What do you need it for?',{required:false}),ask('where','Where should it go?')],job:'Get it ready and bring it to the person.',done:'It is there, and it works.',confirm:true},
  {key:'app',name:'Access to an app',summary:'Get into an app that you need for your work.',words:['new account','permission','license','I cannot get in'],
    questions:[ask('which','Which app?'),ask('why','What do you need it for?')],job:'Give access. Check that the person can open the app.',done:'The app opens.',confirm:true},
  {key:'repair',name:'A repair in a room',summary:'Tell us what is broken in a room or a building.',words:['broken','leak','light','door','too cold'],
    questions:[ask('where','Which room?'),ask('what','What is broken?')],job:'Look at it and repair it.',done:'It is repaired.',confirm:true},
  {key:'colleague',name:'A new colleague',summary:'Get things ready for a person who starts.',words:['new hire','somebody new starts','first day'],
    questions:[ask('who','Who starts?'),ask('when','When is the first day?',{kind:'date'}),ask('what','What does this person need?')],job:'Get the account, the desk and the tools ready for the first day.',done:'All is ready for the first day.'},
  {key:'supplies',name:'Office supplies',summary:'Paper, pens, coffee and other small things.',words:['paper','pens','coffee','toner'],
    questions:[ask('what','What do you need?'),ask('where','Where should it go?')],job:'Order it and bring it.',done:'It is there.'},
  {key:'parking',name:'A parking spot',summary:'Keep a parking spot for you or for a visitor.',words:['car','visitor','park'],
    questions:[ask('when','Which day?',{kind:'date'}),ask('plate','What is on the number plate?')],job:'Keep a spot free and tell the person where it is.',done:'The spot is yours.'}
];
export const isFirst=(v:unknown):v is string[]=>Array.isArray(v)&&v.length<=firstWorkflows.length&&new Set(v).size===v.length&&v.every(k=>firstWorkflows.some(f=>f.key===k));
export function firstGraph(f:First,worker:string):Definition{
  const nodes:Step[]=[{id:'start',type:'start',summary:f.summary,searchPhrases:f.words.join('\n'),questions:f.questions},
    {id:'task1',type:'humanTask',assignee:worker,instructions:f.job,...(f.confirm?{requireConfirmation:true}:{})},{id:'end',type:'end',outcome:f.done}];
  return {nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
}
