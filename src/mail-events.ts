// The words of an email say what happened and never what somebody wrote, because other people can see a subject line.
export const mailSubjects:Record<string,string> = {
  'run.cancelled':'Your request is closed','withdrawal.requested':'Should this request stop? You decide','withdrawal.declined':'Your request goes on',
  'provider.message':'Somebody wrote to you about your request','requester.message':'The person who asked wrote to you',
  'task.unrouted':'Nobody has this request. Pick a person','approval.unrouted':'Nobody can say yes to this request. Pick a manager','task.queued':'Your team can take a new job',
  'requester.update':'News about your request','run.started':'We have your request','information.requested':'We have a question for you',
  'information.reminded':'We still wait for your answer','information.withdrawn':'You do not need to answer our question anymore',
  'provisioning.unavailable':'We could not give you the access',
  'approval.timed_out':'Nobody answered in time, so your request was declined',
  'approval.approved':'A manager said yes','approval.rejected':'A manager said no','run.completed':'Your request is done',
  'task.opened':'You have a new job','task.reassigned':'A job moved to you',
  'approval.requested':'You have something to decide','information.received':'The person who asked answered you',
  'task.escalated':'A job is late'
};
export type MailClaim = { portal?:string|null;domain?:string|null;workspace?:string|null;site?:string|null; id:string; lease:string; recipient_email:string|null;question?:string|null;confirmation?:boolean|null; required_role:string; event:string;
  definition:string; run:string; tenant:string };

export function notificationView(event:string){
  if(event==='task.queued')return 'Team queue';
  if(event==='withdrawal.requested')return 'Withdrawal review';
  return '';
}
