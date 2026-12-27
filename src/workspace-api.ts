import {workOrders,workStates} from './work-filter.ts';
import {accountStates,personRoles,placeFilters,thingFilters} from './lookups.ts';
import {readPeopleFile,readPersonFields} from './people-file.ts';
import {isAuditKind} from './admin-page.ts';
import {isFirst} from './first-workflows.ts';
import {currentSetup} from './address-config.ts';
import {dnsHost,publicLookup} from './address-dns.ts';
import {ownHostname} from './own-address.ts';
import {addCloudflareRecord,DnsKeyError,keyPage} from './their-cloudflare.ts';
import {accessOutcomes,type AccessFailure} from './access-outcome.ts';
import {dispositions,type Disposition,type FollowupAssignment,type FollowupReport} from './reconciliation.ts';
import {executionFilter} from './execution-filter.ts';
import {isCalendarDate} from './intake.ts';
import type { IncomingMessage } from 'node:http';
import type { Identity, Kernel } from './kernel.ts';
import { validate } from './definition.ts';
import {reviewActions} from './agent-work.ts';
import {domainOf,messageProblem,nameProblem,type EmailRules} from './email-domains.ts';
import type {AgentAccess} from './agent-oauth.ts';
import type {EmailProof} from './email-proof.ts';
import {inviteAddress} from './email-rules.ts';

