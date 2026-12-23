import type {Badge,Help,Letter} from './email.ts';
import type {Invited} from './kernel.ts';
import {addressSubjects,mailSubjects,type MailClaim} from './mail-events.ts';

// The words of each NounIQ email. src/email.ts draws them.
// A subject and a preview say what happened, never what somebody wrote, because other people can see them.

const badges:Record<string,Badge>={
  'information.requested':'question-note','information.reminded':'question-note','approval.requested':'question-note','withdrawal.requested':'question-note',
  'task.opened':'job-mist','task.reassigned':'job-mist','task.queued':'job-mist',
  'task.escalated':'clock-alarm','agent.draft_submitted':'question-note','task.unrouted':'alert-note','approval.unrouted':'alert-note',
  'approval.timed_out':'alert-alarm','provisioning.unavailable':'alert-alarm','approval.rejected':'stop-alarm','run.cancelled':'stop-alarm',
  'approval.approved':'check-calm','run.completed':'check-calm','run.started':'check-calm','information.received':'check-calm',
  'information.withdrawn':'check-calm','withdrawal.declined':'check-calm',
  'provider.message':'chat-mist','requester.message':'chat-mist','requester.update':'chat-mist'
};
const leads:Record<string,string>={
  'information.requested':'One question stops your request. Answer it, and the team can go on.',
  'information.reminded':'Your request still waits for one answer. Answer it, and the team can go on.',
  'information.withdrawn':'The team found the answer. You do not need to do anything.',
  'information.received':'The person who asked answered your question. The job can go on.',
  'approval.requested':'A request waits for your yes or no. Open it to see what it asks for.',
  'approval.approved':'Your request can go on to the next step.',
  'approval.rejected':'Open your request to see the reason and what you can do now.',
  'approval.timed_out':'Nobody answered before the deadline. You can ask again.',
  'approval.unrouted':'No manager can say yes to this request. Pick one, and the request goes on.',
  'task.opened':'A new job is in your list. Open it to see what to do.',
  'task.reassigned':'Somebody gave this job to you. Open it to see what to do.',
  'task.queued':'A new job is in your team queue. Anybody on the team can take it.',
  'task.escalated':'This job is past its due time. Open it to see what is next.',
  'task.unrouted':'Nobody has this request. Pick a person, and the request goes on.',
  'agent.draft_submitted':'An agent wants to say something or finish a job. Read it first. Nobody else can see it yet.',
  'run.started':'Your request is in. We tell you when something changes.',
  'run.completed':'Everything in your request is done.',
  'run.cancelled':'Your request is closed. Open it to see why.',
  'provider.message':'Open your request to read the message and answer.',
  'requester.message':'Open the job to read the message and answer.',
  'requester.update':'Something changed in your request. Open it to see what.',
  'provisioning.unavailable':'We could not give you the access. Open your request to see why and what is next.',
  'withdrawal.requested':'The person who asked wants to stop this request. You decide.',
  'withdrawal.declined':'Your request does not stop. The team goes on with it.'
};
const buttons:Record<string,string>={
  'information.requested':'Answer the question','information.reminded':'Answer the question','approval.requested':'Decide',
  'approval.unrouted':'Pick a manager','task.unrouted':'Pick a person','withdrawal.requested':'Decide','agent.draft_submitted':'Read the draft',
  'task.opened':'Open the job','task.reassigned':'Open the job','task.queued':'Open the queue','task.escalated':'Open the job','requester.message':'Open the job'
};
const labels:Record<string,string>={initiator:'Your request',provider:'Your job',manager:'To decide',designer:'Workflow'};
const parts:Record<string,string>={initiator:'You asked',provider:'You do it',manager:'You decide',designer:'You build it'};

export const nounHelp=(origin:string):Help[]=>[
  {icon:'map',title:'NounIQ guides',text:'How to answer, give back and follow a request.',href:origin+'/docs'},
  {icon:'pulse',title:'Is NounIQ slow?',text:'See if something is down right now.',href:origin+'/status'}];
