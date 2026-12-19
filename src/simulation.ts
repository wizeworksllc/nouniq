import { voteOutcome,matchesCondition,matchesIntakeAnswer,type Step } from './definition.ts';

export type TestChoice = { votes?:('approve'|'decline')[];confirmation?:'confirmed'|'needs_work';action?:'complete'|'approve'|'decline'|'retry'; deadlinePassed?:boolean; external?:'manual'|'retry-confirmed'|'launch-blocked'|'dispatch-paused'|'missing-identity'|'access-denied'|'unconfirmed'; declinedChild?:string; resumed?:boolean };
type TestEvent = { node:string; label:string; detail:string };
type TestResult = {
  trace:TestEvent[];
  facts:Map<string,string>;
  status:'waiting'|'blocked'|'completed'|'declined';
  current:Step;
  outcome?:string;
};

/** Projects the validated execution path using only decisions from this test run. */
export function simulate(steps:Step[],choices:ReadonlyMap<string,TestChoice>,answers:{id:string;value:string}[]=[]):TestResult {
  const trace:TestEvent[]=[];
  const facts=new Map<string,string>();
  for(let index=0;index<steps.length;index++){
    const step=steps[index];
    const choice=choices.get(step.id);
    const record=(label:string,detail:string)=>trace.push({node:step.id,label,detail});
    switch(step.type){
      case 'entraGroup': {
        if(choice?.external==='dispatch-paused'){
          record('Directory dispatch paused','The request stays queued until an administrator resumes dispatch.');
          if(!choice.resumed)return {trace,facts,status:'waiting',current:step};
          record('Dispatch resumed','The queued verification can now proceed.');
        }
        const reasons={
          manual:'The connector requires manual verification.',
          'missing-identity':'The requester has no mapped Entra identity.',
          'access-denied':'The directory denied the connection permission to grant membership.',
          unconfirmed:'The directory did not confirm membership before automatic retries ended.'
        };
        const scenario=choice?.external;
        if(scenario&&Object.hasOwn(reasons,scenario)){
          record('Directory verification unavailable',reasons[scenario as keyof typeof reasons]);
          record('Provider verification required','Directory access requires manual verification by the fallback provider or triage.');
          if(choice?.action==='decline'){
            const outcome='Access could not be granted';
            record('Manual verification unsuccessful',outcome);
            return {trace,facts,status:'declined',current:step,outcome};
          }
          if(choice?.action!=='complete')return {trace,facts,status:'waiting',current:step};
          record('Manual verification completed','The provider recorded completion of the fallback task.');
        }else{
          if(choice?.external==='retry-confirmed')record('Directory retry','A transient directory error delayed verification.');
          record('Group membership verified','Simulated membership in '+step.group);
        }
        break;
      }
      case 'notify': record('Requester notified',step.message);break;
      case 'delay': case 'signal': case 'children':
        if(step.type==='children' && choice?.external==='launch-blocked'){
          record('Child launch blocked','The child workflows could not start together.');
          if(choice.action!=='retry')return {trace,facts,status:'blocked',current:step};
          record('Child workflows retried','The operator retried launch after resolving the problem.');
        }
        record('Waiting',step.type==='delay'?step.minutes+' minutes':step.type==='signal'?step.name:step.workflows.map(c=>c.definition+' v'+c.version).join(', '));
        if(choice?.action!=='complete' && !(step.type==='children'&&choice?.action==='retry'&&choice.resumed))return {trace,facts,status:'waiting',current:step};
        if(step.type==='children' && step.workflows.some(w=>w.definition===choice?.declinedChild)){
          const outcome='Declined in '+choice!.declinedChild;
          record('Related work declined',outcome);
          return {trace,facts,status:'declined',current:step,outcome};
        }
        record('Resumed','The simulated wait completed.');break;
      case 'start':
        record('Request received','Sample intake accepted.');
        break;
      case 'condition': {
        const matched=matchesCondition(step,answers);
        if(matched){
          const target=steps.findIndex(s=>s.id===step.matchTarget);
          if(target<=index) throw Error('Choose a later match destination');
          index=target-1;
        }
        record(matched?'Matched':'Otherwise',matched?'Continue at '+step.matchTarget:'Continue at the next step.');
        break;
      }
      case 'setValue':
        facts.set(step.key,step.value);
        record('Value recorded',step.key+' = '+step.value);
        break;
      case 'issueReceipt':
        if(step.scenario==='recovery-drill'){
          record('Receipt blocked','Three simulated attempts ended without confirmation.');
          if(choice?.action!=='retry') return {trace,facts,status:'blocked',current:step};
          record('Delivery retried','The same receipt is used for this retry.');
        }
        record('Receipt confirmed','The simulated receiver confirmed delivery.');
        break;
      case 'approval':
      case 'humanTask': {
        if(step.type==='approval' && matchesIntakeAnswer(step.bypassWhen,answers)){record('Approval bypassed','The sample answer matched the configured exception.');break;}
        const approval=step.type==='approval';
        record(approval?'Approval requested':'Task assigned',step.instructions);
        if(step.type==='approval'&&step.deadline?.onTimeout&&choice?.deadlinePassed){
          record('Approval deadline passed',step.deadline.onTimeout);
          return {trace,facts,status:'declined',current:step,outcome:step.deadline.onTimeout};
        }
        if(step.deadline && choice?.deadlinePassed) record('Deadline escalated','The step is still assigned. A live escalation would notify workspace managers.');
        if(step.type==='approval'&&step.voting){
          let yes=0,cast=0;
          for(const vote of choice?.votes??[]){
            cast++;
            if(vote==='approve')yes++;
            record('Manager vote '+cast,vote==='approve'?'In favor':'Against');
            if(voteOutcome(step.voting,yes,cast))break;
          }
          const result=voteOutcome(step.voting,yes,cast);
          if(!result)return {trace,facts,status:'waiting',current:step};
          if(result==='rejected'){
            record('Approval declined',step.onReject);
            return {trace,facts,status:'declined',current:step,outcome:step.onReject};
          }
          record('Approval granted',step.instructions);
          break;
        }
        if(step.type==='approval' && choice?.action==='decline'){
          record('Approval declined',step.onReject);
          return {trace,facts,status:'declined',current:step,outcome:step.onReject};
        }
        if(step.type==='humanTask'&&step.requireConfirmation){
          if(choice?.confirmation!=='confirmed'){
            record(choice?.confirmation==='needs_work'?'More work requested':'Awaiting requester confirmation',step.instructions);
            return {trace,facts,status:'waiting',current:step};
          }
          record('Resolution confirmed','The simulated requester accepted the resolution.');
        }
        if(choice?.action!==(approval?'approve':'complete')) return {trace,facts,status:'waiting',current:step};
        record(approval?'Approval granted':'Task completed',step.instructions);
        break;
      }
      case 'end':
        record('Workflow completed',step.outcome);
        return {trace,facts,status:'completed',current:step,outcome:step.outcome};
    }
  }
  throw Error('The test path must reach an outcome.');
}