export class InputError extends Error {}
export const uuidPattern = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const tenantRoute = new RegExp('^/api/tenants/(' + uuidPattern + ')/(.+)$', 'i');
const runId = new RegExp('^' + uuidPattern + '$', 'i');
type Body = Record<string, unknown>;
// The person who needs it, when somebody asks for another person (ADR-042).
function needs(data:Body):string|null{
  const id=data.for??null;
  if(id!==null&&(typeof id!=='string'||!id||id.length>200))throw new InputError('Pick a person from the list.');
  return id;
}
export async function body(req: IncomingMessage, limit:number): Promise<Body> {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new InputError('Send a JSON object');
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw new InputError('Request is too large');
    chunks.push(Buffer.from(chunk));
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString());
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {}
  throw new InputError('Send a JSON object');
}
function word(b: Body, key: string, max = 100) {
  const s = b[key];
  if (typeof s !== 'string' || !s.trim() || s.length > max || s.includes('\0'))
    throw new InputError('Check the ' + key + ' field');
  return s.trim();
}
// The full id of a request, or its short number: the first 8 characters that the request page shows.
async function requestNumber(k: Kernel, who: Identity, b: Body) {
  const run = word(b, 'run').toLowerCase().replace(/^number\s+/, '');
  if (runId.test(run)) return run;
  if (!/^[0-9a-f]{8}[0-9a-f-]{0,27}$/.test(run)) throw new InputError('Use the number of the request.');
  return k.findRun(who, run);
}
export async function taskReport(req:IncomingMessage):Promise<{report?:FollowupReport;revision?:number}>{
  if(!req.headers['transfer-encoding']&&Number(req.headers['content-length']??0)===0)return {};
  const data=await body(req,4096);
  const revision=data.revision===undefined?undefined:integer(data,'revision',1);
  if(data.report===undefined)return {revision};
  const fields=data.report;
  if(!fields||typeof fields!=='object'||Array.isArray(fields))throw new InputError('Check the follow-up report.');
  const disposition=word(fields as Body,'disposition',16);
  if(!Object.hasOwn(dispositions,disposition))throw new InputError('Choose the observed disposition.');
  return {revision,report:{disposition:disposition as Disposition,evidence:word(fields as Body,'evidence',500)}};
}
function integer(b: Body, key: string, min: number) {
  const n = b[key];
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < min)
    throw new InputError('Invalid ' + key);
  return n;
}
export async function workspaceRequest(
  req: IncomingMessage,
  path: string,
  user: { id: string; name: string; email?: string; emailVerified?: boolean },
  k: Kernel,
  proof?: EmailProof,
  agents?: AgentAccess
) {
  const post = req.method === 'POST';
  const route=tenantRoute.exec(path)?.[2];
  const packageRoute=['workflows/import','workflows/package-preview','workflows/package-update'].includes(route??'');
  const limit=route==='support-portal'?2*1024*1024:packageRoute?2*1024*1024:['records/import-preview','records/import','people/import'].includes(route??'')?1050624:route==='start' || route==='general-draft' || route==='general-request' || route==='intake/save' ? 14*1024*1024 : route==='files/add' ? 14*1024*1024 : 131072;
  const data = post ? await body(req,limit) : {};
  if (path === '/api/workspaces') {
    if (post) {
      const key = word(data, 'key');
      if (!runId.test(key)) throw new InputError('Invalid workspace creation key');
      const first=(data as Record<string,unknown>).first??[];
      if(!isFirst(first))throw new InputError('Pick from the list of things that people ask for.');
      const title=word(data,'title'),problem=nameProblem(title);
      if(problem)throw new InputError(problem);
      return k.createWorkspace(user.id, user.name, title, key, first);
    }
    if (req.method === 'GET') return k.workspaces(user.id);
  }
  if (path === '/api/workspaces/join' && post) {
    const code = word(data, 'code');
    // Only the inbox got the code of an emailed invite, so that code proves the address too (ADR-039).
    const proven = user.emailVerified || !!user.email && (await k.lookInvite(code))?.address === user.email.toLowerCase();
    const answer = await k.join(user.id, user.name, code, user.email, proven);
    return answer.tenant ? answer : { ...answer, email: user.email };
  }
  const match = tenantRoute.exec(path);
  if (!match) return undefined;
  const who = { tenant: match[1], actor: user.id };
  const action = match[2];
  if(action==='support-portal/routes'&&req.method==='GET')return k.portalServices(who);
  if(action==='support-portal/address'||action.startsWith('support-portal/address/'))return ownAddress(action.slice(22),post,data,who,k);
  if(action==='support-portal'&&(post||req.method==='GET'))return k.portalSettings(who,post?data:undefined);
  if(action.startsWith('updates/')&&(post||req.method==='GET')){
    const [,role,run,...rest]=action.split('/');
    const page=Number(new URL(req.url!,'http://localhost').searchParams.get('page')??0);
    if(!['initiator','provider','manager'].includes(role)||rest.length||!runId.test(run)||!Number.isSafeInteger(page)||page<0||page>1000000)
      throw new InputError('Choose a request conversation.');
    const as=role as 'initiator'|'provider'|'manager';
    if(!post)return k.updates(who,as,run,page);
    const id=word(data,'id');
    if(!runId.test(id))throw new InputError('Invalid message identifier.');
    return k.updates(who,as,run,0,{id,node:word(data,'node',256),revision:integer(data,'revision',1),body:word(data,'body',20000)});
  }
  if(action.startsWith('views/')&&(post||req.method==='GET')){
    const role=action.slice('views/'.length);
    if(role!=='initiator'&&role!=='provider'&&role!=='manager'&&role!=='designer'&&role!=='forecast')throw new InputError('Choose a list.');
    if(!post)return k.views(who,role);
    const id=word(data,'id'),revision=integer(data,'revision',0);
    if(!runId.test(id))throw new InputError('Choose a saved view.');
    return k.views(who,role,data.remove===true?{id,revision,remove:true}:{id,revision,name:word(data,'name',60),filters:data.filters});
  }
  if(action.startsWith('service-reviews/') && (post||req.method==='GET')){
    const role=action.slice('service-reviews/'.length);
    if(role!=='designer'&&role!=='manager'&&role!=='provider')throw new InputError('Choose a service review role.');
    if(!post)return k.serviceReviews(who,role);
    const id=word(data,'id');
    if(!runId.test(id))throw new InputError('Choose a service to review.');
    return k.serviceReviews(who,role,{id,revision:integer(data,'revision',1),version:integer(data,'version',1),next:word(data,'next',10),note:word(data,'note',500)});
  }
  if(action.startsWith('nav-counts/')&&req.method==='GET'){
    const role=action.slice('nav-counts/'.length);
    if(role!=='initiator'&&role!=='provider'&&role!=='manager'&&role!=='designer')throw new InputError('Choose a workspace role');
    return k.navCounts(who,role);
  }
  if(action==='stuck'&&req.method==='GET')return k.stuck(who);
  if(action==='open-work'&&req.method==='GET'){
    const params=new URL(req.url!,'http://localhost').searchParams,text=(name:string)=>(params.get(name)??'').trim();
    const state=workStates.find(s=>s===text('state')),order=workOrders.find(o=>o===(text('order')||'due')),page=Number(params.get('page')??0);
    if(state===undefined||!order||text('term').length>256||text('owner').length>256||text('service').length>100||!Number.isSafeInteger(page)||page<0||page>1000000)throw new InputError('Check the filters and the page.');
    return state==='done'?k.finishedWork(who,text('term'),page):k.openWork(who,{term:text('term'),state,order,owner:text('owner'),service:text('service'),page});
  }
  if(action.startsWith('open-work/')&&req.method==='GET'){
    const run=action.slice('open-work/'.length);
    if(!runId.test(run))throw new InputError('Choose a request.');
    return k.openRequest(who,run);
  }
  if(action==='look-alike'&&req.method==='GET')return k.lookAlike(who);
  if(action==='workflow-list'&&req.method==='GET')return k.workflowList(who);
  if(action==='settings'&&req.method==='GET')return k.settingsPage(who);
  if(action==='email-rules'&&(post||req.method==='GET')){
    if(post){
      if(typeof data.on!=='boolean'||!Array.isArray(data.domains)||data.domains.length>1000)throw new InputError('Check the list of addresses.');
      if(data.on&&!proof?.on)throw new InputError('NounIQ cannot send email here, so it cannot check an address.');
      await k.saveEmailRules(who,{on:data.on,domains:data.domains,revision:integer(data,'revision',0)});
    }
    return emailPage(await k.emailRules(who),domainOf(user.email),proof);
  }
  if(action==='admin-names'&&req.method==='GET')return k.adminNames(who);
  if(action==='access-page'&&req.method==='GET'){
    const params=new URL(req.url!,'http://localhost').searchParams,term=(params.get('term')??'').trim(),page=Number(params.get('page')??0),role=params.get('role')??'';
    if(term.length>100||!Number.isSafeInteger(page)||page<0||page>1000000||role&&role!=='removed'&&!personRoles.some(r=>r===role))throw new InputError('Check the search and the page.');
    return k.accessPage(who,term,page,role);
  }
  if(action==='service-owner'&&post){
    const id=word(data,'id');
    if(!runId.test(id))throw new InputError('Choose a service.');
    return k.ownService(who,id,integer(data,'revision',1));
  }
  if(action==='team-load'&&req.method==='GET')return k.teamLoad(who);
  if(action.startsWith('inbox-count/')&&req.method==='GET'){
    const role=action.slice('inbox-count/'.length);
    if(role!=='initiator'&&role!=='provider'&&role!=='manager'&&role!=='designer')throw new InputError('Choose a workspace role');
    return k.inboxCount(who,role);
  }
  if(action.startsWith('inbox/') && (post || req.method==='GET')){
    const role=action.slice(6);
    if(role!=='initiator' && role!=='provider' && role!=='manager' && role!=='designer') throw new InputError('Choose a workspace role');
    const ids=post?(data.ids??[data.id]):undefined;
    if(post&&(!Array.isArray(ids)||!ids.length||ids.length>50||ids.some(id=>typeof id!=='string'||!runId.test(id))))
      throw new InputError('Choose up to 50 notifications.');
    const unread=new URL(req.url!,'http://localhost').searchParams.get('unread')==='1';
    return k.inbox(who,role,Array.isArray(ids)?ids:undefined,unread);
  }
  if (action.startsWith('mail-preference/') && (post || req.method==='GET')) {
    const role=action.slice('mail-preference/'.length);
    if (role!=='initiator' && role!=='provider' && role!=='manager' && role!=='designer') throw new InputError('Invalid workspace role');
    if (post && typeof data.enabled!=='boolean') throw new InputError('Choose a notification preference');
    return k.mailPreference(who,role,post ? data.enabled as boolean : undefined);
  }
  if (req.method === 'GET') {
    if(/^flow-report\/(7|14|30|90)$/.test(action))return k.flowReport(who,Number(action.split('/')[1]));
    if(/^draft-activity\/(7|14|30|90)$/.test(action))return k.draftActivity(who,Number(action.split('/')[1]));
    if(/^time-report\/(7|14|30|90)$/.test(action))return k.timeReport(who,Number(action.split('/')[1]));
    if(/^ratings\/(7|14|30|90)$/.test(action))return k.ratingSummary(who,Number(action.split('/')[1]));
    if(/^experience\/(7|14|30|90)$/.test(action))return k.experience(who,Number(action.split('/')[1]));
    if(/^reply-report\/(7|14|30|90)$/.test(action))return k.replyReport(who,Number(action.split('/')[1]));
    if(/^service-targets\/(7|14|30|90)$/.test(action))return k.serviceTargets(who,Number(action.split('/')[1]));
    if(/^performance\/(7|14|30|90)$/.test(action))return k.performance(who,Number(action.split('/')[1]));
    if(action==='entra/dispatch')return k.directoryDispatch(who);
    if(action==='equipment/my-reminders'||action==='equipment/team-reminders')
      return k.loanSummary(who,action==='equipment/my-reminders'?'initiator':'manager');
    if(action==='equipment/review'){
      const params=new URL(req.url!,'http://localhost').searchParams;
      return k.loanReview(who,params.get('filter')??'all',params.get('term')??'',Number(params.get('page')??0));
    }
    if(action==='equipment/timeline'){
      const params=new URL(req.url!,'http://localhost').searchParams,loan=params.get('loan')??'';
      if(!runId.test(loan))throw new InputError('Choose an equipment loan.');
      return k.loanTimeline(who,loan,Number(params.get('page')??0));
    }
    if(action==='equipment/history'||action==='equipment/mine'){
      const params=new URL(req.url!,'http://localhost').searchParams,id=params.get('asset')??'',page=Number(params.get('page')??0);
      if(!Number.isSafeInteger(page)||page<0||page>1000000||action==='equipment/history'&&!runId.test(id))throw new InputError('Choose an equipment record and page.');
      return k.equipmentHistory(who,action==='equipment/mine'?null:id,page,action==='equipment/mine'&&params.get('returned')==='true');
    }
    if(action==='equipment/work'){
      const params=new URL(req.url!,'http://localhost').searchParams,run=params.get('run')??'',node=params.get('node')??'';
      if(!runId.test(run)||!node||node.length>256)throw new InputError('Choose an assigned equipment task.');
      return k.equipmentWork(who,run,node);
    }
    if(action==='task-page'){
      const params=new URL(req.url!,'http://localhost').searchParams;
      const term=(params.get('term')??'').trim(),service=params.get('service')??'',selected=params.get('selected')||null,
        filter=params.get('filter')??'All work',order=params.get('order')??'Due soonest',zone=params.get('zone')??'UTC',page=Number(params.get('page')??0);
      if(term.length>256||service.length>100||selected && !runId.test(selected)||!Number.isSafeInteger(page)||page<0||page>10000000||
         !['All work','Due today','Overdue','Awaiting reply','High or urgent'].includes(filter)||!['Do first','Highest priority','Due soonest','Oldest step','Service name'].includes(order)||zone.length>80)
        throw new InputError('Check the assigned work filters');
      try{new Intl.DateTimeFormat('en',{timeZone:zone});}catch{throw new InputError('Choose a valid time zone');}
      return k.taskPage(who,{term,service,selected,filter,order,zone,page});
    }
    if(action==='executions'){
      const params=new URL(req.url!,'http://localhost').searchParams,filter=params.get('filter')??'all',page=Number(params.get('page')??0),term=(params.get('term')??'').trim();
      if(!executionFilter(filter)||term.length>100||term.includes('\0')||!Number.isSafeInteger(page)||page<0||page>1000000)throw new InputError('Choose a valid execution filter or page.');
      return k.executionPage(who,filter,page,term);
    }
    if(action==='team-capacity/history'){
      const params=new URL(req.url!,'http://localhost').searchParams,team=params.get('team')??'',days=Number(params.get('days')??30),page=Number(params.get('page')??0);
      if(!runId.test(team)||![7,30,90].includes(days)||!Number.isSafeInteger(page)||page<0||page>1000000)throw new InputError('Choose a team, period and history page.');
      return k.allocationHistory(who,team,page,days);
    }
    if(action==='team-capacity/forecast'||action==='team-capacity/skills'){
      const params=new URL(req.url!,'http://localhost').searchParams,team=params.get('team')??'';
      if(!runId.test(team))throw new InputError('Choose a team.');
      if(action==='team-capacity/skills')return k.forecastSkills(who,team);
      return k.forecast(who,team,params.get('zone')??'',Number(params.get('weeks')),Number(params.get('days')),params.getAll('skill'));
    }
    if(action==='team-capacity/plan'){
      const params=new URL(req.url!,'http://localhost').searchParams,team=params.get('team')??'';
      if(!runId.test(team))throw new InputError('Choose a team.');
      return k.staffingPlan(who,team,params.get('day')??'',params.get('time')??'',params.get('zone')??'',
        Number(params.get('days')),params.getAll('skill'));
    }
    if(action==='team-capacity/roster'){
      const team=new URL(req.url!,'http://localhost').searchParams.get('team')??'';
      if(!runId.test(team))throw new InputError('Choose a team.');
      return k.rosterReport(who,team);
    }
    if(action==='team-capacity')return k.teamCapacity(who);
    if(action==='withdrawals/followups'){
      const page=Number(new URL(req.url!,'http://localhost').searchParams.get('page')??0);
      if(!Number.isSafeInteger(page)||page<0||page>1000000)throw new InputError('Choose a valid follow-up page.');
      return k.withdrawalFollowups(who,page);
    }
    if(action==='withdrawals')return k.pendingWithdrawals(who);
    if(action==='webhooks')return k.webhooks(who);
    if(action==='schedules') return k.schedules(who);
    if(action==='entra/members'){
      const member=new URL(req.url!,'http://localhost').searchParams.get('actor');
      if(member!==null&&(!member||member.length>100||member.includes('\0')))throw new InputError('Choose a workspace member.');
      return k.entraMappings(who,member??undefined);
    }
    if(action==='noun-types')return k.nounTypes(who);
    const noun=action.split('/');
    if(noun.length===2&&noun[0]==='noun-types'&&runId.test(noun[1]))return k.nounTypeVersions(who,noun[1]);
    if(noun.length===3&&noun[0]==='noun'&&(noun[1]==='designer'||noun[1]==='initiator')&&runId.test(noun[2]))return k.noun(who,noun[1],noun[2]);
    if(action==='catalog-settings') return k.catalogSettings(who);
    if(action==='records/designer' || action==='records/initiator') return k.directory(who,action==='records/designer'?'designer':'initiator');
    if(action==='invites'){
      const page=Number(new URL(req.url!,'http://localhost').searchParams.get('page')??0);
      if(!Number.isSafeInteger(page)||page<0||page>1000000)throw new InputError('Choose a valid page');
      return k.invitations(who,page);
    }
    if(action==='organization/access')return k.memberAccess(who);
    if(action==='organization') return k.organization(who);
    if(action==='team-queue') return k.teamQueue(who);
    if(action==='team-page'){
      const params=new URL(req.url!,'http://localhost').searchParams;
      const term=(params.get('term')??'').trim(),page=Number(params.get('page')??0),target=params.get('target')||null;
      if(term.length>256||!Number.isSafeInteger(page)||page<0||page>10000000||target&&!runId.test(target))
        throw new InputError('Check the team search, page and task reference.');
      const team=params.get('team')??'';
      if(team.length>100)throw new InputError('Choose one of your teams.');
      return k.teamPage(who,term,params.get('urgent')==='true',page,target,team);
    }
    const look=action.split('/');
    if(look[0]==='lookup'&&look.length===3&&(look[1]==='provider'||look[1]==='designer')){
      const params=new URL(req.url!,'http://localhost').searchParams,[,role,kind]=look;
      if(kind==='person'||kind==='place'||kind==='thing'){
        const id=params.get('id')??'';
        if(kind==='person'?!id||id.length>256:!runId.test(id))throw new InputError('Choose a person, a place or a thing.');
        return k.lookupOne(who,role,kind,id);
      }
      if(kind==='people'||kind==='places'||kind==='things'){
        const term=(params.get('term')??'').trim(),page=Number(params.get('page')??0),asked=params.get('filter')??'all',place=placeFilters.find(f=>f===asked),filter=kind==='things'?thingFilters.find(f=>f===asked):'all';
        if(term.length>100||term.includes('\0')||!Number.isSafeInteger(page)||page<0||page>1000000||!filter||kind==='places'&&!place)throw new InputError('Check the search and the page.');
        const account=params.get('account')||undefined,job=params.get('as')||undefined,team=params.get('team')||undefined;
        const state=accountStates.find(s=>s===account),as=personRoles.find(r=>r===job);
        if(account&&!state||job&&!as||team&&!runId.test(team))throw new InputError('Check the filters.');
        return k.lookup(who,role,kind,{term,page,filter,place},{account:state,role:as,team});
      }
    }
    if(action==='people-to-ask-for'){
      const p=new URL(req.url!,'http://localhost').searchParams,term=p.get('term')??'',id=p.get('id')??undefined;
      if(term.length>100||id&&id.length>200)throw new InputError('Check the search');
      return k.peopleToAskFor(who,term,id);
    }
    if(action==='person-requests'){
      const params=new URL(req.url!,'http://localhost').searchParams,id=params.get('id')??'',term=(params.get('term')??'').trim(),page=Number(params.get('page')??0),state=params.get('state')??'';
      if(!id||id.length>256||term.length>100||term.includes('\0')||!Number.isSafeInteger(page)||page<0||page>1000000||state!==''&&state!=='open'&&state!=='closed')throw new InputError('Check the search and the page.');
      return k.personRequests(who,id,{term,page,filter:'all'},state);
    }
    if(action==='guides')return k.guides(who);
    if(action==='retention')return k.retention(who);
    if(action==='files/restricted')return k.restrictedFiles(who,Number(new URL(req.url!,'http://localhost').searchParams.get('page')??0));
    if(action==='queue-health')return k.queueSnapshot(who);
    if (action === 'studio') return k.studio(who);
    if (action === 'publication-impact') {
      const params=new URL(req.url!,'http://localhost').searchParams;
      return k.publicationImpact(who,word({definition:params.get('definition')},'definition'),
        integer({revision:Number(params.get('revision'))},'revision',1));
    }
    if(action==='mail/reviews'){
      const params=new URL(req.url!,'http://localhost').searchParams;
      const state=params.get('state')??'held',page=Number(params.get('page')??0);
      if(!['held','retry','dismissed','received'].includes(state)||!Number.isSafeInteger(page)||page<0||page>1000000)
        throw new InputError('Choose a valid mail review filter.');
      return k.mailReviews(who,undefined,state,page);
    }
    if(action==='mail'){
      const params=new URL(req.url!,'http://localhost').searchParams;
      const filter=params.get('filter')??'all',page=Number(params.get('page')??0),term=(params.get('term')??'').trim();
      if(term.length>100||term.includes('\0')||!['all','blocked','bounced','delivered','delayed','conflicting','suppressed'].includes(filter)||!Number.isSafeInteger(page)||page<0||page>1000000)
        throw new InputError('Choose a valid notification filter and page.');
      return k.mailHistory(who,filter,page,term);
    }
    if (action === 'deliveries') return k.deliveries(who);
    if(action==='service-updates')return k.serviceNotices(who);
    if(action==='service-board')return k.advisoryBoard(who);
    if(action==='request-catalog')return k.requesterCatalog(who);
    if(action==='request-page'){
      const params=new URL(req.url!,'http://localhost').searchParams,page=Number(params.get('page')??0);
      const status=params.get('status')??'all',anchor=params.get('anchor')??'',term=(params.get('term')??'').trim();
      if(!Number.isSafeInteger(page)||page<0||page>1000000||!['all','open','closed','reply','failed','no_reply','withdrawn'].includes(status)||anchor&&!runId.test(anchor)||term.length>256)
        throw new InputError('Check the request filters and page.');
      return k.requestPage(who,{page,status,anchor,term});
    }
    if(action==='similar-requests'){
      const params=new URL(req.url!,'http://localhost').searchParams,subject=params.get('subject')??'',context=params.get('context')??'',service=params.get('service')??'';
      if(subject.length>256||context.length>256||service.length>100)throw new InputError('Check the related request search.');
      return k.similarRequests(who,subject,context,service);
    }
    if (action === 'requests') return k.requests(who);
    if(action==='duplicate-search'||action==='duplicate-review'){
      const params=new URL(req.url!,'http://localhost').searchParams,term=(params.get('term')??'').trim(),run=params.get('run')??'',page=Number(params.get('page')??0);
      if(!Number.isSafeInteger(page)||page<0||page>1000000||term.length>256||action==='duplicate-review'&&!runId.test(run))
        throw new InputError('Check the request search and page.');
      return action==='duplicate-search'?k.duplicateSearch(who,term,page):k.duplicateReview(who,run,page);
    }
    if(action==='approvals/coverage')return k.coverage(who);
    if(action==='operations-page'){
      const params=new URL(req.url!,'http://localhost').searchParams;
      const term=(params.get('term')??'').trim(),owner=params.get('owner')??'',service=params.get('service')??'',state=params.get('state')??'';
      const approvalTerm=(params.get('approvalTerm')??'').trim(),systemTerm=(params.get('systemTerm')??'').trim();
      const pages=['assignmentPage','approvalPage','systemPage'].map(name=>Number(params.get(name)??0));
      if([term,approvalTerm,systemTerm].some(value=>value.length>256)||owner.length>256||service.length>100||!['','approval','reply','escalated'].includes(state)||
        pages.some(page=>!Number.isSafeInteger(page)||page<0||page>1000000))throw new InputError('Check the operations filters and page.');
      return k.operationsPage(who,{term,owner,service,state,approvalTerm,systemTerm,assignmentPage:pages[0],approvalPage:pages[1],systemPage:pages[2]});
    }
    if (action === 'operations') return k.operations(who);
    if (action==='insights/manager' || action==='insights/designer') {
      const days=Number(new URL(req.url!,'http://localhost').searchParams.get('days') ?? 14);
      return k.insights(who,action==='insights/manager'?'manager':'designer',days);
    }
    if (action === 'versions') {
      const definition = new URL(req.url!, 'http://localhost').searchParams.get('definition');
      return k.versions(who, word({ definition }, 'definition'));
    }
    if (action === 'agent-connections') {
      const actors=await k.agentsOf(who);
      return {address:agents?.mcpOrigin===agents?.origin?agents&&agents.origin+'/mcp':agents?.mcpOrigin,rows:await agents?.list(who.tenant,actors)??[]};
    }
    if (action === 'agent-drafts') return k.agentDrafts(who);
    if (action === 'providers') {
      const team=new URL(req.url!,'http://localhost').searchParams.get('team');
      if(team!==null && !runId.test(team)) throw new InputError('Choose a workspace team');
      return k.providers(who,team);
    }
    if (action === 'service-report') return k.serviceReport(who);
    const id = action.split('/');
    if (id.length===2 && id[0]==='intake' && runId.test(id[1])) return k.requestDraft(who,id[1]);
    if (id.length===3 && id[0]==='intake' && runId.test(id[1]) && id[2]==='path') return k.requestDraftPath(who,id[1]);
    if (id.length===3 && id[0]==='files' && runId.test(id[1]) && (id[2]==='initiator' || id[2]==='manager' || id[2]==='provider'))
      return k.listFiles(who,id[1],id[2]);
    if (id.length === 2 && id[0] === 'request-detail' && runId.test(id[1])) return k.requestDetail(who, id[1]);
    if (id.length === 2 && id[0] === 'history' && runId.test(id[1])) return k.inspect(who, id[1]);
    if (id.length===3 && id[0]==='handoff' && (id[1]==='manager' || id[1]==='provider') && runId.test(id[2]))
      return k.handoff(who,id[1],id[2]);
  }
  if (!post) return undefined;
  if (action.startsWith('intake/')) {
    const id=word(data,'id');
    if (!runId.test(id)) throw new InputError('Invalid draft ID');
    if (action==='intake/create') return k.createRequestDraft(who,id,word(data,'definition'),integer(data,'version',1),needs(data));
    const revision=integer(data,'revision',1);
    if (action==='intake/discard') return k.discardRequestDraft(who,id,revision);
    if (action==='intake/submit') return k.submitRequestDraft(who,id,revision);
    if (action==='intake/save') {
      const change=word(data,'change');
      if (!runId.test(change)) throw new InputError('Invalid draft change ID');
      return k.saveRequestDraft(who,id,revision,change,data.answers,data.files);
    }
  }
  switch (action) {
    case 'webhooks/subscribe': {
      const connection=word(data,'connection',48),events=data.events;
      if(!/^[a-z0-9][a-z0-9-]*$/.test(connection)||!Array.isArray(events)||!events.length||events.length>6||
        events.some(e=>!['run.started','run.completed','run.cancelled','approval.approved','approval.rejected','approval.timed_out','provisioning.unavailable','task.escalated','children.declined'].includes(e))||new Set(events).size!==events.length)
        throw new InputError('Choose a connection and supported events');
      return k.subscribe(who,connection,word(data,'definition'),events);
    }
    case 'webhooks/change': case 'webhooks/retry': {
      const id=word(data,'id');if(!runId.test(id))throw new InputError('Choose a subscription or delivery');
      if(action==='webhooks/retry')return k.retryWebhook(who,id,integer(data,'attempts',1));
      if(typeof data.enabled!=='boolean')throw new InputError('Choose the subscription state');
      return k.setWebhook(who,id,integer(data,'revision',1),data.enabled);
    }
    case 'workflows/export': return k.exportWorkflow(who,word(data,'definition'),integer(data,'version',1),true);
    case 'records/import-preview': case 'records/import': return k.importDirectory(who,data.package,action==='records/import');
    case 'workflows/onboarding': {
      const key=word(data,'key');
      if(!runId.test(key)||!Array.isArray(data.owners)||data.owners.length!==3||data.owners.some(s=>typeof s!=='string'||s.length>265))
        throw new InputError('Choose the three work owners.');
      return k.installOnboarding(who,key,{name:word(data,'name',70),owners:data.owners,manager:word(data,'manager',256)});
    }
    case 'reschedule-timer':{
      const run=word(data,'run'),id=word(data,'id'),resumeAt=word(data,'resumeAt'),expected=word(data,'expected');
      if(!runId.test(run)||!runId.test(id)||!/^\d{1,19}$/.test(expected)||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(resumeAt)||
        !Number.isFinite(Date.parse(resumeAt))||new Date(resumeAt).toISOString()!==resumeAt)throw new InputError('Choose a valid workflow timer and resume time.');
      return k.rescheduleTimer(who,run,word(data,'node',256),expected,id,resumeAt,word(data,'reason',500));
    }
    case 'withdrawals/evidence':{
      const run=word(data,'run');if(!runId.test(run))throw new InputError('Choose a reported withdrawal follow-up.');
      return k.withdrawalEvidence(who,run);
    }
    case 'withdrawals/false-alarm': {
      const id=word(data,'id'),run=word(data,'run');
      if(!runId.test(run)||!runId.test(id))throw new InputError('Choose a monitoring task.');
      return k.reportFalseAlarm(who,run,id,word(data,'node',256),integer(data,'revision',1),word(data,'reason',500));
    }
    case 'withdrawals/request': case 'withdrawals/review': case 'withdrawals/resolve':{
      const id=word(data,'id');if(!runId.test(id))throw new InputError('Choose a withdrawal');
      if(action==='withdrawals/review')return k.withdrawalReview(who,id);
      if(action==='withdrawals/request'){
        const run=word(data,'run');if(!runId.test(run))throw new InputError('Choose a request');
        return k.requestWithdrawal(who,run,id,word(data,'reason',500));
      }
      if(typeof data.accept!=='boolean'||typeof data.token!=='string'||data.token.length>64)throw new InputError('Review the withdrawal decision.');
      const choices=data.followups===undefined?[]:data.followups;
      if(!Array.isArray(choices))throw new InputError('Choose the work to reconcile.');
      const followups:FollowupAssignment[]=choices.map(value=>{
        if(!value||typeof value!=='object'||Array.isArray(value))throw new InputError('Check the follow-up assignment.');
        const entry=value as Body,run=word(entry,'run');if(!runId.test(run))throw new InputError('Choose a reviewed effect.');
        return {run,node:word(entry,'node',256),kind:word(entry,'kind',64),provider:word(entry,'provider',256),instructions:word(entry,'instructions',500)};
      });
      if(data.retryReceipt!==undefined&&typeof data.retryReceipt!=='boolean')throw new InputError('Check the recovery choice.');
      const retry=data.retry;
      if(retry!==undefined&&(data.retryReceipt===true||retry!=='children'&&retry!=='all'))throw new InputError('Select one recovery action.');
      return k.resolveWithdrawal(who,id,data.accept,data.token,word(data,'note',500),followups,retry==='children'||retry==='all'?retry:data.retryReceipt===true);
    }
    case 'mail/reviews':{
      const id=word(data,'id');
      if(!runId.test(id)||(data.action!=='retry'&&data.action!=='dismissed'))throw new InputError('Choose an email review action.');
      return k.mailReviews(who,{id,revision:integer(data,'revision',1),action:data.action,note:word(data,'note',500)});
    }
    case 'priority': {
      const run=word(data,'run');
      if(!runId.test(run))throw new InputError('Choose a request');
      return k.setPriority(who,run,integer(data,'priority',0),integer(data,'revision',1));
    }
    case 'workflows/package-preview':case 'workflows/package-update':{
      const apply=action==='workflows/package-update';
      if(data.token!==undefined&&(typeof data.token!=='string'||!/^[a-f0-9]{64}$/.test(data.token)))throw new InputError('Choose a reviewed package update.');
      if(data.publish!==undefined&&typeof data.publish!=='boolean')throw new InputError('Choose whether to publish this update.');
      if(data.bindings!==undefined&&(!data.bindings||typeof data.bindings!=='object'||Array.isArray(data.bindings)||
        Object.values(data.bindings).some(v=>v!==null&&(typeof v!=='string'||v.length>100))))throw new InputError('Choose the destination of each source revision.');
      if(data.choices!==undefined&&(!data.choices||typeof data.choices!=='object'||Array.isArray(data.choices)||
        Object.values(data.choices).some(v=>v!=='local'&&v!=='incoming')))throw new InputError('Choose a resolution for each changed setting.');
      return k.importWorkflow(who,word(data,'name'),data.package,data.mappings,{apply,revision:apply?integer(data,'revision',1):0,
        token:data.token as string|undefined,publish:data.publish===true,bindings:data.bindings as Record<string,string|null>|undefined,choices:data.choices as Record<string,'local'|'incoming'>|undefined});
    }
    case 'workflows/import': return {revision:await k.importWorkflow(who,word(data,'name'),data.package,data.mappings)};
    case 'schedules/create': {
      const id=word(data,'id'),first=word(data,'first'),minutes=data.minutes===null?null:integer(data,'minutes',15);
      if(!runId.test(id)||minutes!==null&&minutes>525600||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(first)||!Number.isFinite(Date.parse(first)))throw new InputError('Choose a valid start time and interval');
      return k.schedule(who,id,word(data,'definition'),integer(data,'version',1),first,minutes,data.answers??{});
    }
    case 'schedules/reschedule':{
      const id=word(data,'id'),next=word(data,'next'),date=new Date(next);
      if(!runId.test(id)||!Number.isFinite(date.getTime())||date.toISOString()!==next)throw new InputError('Choose a valid next start.');
      return k.reschedule(who,id,integer(data,'revision',1),next);
    }
    case 'schedules/change': {
      const id=word(data,'id');
      if(!runId.test(id)||typeof data.active!=='boolean')throw new InputError('Choose a schedule');
      return k.setSchedule(who,id,integer(data,'revision',1),data.active);
    }
    case 'approvals/coverage':
    case 'approvals/end-coverage': {
      const id=word(data,'id');
      if(!runId.test(id))throw new InputError('Choose a coverage period.');
      if(action==='approvals/end-coverage')return k.endCoverage(who,id);
      const startsAt=word(data,'startsAt'),endsAt=word(data,'endsAt');
      if(![startsAt,endsAt].every(value=>/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value))
        throw new InputError('Enter valid coverage dates.');
      return k.scheduleCoverage(who,{id,delegate:word(data,'delegate',256),startsAt,endsAt,reason:word(data,'reason',500)});
    }
    case 'approvals/delegates': case 'approvals/delegate': {
      const run=word(data,'run'),node=word(data,'node',256);
      if(!runId.test(run))throw new InputError('Choose an approval');
      return action==='approvals/delegates'?k.delegates(who,run,node):
        k.delegateApproval(who,run,node,integer(data,'revision',1),word(data,'target',256),word(data,'reason',256));
    }
    case 'search': {
      const role=data.role;
      if(role!=='initiator' && role!=='provider' && role!=='designer' && role!=='manager') throw new InputError('Choose a workspace role');
      return k.searchWork(who,role,word(data,'term',160));
    }
    case 'people/save': {
      const id=word(data,'id'),team=data.team??null,manager=data.manager;
      if(id.startsWith('person:')&&!runId.test(id.slice(7)))throw new InputError('Choose a person.');
      if(team!==null&&(typeof team!=='string'||!runId.test(team)))throw new InputError('Choose a team.');
      if(manager!==undefined&&manager!==null&&(typeof manager!=='string'||!manager||manager.length>256))throw new InputError('Choose a manager.');
      let fields;
      try{fields=readPersonFields(data);}catch(e){throw new InputError((e as Error).message);}
      const {name,job,email,phone}=fields;
      return k.savePerson(who,{id,revision:integer(data,'revision',0),name,job,email,phone,team},manager as string|null|undefined);
    }
    case 'people/delete':return k.deletePerson(who,word(data,'id'));
    case 'people/import': {
      if(typeof data.file!=='string'||data.file.length>500000)throw new InputError('Pick a file up to 500 KB.');
      let rows;
      try{rows=readPeopleFile(data.file);}catch(e){throw new InputError((e as Error).message);}
      return k.importPeople(who,rows);
    }
    case 'audit/table': {
      const {search,kind,person,days,event}=data,page=integer(data,'page',0);
      if(typeof search!=='string'||search.length>180||search.includes('\0')||page>1000000||kind!==undefined&&!isAuditKind(kind)||person!==undefined&&(typeof person!=='string'||person.length>256)||
        event!==undefined&&(typeof event!=='string'||!/^[a-z_.]{1,80}$/.test(event))||days!==undefined&&![1,7,30,90].includes(days as number))throw new InputError('Check the audit filters.');
      return k.auditTable(who,search.trim(),page,{kind,person,days:days as number|undefined,event});
    }
    case 'audit/search': {
      const {search,before,exportPage}=data;
      if(typeof search!=='string' || search.length>180 || search.includes('\0') || typeof exportPage!=='boolean' ||
        before!==null && (typeof before!=='string'|| !/^[1-9][0-9]{0,17}$/.test(before))) throw new InputError('Check the audit search fields');
      const {kind,person,days,event}=data;
      if(kind!==undefined&&!isAuditKind(kind)||person!==undefined&&(typeof person!=='string'||person.length>256)||days!==undefined&&![1,7,30,90].includes(days as number)||event!==undefined&&(typeof event!=='string'||event.length>80))
        throw new InputError('Check the audit filters.');
      return k.auditPage(who,search.trim(),before,exportPage,{kind,person,days:days as number|undefined,event});
    }
    case 'look-alike/dismiss': {
      const runs=data.runs;
      if(!Array.isArray(runs)||runs.length>10||runs.some(r=>typeof r!=='string'||!runId.test(r)))throw new InputError('Choose valid request IDs.');
      return k.dismissAlike(who,runs.map(r=>String(r).toLowerCase()));
    }
    case 'duplicate-review': {
      const run=word(data,'run'),id=word(data,'id'),primary=data.primary;
      if(!runId.test(run)||!runId.test(id)||primary!==null&&(typeof primary!=='string'||!runId.test(primary)))throw new InputError('Choose valid request IDs.');
      return k.decideDuplicate(who,{run:run.toLowerCase(),id:id.toLowerCase(),primary:primary?.toLowerCase()??null,expected:integer(data,'expected',0),reason:word(data,'reason',500)});
    }
    case 'entra/members': {
      const member=word(data,'actor'),id=data.objectId;
      if(id!==null && (typeof id!=='string'||!runId.test(id))) throw new InputError('Enter a valid Entra user object ID');
      const expected=data.expected;
      if(expected!==undefined&&expected!==null&&(typeof expected!=='string'||!runId.test(expected)))throw new InputError('Check the current identity mapping.');
      return k.mapEntra(who,member,id,expected);
    }
    case 'workflow/recovery':case 'requests/follow':{
      const run=word(data,'run'),id=word(data,'id');
      if(!runId.test(run)||!runId.test(id))throw new InputError('Choose a request.');
      return action==='workflow/recovery'?k.requestRecovery(who,run,id,word(data,'node'),word(data,'reason')):
        k.followClosed(who,run,id,word(data,'details'));
    }
    case 'workflow/resume': {
      const run=word(data,'run');
      if(!runId.test(run)) throw new InputError('Choose a run');
      return k.resumeWorkflow(who,run,word(data,'node',256),data.signal===null?null:word(data,'signal',256));
    }
    case 'catalog/defaults-preview':return k.fillCatalogDefaults(who,'designer');
    case 'catalog/defaults-apply':return k.fillCatalogDefaults(who,'designer',word(data,'token'));
    case 'catalog-settings': {
      const id=word(data,'id'),audience=data.audience,review=data.review;
      if(!runId.test(id) || typeof data.retired!=='boolean' || audience!==null && (typeof audience!=='string' || !runId.test(audience))
        || typeof data.hours!=='string' || data.hours.length>240 || review!==null && (typeof review!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(review)
          || !Number.isFinite(Date.parse(review)) || new Date(review).toISOString().slice(0,10)!==review)) throw new InputError('Check the service settings');
      if(data.childOnly!==undefined&&typeof data.childOnly!=='boolean')throw new InputError('Choose a service visibility');
      return k.setCatalog(who,id,integer(data,'revision',1),data.retired,audience,data.hours.trim(),review,data.childOnly,data.targets);
    }
    case 'noun-types/save':{
      const id=word(data,'id');if(!runId.test(id))throw new InputError('Choose a record type.');
      return k.saveNounType(who,id,integer(data,'revision',0),word(data,'title'),data.fields);
    }
    case 'noun/save':{
      const id=word(data,'id'),type=word(data,'type'),custodian=data.custodian;
      if(!runId.test(id)||!runId.test(type)||typeof data.archived!=='boolean'||custodian!==null&&(typeof custodian!=='string'||!custodian||custodian.length>256))throw new InputError('Check the record identity and visibility.');
      return k.saveNounRecord(who,{id,type,revision:integer(data,'revision',0),version:integer(data,'version',1),title:word(data,'title',160),
        reference:word(data,'reference'),custodian,archived:data.archived,values:data.values});
    }
    case 'entra/dispatch':{
      if(typeof data.paused!=='boolean')throw new InputError('Choose a directory dispatch state.');
      return k.directoryDispatch(who,{paused:data.paused,revision:integer(data,'revision',0),reason:word(data,'reason',500)});
    }
    case 'equipment/return-request':{
      const loan=word(data,'loan'),id=word(data,'id');if(!runId.test(loan)||!runId.test(id))throw new InputError('Choose an active equipment loan.');
      return k.requestEquipmentReturn(who,loan,id);
    }
    case 'equipment/terms':{
      const loan=word(data,'loan'),action=data.action;
      if(!runId.test(loan)||action!=='schedule'&&action!=='extend'&&action!=='approve'&&action!=='decline'&&action!=='withdraw')
        throw new InputError('Choose a loan action.');
      return k.changeLoan(who,{loan,action,revision:integer(data,'revision',0),day:data.day===undefined?undefined:word(data,'day',10)});
    }
    case 'equipment/work':{
      const run=word(data,'run'),asset=word(data,'asset'),loan=word(data,'loan');
      if(![run,asset,loan].every(v=>runId.test(v))||data.action!=='issue'&&data.action!=='return')throw new InputError('Choose an equipment operation.');
      return k.equipmentWork(who,run,word(data,'node',256),{action:data.action,asset,loan,due:data.action==='issue'&&data.due!==undefined?word(data,'due',10):undefined});
    }
    case 'records/save': {
      const id=word(data,'id'),kind=data.kind,custodian=data.custodian;
      if(!runId.test(id) || kind!=='asset' && kind!=='place' || typeof data.archived!=='boolean' || custodian!==null && (typeof custodian!=='string' || !custodian.trim() || custodian.length>256))
        throw new InputError('Check the record settings');
      return k.saveRecord(who,id,integer(data,'revision',0),kind,word(data,'reference'),word(data,'title',160),custodian,data.archived);
    }
    case 'requests/rate':{
      const run=word(data,'run');
      if(!runId.test(run))throw new InputError('Choose a request.');
      return k.rateRequest(who,run,data);
    }
    case 'service-board':{
      const id=word(data,'id'),{kind,state}=data;
      if(!runId.test(id)||kind!=='incident'&&kind!=='maintenance'&&kind!=='guide'||
        state!=='published'&&state!=='resolved'&&state!=='withdrawn')throw new InputError('Choose a valid service update.');
      return k.publishNotice(who,{id:id.toLowerCase(),revision:integer(data,'revision',0),kind,state,
        definition:word(data,'definition'),title:word(data,'title',120),body:word(data,'body',2000),
        starts_at:data.starts_at===null?null:word(data,'starts_at',32),ends_at:data.ends_at===null?null:word(data,'ends_at',32)});
    }
    case 'service-updates':{
      const id=word(data,'id'),{following,helpful}=data;
      if(!runId.test(id)||typeof following!=='boolean'||helpful!==null&&typeof helpful!=='boolean')throw new InputError('Check your feedback.');
      return k.respondToNotice(who,{id:id.toLowerCase(),revision:integer(data,'revision',1),sequence:integer(data,'sequence',0),following,helpful});
    }
    case 'general-draft': {
      const id=word(data,'id'),category=data.category;
      if(!runId.test(id)||category!=='asset'&&category!=='place'&&category!=='custom'&&category!=='general')throw new InputError('Choose a request type');
      const target=data.target===undefined?null:word(data,'target');
      if(target&&(!runId.test(target)||target.toLowerCase()===id.toLowerCase()))throw new InputError('Choose a suggested service.');
      return k.generalDraft(who,id,category,data.answers,data.files,target?{id:target,definition:word(data,'definition'),version:integer(data,'version',1)}:undefined);
    }
    case 'general-request': {
      const key=word(data,'key'),context=data.context??'';
      if(!runId.test(key) || typeof context!=='string' || context!=='' && !runId.test(context)) throw new InputError('Check the request details');
      const category=data.category??null;
      if(category!==null && category!=='asset' && category!=='place' && category!=='custom' && category!=='general') throw new InputError('Choose a request type');
      return k.generalRequest(who,key,word(data,'subject',120),word(data,'details',1000),context,data.files,category,needs(data));
    }
    case 'organization/approval-group':{
      const id=word(data,'id');
      if(!runId.test(id)||!Array.isArray(data.members))throw new InputError('Check the approval group.');
      if(data.retired!==undefined&&typeof data.retired!=='boolean')throw new InputError('Check the group status.');
      return k.saveApprovalGroup(who,{id,retired:data.retired,name:word(data,'name',100),revision:integer(data,'revision',0),members:data.members});
    }
    case 'organization/team':
    case 'organization/department': {
      const department=data.department??null;
      if(department!==null && (typeof department!=='string' || !runId.test(department))) throw new InputError('Choose a department');
      return k.createUnit(who,action==='organization/team'?'team':'department',word(data,'name'),department);
    }
    case 'organization/member': {
      const team=word(data,'team');
      if(!runId.test(team) || typeof data.enabled!=='boolean') throw new InputError('Choose a team and membership');
      return {updated:await k.setTeamMember(who,team,word(data,'actor'),data.enabled)};
    }
    case 'catalog/bulk-preview':
    case 'catalog/bulk-apply':{
      const {ids,policy,value}=data;
      if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!runId.test(id))||
        policy!=='review'&&policy!=='audience'&&policy!=='retire'&&policy!=='restore'||
        value!==null&&(typeof value!=='string'||(policy==='review'?!isCalendarDate(value):policy==='audience'?!runId.test(value):true)))
        throw new InputError('Choose a valid service policy change');
      const apply=action.endsWith('apply');
      return k.bulkCatalog(who,ids,policy,value,apply,apply?word(data,'token'):'' ,apply?word(data,'reason',500):'');
    }
    case 'organization/roles':{
      const {current,desired}=data;
      const valid=(roles:unknown):roles is string[]=>Array.isArray(roles)&&roles.length>0&&roles.length<=3&&roles.every(r=>['initiator','provider','manager'].includes(r))&&new Set(roles).size===roles.length;
      if(!valid(current)||!valid(desired))throw new InputError('Choose one or more workspace roles');
      return k.changeMemberRoles(who,word(data,'actor'),integer(data,'revision',0),current,desired,word(data,'reason',500));
    }
    case 'organization/access':{
      if(typeof data.suspended!=='boolean')throw new InputError('Choose a membership action');
      return k.changeMemberAccess(who,word(data,'actor'),data.suspended,integer(data,'revision',0),word(data,'reason',500));
    }
    case 'organization/route-approval':{
      const run=word(data,'run');if(!runId.test(run))throw new InputError('Choose an approval');
      return k.routeMissingApproval(who,run,word(data,'node',256),integer(data,'revision',1),word(data,'manager'),word(data,'reason',500));
    }
    case 'organization/provider-limits':
      return k.setProviderLimits(who,{actor:word(data,'actor'),revision:integer(data,'revision',0),
        daily:integer(data,'daily',1),concurrent:data.concurrent===null?null:integer(data,'concurrent',0)});
    case 'team-queue/effort':{
      const run=word(data,'run');
      if(!runId.test(run))throw new InputError('Choose a task');
      return k.recordEffort(who,{run,node:word(data,'node',256),assignment:integer(data,'assignment',1),
        revision:integer(data,'revision',0),minutes:integer(data,'minutes',0)});
    }
    case 'organization/capacity': {
      const team=word(data,'team'),revision=word(data,'revision');
      if(!runId.test(team)||!runId.test(revision))throw new InputError('Choose a current team allocation');
      return k.setTeamCapacity(who,team,word(data,'actor'),data.slots===null?null:integer(data,'slots',0),revision,data.skills,data.staffing);
    }
    case 'organization/manager':
      return {updated:await k.setManager(who,word(data,'actor'),data.manager===null?null:word(data,'manager'))};
    case 'team-queue/claim':
    case 'team-queue/release': {
      const run=word(data,'run');
      if(!runId.test(run)) throw new InputError('Invalid task reference');
      return k.takeTeamTask(who,run,word(data,'node',256),integer(data,'revision',1),action.endsWith('/claim'));
    }
    case 'agent-connections/end': {
      const id=word(data,'id');
      if(!runId.test(id))throw new InputError('Choose a connection.');
      // The kernel checks the administrator first. The account side does not know who that is.
      await k.agentsOf(who);
      const actor=await agents?.end(who.tenant,id);
      if(actor)await k.agentConnectionEnded(who,actor);
      return {ended:!!actor};
    }
    case 'agent-drafts/review': {
      const run=word(data,'run'),id=word(data,'id'),act=reviewActions.find(a=>a===data.action),text=data.text??'';
      if(!runId.test(run)||!runId.test(id)||!act||typeof text!=='string'||text.length>4000)throw new InputError('Choose a draft and what to do with it.');
      return k.reviewDraft(who,run,id,act,text);
    }
    case 'handoff/note': {
      const role=data.role,run=word(data,'run'),id=word(data,'id');
      if ((role!=='manager' && role!=='provider') || !runId.test(run) || !runId.test(id)) throw new InputError('Invalid handoff reference');
      return {recorded:await k.addHandoffNote(who,role,run,word(data,'node',256),integer(data,'revision',1),id,word(data,'body',1000))};
    }
    case 'retention/backups':{
      const page=integer(data,'page',0);
      if(page>1000000)throw new InputError('Check the page number.');
      if(data.action===undefined)return k.backupReview(who,page);
      const id=word(data,'id');
      if(!runId.test(id))throw new InputError('Check the backup ID.');
      return k.backupReview(who,page,{id,revision:integer(data,'revision',1),policyRevision:integer(data,'policyRevision',0),
        action:word(data,'action'),confirm:data.confirm===true});
    }
    case 'retention/hold':{
      const run=await requestNumber(k,who,data);
      if(data.hold!==undefined&&typeof data.hold!=='boolean')throw new InputError('Check the request and hold.');
      return {run,...await k.messageHold(who,run,typeof data.hold==='boolean'?{hold:data.hold,revision:integer(data,'revision',1)}:undefined)};
    }
    case 'retention/save':
      return k.retention(who,{revision:integer(data,'revision',0),draft_days:data.draft_days===null?null:integer(data,'draft_days',1),
        capture_hours:data.capture_hours==null?data.capture_hours as null|undefined:integer(data,'capture_hours',1),
        backup_days:data.backup_days==null?data.backup_days as null|undefined:integer(data,'backup_days',1),
        backup_keep:data.backup_keep===undefined?undefined:integer(data,'backup_keep',1),
        message_days:data.message_days==null?data.message_days as null|undefined:integer(data,'message_days',1),
        file_days:data.file_days===null?null:integer(data,'file_days',1)});
    case 'retention/preview':
      return k.retentionBatch(who,integer(data,'revision',1));
    case 'retention/apply':
      if(data.confirm!==true)throw new InputError('Confirm permanent removal.');
      return k.retentionBatch(who,integer(data,'revision',1),word(data,'token',64));
    case 'files/dispose':{
      const id=word(data,'id');
      if(data.confirm!==true||!runId.test(id))throw new InputError('Confirm the permanent removal of this attachment.');
      const run=await requestNumber(k,who,data);
      return k.disposeAttachment(who,run,id,integer(data,'revision',1),word(data,'digest',64),word(data,'reason',30));
    }
    case 'files/control':{
      const run=await requestNumber(k,who,data);
      if(data.id===undefined)return k.fileControls(who,run);
      const id=word(data,'id');if(!runId.test(id))throw new InputError('Choose a file.');
      return k.fileControls(who,run,{id,revision:integer(data,'revision',1),action:word(data,'action'),reason:word(data,'reason',300)});
    }
    case 'files/add': {
      const role=data.role,run=word(data,'run');
      if ((role!=='initiator' && role!=='provider' && role!=='manager') || !runId.test(run)) throw new InputError('Invalid attachment reference');
      return {added:await k.addFile(who,run,role,data.file)};
    }
    case 'questions/review':
    case 'questions/remind':
    case 'questions/withdraw': {
      const run=word(data,'run'),id=word(data,'id'),node=word(data,'node',256);
      if(!runId.test(run)||!runId.test(id))throw new InputError('Invalid conversation reference');
      if(action==='questions/review'){
        const key=word(data,'key');if(!runId.test(key))throw new InputError('Invalid review reference');
        return k.noResponseReview(who,run,node,id,integer(data,'revision',1),key);
      }
      return {recorded:await k.followQuestion(who,run,node,id,integer(data,'revision',1),action==='questions/remind'?'remind':'withdraw')};
    }
    case 'ask':
    case 'reply': {
      const run=word(data,'run'), id=word(data,'id'), node=word(data,'node',256);
      if (!runId.test(run) || !runId.test(id)) throw new InputError('Invalid conversation reference');
      if(data.confirmation!==undefined&&typeof data.confirmation!=='boolean'||data.verdict!==undefined&&data.verdict!=='confirmed'&&data.verdict!=='needs_work')throw new InputError('Choose a valid resolution outcome.');
      return { recorded: action === 'ask'
        ? await k.ask(who,run,node,id,word(data,'question',500),data.confirmation===true,data.revision===undefined?undefined:integer(data,'revision',1))
        : await k.reply(who,run,node,id,word(data,'answer',1000),data.verdict) };
    }
    case 'route-team': {
      const run=word(data,'run'),team=word(data,'team'),id=word(data,'id');
      if(![run,team,id].every(x=>runId.test(x)))throw new InputError('Choose a task and a team.');
      return k.routeTeam(who,run,word(data,'node',256),integer(data,'revision',1),team,id,word(data,'reason',256));
    }
    case 'team/dispatch-preview':
    case 'team/dispatch-apply': {
      const team=word(data,'team');
      if(!runId.test(team))throw new InputError('Choose a team.');
      const selected=data.selected;
      if(selected!==undefined&&(!Array.isArray(selected)||selected.length<1||selected.length>50||
          selected.some(id=>typeof id!=='string'||!runId.test(id))))throw new InputError('Choose tasks from the preview.');
      return k.dispatchTeam(who,team,action==='team/dispatch-apply'?word(data,'token',64):undefined,selected);
    }
    case 'reassign': {
      const run = word(data,'run');
      if (!runId.test(run)) throw new InputError('Invalid run');
      return k.reassignTask(who,run,word(data,'node',256),integer(data,'revision',1),word(data,'provider',256),word(data,'reason',256));
    }
    case 'mail/retry': {
      const id=word(data,'id');
      if (!runId.test(id)) throw new InputError('Invalid notification');
      return {queued:await k.retryMail(who,id,integer(data,'attempts',1))};
    }
    case 'deliveries/retry': {
      const id=word(data,'id');
      if (!runId.test(id)) throw new InputError('Invalid delivery ID');
      return {queued:await k.retryDelivery(who,id,integer(data,'attempts',1),word(data,'reason',256))};
    }
    case 'invites/send': case 'invites/again': {
      if(!proof?.on)throw new InputError('NounIQ cannot send email here. Make a code.');
      const again=action==='invites/again',id=again?word(data,'id'):'',address=again?null:inviteAddress(data.address),{role}=data;
      if(again?!runId.test(id):role!=='initiator'&&role!=='provider'&&role!=='manager')throw new InputError(again?'Choose an invitation':'Choose a workspace role');
      if(!again&&!address)throw new InputError('Type the email of the person.');
      const note=typeof data.message==='string'?data.message.trim():'';
      const problem=messageProblem(note);
      if(problem)throw new InputError(problem);
      if(proof.tooManyInvites(who.actor))throw new InputError('That was a lot of invites. Try again in 10 minutes.');
      const made=await k.mailInvite(who,again?{id}:{address:address!,role:role as 'initiator'});
      try{await proof.invite((await k.lookInvite(made.code))!,made.code,note);}
      catch(error){
        // A first invite that did not go out leaves nothing behind. One that waits stays, so it can go out again.
        if(made.fresh)await k.revokeInvitation(who,made.id,true);
        if(error instanceof InputError)throw error;
        throw new InputError('We could not send the invite. Try it again.');
      }
      return {id:made.id};
    }
    case 'invites/revoke': {
      const id=word(data,'id');
      if(!runId.test(id))throw new InputError('Choose an invitation');
      return k.revokeInvitation(who,id);
    }
    case 'invites': {
      const role = data.role;
      if (role !== 'provider' && role !== 'initiator' && role !== 'manager' && role !== 'agent')
        throw new InputError('Choose a workspace role');
      const address=inviteAddress(data.address);
      if(address&&!proof?.on)throw new InputError('NounIQ cannot send email here, so it cannot check an address.');
      return k.invite(who, role, address);
    }
    case 'drafts': {
      try {
        validate(data.graph, { draft: true });
      } catch (e) {
        throw new InputError(e instanceof Error ? e.message : 'Invalid workflow');
      }
      return {
        revision: await k.saveDraft(
          who,
          word(data, 'definition'),
          data.graph,
          integer(data, 'revision', 0)
        ),
      };
    }
    case 'publish':
      const definition=word(data,'definition'),version=await k.publish(who,definition,integer(data,'revision',1));
      return { version, number: await k.versionNumber(who,definition,version) };
    case 'start':
      return {
        run: await k.start(
          who,
          word(data, 'definition'),
          integer(data, 'version', 1),
          word(data, 'key', 128), data.answers,data.files,needs(data)
        ),
      };
    case 'provisioning/unavailable': {
      const run=word(data,'run'),reason=word(data,'reason');
      if(!runId.test(run)||!Object.hasOwn(accessOutcomes,reason))throw new InputError('Choose a request and a reason.');
      return k.declineAccess(who,run,word(data,'node',256),integer(data,'revision',1),reason as AccessFailure);
    }
    case 'decisions': {
      const verdict = data.decision;
      const run = word(data, 'run');
      if (!runId.test(run) || (verdict !== 'approved' && verdict !== 'rejected'))
        throw new InputError('Invalid approval decision');
      const message=data.message??'';
      if(typeof message!=='string'||message.length>500||message.includes('\0'))throw new InputError('Check the explanation for the requester.');
      const review=data.revision===undefined&&!message?undefined:{message,revision:integer(data,'revision',1)};
      return {completed:await k.complete(who,run,word(data,'node',256),verdict,undefined,review)};
    }
  }
}

