import { votingRules,validate, validateStep, type Definition } from '../definition.ts';
import type { Person } from './common.tsx';

export type BuilderIssue = { target: 'name' | 'graph'; message: string }
  | { target: 'step'; stepId: string; message: string };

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