const customerHelp=(origin:string,site:string,page:string):Help[]=>[
  {icon:'chat',title:'Ask the '+site+' team',text:'Write on the support page. The team answers there.',href:page},
  {icon:'shield',title:'Your data',text:'How NounIQ keeps your questions safe.',href:origin+'/security'},
  {icon:'pulse',title:'Is the page down?',text:'See if something is down right now.',href:origin+'/status'}];

// A notice to a person in a workspace.
export function noticeLetter(claim:MailClaim,origin:string,link:string):Letter{
  const title=claim.confirmation?'Does it work now? Please tell us':mailSubjects[claim.event]??'News about your request';
  const workspace=claim.workspace||'Your company';
  const place=(view:string)=>{
    const u=new URL('/workspace',origin);
    u.searchParams.set('workspace',claim.tenant);u.searchParams.set('role',claim.required_role);u.searchParams.set('view',view);
    return u.href;
  };
  return {
    subject:title,preview:claim.confirmation?'Tell us if your request is really done.':leads[claim.event]??'Open NounIQ to see what changed.',
    team:workspace,badge:claim.confirmation?'question-note':badges[claim.event]??'chat-mist',headline:title,
    lead:claim.confirmation?'The team says your request is done. Tell us if it works, or if something is still wrong.':leads[claim.event]??'Open NounIQ to see what changed.',
    card:{label:labels[claim.required_role]??'Request',title:claim.definition??'',
      facts:[{label:'Number',value:(claim.run??'').slice(0,8),mono:true},{label:'Your part',value:parts[claim.required_role]??'You follow it'}],
      ...(claim.question?{note:{label:'The question',text:claim.question}}:{})},
    button:{label:claim.confirmation?'Tell us':buttons[claim.event]??'Open the request',href:link},
    help:[{icon:'book',title:workspace+' help',text:'Answers from the teams in your own company.',href:place(claim.required_role==='initiator'?'Help':'Guides')},...nounHelp(origin)],
    footer:[{text:workspace+' uses NounIQ for its requests.'},{text:'Too many emails?',link:{label:'Choose your emails',href:place('You')}}]
  };
}

// A notice to a person without an account, about a request that somebody made for them (ADR-042).
export function personLetter(claim:MailClaim,origin:string,link:string):Letter{
  const title=claim.confirmation?'Does it work now? Please tell us':claim.event==='run.started'&&claim.asked_by?'We have a request for you':mailSubjects[claim.event]??'News about your request';
  const workspace=claim.workspace||'Your company',from=claim.asked_by??'Somebody at '+workspace,asks=claim.confirmation||!!claim.question;
  return {
    subject:title,preview:claim.confirmation?'Tell us if your request is really done.':claim.event==='run.started'?'Somebody asked for something for you.':leads[claim.event]??'Open the page to see what changed.',
    team:workspace,badge:claim.confirmation?'question-note':badges[claim.event]??'chat-mist',headline:title,
    lead:claim.confirmation?'The team says that it is done. Tell us if it works, or if something is still wrong.':claim.event==='run.started'?from+' asked for this for you. We tell you when something changes.':leads[claim.event]??'Open the page to see what changed.',
    card:{label:'Your request',title:claim.definition??'',facts:[{label:'Number',value:(claim.run??'').slice(0,8),mono:true},{label:'Asked by',value:from}],
      ...(claim.question?{note:{label:'The question',text:claim.question}}:{})},
    button:{label:claim.confirmation?'Tell us':asks?'Answer the question':'See your request',href:link},
    aside:{title:'You need no account',text:'The button opens your request. It works for 30 days. Do not forward this email: anybody with the link can answer for you.'},
    footer:[{text:workspace+' uses NounIQ for its requests.'},{text:'Too many emails? You can stop them on the page of your request.'}]
  };
}

