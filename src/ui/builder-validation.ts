import { votingRules,validate, validateStep, type Definition } from '../definition.ts';
import type { Person } from './common.tsx';

export type BuilderIssue = { target: 'name' | 'graph'; message: string }
  | { target: 'step'; stepId: string; message: string };

// The checks are the same as on the server. A person reads them in plain words.
const plain: [RegExp, string][] = [
  [/^Choose a workspace provider/, 'Pick the person who does this.'],
  [/^Choose a workspace manager/, 'Pick the person who says yes or no.'],
  [/^Select an active group/, 'This group has too few managers. Pick a different group.'],
  [/^Choose an approval group/, 'Pick a group.'],
  [/^Choose a team( queue.*)?$/, 'Pick a team.'],
  [/^Supply 1–256 text characters/, 'Something is empty here. Open this step and fill it in.'],
  [/^Enter an Entra group object ID/, 'Write the number of the Microsoft group.'],
  [/^Choose one to eight published workflows/, 'Pick the workflows that start here.'],
  [/^Choose (an approval condition|an existing intake question|a question and comparison|a supported comparison)/, 'Pick a question and its answer.'],
  [/^Keep at least one hour/, 'Keep one working hour a week or more.'],
];
export const plainIssue = (message: string) => plain.find(([words]) => words.test(message))?.[1] ?? message;

export function checkDraft(title: string, graph: Definition, people: Person[],groups?:{id:string;members:string[];retired?:boolean}[]): BuilderIssue[] {
  const issues: BuilderIssue[] = [];
  if (!title.trim()) issues.push({ target: 'name', message: 'Enter a workflow name.' });
  for (const step of graph.nodes) {
    if (step.type === 'approval' || step.type === 'humanTask') {
      const role = step.type === 'approval' ? 'manager' : 'provider';
      if(step.type==='approval'&&step.assignment==='approvalGroup'&&groups){
        const required=step.voting?votingRules[step.voting].size:1;
        if((groups.find(g=>g.id===step.assignee&&!g.retired)?.members.length??0)<required)
          issues.push({target:'step',stepId:step.id,message:'Select an active group with at least '+required+' eligible managers.'});
      }
      if (!step.assignment && !people.some(p => p.actor === step.assignee && p.roles.includes(role))) {
        issues.push({ target: 'step', stepId: step.id, message: 'Choose a workspace ' + role + ' for this step.' });
        continue;
      }
    }
    try {
      validateStep(step);
    } catch (error) {
      issues.push({ target: 'step', stepId: step.id, message: (error as Error).message });
    }
  }
  // Structural validation expects fully configured steps.
  if (!issues.some(issue => issue.target === 'step')) {
    try { validate(graph); }
    catch (error) { issues.push({ target: 'graph', message: (error as Error).message }); }
  }
  return issues;
}
