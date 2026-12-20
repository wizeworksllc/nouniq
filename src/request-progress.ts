// What a person who asked for something reads about each step. Plain words, and nothing that is private to the team.
export const requestStages: Record<string,string> = {
  'run.started':'We have your request','run.completed':'The request is closed','run.cancelled':'A manager closed the request',
  'task.opened':'Somebody has the job','task.reassigned':'Somebody else has the job now','task.completed':'The job is done','task.queued':'The job waits for a free person','task.claimed':'Somebody took the job',
  'task.released':'The job is back with the team','task.unrouted':'A manager picks who does it','task.escalated':'It is late. The managers know',
  'approval.requested':'Somebody must say yes or no','approval.approved':'The answer is yes','approval.rejected':'The answer is no','approval.delegated':'Somebody else decides now','approval.bypassed':'This needs no yes',
  'approval.unrouted':'We look for a manager who can decide','approval.timed_out':'Nobody answered in time, so the request stopped',
  'information.requested':'We asked you something','information.received':'You answered','information.reminded':'We asked you again','information.withdrawn':'We do not need the answer anymore',
  'provider.message':'We wrote to you','requester.message':'You wrote to us','requester.update':'There is news',
  'resolution.proposed':'We asked you if it works','resolution.confirmed':'You said that it works','resolution.needs_work':'You said that it does not work yet',
  'withdrawal.requested':'You asked to cancel','withdrawal.declined':'A manager looked, and the request goes on',
  'condition.matched':'The rules picked the way','condition.otherwise':'It went the normal way',
  'timer.started':'It waits for the right time','timer.rescheduled':'The time changed','timer.resumed':'The wait is over','signal.waiting':'It waits for an answer from another system','signal.received':'The other system answered',
  'children.started':'Other work started for this request','children.completed':'The other work is done','children.declined':'Some of the other work stopped','children.blocked':'Some of the other work could not start',
  'provisioning.queued':'We check your access','provisioning.confirmed':'You have the access','provisioning.manual':'A person checks your access by hand','provisioning.unavailable':'We could not give you the access',
  'delivery.queued':'We asked for a receipt','delivery.confirmed':'We have the receipt','delivery.blocked':'The receipt did not come yet',
  'equipment.issued':'You got a thing','equipment.returned':'The thing is back','equipment.return_requested':'You want to give a thing back','equipment.terms_schedule':'There is a day to give it back','equipment.terms_extend':'You asked for more time',
  'equipment.terms_withdraw':'You do not need more time','equipment.terms_approve':'You have more time','equipment.terms_decline':'There is no more time',
  'source.event_linked':'The same report came again','source.false_alarm_reported':'Maybe this is a false alarm. A manager looks','source.false_alarm_confirmed':'It was a false alarm'
};