// A notice to a customer of a support page. The customer signs in on the page with a code.
export function customerLetter(claim:MailClaim,origin:string,page:string):Letter{
  const title=claim.confirmation?'Does it work now? Please tell us':mailSubjects[claim.event]??'News about your question';
  const site=claim.site||'The support team';
  return {
    subject:title,preview:'Open your question on the support page to read it.',team:site,badge:claim.confirmation?'question-note':'chat-mist',
    headline:title,lead:'Open your question on the support page. We send you a code first, so nobody else can read it.',
    card:{label:'Your question',facts:[{label:'Number',value:(claim.run??'').slice(0,8),mono:true},{label:'Where',value:'Support page'}]},
    button:{label:'Open your question',href:page},help:customerHelp(origin,site,page),
    footer:[{text:site+' answers its customers with NounIQ.'},{text:'You get this email because you asked a question on the support page.'}]
  };
}

// To the admins of a workspace when its own address (ADR-031) is live or stuck.
export function addressLetter(claim:MailClaim,origin:string):Letter{
  const live=claim.event==='portal.address_live',host=claim.hostname??'',workspace=claim.workspace||'Your company';
  const settings=new URL('/workspace',origin);
  for(const [k,v] of Object.entries({workspace:claim.tenant,role:'designer',view:'Administration',q:'Portal'}))settings.searchParams.set(k,v);
  const you=new URL(settings);you.searchParams.set('view','You');you.searchParams.delete('q');
  const title=addressSubjects[claim.event]??'News about your own address';
  return {
    subject:title,preview:live?'Customers can open your support page at '+host+'.':'We could not connect '+host+'. Open the settings to see why.',
    team:workspace,badge:live?'check-calm':'alert-alarm',headline:title,
    lead:live?'Customers can open your support page at your own address now.':'We could not connect your own address. Open the settings to see why and try again.',
    card:{label:'Your support page',title:host,
      facts:[{label:'State',value:live?'Live':'Stuck',tone:live?'good':'bad'},{label:'Your part',value:'You set it up'}],
      ...(!live&&claim.problem?{note:{label:'Why',text:claim.problem}}:{})},
    button:live?{label:'Open the page',href:'https://'+host+'/'}:{label:'Open the settings',href:settings.href},
    help:[{icon:'book',title:'Use your own address',text:'The steps, and what to do when it is stuck.',href:origin+'/docs#domain'},
      {icon:'map',title:'Support page settings',text:'Change the page, the address and the color.',href:settings.href},
      {icon:'pulse',title:'Is NounIQ slow?',text:'See if something is down right now.',href:origin+'/status'}],
    footer:[{text:'You get this email because you set up the support page of '+workspace+'.'},{text:'Too many emails?',link:{label:'Choose your emails',href:you.href}}]
  };
}

// The sign-in code for a support page.
export function codeLetter(code:string,origin:string,site:string,page:string):Letter{
  return {
    subject:'Your code for the support page',preview:'Type it on the support page to see your questions.',team:site,badge:'key-calm',
    headline:'Your code for the support page',lead:'Type it on the support page to see your questions and our answers.',
    // The code stays in one piece, so a copy and paste works.
    card:{label:'Your code',code,
      facts:[{label:'Works for',value:'10 minutes'},{label:'Use it',value:'One time'}]},
    button:{label:'Open the page',href:page},
    aside:{title:'Not you?',text:'You can ignore this email. Nobody can open your questions without the code. Do not give it to anybody.'},
    help:customerHelp(origin,site,page),
    footer:[{text:site+' answers its customers with NounIQ.'},{text:'You get this email because someone asked for a code with your address.'}]
  };
}

export function resetLetter(url:string,origin:string):Letter{
  return {
    subject:'Reset your NounIQ password',preview:'Choose a new password. The link works one time.',badge:'lock-mist',
    headline:'Reset your NounIQ password',lead:'Someone asked to reset the password of your NounIQ account. Choose a new one with the button.',
    button:{label:'Choose a password',href:url},
    aside:{title:'Did not ask for it?',text:'You can ignore this email. Your password stays the same.'},
    help:[safe(origin),...nounHelp(origin)],
    footer:[{text:'You get this email because someone asked to reset the password for this address.'}]
  };
}