// The kernel says who is in. The account side says how their addresses end. Nobody gets the whole address (ADR-037).
async function emailPage(rules:Awaited<ReturnType<Kernel['emailRules']>>,mine:string|null,proof?:EmailProof):Promise<EmailRules>{
  const ends=await proof?.domains(rules.people.map(p=>p.actor))??new Map<string,string>(),people=rules.people.map(p=>({...p,domain:ends.get(p.actor)}));
  const outside=people.flatMap(p=>p.domain&&!rules.domains.includes(p.domain)?[{actor:p.actor,name:p.name,domain:p.domain,invited:p.invited===p.domain}]:[]);
  return {on:rules.on,revision:rules.revision,mine,mail:!!proof?.on,
    domains:rules.domains.map(domain=>({domain,people:proof?people.filter(p=>p.domain===domain).length:null})),
    outside:{total:outside.length,rows:outside.slice(0,50)}};
}

// A company's own address for its support page (ADR-031). The kernel checks the role first.
// DNS and Cloudflare calls happen between commands, never inside one.
async function ownAddress(step:string,post:boolean,data:unknown,who:{tenant:string;actor:string},k:Kernel){
  const setup=currentSetup();
  const input=(data??{}) as Record<string,unknown>;
  // An address that works now can always be seen and stopped, also while new ones are closed.
  if(step===''&&!post)return {address:await k.address(who),keyPage:keyPage()};
  if(!post)return undefined;
  if(step==='/stop')return {address:await k.stopAddress(who),keyPage:keyPage()};
  if(!setup.on)throw new InputError('Own addresses are not open yet.');
  if(step===''){
    await k.address(who);
    const hostname=ownHostname(input.hostname,setup.local);
    const found=hostname.endsWith('.localhost')?{zone:'localhost',provider:'This computer'}:await dnsHost(hostname,publicLookup);
    return {address:await k.startAddress(who,hostname,found,setup.base),keyPage:keyPage()};
  }
  if(step==='/check')return {address:await k.retryAddress(who),keyPage:keyPage()};
  if(step==='/cloudflare'){
    const now=await k.address(who);
    if(!now||now.legacy||now.state!=='waiting')throw new InputError('Add the address first.');
    try{await addCloudflareRecord(typeof input.key==='string'?input.key.trim():'',now.hostname,now.target);}
    catch(e){if(e instanceof DnsKeyError)throw new InputError(e.message);throw e;}
    return {address:await k.retryAddress(who,'portal.address_record_added'),keyPage:keyPage()};
  }
  return undefined;
}
