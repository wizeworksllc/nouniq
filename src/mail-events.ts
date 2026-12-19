export const mailSubjects:Record<string,string> = {
  'run.cancelled':'Request closed after review','withdrawal.requested':'Withdrawal needs review','withdrawal.declined':'Withdrawal declined',
  'provider.message':'Your provider sent an update','requester.message':'New message from the requester',
  'task.unrouted':'A request needs a provider','approval.unrouted':'A request needs an approver','task.queued':'Your team has a task to claim',
  'requester.update':'Workflow update','run.started':'Request received','information.requested':'Your provider has a question',
  'information.reminded':'Reminder about your open request','information.withdrawn':'Your provider no longer needs a reply',
  'provisioning.unavailable':'Software access could not be granted',
  'approval.timed_out':'Request declined at the approval deadline',
  'approval.approved':'Request approved','approval.rejected':'Request declined','run.completed':'Request completed',
  'task.opened':'A task is assigned to you','task.reassigned':'A task was transferred to you',
  'approval.requested':'Your approval is needed','information.received':'The requester replied',
  'task.escalated':'An open task passed its deadline'
};
export type MailClaim = { portal?:string|null;domain?:string|null; id:string; lease:string; recipient_email:string|null;question?:string|null;confirmation?:boolean|null; required_role:string; event:string;
  definition:string; run:string; tenant:string };

export function notificationView(event:string){
  if(event==='task.queued')return 'Team queue';
  if(event==='withdrawal.requested')return 'Withdrawal review';
  return '';
}