// A person changes the email of an account (ADR-036). The code goes to the new address.
const safe=(origin:string):Help=>({icon:'shield',title:'Keep your account safe',text:'What protects your data in NounIQ.',href:origin+'/security'});
const day=(at:Date)=>at.toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'});
const moment=(at:Date)=>at.toLocaleString('en-US',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'})+' UTC';
export function changeCodeLetter(code:string,origin:string):Letter{
  return {
    subject:'Your code to change your email',preview:'Type it in NounIQ. It works for 10 minutes.',badge:'key-calm',
    headline:'Your code to change your email',lead:'Type it in NounIQ. Then you sign in with this address.',
    card:{label:'Your code',code,facts:[{label:'Works for',value:'10 minutes'},{label:'Use it',value:'One time'}]},
    aside:{title:'Not you?',text:'You can ignore this email. Nothing changes without the code. Do not give it to anybody.'},
    help:[safe(origin),...nounHelp(origin)],footer:[{text:'You get this email because someone typed this address in NounIQ.'}]
  };
}
// The code that opens a new account (ADR-037).
export function signUpLetter(code:string,origin:string):Letter{
  return {
    subject:'Your code for NounIQ',preview:'Type it to open your new account. It works for 10 minutes.',badge:'key-calm',
    headline:'Your code for NounIQ',lead:'Type it in NounIQ to open your new account.',
    card:{label:'Your code',code,facts:[{label:'Works for',value:'10 minutes'},{label:'Use it',value:'One time'}]},
    aside:{title:'Not you?',text:'You can ignore this email. Nobody gets an account with your address without the code. Do not give it to anybody.'},
    help:[safe(origin),...nounHelp(origin)],footer:[{text:'You get this email because someone typed this address in NounIQ.'}]
  };
}
// An invite to a workspace (ADR-039). The name of the company is the reason that a person opens it, so it is in the subject.
const invitedTo={initiator:['Ask for things','In NounIQ you ask for things at work and see what happens with them.'],
  provider:['Do the work','In NounIQ you see the jobs that wait for you.'],manager:['Decide','In NounIQ you say yes or no, and you see what is stuck.']} as const;
export function inviteLetter(invited:Invited,link:string,origin:string,note=''):Letter{
  const title=invited.title.replace(/\s+/g,' '),from=invited.from??'An administrator',[can,why]=invitedTo[invited.role];
  return {
    subject:title+' invites you to NounIQ',preview:'Open the email to join the team. The link works for 7 days.',team:title,badge:'mail-mist',
    headline:title+' invites you to NounIQ',lead:from+' wants you on the team. '+why,
    card:{label:'Your workspace',title,facts:[{label:'You can',value:can},{label:'Works until',value:new Date(invited.until).toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'})}],...(note?{note:{label:from+' wrote',text:note}}:{})},
    button:{label:'Join the team',href:link},
    aside:{title:'Not for you?',text:'You can ignore this email. Nothing happens without you.'},
    help:nounHelp(origin),footer:[{text:'You get this email because '+from+' typed this address in NounIQ.'}]
  };
}
// To an account from before, the first time that a workspace checks the address.
export function proveLetter(code:string,origin:string):Letter{
  return {
    subject:'Your code to join a workspace',preview:'Type it in NounIQ. It works for 10 minutes.',badge:'key-calm',
    headline:'Your code to join a workspace',lead:'The workspace checks who comes in. Type the code in NounIQ to show that this address is yours.',
    card:{label:'Your code',code,facts:[{label:'Works for',value:'10 minutes'},{label:'Use it',value:'One time'}]},
    aside:{title:'Not you?',text:'Do not give the code to anybody. Somebody else is in your account. Make a new password now.'},
    help:[safe(origin),...nounHelp(origin)],footer:[{text:'You get this email because someone uses a NounIQ account with this address.'}]
  };
}
export function haveLetter(origin:string):Letter{
  return {
    subject:'You have a NounIQ account already',preview:'Someone tried to make a new account with this address.',badge:'mail-mist',
    headline:'You have a NounIQ account already',lead:'Someone tried to make a new account with this address. Nothing changed.',
    button:{label:'Sign in',href:origin+'/login'},
    aside:{title:'Was it you?',text:'Sign in with this address. You can make a new password there. Not you? You can ignore this email.'},
    help:[safe(origin),...nounHelp(origin)],footer:[{text:'You get this email because someone typed this address in NounIQ.'}]
  };
}
// To an address that has an account already. The screen of the other person says nothing about it.
export function takenLetter(origin:string):Letter{
  return {
    subject:'You have a NounIQ account already',preview:'Someone typed this address for another account.',badge:'mail-mist',
    headline:'You have a NounIQ account already',lead:'Someone wants to use this address for another account. One address can have only one account, so nothing changed.',
    button:{label:'Sign in',href:origin+'/login'},
    aside:{title:'Was it you?',text:'Sign in with this address, or pick a different address for the other account. Not you? You can ignore this email.'},
    help:[safe(origin),...nounHelp(origin)],footer:[{text:'You get this email because someone typed this address in NounIQ.'}]
  };
}
// To the old address, with the way back.
export function changedLetter(address:string,at:Date,until:Date,from:string,undo:string,origin:string):Letter{
  return {
    subject:'Your NounIQ email changed',preview:'Not you? You have 7 days to undo it.',badge:'alert-note',
    headline:'Your NounIQ email changed',lead:'Your account has a new address now. You sign in with that one, and our emails go there.',
    card:{label:'New email',title:address,facts:[{label:'When',value:moment(at)},{label:'From',value:from}],
      note:{label:'Not you?',text:'Press the button before '+day(until)+'. We put this address back, and we sign out every device.'}},
    button:{label:'This was not me',href:undo},
    aside:{title:'Was it you?',text:'Then you do not need to do anything. This is our last email to this address.'},
    help:[safe(origin),{icon:'chat',title:'Write to us',text:'A person reads it and answers.',href:origin+'/contact'}],
    footer:[{text:'You get this email because this was the address of a NounIQ account.'}]
  };
}
export function backLetter(address:string,at:Date,origin:string):Letter{
  return {
    subject:'Your NounIQ email changed back',preview:'This address does not work for sign-in now.',badge:'alert-note',
    headline:'Your NounIQ email changed back',lead:'Someone used the link in our email to the old address. You cannot sign in with this address now.',
    card:{label:'Your email now',title:address,facts:[{label:'When',value:moment(at)},{label:'Devices',value:'All signed out'}]},
    button:{label:'Write to us',href:origin+'/contact'},
    aside:{title:'Was it you?',text:'Then you do not need to do anything. Not you? Write to us, and we look at it together.'},
    help:[safe(origin),...nounHelp(origin)],footer:[{text:'You get this email because this was the address of a NounIQ account.'}]
  };
}

// A message from the contact form, to our own inbox.
export function contactLetter(input:{name:string;organization:string;email:string;topic:string;message:string;reference:string}):Letter{
  return {
    subject:'NounIQ website - '+input.topic,preview:'A message from '+input.organization+'.',team:'nouniq.com contact form',badge:'mail-mist',
    headline:'New message: '+input.topic,lead:'Reply to this email to answer '+input.name+'.',
    card:{label:'From',title:input.name,facts:[{label:'Company',value:input.organization},{label:'Email',value:input.email}],
      note:{label:'Message',text:input.message}},
    footer:[{text:'Reference '+input.reference},{text:'Sent from the contact form on nouniq.com.'}]
  };
}
