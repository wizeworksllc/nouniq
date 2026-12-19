import type {Definition,Step} from './definition.ts';
import type {Question} from './intake.ts';

export const onboardingTeams=['People operations','IT','Facilities'] as const;
export type OnboardingSettings={name:string;owners:string[];manager:string};
export function onboardingWorkflows({name,owners,manager}:OnboardingSettings){
  function graph(steps:Step[]):Definition{return {nodes:steps,edges:steps.slice(1).map((next,i)=>({from:steps[i].id,to:next.id}))};}
  const employee:Question={id:'employee',label:'Employee name',required:true};
  const date:Question={id:'startDate',label:'Start date',kind:'date',required:true};
  const instructions=['Complete the new employee paperwork.','Prepare the employee account and equipment.','Prepare the workspace and building access.'];
  const children=onboardingTeams.map((team,i)=>{
    const owner=owners[i],assignedTeam=owner.startsWith('team/');
    return {name:name+' · '+team,graph:graph([
      {id:'start',type:'start',questions:[employee,date]},
      {id:'prepare',type:'humanTask',instructions:instructions[i],assignee:owner.slice(owner.indexOf('/')+1),...(assignedTeam?{assignment:'team' as const}:{})},
      {id:'done',type:'end',outcome:team+' ready'}
    ])};
  });
  return [...children,{name,graph:graph([
    {id:'start',type:'start',summary:'Coordinate employee onboarding across people operations, IT and facilities.',
      searchPhrases:'new hire\nnew employee\nfirst day',questions:[{...employee,id:'newHire'},{...date,id:'firstDay'}]},
    {id:'departments',type:'children',workflows:children.map(c=>({definition:c.name,version:1,inputs:[{to:'employee',from:'newHire'},{to:'startDate',from:'firstDay'}]}))},
    {id:'readiness',type:'approval',assignee:manager==='reporting'?'':manager, ...(manager==='reporting'?{assignment:'requesterManager' as const}:{}),
      instructions:'Confirm the employee is ready to start.',onReject:'Manager declined onboarding readiness'},
    {id:'update',type:'notify',message:'Your manager confirmed that onboarding is complete.'},
    {id:'done',type:'end',outcome:'Employee ready to start'}
  ])}];
}
