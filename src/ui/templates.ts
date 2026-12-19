import type { Step } from '../definition.ts';

type Template = {
  name: string; summary: string; phrases: string[]; questions: string[]; tasks: string[]; outcome: string;
  approval?: { instructions: string; onReject: string };
};

export const templates: Template[] = [
  { name:'Monitoring incident',summary:'Investigate an external alert and wait for the monitor to confirm recovery.',
    phrases:['monitoring alert','service health','system unavailable'],questions:['Which monitor raised the alert?','What symptoms did it report?'],
    tasks:['Investigate the alert and record the response.'],outcome:'Monitor recovery confirmed' },
  { name:'Routed software access', summary:'Request the standard software bundle or send another application to your manager for approval.',
    phrases:['approved software bundle','restricted application'],questions:['Which application do you need? Enter Standard bundle for the pre-approved bundle.'],
    approval:{instructions:'Review the requested application.',onReject:'Application access declined by manager'},
    tasks:['Grant the requested access and verify it with the employee.'],outcome:'Software access verified' },
  { name: 'Report an issue', questions: ['What is happening?', 'Who or what is affected?'],
    summary: 'Get help investigating something that stopped working.', phrases: ['something is broken', 'service outage', 'error message'],
    tasks: ['Investigate the issue and verify the fix with the requester.'], outcome: 'Issue resolved' },
  { name: 'Request software', questions: ['Which software do you need?', 'What work will it support?'],
    summary: 'Ask for an application or license you need for work.', phrases: ['install an app', 'software license', 'application access'],
    approval: { instructions: 'Review the software and business need.', onReject: 'Software request declined' },
    tasks: ['Grant access and verify that the requester can use the software.'], outcome: 'Software access confirmed' },
  { name: 'Request equipment', questions: ['What equipment do you need?', 'Where should it be delivered?'],
    summary: 'Have equipment prepared and delivered to your work location.', phrases: ['I need a laptop', 'external monitor', 'replacement keyboard'],
    tasks: ['Prepare the requested equipment.', 'Confirm receipt with the requester.'], outcome: 'Equipment delivered' },
  { name: 'Onboard employee', questions: ['Who is joining?', 'When do they start?'],
    summary: 'Arrange accounts and equipment for a new colleague.', phrases: ['new hire', 'someone is joining', 'new starter'],
    tasks: ['Prepare the accounts and equipment.', 'Confirm readiness with the hiring manager.'], outcome: 'Onboarding readiness confirmed' },
  { name: 'Facilities repair', questions: ['Where is the repair needed?', 'What needs attention?'],
    summary: 'Have a problem with your work location inspected and repaired.', phrases: ['leaking tap', 'broken door', 'office maintenance'],
    tasks: ['Inspect the location and arrange the repair.', 'Verify the repair at the location.'], outcome: 'Repair verified' },
];

export function templateSteps(template: Template, provider: string): Step[] {
  const steps: Step[] = [{ id: 'start', type: 'start', summary: template.summary,
    searchPhrases: template.phrases.join('\n'), questions: template.questions.map((label, i) =>
    ({ id: 'q' + (i + 1), label, required: true })) }];
  if (template.approval) steps.push({ id: 'review', type: 'approval', assignee: '', ...template.approval });
  template.tasks.forEach((instructions, i) => steps.push({ id: 'task' + (i+1), type: 'humanTask', assignee: provider, instructions,...(template.name==='Report an issue'?{requireConfirmation:true}:{}) }));
  steps.push({ id: 'end', type: 'end', outcome: template.outcome });
  if(template.name==='Monitoring incident')steps.splice(steps.length-1,0,{id:'resolution',type:'signal',name:'Resolved'});
  if(template.name==='Routed software access'){
    steps.splice(1,0,{id:'route',type:'condition',question:'q1',equals:'Standard bundle',matchTarget:'task1'});
    for(const step of steps){
      if(step.type==='approval') step.assignment='requesterManager';
      if(step.type==='humanTask'){step.assignment='team';step.assignee='';}
    }
  }
  return steps;
}
