import {backups,type BackupEdit,conversationHold,fullRun,policy,savePolicy,cleanup,type Policy} from './retention.ts';
import {demandSeries} from './workforce.ts';
import {draftTotals} from './draft-activity.ts';
import {experience,rateRequest,ratingSummary} from './experience.ts';
import {board,library,notices,publishNotice,respond,type AdvisoryEdit,type Reaction} from './advisories.ts';
import {checkGroup,chooseManager,saveGroup,revokeGroups,type ApprovalGroup} from './approval-groups.ts';
import {roster} from './staffing.ts';
import {skillList,deadlineZones,votingRules,voteOutcome} from './definition.ts';
import {updateTerms,loanJoin,loanFields,reviewLoans,type TermChange} from './equipment.ts';
import {saveEffort,saveLimits,type Effort,type Limits} from './workload.ts';
import {planDispatch} from './team-dispatch.ts';
import {portalServices,configurePortal,supportCommand,type SupportInput} from './support.ts';
import {claimAddress,readAddress,retryAddress,settleAddress,startAddress,stopAddress,type AddressJob,type AddressResult} from './own-address.ts';
import {queueSnapshot} from './queue-snapshot.ts';
import {replyReport,targetReport,parseTargets} from './service-targets.ts';
import {checkQueues,staffed,recoverQueue,serviceReadiness,catalogDefaults} from './service-routing.ts';
import {postForAgent,requestUpdates,type UpdatePost} from './request-updates.ts';
import {savedViews,type ViewRole,type ViewEdit} from './saved-views.ts';
import {accessOutcomes,type AccessFailure} from './access-outcome.ts';
import {scheduleCoverage,readCoverage,endCoverage,reconcileCoverage,type CoverageInput} from './approval-coverage.ts';
import {findPeople,findPlaces,findThings,personRequests,readPerson,readPlace,readThing,type LookupQuery,type LookupRole,type PeopleFilter} from './lookups.ts';
import {deletePerson,importPeople,savePerson,type PersonInput} from './people.ts';
import type {PersonEntry} from './people-file.ts';
import {spareTime,type Spare} from './spare-time.ts';
import {draftPath,readPaths} from './request-path.ts';
import {navCounts,type NavRole} from './nav-counts.ts';
import {pageOf} from './page-of.ts';
import {stuckList} from './stuck.ts';
import {finishedWork,oneRequest,workPage,type WorkQuery} from './open-work.ts';
import {dismissAlike,findAlike} from './look-alike.ts';
import {timeReport} from './time-report.ts';
import {teamLoad} from './team-load.ts';
import {invitesADay,nameProblem} from './email-domains.ts';
import {emailRules,saveEmailRules} from './email-rules.ts';
import {accessPage,adminNames,auditRows,auditTable,ownService,settingsPage,workflowList,type AuditFilter} from './admin-page.ts';
import {linkDigest,newRequestLink,peopleToAskFor,personWhoNeeds,readRequestLink} from './for-others.ts';
import {replyTree,requestPage,requesterRows,similarRequests,type RequestPageQuery} from './request-page.ts';
import {requestStages,sourceStages} from './request-progress.ts';
import {taskEquipment,type EquipmentAction} from './equipment.ts';
import {saveType,saveNoun,readNoun,type NounInput} from './noun-records.ts';
import type {ExecutionFilter} from './execution-filter.ts';
import {canReconcile,type FollowupAssignment,type Disposition} from './reconciliation.ts';
import {reviewWithdrawal,stopOpenWork} from './withdrawal.ts';
import {firstGraph,firstWorkflows} from './first-workflows.ts';
import {onboardingWorkflows,type OnboardingSettings} from './onboarding.ts';
import {childAnswers,validateChildInputs} from './child-inputs.ts';
import {readDirectoryFile,type DirectoryFile} from './directory-import.ts';
import {searchDuplicateRequests,duplicateReview,decideDuplicate,type DuplicateDecision} from './duplicate-review.ts';
import {managerPage,operationRows,type OperationsQuery} from './manager-page.ts';
import {monitoredTask,assignedRows,assignedPage,type QueueQuery} from './task-page.ts';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type {WebhookJob} from './webhook.ts';
import {planPackageUpdate,type PackageUpdateOptions,type PackageMember} from './package-update.ts';
import {signWorkflow,verifyWorkflow} from './package-trust.ts';
import {readWorkflowPackage,childRefs,entryKey,importEntries,packageReferences,type PackageEntry,type SignedWorkflowFile,type WorkflowPackage} from './workflow-package.ts';
import { parseFiles, insertFile, manifest, maxFiles, requireFileAccess, type FileRole } from './attachments.ts';
import type { MailClaim } from './mail-events.ts';
import { isCalendarDate, collectAnswers, InvalidAnswers, type Answer } from './intake.ts';
import { matchesCondition,matchesIntakeAnswer, validate, type ReceiptScenario } from './definition.ts';
import {agentDrafts,agentTicket,agentTickets,draftFile,findUpload,mayOpenFile,noteId,putFile,readStep,reviewDraft,startFile,submitDraft,type AgentUpload,type DraftKind,type ReviewAction} from './agent-work.ts';
import { createIntake, readIntake, loadIntake, updateIntake, discardIntake, previousSubmission, intakeKey } from './intake-drafts.ts';

// This boundary is callable by trusted application code after identity verification.
export type Identity = Readonly<{ tenant: string, actor: string }>;
type Role = 'designer' | 'initiator' | 'provider' | 'manager' | 'worker' | 'agent';
type Subject = { definition: string, revision: number, run?: string, node?: string };
export type Command = { db: PoolClient, who: Identity, role: Role };
type HandoffRole = 'manager' | 'provider' | 'agent';
export type PublicationImpact = {
  revision:number; published:number|null; eligible:number; gaining:number; losing:number;
  openVersions:{version:number;runs:number}[];
};
export class InvalidPublication extends Error {}
export type DeliveryClaim = { id: string, lease: string, scenario: ReceiptScenario };
export type DeliveryResult = { receipt: string } | { problem: string, retryable: boolean };
type RunView = {
  run: string, definition: string, version: number, node: string,
  state: 'ready' | 'waiting' | 'completed' | 'rejected' | 'cancelled', outcome: string | null, facts: Record<string, string>
};
type HistoryEntry = {
  seq: string, event: string, actor: string, authority: Role, node: string, cause: string, occurred_at: Date
};

export async function record({ db, who, role }: Command, subject: Subject, event: string, cause: string) {
  await db.query(`INSERT INTO kernel.events(tenant,definition,revision,run,node,actor,authority,event,cause)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [who.tenant, subject.definition, subject.revision, subject.run, subject.node,
    who.actor, role, event, cause]);
}

async function recordPrivateRead(cmd:Command,subject:Subject,event:'audit.handoff_viewed'|'audit.member_access_viewed'|'audit.custody_viewed'|'audit.identity_mappings_viewed'|'audit.duplicate_search_viewed'|'audit.duplicate_review_viewed'|'audit.file_controls_viewed'|'audit.portal_settings_viewed'|'audit.record_viewed'|'audit.restricted_files_viewed',rows:unknown[],page=0){
  if(!rows.length)return;
  const snapshot=createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  const cause=JSON.stringify({page,count:rows.length,snapshot});
  const {db,who}=cmd;
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,117))',[JSON.stringify([who.tenant,who.actor,event,subject.node,page])]);
  const recent=await db.query(`SELECT FROM kernel.events WHERE tenant=$1 AND actor=$2 AND event=$3 AND run IS NULL
    AND node IS NOT DISTINCT FROM $4::text AND cause=$5 AND occurred_at>now()-interval '15 minutes' LIMIT 1`,
    [who.tenant,who.actor,event,subject.node??null,cause]);
  if(!recent.rowCount)await record(cmd,subject,event,cause);
}

// Membership edits and team ownership changes share an ordering before locking a task.
const inboxVisible=`m.tenant=$1 AND m.recipient=$2 AND EXISTS(SELECT FROM kernel.memberships ms
        WHERE ms.tenant=m.tenant AND ms.actor=m.recipient AND ms.role=m.required_role)
        AND (r.state<>'cancelled' OR m.event='run.cancelled')
        AND (m.event NOT IN ('task.opened','task.reassigned','information.received','task.escalated') OR EXISTS(
          SELECT FROM kernel.tasks active WHERE (active.tenant,active.run,active.node)=(m.tenant,m.run,m.node)
          AND active.completed_by IS NULL AND active.cancelled_at IS NULL))
        AND (m.event<>'withdrawal.requested' OR EXISTS(SELECT FROM kernel.withdrawals w JOIN kernel.events e ON e.tenant=w.tenant AND e.seq=m.seq
          WHERE (w.tenant,w.run)=(m.tenant,m.run) AND w.id::text=e.cause AND w.state='pending'))
        AND kernel.assignment_notice_visible(m.tenant,m.run,m.node,m.event,m.recipient)
        AND (m.event<>'task.queued' OR kernel.current_team_notice(m.tenant,m.run,m.node,m.seq))
          AND (m.required_role='initiator' AND r.started_by=$2 OR m.required_role='manager' AND m.event IN ('task.escalated','task.unrouted','approval.unrouted','withdrawal.requested','agent.draft_submitted')
            OR m.required_role='provider' AND m.event='task.queued'
          OR EXISTS(SELECT FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(m.tenant,m.run,m.node) AND t.assignee=$2))`;

const unclaimedWork=`SELECT kernel.shared_room($1,$2) AS room,t.run,t.node,t.assignment_revision,r.definition,r.priority,g.name AS team,t.due_at,r.queued_at,r.request_type
      FROM kernel.team_members m JOIN kernel.teams g ON (g.tenant,g.id)=(m.tenant,m.team)
      JOIN kernel.tasks t ON (t.tenant,t.team)=(m.tenant,m.team)
      JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(t.tenant,t.run,t.node)
      WHERE m.tenant=$1 AND m.actor=$2 AND kernel.on_shift(m.staffing) AND kernel.current_skills(m.skills,m.staffing) @> t.required_skills AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL`;

async function lockTeamAssignments(cmd:Command){
  await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,72))',[cmd.who.tenant]);
}

async function eligibleServices(db:PoolClient,who:Identity,definition:string|null=null,version:number|null=null){
  return db.query(`SELECT definition,version,(SELECT hours FROM kernel.service_directory s WHERE s.tenant=$1 AND s.definition=latest.definition) AS hours,
        COALESCE(start_node->'questions','[]'::jsonb) AS questions,
        COALESCE(start_node->>'summary','') AS summary, COALESCE(start_node->>'searchPhrases','') AS "searchPhrases"
        FROM (SELECT DISTINCT ON (definition) definition,version,graph FROM kernel.versions
          WHERE tenant=$1 AND ($3::text IS NULL OR definition=$3) AND ($4::integer IS NULL OR version=$4) ORDER BY definition,version DESC) latest
        CROSS JOIN LATERAL jsonb_array_elements(graph->'nodes') start_node
        WHERE start_node->>'type'='start' AND kernel.service_available($1,definition,$2) AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(graph->'nodes') step
          WHERE step->>'type'='approval' AND step->>'assignment' IS NULL AND step->>'assignee'=$2)
        ORDER BY definition`,[who.tenant,who.actor,definition,version]);
}

async function requestCatalog(db:PoolClient,who:Identity){
  const services=await eligibleServices(db,who);
  const drafts=await db.query(`SELECT id,definition,version,updated_at,request_type,
    CASE WHEN request_type IS NOT NULL THEN answers->>'subject' END AS subject,
    updated_at<=now()-interval '168 hours' AS inactive
    FROM kernel.intake_drafts WHERE tenant=$1 AND actor=$2 ORDER BY updated_at DESC,id`,[who.tenant,who.actor]);
  return {services:services.rows,drafts:drafts.rows};
}

const processingCriteria=`r.state='waiting' AND (
          EXISTS (SELECT FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node) AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL)
          OR EXISTS (SELECT FROM kernel.deliveries d WHERE (d.tenant,d.run,d.node)=(r.tenant,r.run,r.node)))`;

export type Invited={title:string;from:string|null;role:'initiator'|'provider'|'manager';address:string;until:string};
export class Kernel {
  private readonly pool: Pool;
  constructor(pool: Pool) { this.pool = pool; }

  async workerWorkspaces(actor:string,queue:'workflow'|'mail'|'webhook'|'directory'|'receipt'|'address'){
    const rows=await this.pool.query<{tenant:string}>(`SELECT tenant FROM kernel.worker_workspaces($1,$2)
      UNION SELECT tenant FROM kernel.draft_workspaces($1) WHERE $2='workflow'
      UNION SELECT tenant FROM kernel.lapsed_workspaces($1) WHERE $2='workflow' ORDER BY tenant`,[actor,queue]);
    return rows.rows.map(row=>row.tenant);
  }

  async workspaces(actor: string) {
    return (await this.pool.query('SELECT * FROM kernel.list_workspaces($1)', [actor])).rows;
  }

  async createWorkspace(actor: string, name: string, title: string, key:string = randomUUID(), first:string[]=[]) {
    const row=(await this.pool.query('SELECT kernel.create_workspace($1,$2,$3,$4) AS tenant', [actor,name,title,key])).rows[0];
    if (!row.tenant) throw new Error('Start key conflicts with prior input');
    // The same key can come again after a lost answer. A workflow that is here already stays as it is.
    if(first.length)await this.command({tenant:row.tenant,actor},'designer',async cmd=>{
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,74))',['first/'+row.tenant]);
      for(const f of firstWorkflows.filter(f=>first.includes(f.key))){
        if((await cmd.db.query('SELECT FROM kernel.drafts WHERE tenant=$1 AND definition=$2',[row.tenant,f.name])).rowCount)continue;
        await this.writeDraft(cmd,f.name,firstGraph(f,actor),0);
        await this.publishDraft(cmd,f.name,1);
      }
    });
    return row;
  }

  emailRules(who:Identity){return this.command(who,'designer',emailRules);}
  // The same lock as joining, so nobody comes in with the old list after the change.
  saveEmailRules(who:Identity,input:Parameters<typeof saveEmailRules>[1]){return this.command(who,'designer',cmd=>saveEmailRules(cmd,input),true);}
  async emailLimits(actor:string){
    return (await this.pool.query<{title:string;domains:string[]}>('SELECT * FROM kernel.email_limits($1)',[actor])).rows;
  }
  async forgetInviteAddresses(){await this.pool.query('SELECT kernel.forget_invite_addresses()');}

  // address: the code works only for the person with this email.
  async invite(who: Identity, role: 'initiator' | 'provider' | 'manager' | 'agent', address: string | null = null) {
    return this.command(who, 'designer', async cmd => {
      const code = randomBytes(24).toString('base64url');
      const digest = createHash('sha256').update(code).digest('hex');
      const result=await cmd.db.query('INSERT INTO kernel.invites(digest,tenant,role,issued_by,address) VALUES($1,$2,$3,$4,$5) RETURNING id', [digest,who.tenant,role,who.actor,address]);
      const id=result.rows[0].id;
      await record(cmd,{definition:'Workspace membership',revision:1},'invitation.created',JSON.stringify({id,role,...(address?{domain:address.split('@')[1]}:{})}));
      return {code,id};
    });
  }

  // The names and the number of invites stop spam (ADR-043). The locks make invites at the same moment wait for each other.
  private async mayMailInvite({db,who}:Command,again:boolean){
    for(const key of [who.tenant,who.actor])await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,100))',[key]);
    const {title,name,days,sent,own,stopped,left}=(await db.query<{left:number|null;title:string;name:string|null;days:number;sent:number;own:number|null;stopped:boolean}>(`SELECT w.title,p.name,
      w.invite_limit AS own,w.invites_stopped_at IS NOT NULL AS stopped,
      extract(epoch FROM now()-w.created_at)::float8/86400 AS days,kernel.invites_today($1,$2) AS sent,kernel.first_invites_left($1,$2) AS left
      FROM kernel.workspaces w LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(w.tenant,$2) WHERE w.tenant=$1`,[who.tenant,who.actor])).rows[0];
    if(nameProblem(title)||nameProblem(name??''))throw new InvalidPublication('NounIQ cannot send invites with this name. Write to support@nouniq.com.');
    if(stopped)throw new InvalidPublication('NounIQ stopped the invites of this workspace. Write to support@nouniq.com.');
    // The first people must join before more people get an invite (ADR-045).
    if(!again&&own===null&&left===0)throw new InvalidPublication('A new workspace can invite 3 people first. You can invite 1 more each time somebody joins, and many more after 3 joined. If you cannot wait, write to support@nouniq.com.');
    const most=own??invitesADay(days);
    if(sent>=most)throw new InvalidPublication('You can send '+most+' invites in 24 hours. Try again tomorrow, or write to support@nouniq.com.');
  }

  // An invite that goes out by email (ADR-039). The caller sends the code to the address, and shows it to nobody.
  // With an id, or when an invite for the address waits already, the same row gets a new code and the old link stops.
  async mailInvite(who:Identity,to:{address:string;role:'initiator'|'provider'|'manager'}|{id:string}){
    return this.command(who,'designer',async cmd=>{
      const waits='sent_at IS NOT NULL AND redeemed_at IS NULL AND revoked_at IS NULL AND expires_at>now()';
      const old=(await cmd.db.query<{id:string;role:string;address:string}>('id' in to?
        'SELECT id,role,address FROM kernel.invites WHERE tenant=$1 AND id=$2 AND '+waits+' FOR UPDATE':
        'SELECT id,role,address FROM kernel.invites WHERE tenant=$1 AND address=$2 AND '+waits+' ORDER BY id LIMIT 1 FOR UPDATE',[who.tenant,'id' in to?to.id:to.address])).rows[0];
      if('id' in to&&!old)throw new InvalidPublication('This invite does not wait anymore. Make a new one.');
      await this.mayMailInvite(cmd,!!old);
      const {address,role}='id' in to?old:to,code=randomBytes(24).toString('base64url'),digest=createHash('sha256').update(code).digest('hex');
      const id:string=(await cmd.db.query(old?
        "UPDATE kernel.invites SET digest=$1,role=$3,issued_by=$4,sent_at=now(),expires_at=now()+interval '7 days' WHERE tenant=$2 AND id=$5 RETURNING id":
        "INSERT INTO kernel.invites(digest,tenant,role,issued_by,address,sent_at,expires_at) VALUES($1,$2,$3,$4,$5,now(),now()+interval '7 days') RETURNING id",
        [digest,who.tenant,role,who.actor,old?old.id:address])).rows[0].id;
      await record(cmd,{definition:'Workspace membership',revision:1},old?'invitation.sent_again':'invitation.created',JSON.stringify({id,role,domain:address.split('@')[1],sent:true}));
      return {id,code,fresh:!old};
    });
  }
  // What the person behind an emailed link sees. The code is the proof that they have the inbox.
  async lookInvite(code:string):Promise<Invited|null>{
    return (await this.pool.query('SELECT kernel.look_invite($1) AS invited',[createHash('sha256').update(code).digest('hex')])).rows[0].invited;
  }

  async invitations(who:Identity,page:number){
    return this.command(who,'designer',async ({db})=>{
      const {rows}=await db.query(`SELECT i.id,i.role,i.expires_at,i.address,i.sent_at,issuer.name AS issuer,recipient.name AS recipient,
        CASE WHEN i.revoked_at IS NOT NULL THEN 'Revoked' WHEN i.redeemed_at IS NOT NULL THEN 'Accepted'
          WHEN i.expires_at<=now() THEN 'Expired' ELSE 'Pending' END AS status
        FROM kernel.invites i LEFT JOIN kernel.people issuer ON (i.tenant,i.issued_by)=(issuer.tenant,issuer.actor)
        LEFT JOIN kernel.people recipient ON (i.tenant,i.redeemed_by)=(recipient.tenant,recipient.actor)
        WHERE i.tenant=$1 ORDER BY (i.revoked_at IS NULL AND i.redeemed_at IS NULL AND i.expires_at>now()) DESC,i.expires_at DESC,i.id LIMIT 11 OFFSET $2`,[who.tenant,page*10]);
      return {rows:rows.slice(0,10),more:rows.length>10};
    });
  }

  // unsent: the email did not go out, so the invite is not one of the first 3 (ADR-045).
  async revokeInvitation(who:Identity,id:string,unsent=false){
    return this.command(who,'designer',async cmd=>{
      const row=(await cmd.db.query('SELECT role,sent_at,revoked_at,redeemed_at,expires_at<=now() AS expired FROM kernel.invites WHERE tenant=$1 AND id=$2 FOR UPDATE',[who.tenant,id])).rows[0];
      if(!row)throw Error('Invitation unavailable');
      if(row.revoked_at)return {changed:false};
      if(row.redeemed_at||row.expired)throw new InvalidPublication('Only pending invitations can be revoked.');
      await cmd.db.query("UPDATE kernel.invites SET revoked_at=now(),address='@'||split_part(address,'@',2),sent_at=CASE WHEN $3 THEN NULL ELSE sent_at END WHERE tenant=$1 AND id=$2",[who.tenant,id,unsent]);
      await record(cmd,{definition:'Workspace membership',revision:1},'invitation.revoked',JSON.stringify({id,role:row.role,...(row.sent_at?{sent:true}:{})}));
      return {changed:true};
    });
  }

  // With a tenant, the person is in. Without one, the answer says why not: the address does not fit, or it needs a code first.
  async join(actor: string, name: string, code: string, email = '', proven = false): Promise<{tenant?:string;title?:string;outside?:string[];prove?:boolean;alone?:boolean}> {
    const digest = createHash('sha256').update(code).digest('hex');
    const {answer} = (await this.pool.query('SELECT kernel.join_workspace($1,$2,$3,$4,$5) AS answer', [actor,name,digest,email,proven])).rows[0];
    if (!answer) throw new Error('Invitation unavailable');
    return answer;
  }

  saveApprovalGroup(who:Identity,input:ApprovalGroup){
    return this.command(who,'designer',cmd=>saveGroup(cmd,input),true);
  }
  async organization(who:Identity) {
    return this.command(who,'designer',async ({db})=>{
      const args=[who.tenant];
      const departments=await db.query('SELECT id,name FROM kernel.departments WHERE tenant=$1 ORDER BY name',args);
      const teams=await db.query(`SELECT t.id,t.name,t.department,coalesce(array_agg(m.actor ORDER BY m.actor)
        FILTER(WHERE m.actor IS NOT NULL),'{}') AS members FROM kernel.teams t
        LEFT JOIN kernel.team_members m ON (m.tenant,m.team)=(t.tenant,t.id)
        WHERE t.tenant=$1 GROUP BY t.tenant,t.id ORDER BY t.name`,args);
      const lines=await db.query('SELECT actor,manager FROM kernel.reporting_lines WHERE tenant=$1 ORDER BY actor',args);
      const staffing=await db.query(`SELECT tm.team,tm.actor,tm.work_slots,tm.skills,tm.staffing,kernel.on_shift(tm.staffing) AS on_shift,
        coalesce(l.daily_minutes,480) AS daily,coalesce(l.revision,0) AS limit_revision,l.concurrent,kernel.shared_load(tm.tenant,tm.actor) AS occupied,
        to_char(now() AT TIME ZONE (tm.staffing->>'zone'),'YYYY-MM-DD') AS today,tm.allocation_revision FROM kernel.team_members tm
        JOIN kernel.memberships m USING(tenant,actor) LEFT JOIN kernel.provider_limits l USING(tenant,actor) WHERE tm.tenant=$1 AND m.role='provider' ORDER BY tm.team,tm.actor`,args);
      const groups=await db.query(`SELECT g.id,g.name,g.members,g.revision,g.retired,
        (SELECT coalesce(jsonb_agg(jsonb_build_object('definition',refs.definition,'required',refs.seats) ORDER BY refs.definition),'[]')
         FROM (SELECT v.definition,max(CASE n->>'voting' WHEN 'both' THEN 2 WHEN 'unanimous' THEN 3 WHEN 'majority' THEN 3 ELSE 1 END) AS seats
           FROM (SELECT DISTINCT ON (definition) definition,graph FROM kernel.versions WHERE tenant=g.tenant ORDER BY definition,version DESC) v
           CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') n WHERE n->>'assignment'='approvalGroup' AND n->>'assignee'=g.id::text
           GROUP BY v.definition) refs) AS workflows,
        (SELECT count(*)::int FROM kernel.tasks t WHERE t.tenant=g.tenant AND t.approval_group=g.id AND t.completed_by IS NULL AND t.cancelled_at IS NULL) AS pending
        FROM kernel.approval_groups g WHERE g.tenant=$1 ORDER BY g.name`,args);
      return {approvalGroups:groups.rows,departments:departments.rows,teams:teams.rows,lines:lines.rows,staffing:staffing.rows};
    });
  }

  async memberAccess(who:Identity){
    return this.command(who,'designer',async cmd=>{
      const {db}=cmd;
      const members=await db.query(`SELECT p.actor,p.name,coalesce(a.suspended,false) AS suspended,coalesce(a.revision,0) AS revision,
        ARRAY(SELECT m.role FROM kernel.memberships m WHERE (m.tenant,m.actor)=(p.tenant,p.actor) ORDER BY role) AS roles
        FROM kernel.people p LEFT JOIN kernel.member_access a USING(tenant,actor) WHERE p.tenant=$1 AND p.actor<>$2
        AND NOT EXISTS(SELECT FROM kernel.memberships m WHERE (m.tenant,m.actor)=(p.tenant,p.actor) AND m.role IN ('designer','worker'))
        ORDER BY p.name,p.actor`,[who.tenant,who.actor]);
      const approvals=await db.query(`SELECT t.run,t.node,t.assignment_revision,ARRAY(SELECT jsonb_object_keys(t.ballots)) AS voted,
        (SELECT g.members FROM kernel.approval_groups g WHERE (g.tenant,g.id)=(t.tenant,t.approval_group)) AS allowed,
        (SELECT g.name FROM kernel.approval_groups g WHERE (g.tenant,g.id)=(t.tenant,t.approval_group)) AS group_name,r.definition,r.subject,r.started_by,r.requested_for,t.instructions
        FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) WHERE t.tenant=$1 AND t.assignee IS NULL AND t.kind='approval'
        AND t.completed_by IS NULL AND t.cancelled_at IS NULL ORDER BY r.queued_at,t.run`,[who.tenant]);
      await recordPrivateRead(cmd,{definition:'Workspace access',revision:1},'audit.member_access_viewed',[...members.rows,...approvals.rows]);
      return {members:members.rows,approvals:approvals.rows};
    });
  }

  async changeMemberAccess(who:Identity,actor:string,suspended:boolean,revision:number,reason:string){
    if(!reason.trim()||reason.length>500)throw new InvalidPublication('Give a reason for changing workspace access.');
    return this.command(who,'designer',async cmd=>{
      const {db}=cmd;
      const result=await db.query('SELECT kernel.change_member_access($1,$2,$3,$4) AS changed',[who.tenant,actor,suspended,revision]);
      if(!result.rows[0].changed)throw new InvalidPublication('Membership changed or is protected. Refresh the list.');
      if(suspended){
        await endCoverage(cmd,actor);
        await this.releaseMemberTasks(cmd,actor,['humanTask','approval'],'Workspace access suspended');
        await revokeGroups(cmd,actor);
        await db.query('DELETE FROM kernel.reporting_lines WHERE tenant=$1 AND (actor=$2 OR manager=$2)',[who.tenant,actor]);
        const removed=await db.query('DELETE FROM kernel.team_members WHERE tenant=$1 AND actor=$2 RETURNING team',[who.tenant,actor]);
        for(const row of removed.rows)await recoverQueue(cmd,row.team);
        for(const row of removed.rows)await record(cmd,{definition:'Organization',revision:1},'team.member_removed',JSON.stringify({team:row.team,actor}));
      }
      await record(cmd,{definition:'Workspace membership',revision:revision+1},suspended?'membership.suspended':'membership.restored',JSON.stringify({actor,reason}));
      return {revision:revision+1};
    },true);
  }

  private async releaseMemberTasks(cmd:Command,actor:string,kinds:string[],reason:string){
    const released=await cmd.db.query(`UPDATE kernel.tasks t SET assignee=NULL,coverage_id=NULL,assignment_revision=t.assignment_revision+1
      FROM kernel.runs r WHERE t.tenant=$1 AND t.assignee=$2 AND t.kind=ANY($3::text[]) AND t.completed_by IS NULL AND t.cancelled_at IS NULL
      AND (r.tenant,r.run)=(t.tenant,t.run) RETURNING t.run,t.node,t.kind,t.team,r.definition,r.version AS revision`,[cmd.who.tenant,actor,kinds]);
    for(const task of released.rows)await record(cmd,task,task.kind==='approval'?'approval.unrouted':task.team?'task.queued':'task.unrouted',reason);
  }

  async changeMemberRoles(who:Identity,actor:string,revision:number,current:string[],desired:string[],reason:string){
    if(!reason.trim()||reason.length>500)throw new InvalidPublication('Explain the workspace role change.');
    return this.command(who,'designer',async cmd=>{
      const result=await cmd.db.query('SELECT kernel.change_member_roles($1,$2,$3,$4,$5) AS changed',
        [who.tenant,actor,revision,[...current].sort(),desired]);
      if(!result.rows[0].changed)throw new InvalidPublication('Membership changed or is protected. Refresh the roles.');
      const revoked=current.filter(role=>!desired.includes(role));
      if(revoked.includes('provider')){
        await this.releaseMemberTasks(cmd,actor,['humanTask'],'Provider role removed');
        const ended=await cmd.db.query('UPDATE kernel.team_members SET work_slots=NULL,skills=ARRAY[]::text[],staffing=DEFAULT,allocation_revision=gen_random_uuid() WHERE tenant=$1 AND actor=$2 RETURNING team',[who.tenant,actor]);
        for(const row of ended.rows)await recoverQueue(cmd,row.team);
        for(const row of ended.rows)await record(cmd,{definition:'Organization',revision:1},'team.capacity_ended',JSON.stringify({team:row.team,actor,reason:'Provider role removed'}));
      }
      if(revoked.includes('manager')){
        await endCoverage(cmd,actor);
        await this.releaseMemberTasks(cmd,actor,['approval'],'Manager role removed');
        await revokeGroups(cmd,actor);
        await cmd.db.query('DELETE FROM kernel.reporting_lines WHERE tenant=$1 AND manager=$2',[who.tenant,actor]);
      }
      await record(cmd,{definition:'Workspace membership',revision:revision+1},'membership.roles_changed',JSON.stringify({actor,from:current,to:desired,reason}));
      return {revision:revision+1};
    },true);
  }

  async routeMissingApproval(who:Identity,run:string,node:string,revision:number,manager:string,reason:string){
    if(!reason.trim()||reason.length>500)throw new InvalidPublication('Give a reason for routing the approval.');
    return this.command(who,'designer',async cmd=>{
      const row=(await cmd.db.query(`UPDATE kernel.tasks t SET assignee=$5,assignment_revision=t.assignment_revision+1
        FROM kernel.runs r WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.assignment_revision=$4 AND NOT t.ballots ? $5 AND kernel.group_allows(t.tenant,t.approval_group,$5)
        AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.kind='approval'
        AND (r.tenant,r.run,r.node)=(t.tenant,t.run,t.node) AND r.started_by<>$5 AND r.requested_for IS DISTINCT FROM $5
        AND EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=t.tenant AND m.actor=$5 AND m.role='manager')
        RETURNING t.node,t.run,r.definition,r.version AS revision`,[who.tenant,run,node,revision,manager])).rows[0];
      if(!row)throw new InvalidPublication('Choose an eligible manager for a current unassigned approval.');
      await record(cmd,row,'approval.requested',JSON.stringify({manager,reason}));
      await reconcileCoverage(cmd,run);
      return {routed:true};
    });
  }

  setProviderLimits(who:Identity,input:Limits){
    return this.command(who,'designer',cmd=>saveLimits(cmd,input),true);
  }

  recordEffort(who:Identity,input:Effort){
    return this.command(who,'provider',cmd=>saveEffort(cmd,input));
  }

  async setTeamCapacity(who:Identity,team:string,actor:string,slots:number|null,revision:string,input?:unknown,schedule?:unknown){
    return this.command(who,'designer',async cmd=>{
      if(slots!==null && (!Number.isInteger(slots)||slots<0||slots>1000))throw new InvalidPublication('Choose 0 to 1000 concurrent tasks or leave capacity unset.');
      let skills:string[]|undefined;
      try{if(input!==undefined)skills=skillList(input);}catch{throw new InvalidPublication('Use up to 16 comma-separated skills of 1 to 48 characters.');}
      await lockTeamAssignments(cmd);
      let plan;
      if(schedule!==undefined){
        if(!skills)throw new InvalidPublication('Include the current team skills.');
        try{plan=roster(schedule,skills);}catch(e){throw new InvalidPublication(e instanceof Error?e.message:'Check staffing.');}
      }
      const updated=await cmd.db.query(`UPDATE kernel.team_members tm SET work_slots=$4,staffing=coalesce($7::jsonb,tm.staffing),skills=coalesce($6::text[],tm.skills),allocation_revision=gen_random_uuid()
        WHERE tm.tenant=$1 AND tm.team=$2 AND tm.actor=$3 AND tm.allocation_revision=$5
        AND EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=tm.tenant AND m.actor=tm.actor AND m.role='provider')
        RETURNING allocation_revision`,[who.tenant,team,actor,slots,revision,skills,plan?JSON.stringify(plan):null]);
      if(!updated.rowCount)throw new InvalidPublication('Staffing changed. Refresh the team and review the allocation.');
      await record(cmd,{definition:'Organization',revision:1},'team.capacity_changed',JSON.stringify({team,actor,slots,skills,staffing:plan}));
      return updated.rows[0];
    });
  }

  async allocationHistory(who:Identity,team:string,page:number,days:number){
    return this.command(who,'manager',async({db})=>{
      const {rows}=await db.query(`WITH changes AS MATERIALIZED(
        SELECT seq,event,occurred_at,actor,cause::jsonb AS change FROM kernel.events WHERE tenant=$1 AND definition='Organization'
          AND event IN ('team.capacity_changed','team.member_added','team.member_removed','team.capacity_ended')
          AND occurred_at>=now()-$4::int*interval '1 day' AND pg_input_is_valid(cause,'jsonb')
      ) SELECT e.seq,e.occurred_at,e.event,coalesce(p.name,e.change->>'actor') AS member,
        coalesce(editor.name,e.actor) AS editor,e.change->'skills' AS skills,e.change->>'slots' AS slots,e.change->>'reason' AS reason
        FROM changes e LEFT JOIN kernel.people p ON p.tenant=$1 AND p.actor=e.change->>'actor'
        LEFT JOIN kernel.people editor ON editor.tenant=$1 AND editor.actor=e.actor
        WHERE e.change->>'team'=$2 ORDER BY e.seq DESC LIMIT 26 OFFSET $3`,[who.tenant,team,page*25,days]);
      return {rows:rows.slice(0,25),more:rows.length>25};
    });
  }

  forecastSkills(who:Identity,team:string){
    return this.command(who,'manager',async({db})=>{
      const {rows}=await db.query(`SELECT unnest(skills) AS skill FROM kernel.team_members WHERE tenant=$1 AND team=$2
        UNION SELECT unnest(required_skills) AS skill FROM kernel.tasks WHERE tenant=$1 AND team=$2 AND kind='humanTask'
        ORDER BY skill`,[who.tenant,team]);
      return rows.map(r=>r.skill as string);
    });
  }

  forecast(who:Identity,team:string,zone:string,weeks:number,days:number,skills:unknown){
    return this.command(who,'manager',cmd=>demandSeries(cmd,team,zone,weeks,days,skills));
  }

  async staffingPlan(who:Identity,team:string,day:string,time:string,zone:string,days:number,skills:unknown){
    return this.command(who,'manager',async({db})=>{
      if(!isCalendarDate(day)||day<'1900-01-01'||day>'9998-12-31'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||
        !deadlineZones.some(z=>z===zone)||![7,14,28,90].includes(days))throw new InvalidPublication('Check the coverage dates, time and zone.');
      let tags:string[];
      try{tags=skillList(skills);}catch{throw new InvalidPublication('Check the requested team skills.');}
      return (await db.query(`WITH checks AS (
          SELECT stamp,stamp AT TIME ZONE $5 AS instant FROM generate_series($3::date+$4::time,
            ($3::date+($6::int-1))+$4::time,interval '1 day') stamp
        ), providers AS (
          SELECT tm.actor,p.name,least(coalesce(tm.work_slots,0),l.concurrent) AS work_slots,tm.staffing,tm.skills
          FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor) JOIN kernel.people p USING(tenant,actor)
          LEFT JOIN kernel.provider_limits l USING(tenant,actor)
          WHERE tm.tenant=$1 AND tm.team=$2 AND m.role='provider' AND l.concurrent IS DISTINCT FROM 0
        )
        SELECT to_char(c.stamp,'YYYY-MM-DD') AS day,c.instant,(c.instant AT TIME ZONE $5)<>c.stamp AS skipped,
          coalesce(sum(p.work_slots),0)::int AS slots,
          coalesce(array_agg(p.name ORDER BY p.name,p.actor) FILTER(WHERE p.actor IS NOT NULL),'{}') AS names
        FROM checks c LEFT JOIN providers p ON (c.instant AT TIME ZONE $5)=c.stamp
          AND kernel.on_shift(p.staffing,c.instant) AND kernel.current_skills(p.skills,p.staffing,c.instant) @> $7::text[]
        GROUP BY c.stamp,c.instant ORDER BY c.stamp`,[who.tenant,team,day,time,zone,days,tags])).rows;
    });
  }

  async rosterReport(who:Identity,team:string){
    return this.command(who,'manager',async({db})=>(await db.query(`SELECT tm.actor,p.name,tm.skills,tm.work_slots,tm.staffing,
      kernel.shared_load(tm.tenant,tm.actor) AS occupied,l.concurrent,coalesce(l.daily_minutes,480) AS daily,
      kernel.on_shift(tm.staffing) AS on_shift,to_char(now() AT TIME ZONE (tm.staffing->>'zone'),'YYYY-MM-DD') AS today,
      (SELECT count(*)::int FROM kernel.tasks t WHERE (t.tenant,t.team,t.assignee)=(tm.tenant,tm.team,tm.actor)
        AND t.completed_by IS NULL AND t.cancelled_at IS NULL) AS assigned
      FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor) JOIN kernel.people p USING(tenant,actor)
      LEFT JOIN kernel.provider_limits l USING(tenant,actor) WHERE tm.tenant=$1 AND tm.team=$2 AND m.role='provider' ORDER BY p.name,tm.actor`,[who.tenant,team])).rows);
  }

  async teamCapacity(who:Identity){
    return this.command(who,'manager',async ({db})=>(await db.query(`WITH staffing AS (
        SELECT tm.team,count(*)::int AS providers,count(tm.work_slots)::int AS configured,sum(tm.work_slots)::int AS slots
        FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor)
        WHERE tm.tenant=$1 AND m.role='provider' GROUP BY tm.team
      ), work AS (
        SELECT team,count(*)::int AS tasks,count(*) FILTER(WHERE assignee IS NULL)::int AS unclaimed FROM kernel.tasks
        WHERE tenant=$1 AND team IS NOT NULL AND completed_by IS NULL AND cancelled_at IS NULL GROUP BY team
      ) SELECT t.id,t.name,coalesce(s.providers,0) AS providers,coalesce(s.configured,0) AS configured,s.slots,
        coalesce(w.tasks,0) AS tasks,coalesce(w.unclaimed,0) AS unclaimed
        FROM kernel.teams t LEFT JOIN staffing s ON s.team=t.id LEFT JOIN work w ON w.team=t.id WHERE t.tenant=$1 ORDER BY t.name`,[who.tenant])).rows);
  }

  async createUnit(who:Identity,kind:'team'|'department',name:string,department:string|null=null) {
    return this.command(who,'designer',async cmd=>{
      const {db}=cmd;
      if(!name.trim() || name.trim().length>100) throw new InvalidPublication('Enter a name of up to 100 characters');
      if(department && !(await db.query('SELECT 1 FROM kernel.departments WHERE tenant=$1 AND id=$2',[who.tenant,department])).rowCount)
        throw new InvalidPublication('Choose a workspace department');
      const result=kind==='team'
        ?await db.query('INSERT INTO kernel.teams(tenant,name,department) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',[who.tenant,name.trim(),department])
        :await db.query('INSERT INTO kernel.departments(tenant,name) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING id',[who.tenant,name.trim()]);
      if(!result.rowCount) throw new InvalidPublication('That name is already in use');
      await record(cmd,{definition:'Organization',revision:1},kind+'.created',result.rows[0].id);
      return result.rows[0];
    });
  }

  async setTeamMember(who:Identity,team:string,actor:string,enabled:boolean) {
    return this.command(who,'designer',async cmd=>{
      const {db}=cmd,args=[who.tenant,team,actor];
      await lockTeamAssignments(cmd);
      if(!(await db.query('SELECT 1 FROM kernel.teams WHERE tenant=$1 AND id=$2',args.slice(0,2))).rowCount)
        throw new InvalidPublication('Choose a workspace team');
      if(enabled && !(await db.query("SELECT 1 FROM kernel.people JOIN kernel.memberships USING(tenant,actor) WHERE tenant=$1 AND actor=$2 AND role NOT IN ('worker','agent')",[who.tenant,actor])).rowCount)
        throw new InvalidPublication('Choose a workspace member.');
      const changed=await db.query(enabled?'INSERT INTO kernel.team_members(tenant,team,actor) VALUES($1,$2,$3) ON CONFLICT DO NOTHING':
        'DELETE FROM kernel.team_members WHERE tenant=$1 AND team=$2 AND actor=$3',args);
      if(!changed.rowCount) return false;
      if(!enabled){
        const released=await db.query(`UPDATE kernel.tasks t SET assignee=NULL,assignment_revision=assignment_revision+1
          FROM kernel.runs r WHERE (r.tenant,r.run)=(t.tenant,t.run) AND t.tenant=$1 AND t.team=$2 AND t.assignee=$3
          AND t.completed_by IS NULL AND t.cancelled_at IS NULL RETURNING r.definition,r.version AS revision,t.run,t.node`,args);
        for(const task of released.rows) await record(cmd,task,'task.released',JSON.stringify({from:actor,team,reason:'Team membership removed'}));
      }
      if(!enabled)await recoverQueue(cmd,team);
      await record(cmd,{definition:'Organization',revision:1},enabled?'team.member_added':'team.member_removed',JSON.stringify({team,actor}));
      return true;
    });
  }

  async setManager(who:Identity,actor:string,manager:string|null) {
    return this.command(who,'designer',cmd=>this.changeManager(cmd,actor,manager));
  }
  private async changeManager(cmd:Command,actor:string,manager:string|null){
      const {db,who}=cmd;
      // Serialize reporting-line edits with each other and with dynamic approval dispatch.
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,71))',[who.tenant]);
      if(!(await db.query('SELECT 1 FROM kernel.people WHERE tenant=$1 AND actor=$2',[who.tenant,actor])).rowCount)
        throw new InvalidPublication('Choose a workspace person');
      if(manager){
        if(!(await db.query("SELECT 1 FROM kernel.people JOIN kernel.memberships USING(tenant,actor) WHERE tenant=$1 AND actor=$2 AND role='manager'",[who.tenant,manager])).rowCount)
          throw new InvalidPublication('Choose a workspace manager');
        const cycle=await db.query(`WITH RECURSIVE chain(actor) AS (VALUES($2::text) UNION SELECT l.manager
          FROM kernel.reporting_lines l JOIN chain c ON l.actor=c.actor WHERE l.tenant=$1) SELECT 1 FROM chain WHERE actor=$3`,[who.tenant,manager,actor]);
        if(cycle.rowCount) throw new InvalidPublication('A reporting line must not form a cycle');
        await db.query(`INSERT INTO kernel.reporting_lines VALUES($1,$2,$3) ON CONFLICT(tenant,actor)
          DO UPDATE SET manager=EXCLUDED.manager`,[who.tenant,actor,manager]);
      }else await db.query('DELETE FROM kernel.reporting_lines WHERE tenant=$1 AND actor=$2',[who.tenant,actor]);
      const routed=await db.query(`UPDATE kernel.tasks t SET assignee=CASE WHEN r.started_by<>$3 THEN $3 END,coverage_id=NULL,assignment_revision=t.assignment_revision+1
        FROM kernel.runs r JOIN kernel.versions v USING(tenant,definition,version)
        WHERE t.tenant=$1 AND coalesce(r.requested_for,r.started_by)=$2 AND (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node)
        AND t.kind='approval' AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND (t.assignee IS DISTINCT FROM CASE WHEN r.started_by<>$3 THEN $3 END OR t.coverage_id IS NOT NULL)
        AND EXISTS(SELECT FROM jsonb_array_elements(v.graph->'nodes') n WHERE n->>'id'=t.node AND n->>'assignment'='requesterManager')
        RETURNING r.definition,r.version AS revision,t.run,t.node,t.assignee`,[who.tenant,actor,manager]);
      for(const task of routed.rows) await record(cmd,task,task.assignee?'approval.requested':'approval.unrouted','Reporting line updated');
      if(routed.rowCount)await reconcileCoverage(cmd);
      await record(cmd,{definition:'Organization',revision:1},'reporting_line.updated',JSON.stringify({actor,manager}));
      return true;
  }

  async teamPage(who:Identity,term:string,urgent:boolean,page:number,target:string|null,team=''){
    return this.command(who,'provider',async ({db})=>{
      const spare:Spare=await spareTime(db,who);
      const found=(await db.query(`WITH sized AS MATERIALIZED (
      SELECT a.*,(SELECT (k->>'minutes')::int FROM jsonb_array_elements($7::jsonb) k WHERE k->>'definition'=a.definition AND k->>'node'=a.node) AS minutes
      FROM (${unclaimedWork}) a
    ), available AS MATERIALIZED (
      -- The most urgent jobs go first into the free time that is left today.
      SELECT s.*,coalesce(minutes IS NOT NULL AND sum(minutes) OVER(PARTITION BY minutes IS NULL ORDER BY priority DESC,due_at NULLS LAST,queued_at,run)<=$8::int,false) AS fits FROM sized s
    ), matches AS MATERIALIZED (
      SELECT a.*,row_number() OVER(ORDER BY fits DESC,priority DESC,due_at NULLS LAST,queued_at,run) AS pos
      FROM available a WHERE ($3='' OR strpos(lower(concat_ws(' ',definition,team,run)),lower($3))>0)
        AND (NOT $4 OR priority>=2) AND ($6::uuid IS NULL OR run=$6) AND ($9='' OR team=$9)
    ), counts AS (
      SELECT count(*)::int AS matched,least(greatest(0,(count(*)::int-1)/10),$5::int) AS page FROM matches
    )
    SELECT page,matched,(SELECT count(*)::int FROM available) AS total,(SELECT count(*)::int FROM available WHERE fits) AS fitting,
      coalesce((SELECT jsonb_agg(to_jsonb(m)-'pos' ORDER BY pos) FROM matches m
        WHERE pos>page*10 AND pos<=page*10+10),'[]'::jsonb) AS rows
    FROM counts`,[who.tenant,who.actor,term,urgent,page,target,JSON.stringify(spare.known),spare.free,team])).rows[0];
      return {...found,free:spare.free,off:spare.off,unskilled:spare.unskilled,teams:spare.teams};
    });
  }

  // People, places and things. Who holds a thing is private enough to leave a trace, as it does for administrators.
  lookup(who:Identity,role:LookupRole,kind:'people'|'places'|'things',q:LookupQuery,f?:PeopleFilter){
    return this.command(who,role,async cmd=>{
      if(kind==='people')return findPeople(cmd,role,q,f);
      if(kind==='places')return findPlaces(cmd,role,q);
      const found=await findThings(cmd,role,q);
      await recordPrivateRead(cmd,{definition:'Equipment custody',revision:1,node:'list/'+q.filter},'audit.custody_viewed',found.rows.filter(r=>r.holder_id),found.page);
      return found;
    });
  }
  lookupOne(who:Identity,role:LookupRole,kind:'person'|'place'|'thing',id:string){
    return this.command(who,role,async cmd=>{
      if(kind==='place')return readPlace(cmd,role,id);
      const card=kind==='person'?await readPerson(cmd,role,id):await readThing(cmd,role,id);
      await recordPrivateRead(cmd,{definition:'Equipment custody',revision:1,node:id},'audit.custody_viewed','turns' in card?card.turns:card.things);
      return card;
    });
  }
  // Everybody at the company, also a person who never signs in.
  personRequests(who:Identity,actor:string,q:LookupQuery,state:''|'open'|'closed'){return this.command(who,'designer',cmd=>personRequests(cmd,actor,q,state));}
  savePerson(who:Identity,p:PersonInput,manager?:string|null){
    return this.command(who,'designer',async cmd=>{
      const saved=await savePerson(cmd,p);
      if(manager!==undefined&&manager!==((await cmd.db.query('SELECT manager FROM kernel.reporting_lines WHERE tenant=$1 AND actor=$2',[who.tenant,p.id])).rows[0]?.manager??null))await this.changeManager(cmd,p.id,manager);
      return saved;
    });
  }
  deletePerson(who:Identity,id:string){return this.command(who,'designer',cmd=>deletePerson(cmd,id));}
  importPeople(who:Identity,rows:PersonEntry[]){return this.command(who,'designer',cmd=>importPeople(cmd,rows,()=>'person:'+randomUUID()));}
  guides(who:Identity){
    return this.command(who,'provider',async cmd=>library(cmd,(await eligibleServices(cmd.db,who)).rows.map(s=>s.definition)));
  }

  async teamQueue(who:Identity){
    // Preserve the existing list response for clients predating the paged team queue.
    return this.command(who,'provider',async ({db})=>(await db.query(`SELECT run,node,assignment_revision,definition,priority,team
      FROM (${unclaimedWork}) q ORDER BY priority DESC,due_at NULLS LAST,queued_at,run`,[who.tenant,who.actor])).rows);
  }

  async takeTeamTask(who:Identity,run:string,node:string,revision:number,claim:boolean) {
    return this.command(who,'provider',async cmd=>{
      await lockTeamAssignments(cmd);
      const task=await cmd.db.query(`SELECT t.team,t.assignee,t.assignment_revision,r.definition,r.version,kernel.on_shift(m.staffing) AND kernel.current_skills(m.skills,m.staffing) @> t.required_skills AS qualified
        FROM kernel.tasks t JOIN kernel.team_members m ON (m.tenant,m.team)=(t.tenant,t.team)
        JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(t.tenant,t.run,t.node)
        WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND m.actor=$4 AND t.completed_by IS NULL AND t.cancelled_at IS NULL
        FOR UPDATE OF t`,[who.tenant,run,node,who.actor]);
      if(!task.rowCount) throw Error('Task unavailable');
      const row=task.rows[0];
      if(claim)await this.requireTeamRoom(cmd,who.actor);
      if(claim&&!row.qualified)throw new InvalidPublication('This task requires an on-shift provider with current team skills.');
      if(row.assignment_revision!==revision || row.assignee!==(claim?null:who.actor)) throw Error('Assignment changed. Review the current owner.');
      await cmd.db.query('UPDATE kernel.tasks SET assignee=$4,assignment_revision=assignment_revision+1 WHERE tenant=$1 AND run=$2 AND node=$3',
        [who.tenant,run,node,claim?who.actor:null]);
      await record(cmd,{definition:row.definition,revision:row.version,run,node},claim?'task.claimed':'task.released',JSON.stringify({team:row.team,provider:who.actor}));
      return {revision:revision+1};
    });
  }

  async serviceReviews(who:Identity,role:'provider'|'manager'|'designer',change?:{id:string;revision:number;version:number;next:string;note:string}){
    return this.command(who,role,async cmd=>{
      if(change){
        if(!isCalendarDate(change.next)||!change.note.trim()||change.note.length>500)
          throw new InvalidPublication('Choose a future review date and describe what you checked.');
        await lockTeamAssignments(cmd);
        await cmd.db.query(`SELECT d.definition FROM kernel.drafts d JOIN kernel.service_directory s USING(tenant,definition)
          WHERE s.tenant=$1 AND s.id=$2 FOR SHARE OF d`,[who.tenant,change.id]);
      }
      const filter=change?'s.id=$4':"s.review_on<=timezone('UTC',now())::date";
      const reviews=await cmd.db.query(`SELECT s.id,s.definition,s.review_on::text,s.revision,v.version,
        to_char(timezone('UTC',now()),'YYYY-MM-DD') AS today,coalesce(t.name,(SELECT name FROM kernel.people WHERE tenant=s.tenant AND actor=s.responsible)) AS team
        FROM kernel.service_directory s JOIN LATERAL (SELECT version,graph FROM kernel.versions
          WHERE tenant=s.tenant AND definition=s.definition ORDER BY version DESC LIMIT 1) v ON true
        CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') step
        LEFT JOIN kernel.teams t ON t.tenant=s.tenant AND t.id::text=step->>'ownerTeam'
        WHERE s.tenant=$1 AND NOT s.managed AND NOT s.retired AND step->>'type'='start'
        AND ($3='designer' OR EXISTS(SELECT FROM kernel.team_members tm WHERE tm.tenant=s.tenant AND tm.team=t.id AND tm.actor=$2))
        AND `+filter+' ORDER BY s.review_on,s.definition '+(change?'FOR UPDATE OF s':'LIMIT 50'),
        change?[who.tenant,who.actor,role,change.id]:[who.tenant,who.actor,role]);
      if(!change)return reviews.rows;
      const row=reviews.rows[0];
      if(!row)throw new InvalidPublication('This service review is unavailable.');
      const cause=JSON.stringify({policyRevision:change.revision,version:change.version,next:change.next,note:change.note.trim()});
      if(row.revision!==change.revision||row.version!==change.version){
        const prior=await cmd.db.query(`SELECT FROM kernel.events WHERE tenant=$1 AND definition=$2
          AND actor=$3 AND event='service.recertified' AND cause=$4 LIMIT 1`,[who.tenant,row.definition,who.actor,cause]);
        if(prior.rowCount)return [];
        throw new InvalidPublication('Service settings changed. Refresh the review.');
      }
      if(!row.review_on||row.review_on>row.today||change.next<=row.today)
        throw new InvalidPublication('Review a due service and choose a future review date.');
      await cmd.db.query('UPDATE kernel.service_directory SET review_on=$3,revision=revision+1 WHERE tenant=$1 AND id=$2',
        [who.tenant,row.id,change.next]);
      await record(cmd,{definition:row.definition,revision:row.version},'service.recertified',cause);
      return [];
    });
  }

  async fillCatalogDefaults(who:Identity,role:'designer'|'worker',token?:string){
    return this.command(who,role,cmd=>catalogDefaults(cmd,token),token!==undefined);
  }

  async catalogSettings(who:Identity){
    return this.command(who,'designer',serviceReadiness);
  }

  async bulkCatalog(who:Identity,ids:string[],action:'retire'|'restore'|'review'|'audience',value:string|null,apply:boolean,token:string,reason:string){
    if(!ids.length||ids.length>100||new Set(ids).size!==ids.length)throw new InvalidPublication('Choose between one and 100 distinct services.');
    if(apply&&(!reason.trim()||reason.length>500))throw new InvalidPublication('Give a reason for the service policy change.');
    return this.command(who,'designer',async cmd=>{
      if(action==='audience'&&value&&!(await cmd.db.query('SELECT FROM kernel.teams WHERE tenant=$1 AND id::text=$2',[who.tenant,value])).rowCount)
        throw new InvalidPublication('Choose a workspace team.');
      const {rows}=await cmd.db.query(`SELECT s.id,s.definition,s.revision,s.retired,s.audience,s.review_on::text,
        (SELECT count(*)::int FROM kernel.runs r WHERE r.tenant=s.tenant AND r.definition=s.definition AND r.state IN ('ready','waiting')) AS open
        FROM kernel.service_directory s WHERE s.tenant=$1 AND NOT s.managed AND s.id=ANY($2::uuid[]) ORDER BY s.id`+(apply?' FOR UPDATE OF s':''),
        [who.tenant,ids]);
      if(rows.length!==ids.length)throw new InvalidPublication('One or more selected services are unavailable.');
      const before=(row:typeof rows[number])=>action==='review'?row.review_on:action==='audience'?row.audience:row.retired;
      const after=action==='review'||action==='audience'?value:action==='retire';
      const changes=rows.map(row=>({id:row.id,name:row.definition,revision:row.revision,open:row.open,before:before(row),after}));
      const signature=createHash('sha256').update(JSON.stringify([who.tenant,action,value,rows.map(row=>[row.id,row.revision])])).digest('hex');
      if(apply){
        if(token!==signature)throw new InvalidPublication('Service settings changed. Preview the selection again.');
        for(const change of changes.filter(c=>c.before!==c.after)){
          const column=action==='review'?'review_on':action==='audience'?'audience':'retired';
          await cmd.db.query('UPDATE kernel.service_directory SET '+column+'=$3,revision=revision+1 WHERE tenant=$1 AND id=$2',[who.tenant,change.id,after]);
          await record(cmd,{definition:change.name,revision:change.revision+1},'service.policy_updated',JSON.stringify({action,from:change.before,to:after,reason}));
        }
      }
      return {changes,token:signature};
    });
  }

  async setCatalog(who:Identity,id:string,revision:number,retired:boolean,audience:string|null,hours:string,review:string|null,childOnly?:boolean,targets?:unknown){
    return this.command(who,'designer',async cmd=>{
      if(audience && !(await cmd.db.query('SELECT 1 FROM kernel.teams WHERE tenant=$1 AND id=$2',[who.tenant,audience])).rowCount)
        throw new InvalidPublication('Choose a workspace team.');
      const policy=targets===undefined?undefined:parseTargets(targets);
      const updated=await cmd.db.query(`UPDATE kernel.service_directory SET targets=CASE WHEN $9 THEN $10::jsonb ELSE targets END,retired=$4,audience=$5,hours=$6,review_on=$7,child_only=coalesce($8,child_only),revision=revision+1
        WHERE tenant=$1 AND id=$2 AND revision=$3 AND NOT managed RETURNING definition,revision`,[who.tenant,id,revision,retired,audience,hours,review,childOnly??null,policy!==undefined,policy?JSON.stringify(policy):null]);
      if(!updated.rowCount) throw Error('Assignment changed. Reload the service settings.');
      await record(cmd,updated.rows[0],'service.policy_updated',JSON.stringify({retired,audience,hours,review,childOnly,targets:policy}));
      return updated.rows[0];
    });
  }

  nounTypes(who:Identity){
    return this.command(who,'designer',async({db})=>(await db.query(`SELECT t.id,t.title,t.revision,s.fields FROM kernel.noun_types t
      JOIN kernel.noun_schemas s ON (s.tenant,s.type_id,s.version)=(t.tenant,t.id,t.revision) WHERE t.tenant=$1 ORDER BY t.title`,[who.tenant])).rows);
  }
  nounTypeVersions(who:Identity,id:string){
    return this.command(who,'designer',async({db})=>(await db.query(`SELECT version,title,fields FROM kernel.noun_schemas
      WHERE tenant=$1 AND type_id=$2 ORDER BY version DESC`,[who.tenant,id])).rows);
  }
  saveNounType(who:Identity,id:string,revision:number,title:string,fields:unknown){
    return this.command(who,'designer',async cmd=>{
      const result=await saveType(cmd,id,revision,title,fields);
      await record(cmd,{definition:'Workspace record types',revision:result.revision},'noun.schema_published',id);
      return result;
    });
  }
  noun(who:Identity,role:'initiator'|'designer',id:string){
    return this.command(who,role,async cmd=>{
      const item=await readNoun(cmd,role,id);
      if(role==='designer')await recordPrivateRead(cmd,{definition:'Workspace record',revision:item.revision,node:id},'audit.record_viewed',[{id,revision:item.revision}]);
      return item;
    });
  }
  saveNounRecord(who:Identity,input:NounInput){
    return this.command(who,'designer',async cmd=>{
      const result=await saveNoun(cmd,input);
      await record(cmd,{definition:'Directory',revision:result.revision},input.revision?'noun.updated':'noun.created',
        JSON.stringify({id:input.id,type:input.type,version:input.version,archived:input.archived}));
      return result;
    });
  }

  async directory(who:Identity,role:'designer'|'initiator'){
    return this.command(who,role,async ({db})=>(await db.query(`SELECT id,kind,reference,title,custodian,revision,archived,
      CASE WHEN kind='asset' THEN EXISTS(SELECT FROM kernel.equipment_loans l WHERE l.tenant=d.tenant AND l.asset=d.id AND l.returned_at IS NULL) END AS on_loan
      FROM kernel.directory_records d WHERE tenant=$1 AND ($2='designer' OR (NOT archived AND (custodian IS NULL OR custodian=$3)))
      ORDER BY kind,reference,id`,[who.tenant,role,who.actor])).rows);
  }

  async importDirectory(who:Identity,input:unknown,commit:boolean){
    return this.command(who,'designer',async cmd=>{
      let file:DirectoryFile;
      try{file=readDirectoryFile(input);}catch(error){throw new InvalidPublication((error as Error).message);}
      const members=new Set((await cmd.db.query('SELECT actor FROM kernel.people WHERE tenant=$1',[who.tenant])).rows.map(r=>r.actor));
      let created=0,existing=0;
      // A deterministic lock order allows overlapping imports to run concurrently.
      const entries=file.records.map((entry,index)=>({entry,index})).sort((a,b)=>a.entry.kind.localeCompare(b.entry.kind)||Buffer.compare(Buffer.from(a.entry.reference),Buffer.from(b.entry.reference)));
      for(const {entry:r,index} of entries){
        const prefix='Row '+(index+1)+' ('+r.reference+'): ';
        if(r.custodian&&!members.has(r.custodian))throw new InvalidPublication(prefix+'unknown workspace custodian.');
        const key=[who.tenant,r.kind,r.reference];
        if(commit){
          const added=await cmd.db.query(`INSERT INTO kernel.directory_records(tenant,kind,reference,title,custodian,archived,id,created_by)
            VALUES($1,$2,$3,$4,$5,$6,gen_random_uuid(),$7) ON CONFLICT(tenant,kind,reference) DO NOTHING RETURNING id`,[...key,r.title,r.custodian,r.archived,who.actor]);
          if(added.rowCount){
            await record(cmd,{definition:'Directory',revision:1},'directory.created',JSON.stringify({id:added.rows[0].id,kind:r.kind,reference:r.reference,archived:r.archived,custodian:r.custodian,source:'directory import'}));
            created++;continue;
          }
        }
        const row=(await cmd.db.query(`SELECT title,custodian,archived FROM kernel.directory_records WHERE tenant=$1 AND kind=$2 AND reference=$3 FOR SHARE`,key)).rows[0];
        if(!row){created++;continue;}
        if(row.title!==r.title||row.custodian!==r.custodian||row.archived!==r.archived)
          throw new InvalidPublication(prefix+'the existing record has different settings. Edit it individually or correct the file.');
        existing++;
      }
      return {created,existing};
    });
  }

  async requestEquipmentReturn(who:Identity,loan:string,submission:string){
    return this.command(who,'initiator',async cmd=>{
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,101))',[JSON.stringify([who.tenant,submission])]);
      const held=(await cmd.db.query(`SELECT d.title,d.reference,l.returned_at FROM kernel.equipment_loans l JOIN kernel.directory_records d
        ON (d.tenant,d.id)=(l.tenant,l.asset) WHERE l.tenant=$1 AND l.id=$2 AND l.borrower=$3 FOR UPDATE OF l`,[who.tenant,loan,who.actor])).rows[0];
      if(!held)throw new InvalidPublication('Equipment loan unavailable.');
      const prior=(await cmd.db.query('SELECT c.run,er.loan FROM kernel.equipment_return_commands c JOIN kernel.equipment_returns er USING(tenant,run) WHERE c.tenant=$1 AND c.submission=$2',[who.tenant,submission])).rows[0];
      if(prior){if(prior.loan!==loan)throw new InvalidPublication('This submission belongs to different equipment.');return {run:prior.run,created:false};}
      if(held.returned_at)throw new InvalidPublication('This equipment was already returned.');
      const open=(await cmd.db.query(`SELECT er.run FROM kernel.equipment_returns er JOIN kernel.runs r USING(tenant,run)
        WHERE er.tenant=$1 AND er.loan=$2 AND r.state IN ('ready','waiting')`,[who.tenant,loan])).rows[0];
      const remember=(run:string)=>cmd.db.query('INSERT INTO kernel.equipment_return_commands(tenant,submission,run) VALUES($1,$2,$3)',[who.tenant,submission,run]);
      if(open){await remember(open.run);return {run:open.run,created:false};}
      const terms=(await cmd.db.query('SELECT revision,requested FROM kernel.equipment_terms WHERE tenant=$1 AND loan=$2 ORDER BY revision DESC LIMIT 1',[who.tenant,loan])).rows[0];
      if(terms?.requested)await updateTerms(cmd,{loan,revision:terms.revision,action:'withdraw'});
      const definition=await this.generalDefinition(cmd),title=('Return '+held.title).slice(0,120);
      const run=await this.startRun(cmd,definition,1,'@equipment-return/'+submission,
        {subject:title,details:'Arrange collection and record the return of '+held.reference+'.',context:''},[],true);
      await this.labelGeneral(cmd,run,title,'','asset');
      await cmd.db.query('INSERT INTO kernel.equipment_returns(tenant,loan,run) VALUES($1,$2,$3)',[who.tenant,loan,run]);
      await remember(run);
      await record(cmd,{run,definition,revision:1},'equipment.return_requested',loan);
      return {run,created:true};
    });
  }

  changeLoan(who:Identity,input:TermChange){
    const role=input.action==='extend'||input.action==='withdraw'?'initiator':'manager';
    return this.command(who,role,cmd=>updateTerms(cmd,input));
  }

  loanSummary(who:Identity,role:'manager'|'initiator'){
    return this.command(who,role,async({db})=>(await db.query(`WITH held AS (
      SELECT `+loanFields+` FROM kernel.equipment_loans l`+loanJoin+`
      WHERE l.tenant=$1 AND ($2='manager' OR l.borrower=$3) AND l.returned_at IS NULL
        AND NOT EXISTS (SELECT FROM kernel.equipment_returns er JOIN kernel.runs r USING(tenant,run)
          WHERE (er.tenant,er.loan)=(l.tenant,l.id) AND r.state IN ('ready','waiting'))
    ) SELECT count(*) FILTER(WHERE due<today)::int AS overdue,
      count(*) FILTER(WHERE due::date BETWEEN today::date AND today::date+6)::int AS soon,
      count(requested)::int AS pending FROM held`,[who.tenant,role,who.actor])).rows[0]);
  }

  loanReview(who:Identity,filter:string,term:string,page:number){
    return this.command(who,'manager',async cmd=>{
      const result=await reviewLoans(cmd,filter,term,page);
      await recordPrivateRead(cmd,{definition:'Equipment custody',revision:1},'audit.custody_viewed',result.rows,page);
      return result;
    });
  }

  loanTimeline(who:Identity,loan:string,page:number){
    if(!Number.isInteger(page)||page<0||page>100000)throw new InvalidPublication('Choose a history page.');
    return this.command(who,'initiator',async({db})=>{
      const {rows}=await db.query(`SELECT e.action,e.recorded_at,e.due::text,e.requested::text,e.revision
        FROM kernel.equipment_loans l JOIN kernel.equipment_terms e ON (l.tenant,l.id)=(e.tenant,e.loan)
        WHERE l.tenant=$1 AND l.id=$2 AND l.borrower=$3 ORDER BY e.revision DESC LIMIT 21 OFFSET $4`,
        [who.tenant,loan,who.actor,page*20]);
      return {rows:rows.slice(0,20),more:rows.length>20};
    });
  }

  async equipmentHistory(who:Identity,id:string|null,page=0,returned=false){
    return this.command(who,id?'designer':'initiator',async cmd=>{
      const rows=(await cmd.db.query(`SELECT l.id AS loan,d.id AS asset,d.title,d.reference,l.issued_at,l.returned_at,l.issue_run,l.initial_due::text,`+loanFields+`,
        (SELECT er.run FROM kernel.equipment_returns er JOIN kernel.runs r USING(tenant,run)
          WHERE (er.tenant,er.loan)=(l.tenant,l.id) AND r.state IN ('ready','waiting') LIMIT 1) AS open_return,p.name AS borrower FROM kernel.equipment_loans l JOIN kernel.directory_records d ON (d.tenant,d.id)=(l.tenant,l.asset)
        LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(l.tenant,l.borrower)`+loanJoin+`
        WHERE l.tenant=$1 AND CASE WHEN $2::uuid IS NULL THEN l.borrower=$3 AND (l.returned_at IS NOT NULL)=$5 ELSE l.asset=$2 END
        ORDER BY CASE WHEN $5 THEN l.returned_at ELSE l.issued_at END DESC,l.id LIMIT 50 OFFSET $4`,[who.tenant,id,who.actor,page*50,returned])).rows;
      if(id)await recordPrivateRead(cmd,{definition:'Equipment custody',node:id,revision:1},'audit.custody_viewed',rows,page);
      return rows;
    });
  }

  async equipmentWork(who:Identity,run:string,node:string,change?:EquipmentAction){
    return this.command(who,'provider',async cmd=>{
      const result=await taskEquipment(cmd.db,who,run,node,change);
      if(change&&result.changed)await record(cmd,{run,node,definition:result.task.definition,revision:result.task.version},
        change.action==='issue'?'equipment.issued':'equipment.returned',JSON.stringify({asset:change.asset,loan:change.loan,due:change.due}));
      return {rows:result.rows,changed:result.changed};
    });
  }

  async saveRecord(who:Identity,id:string,revision:number,kind:'asset'|'place',reference:string,title:string,custodian:string|null,archived:boolean){
    return this.command(who,'designer',async cmd=>{
      const args=[who.tenant,id,kind,reference,title,custodian,archived];
      if(custodian && !(await cmd.db.query('SELECT FROM kernel.people WHERE tenant=$1 AND actor=$2',[who.tenant,custodian])).rowCount)
        throw new InvalidPublication('Choose a workspace member.');
      const result=revision===0?await cmd.db.query(`INSERT INTO kernel.directory_records(tenant,id,kind,reference,title,custodian,archived,created_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING revision`,[...args,who.actor]):
        await cmd.db.query(`UPDATE kernel.directory_records SET title=$5,custodian=$6,archived=$7,revision=revision+1
          WHERE tenant=$1 AND id=$2 AND kind=$3 AND reference=$4 AND revision=$8 RETURNING revision`,[...args,revision]);
      if(!result.rowCount) throw new InvalidPublication('The reference is already in use or the record changed. Reload the directory.');
      await record(cmd,{definition:'Directory',revision:result.rows[0].revision},revision?'directory.updated':'directory.created',JSON.stringify({id,kind,reference,archived,custodian}));
      return result.rows[0];
    });
  }

  async generalRequest(who:Identity,key:string,subject:string,details:string,context:string,uploads:unknown,category:string|null=null,needs:string|null=null){
    return this.command(who,'initiator',cmd=>this.intakeGeneral(cmd,key,subject,details,context,uploads,category,needs));
  }
  private async generalDefinition(cmd:Command):Promise<string>{
    const {who,db}=cmd;
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,73))',[who.tenant]);
    let definition=(await db.query('SELECT definition FROM kernel.service_directory WHERE tenant=$1 AND managed',[who.tenant])).rows[0]?.definition;
    if(!definition){
      definition='General request';
      if((await db.query('SELECT FROM kernel.drafts WHERE tenant=$1 AND definition=$2',[who.tenant,definition])).rowCount)
        definition+=' '+randomUUID();
      const graph={nodes:[{id:'start',type:'start',questions:[
        {id:'subject',label:'Request',required:true},{id:'details',label:'Details',required:true},{id:'context',label:'Related record',required:false,kind:'context'}]},
        {id:'fulfill',type:'humanTask',assignee:'',assignment:'triage',instructions:'Fulfill the request and verify the outcome.'},
        {id:'done',type:'end',outcome:'Request fulfilled'}],edges:[{from:'start',to:'fulfill'},{from:'fulfill',to:'done'}]};
      validate(graph);
      const args=[who.tenant,definition,JSON.stringify(graph)];
      await db.query('INSERT INTO kernel.drafts(tenant,definition,revision,graph) VALUES($1,$2,1,$3)',args);
      await db.query('UPDATE kernel.service_directory SET managed=true WHERE tenant=$1 AND definition=$2',args.slice(0,2));
      await db.query('INSERT INTO kernel.versions(tenant,definition,version,number,graph) VALUES($1,$2,1,1,$3)',args);
      await record(cmd,{definition,revision:1},'intake.initialized','workspace intake');
    }
    return definition;
  }
  async generalDraft(who:Identity,id:string,category:'asset'|'place'|'custom'|'general',answers:unknown,files:unknown,suggestion?:{id:string;definition:string;version:number}){
    return this.command(who,'initiator',async cmd=>{
      const definition=await this.generalDefinition(cmd);
      await createIntake(cmd,id,definition,1,category);
      if(category==='general' && answers && typeof answers==='object' && 'context' in answers){
        if(answers.context)throw new InvalidAnswers('Choose an equipment or facilities request for a related record.');
        const {context,...rest}=answers;answers=rest;
      }
      await updateIntake(cmd,id,1,id,answers,files);
      if(suggestion)return createIntake(cmd,suggestion.id,suggestion.definition,suggestion.version);
      return {id};
    });
  }
  private async intakeGeneral(cmd:Command,key:string,subject:string,details:string,context:string,uploads:unknown,category:string|null,needs:string|null=null){
    const definition=await this.generalDefinition(cmd);
    const run=await this.startRun(cmd,definition,1,'@general/'+key,{subject,details,context},uploads,true,undefined,false,needs);
    return this.labelGeneral(cmd,run,subject,context,category);
  }
  private async labelGeneral(cmd:Command,run:string,subject:string,context:string,category:string|null){
    const {db,who}=cmd;
    if(!subject.trim()||subject.length>120)throw new InvalidAnswers('Use 1–120 characters for the request title.');
    if(context){
      const linked=(await db.query('SELECT kind FROM kernel.directory_records WHERE tenant=$1 AND id=$2',[who.tenant,context])).rows[0];
      if(category && linked?.kind!==category)throw new InvalidPublication('The record and request type do not match.');
      category=linked.kind;
    }
    category??='general';
    if(category==='custom'&&!context)throw new InvalidAnswers('Choose a workspace record.');
    const saved=await db.query('UPDATE kernel.runs SET subject=$3,request_type=$4 WHERE tenant=$1 AND run=$2 AND (request_type IS NULL OR request_type=$4) RETURNING run',[who.tenant,run,subject,category]);
    if(!saved.rowCount) throw new InvalidPublication('This submission already used another request type.');
    return {run};
  }
  queueSnapshot(who:Identity){
    return this.command(who,'designer',cmd=>queueSnapshot(cmd.db,who.tenant));
  }

  async studio(who: Identity) {
    return this.command(who, 'designer', async ({db}) => {
      const drafts = await db.query(`SELECT d.definition,d.revision,d.graph,max(v.version) AS published,jsonb_object_agg(v.version,v.number) FILTER(WHERE v.version IS NOT NULL) AS numbers,
        (SELECT count(*)::int FROM kernel.runs r WHERE (r.tenant,r.definition)=(d.tenant,d.definition)) AS run_count FROM kernel.drafts d
        LEFT JOIN kernel.versions v USING(tenant,definition) WHERE d.tenant=$1 AND NOT EXISTS (SELECT FROM kernel.service_directory s WHERE (s.tenant,s.definition)=(d.tenant,d.definition) AND s.managed) GROUP BY d.tenant,d.definition ORDER BY d.definition`, [who.tenant]);
      const people = await db.query(`SELECT p.actor,p.name,array_agg(m.role ORDER BY m.role) AS roles FROM kernel.people p
        JOIN kernel.memberships m USING(tenant,actor) WHERE p.tenant=$1 GROUP BY p.tenant,p.actor ORDER BY p.name,p.actor`, [who.tenant]);
      const runs = await db.query(`SELECT r.run,r.definition,r.version,r.state,r.closure_kind,r.queued_at,r.node,r.blocked_reason,r.wake_at,r.waiting_signal,t.kind,d.state AS delivery FROM kernel.runs r
        LEFT JOIN kernel.deliveries d ON (d.tenant,d.run,d.node)=(r.tenant,r.run,r.node)
        LEFT JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node) AND t.completed_by IS NULL AND t.cancelled_at IS NULL
        WHERE r.tenant=$1 ORDER BY r.queued_at DESC LIMIT 50`, [who.tenant]);
      return { drafts:drafts.rows, people:people.rows, runs:runs.rows };
    });
  }

  async versions(who: Identity, definition: string) {
    return this.command(who, 'designer', async ({db}) => (await db.query(
      `SELECT v.version,v.number,v.graph,e.occurred_at AS published_at,p.name AS publisher,
        (SELECT count(*)::int FROM kernel.runs r WHERE (r.tenant,r.definition,r.version)=(v.tenant,v.definition,v.version) AND r.state IN ('ready','waiting')) AS open
      FROM kernel.versions v LEFT JOIN LATERAL (SELECT occurred_at,actor FROM kernel.events WHERE tenant=v.tenant AND definition=v.definition AND revision=v.version AND event='version.published'
        ORDER BY seq LIMIT 1) e ON true LEFT JOIN kernel.people p ON p.tenant=v.tenant AND p.actor=e.actor
      WHERE v.tenant=$1 AND v.definition=$2 ORDER BY v.version DESC`,
      [who.tenant,definition])).rows);
  }

  async sourceService(who:Identity,definition:string,version:number){
    return this.command(who,'initiator',async ({db})=>{
      const found=await eligibleServices(db,who,definition,version);
      if(!found.rowCount)throw new Error('Published version unavailable');
      return found.rows[0];
    });
  }

  views(who:Identity,role:ViewRole,edit?:ViewEdit){
    return this.command(who,role==='forecast'?'manager':role,cmd=>savedViews(cmd,role,edit));
  }

  advisoryBoard(who:Identity){
    return this.command(who,'manager',board);
  }
  publishNotice(who:Identity,input:AdvisoryEdit){
    return this.command(who,'manager',cmd=>publishNotice(cmd,input),true);
  }
  serviceNotices(who:Identity){
    return this.command(who,'initiator',async cmd=>notices(cmd,(await eligibleServices(cmd.db,who)).rows.map(s=>s.definition)));
  }
  respondToNotice(who:Identity,input:Reaction){
    return this.command(who,'initiator',async cmd=>respond(cmd,(await eligibleServices(cmd.db,who)).rows.map(s=>s.definition),input),true);
  }

  requesterCatalog(who:Identity){
    return this.command(who,'initiator',({db})=>requestCatalog(db,who));
  }
  requestPage(who:Identity,q:RequestPageQuery){
    return this.command(who,'initiator',({db})=>requestPage(db,who,q));
  }
  similarRequests(who:Identity,subject:string,context:string,service:string){
    return this.command(who,'initiator',({db})=>similarRequests(db,who,subject,context,service));
  }
  async requests(who: Identity) {
    return this.command(who,'initiator',async({db})=>({...await requestCatalog(db,who),runs:await requesterRows(db,who)}));
  }

  updates(who:Identity,role:'initiator'|'provider'|'manager',run:string,page:number,post?:UpdatePost){
    return this.command(who,role,cmd=>requestUpdates(cmd,run,page,post));
  }

  async requestDetail(who: Identity, run: string) {
    return this.command(who, 'initiator', async ({db}) => {
      const result = await db.query<{version:number;answers:Answer[];kinds:Record<string,string>;request_type:string|null;rating:import("./experience.ts").Rating|null}>(`SELECT version,answers,request_type,
        coalesce((SELECT jsonb_object_agg(q->>'id',coalesce(q->>'kind','text')) FROM kernel.versions v, jsonb_array_elements(v.graph->'nodes') n, jsonb_array_elements(coalesce(n->'questions','[]')) q
          WHERE (v.tenant,v.definition,v.version)=(runs.tenant,runs.definition,runs.version) AND n->>'type'='start'),'{}') AS kinds,
        (SELECT jsonb_build_object('revision',revision,'satisfaction',satisfaction,'ease',ease) FROM kernel.request_ratings
          WHERE tenant=$1 AND run=$3) AS rating FROM kernel.runs WHERE tenant=$1 AND (started_by=$2 OR requested_for=$2) AND run=$3`,
        [who.tenant,who.actor,run]);
      if (!result.rowCount) throw new Error('Run unavailable');
      const progress = await db.query<{event:string;occurred_at:Date}>(`SELECT event,occurred_at,CASE WHEN event IN ('requester.update','source.event_linked') THEN cause END AS message,
        CASE WHEN event IN ('approval.approved','approval.rejected') THEN
          (SELECT decision_message FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(e.tenant,e.run,e.node)) END AS explanation
        FROM kernel.events e WHERE tenant=$1 AND run=$2
        AND event = ANY($3::text[]) ORDER BY seq`, [who.tenant,run,Object.keys(requestStages)]);
      const questions = await db.query(`SELECT node,id,question,answer,confirmation,verdict,asked_at,answered_at,reminded_at,withdrawn_at,
        (SELECT name FROM kernel.people p WHERE (p.tenant,p.actor)=(c.tenant,c.asked_by)) AS asked_by,
        (SELECT p.name FROM kernel.events e JOIN kernel.people p USING(tenant,actor) WHERE e.tenant=$1 AND e.run=$2 AND e.event='information.received' AND e.cause=c.id::text AND e.actor<>$3 LIMIT 1) AS answered_by
        FROM kernel.clarifications c WHERE tenant=$1 AND run=$2 ORDER BY asked_at,id`,[who.tenant,run,who.actor]);
      const children=await db.query(`${replyTree} SELECT run,definition,state,outcome,run IN (SELECT run FROM awaiting) AS needs_reply
        FROM kernel.runs WHERE tenant=$1 AND parent=$3 AND (started_by=$2 OR requested_for=$2) ORDER BY definition`,[who.tenant,who.actor,run]);
      const withdrawal=(await db.query('SELECT id,state,reason,resolution,requested_at,false_alarm,recovery,unanswered FROM kernel.withdrawals WHERE tenant=$1 AND run=$2 ORDER BY requested_at DESC,id DESC LIMIT 1',[who.tenant,run])).rows[0]??null;
      const followups=await db.query(`SELECT f.kind,f.disposition,r.state FROM kernel.withdrawal_followups f
        JOIN kernel.withdrawals w ON (f.tenant,f.withdrawal)=(w.tenant,w.id) JOIN kernel.runs r ON (r.tenant,r.run)=(f.tenant,f.run)
        WHERE w.tenant=$1 AND w.run=$2 ORDER BY f.run`,[who.tenant,run]);
      const equipment=(await db.query(`SELECT d.reference,d.title,l.issued_at,l.returned_at FROM kernel.equipment_loans l
        JOIN kernel.directory_records d ON (d.tenant,d.id)=(l.tenant,l.asset)
        WHERE l.tenant=$1 AND l.borrower IN (SELECT unnest(ARRAY[r.started_by,r.requested_for]) FROM kernel.runs r WHERE r.tenant=$1 AND r.run=$3) AND (l.issue_run=$3 OR l.return_run=$3 OR EXISTS(
          SELECT FROM kernel.equipment_returns er WHERE (er.tenant,er.loan)=(l.tenant,l.id) AND er.run=$3)) AND $2::text IS NOT NULL ORDER BY l.issued_at,l.id`,[who.tenant,who.actor,run])).rows;
      const links=(await db.query(`SELECT run,coalesce(subject,definition) AS title,state FROM kernel.runs
        WHERE tenant=$1 AND (started_by=$2 OR requested_for=$2) AND (previous_request=$3 OR run=(SELECT previous_request FROM kernel.runs WHERE tenant=$1 AND run=$3))`,
        [who.tenant,who.actor,run])).rows;
      const path=(await readPaths(db,who.tenant,[run],who.actor,false)).get(run)??[];
      const {kinds,...row}=result.rows[0];
      // An answer about a record says which kind it is, so the page can show a place or a thing.
      const answers=row.answers.map(a=>{
        const kind=a.id==='context'&&row.request_type?row.request_type:kinds[a.id];
        return ['asset','place','custom'].includes(kind)?{...a,kind}:a;
      });
      return { ...row,answers,path,links,equipment,withdrawal,followups:followups.rows,children:children.rows,progress:progress.rows,clarifications:questions.rows };
    });
  }

  async providers(who: Identity, team:string|null=null) {
    return this.command(who, 'manager', async ({db}) => (await db.query(`
      SELECT p.actor,p.name, (SELECT kernel.current_skills(tm.skills,tm.staffing) FROM kernel.team_members tm WHERE (tm.tenant,tm.actor,tm.team)=(m.tenant,m.actor,$2)) AS skills FROM kernel.people p JOIN kernel.memberships m USING(tenant,actor)
      WHERE m.tenant=$1 AND m.role IN ('provider','agent') AND kernel.can_work(m.tenant,m.actor) AND ($2::uuid IS NULL OR m.role='agent' OR EXISTS
        (SELECT FROM kernel.team_members tm WHERE (tm.tenant,tm.actor)=(m.tenant,m.actor) AND tm.team=$2 AND kernel.on_shift(tm.staffing)))
      ORDER BY p.name,p.actor`,[who.tenant,team])).rows);
  }

  coverage(who:Identity){
    return this.command(who,'manager',readCoverage);
  }
  scheduleCoverage(who:Identity,input:CoverageInput){
    return this.command(who,'manager',cmd=>scheduleCoverage(cmd,input),true);
  }
  endCoverage(who:Identity,id:string){
    return this.command(who,'manager',cmd=>endCoverage(cmd,who.actor,id),true);
  }
  reconcileCoverage(who:Identity){
    return this.command(who,'worker',reconcileCoverage);
  }
  async delegates(who:Identity,run:string,node:string){
    return this.command(who,'manager',async({db})=>(await db.query(`SELECT p.actor,p.name FROM kernel.people p JOIN kernel.memberships m USING(tenant,actor)
      JOIN kernel.runs r ON r.tenant=m.tenant JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node)
      WHERE r.tenant=$1 AND r.run=$2 AND t.node=$3 AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.assignee=$4 AND t.kind='approval' AND t.coverage_id IS NULL
      AND m.role='manager' AND NOT t.ballots ? p.actor AND kernel.group_allows(t.tenant,t.approval_group,p.actor) AND p.actor<>r.started_by AND p.actor IS DISTINCT FROM r.requested_for AND p.actor<>$4 ORDER BY name,actor`,[who.tenant,run,node,who.actor])).rows);
  }
  async delegateApproval(who:Identity,run:string,node:string,revision:number,target:string,reason:string){
    return this.command(who,'manager',async cmd=>{
      const updated=await cmd.db.query(`UPDATE kernel.tasks t SET assignee=$5,assignment_revision=t.assignment_revision+1
        FROM kernel.runs r WHERE (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node) AND t.tenant=$1 AND t.run=$2 AND t.node=$3
        AND t.kind='approval' AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.assignee=$4 AND t.coverage_id IS NULL AND t.assignment_revision=$6
        AND NOT t.ballots ? $5 AND kernel.group_allows(t.tenant,t.approval_group,$5) AND $5<>r.started_by AND r.requested_for IS DISTINCT FROM $5 AND $5<>$4 AND EXISTS(SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$5 AND role='manager')
        RETURNING r.definition,r.version AS revision,t.run,t.node`,[who.tenant,run,node,who.actor,target,revision]);
      if(!updated.rowCount)throw new InvalidPublication('The approval changed or the delegate is ineligible. Reload the decision.');
      await record(cmd,updated.rows[0],'approval.delegated',JSON.stringify({from:who.actor,to:target,reason}));
      await record(cmd,updated.rows[0],'approval.requested','Delegated by current approver');
      await reconcileCoverage(cmd,run);
      return {updated:true};
    });
  }

  async routeTeam(who:Identity,run:string,node:string,revision:number,team:string,id:string,reason:string){
    return this.command(who,'manager',async cmd=>{
      await lockTeamAssignments(cmd);
      if(!reason.trim()||reason.length>256||reason.includes('\0'))throw new InvalidAnswers('Add up to 256 characters of handoff instructions.');
      const {db}=cmd,args=[who.tenant,run,node];
      const previous=(await db.query(`SELECT n.author,n.node,n.body,e.cause::jsonb AS change
        FROM kernel.handoff_notes n LEFT JOIN kernel.events e ON (e.tenant,e.run,e.node)=(n.tenant,n.run,n.node)
          AND CASE WHEN e.event='task.team_changed' THEN e.cause::jsonb->>'note' END=n.id::text
        WHERE n.tenant=$1 AND n.run=$2 AND n.id=$3`,[who.tenant,run,id])).rows[0];
      if(previous){
        if(previous.author===who.actor && previous.node===node && previous.body===reason.trim()
          && previous.change?.revision===revision+1 && previous.change.to===team)return {revision:revision+1};
        throw new InvalidPublication('This handoff has changed. Review the current team.');
      }
      const task=(await db.query(`SELECT t.team,t.assignee,t.assignment_revision,r.definition,r.version AS revision,t.run,t.node
        FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
        WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.kind='humanTask'
          AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND kernel.triage_step(t.tenant,t.run,t.node)
        FOR UPDATE OF t`,args)).rows[0];
      if(!task || task.assignment_revision!==revision)throw new InvalidPublication('The assignment changed or this step does not allow manager triage. Reload the queue.');
      if(task.team===team || !(await db.query(`SELECT FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor)
        WHERE tm.tenant=$1 AND tm.team=$2 AND m.role='provider'`,[who.tenant,team])).rowCount)
        throw new InvalidPublication('Choose another team with at least one active provider.');
      await db.query(`UPDATE kernel.tasks SET team=$4,assignee=NULL,assignment_revision=assignment_revision+1
        WHERE tenant=$1 AND run=$2 AND node=$3`,[...args,team]);
      await db.query('INSERT INTO kernel.handoff_notes(tenant,run,node,id,author,body) VALUES($1,$2,$3,$4,$5,$6)',
        [...args,id,who.actor,reason.trim()]);
      await record(cmd,task,'task.team_changed',JSON.stringify({from:task.team,provider:task.assignee,to:team,note:id,revision:revision+1}));
      await record(cmd,task,'task.queued','manager triage');
      return {revision:revision+1};
    });
  }

  async reassignTask(who: Identity, run: string, node: string, revision: number, provider: string, reason: string) {
    return this.command(who,'manager',async cmd => {
      await lockTeamAssignments(cmd);
      return this.assignProvider(cmd,run,node,revision,provider,reason);
    });
  }

  async dispatchTeam(who:Identity,team:string,expected?:string,selected?:string[]){
    return this.command(who,'manager',async cmd=>{
      if(expected!==undefined)await lockTeamAssignments(cmd);
      const plan=await planDispatch(cmd,team);
      if(expected===undefined)return plan;
      if(expected!==plan.token||!plan.changes.length)
        throw new InvalidPublication('The queue or staffing changed. Preview assignments again.');
      const chosen=selected===undefined?plan.changes:plan.changes.filter(t=>selected.includes(t.run));
      if(!chosen.length||selected&&chosen.length!==selected.length)
        throw new InvalidPublication('Select distinct tasks from the current preview.');
      for(const item of chosen)
        await this.assignProvider(cmd,item.run,item.node,item.assignment_revision,item.provider,'Manager distributed work by available team capacity');
      return {...plan,changes:chosen,more:plan.more||chosen.length<plan.changes.length};
    },expected!==undefined);
  }

  private async requireTeamRoom({db,who}:Command,actor:string){
    if((await db.query('SELECT kernel.shared_room($1,$2) AS room',[who.tenant,actor])).rows[0].room===0)
      throw new InvalidPublication('The shared limit across teams is reached. Release or complete work first.');
  }

  private async assignProvider(cmd:Command,run:string,node:string,revision:number,provider:string,reason:string){
      const {who}=cmd;
      if (!reason.trim() || reason.length > 256) throw new Error('Give a reason for reassignment');
      const task = await cmd.db.query(`SELECT t.assignee,t.team,t.assignment_revision,t.required_skills,r.definition,r.version
        FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
        WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.kind='humanTask'
          AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND r.state='waiting' AND r.node=t.node FOR UPDATE OF t`, [who.tenant,run,node]);
      if (!task.rowCount) throw new Error('Task unavailable');
      const prior = task.rows[0];
      if (prior.assignment_revision !== revision) throw new Error('Assignment changed. Review the current owner.');
      if (prior.assignee === provider) throw new Error('Choose a different provider');
      const role = (await cmd.db.query("SELECT role FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role IN ('provider','agent') AND kernel.can_work($1,$2)", [who.tenant,provider])).rows[0]?.role;
      if (!role) throw new Error('Choose an eligible provider');
      // An agent is in no team and has no shift. Some work needs a person.
      if(role==='agent'&&(prior.required_skills.length||(await cmd.db.query(`SELECT FROM kernel.withdrawal_followups WHERE tenant=$1 AND run=$2
        UNION ALL SELECT FROM kernel.equipment_returns WHERE tenant=$1 AND run=$2
        UNION ALL SELECT FROM kernel.provisioning WHERE tenant=$1 AND run=$2 AND node=$3`,[who.tenant,run,node])).rowCount))
        throw new InvalidPublication('An agent cannot do this job. Choose a person.');
      if(role==='provider'&&prior.team)await this.requireTeamRoom(cmd,provider);
      if(role==='provider' && prior.team && !(await cmd.db.query('SELECT 1 FROM kernel.team_members WHERE tenant=$1 AND team=$2 AND actor=$3 AND kernel.on_shift(staffing) AND kernel.current_skills(skills,staffing) @> $4::text[]',[who.tenant,prior.team,provider,prior.required_skills])).rowCount)
        throw new InvalidPublication('Choose a provider in the assigned team who is on shift with all required skills');
      await cmd.db.query(`UPDATE kernel.tasks SET instructions=CASE WHEN assignee IS NULL AND team IS NULL THEN $5 ELSE instructions END,
        assignee=$4,assignment_revision=assignment_revision+1 WHERE tenant=$1 AND run=$2 AND node=$3`, [who.tenant,run,node,provider,reason.trim()]);
      await record(cmd,{definition:prior.definition,revision:prior.version,run,node},'task.reassigned',
        JSON.stringify({from:prior.assignee,to:provider,reason:reason.trim()}));
      return { revision:revision+1 };
  }

  async handoff(who:Identity,role:HandoffRole,run:string) {
    return this.command(who,role,async cmd=>{
      const {db}=cmd;
      const allowed=role==='manager'
        ? await db.query('SELECT 1 FROM kernel.runs WHERE tenant=$1 AND run=$2',[who.tenant,run])
        : await db.query(`SELECT 1 FROM kernel.tasks WHERE tenant=$1 AND run=$2 AND assignee=$3
            AND completed_by IS NULL AND cancelled_at IS NULL AND kind='humanTask' FOR SHARE`,[who.tenant,run,who.actor]);
      if(!allowed.rowCount) throw Error('Run unavailable');
      const rows=(await db.query(`WITH journal AS (
          SELECT e.*,CASE WHEN event IN ('task.reassigned','task.team_changed') THEN cause::jsonb END AS transfer
          FROM kernel.events e WHERE tenant=$1 AND run=$2 AND event IN ('task.reassigned','task.team_changed','task.note_added','task.claimed','task.released')
        )
        SELECT j.seq,j.event,j.occurred_at,t.instructions,coalesce(author.name,j.actor) AS author,
          n.body,coalesce(prior_team.name,previous.name,j.transfer->>'from') AS previous_owner,
          coalesce(next_team.name,incoming.name,j.transfer->>'to') AS new_owner,j.transfer->>'reason' AS reason
        FROM journal j JOIN kernel.tasks t USING(tenant,run,node)
        LEFT JOIN kernel.handoff_notes n ON (n.tenant,n.run,n.node)=(j.tenant,j.run,j.node)
          AND n.id=CASE WHEN j.event='task.note_added' THEN j.cause::uuid WHEN j.event='task.team_changed' THEN (j.transfer->>'note')::uuid END
        LEFT JOIN kernel.teams prior_team ON prior_team.tenant=j.tenant AND prior_team.id=CASE WHEN j.event='task.team_changed' THEN (j.transfer->>'from')::uuid END
        LEFT JOIN kernel.teams next_team ON next_team.tenant=j.tenant AND next_team.id=CASE WHEN j.event='task.team_changed' THEN (j.transfer->>'to')::uuid END
        LEFT JOIN kernel.people author ON author.tenant=j.tenant AND author.actor=j.actor
        LEFT JOIN kernel.people previous ON previous.tenant=j.tenant AND previous.actor=CASE WHEN j.event='task.team_changed' THEN j.transfer->>'provider' ELSE j.transfer->>'from' END
        LEFT JOIN kernel.people incoming ON incoming.tenant=j.tenant AND incoming.actor=j.transfer->>'to'
        UNION ALL
        SELECT e.seq,e.event,e.occurred_at,'Monitoring source' AS instructions,e.cause AS author,
          link.url AS body,NULL AS previous_owner,NULL AS new_owner,NULL AS reason
        FROM kernel.events e JOIN kernel.source_diagnostics link USING(tenant,run)
        WHERE e.tenant=$1 AND e.run=$2 AND e.event='source.diagnostics_attached'
        ORDER BY seq`,[who.tenant,run])).rows;
      await recordPrivateRead(cmd,{definition:'Internal handoff',revision:1,node:run},'audit.handoff_viewed',rows.map(r=>({seq:r.seq,role})));
      return rows;
    });
  }

  async addHandoffNote(who:Identity,role:HandoffRole,run:string,node:string,revision:number,id:string,body:string) {
    return this.command(who,role,async cmd=>{
      if (!body.trim() || body.length>1000 || body.includes('\0')) throw new InvalidAnswers('Use 1–1,000 characters for the internal note.');
      const task=await cmd.db.query(`SELECT r.definition,r.version,t.assignment_revision
        FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
        WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL
          AND r.state='waiting' AND r.node=t.node AND ($4='manager' OR t.assignee=$5) FOR UPDATE OF t`,
        [who.tenant,run,node,role,who.actor]);
      if(!task.rowCount) throw Error('Task unavailable');
      const previous=await cmd.db.query('SELECT author,node,body FROM kernel.handoff_notes WHERE tenant=$1 AND run=$2 AND id=$3',[who.tenant,run,id]);
      if(previous.rowCount){
        const note=previous.rows[0];
        if(note.author===who.actor && note.node===node && note.body===body.trim()) return false;
        throw Error('Note changed. Review the saved note before posting again.');
      }
      const current=task.rows[0];
      if(current.assignment_revision!==revision) throw Error('Assignment changed. Review the current owner.');
      await cmd.db.query('INSERT INTO kernel.handoff_notes(tenant,run,node,id,author,body) VALUES($1,$2,$3,$4,$5,$6)',
        [who.tenant,run,node,id,who.actor,body.trim()]);
      await record(cmd,{definition:current.definition,revision:current.version,run,node},'task.note_added',id);
      return true;
    });
  }

  draftActivity(who:Identity,days:number){
    return this.command(who,'manager',cmd=>draftTotals(cmd,days));
  }
  experience(who:Identity,days:number){
    return this.command(who,'manager',cmd=>experience(cmd,days));
  }
  rateRequest(who:Identity,run:string,input:Record<string,unknown>){
    return this.command(who,'initiator',cmd=>rateRequest(cmd,run,input));
  }

  replyReport(who:Identity,days:number){
    return this.command(who,'manager',cmd=>replyReport(cmd,days));
  }
  serviceTargets(who:Identity,days:number){
    return this.command(who,'manager',cmd=>targetReport(cmd,days));
  }

  async performance(who:Identity,days:number){
    if(![7,14,30,90].includes(days))throw new InvalidAnswers('Choose a reporting period of 7, 14, 30 or 90 days.');
    return this.command(who,'manager',async({db})=>(await db.query(`WITH closed AS (
      SELECT e.tenant,e.run,e.node,e.definition,e.occurred_at AS finished,t.due_at,t.instructions,
        (SELECT min(o.occurred_at) FROM kernel.events o WHERE (o.tenant,o.run,o.node)=(e.tenant,e.run,e.node)
         AND o.event IN ('task.opened','task.queued','task.unrouted','approval.requested','approval.unrouted')) AS opened,
        (SELECT coalesce(sum(extract(epoch FROM COALESCE(c.answered_at,c.withdrawn_at)-c.asked_at)),0) FROM kernel.clarifications c
         WHERE (c.tenant,c.run,c.node)=(e.tenant,e.run,e.node) AND COALESCE(c.answered_at,c.withdrawn_at) IS NOT NULL) AS reply_seconds
        FROM kernel.events e JOIN kernel.tasks t USING(tenant,run,node) WHERE e.tenant=$1 AND e.event IN ('task.completed','approval.approved','approval.rejected','approval.timed_out','provisioning.unavailable')
        AND e.occurred_at>=(((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')
      ) SELECT definition,node,instructions,count(*)::int AS completed,count(due_at)::int AS timed,
        count(*) FILTER(WHERE finished<=due_at)::int AS met,
        percentile_cont(0.5) WITHIN GROUP(ORDER BY extract(epoch FROM finished-opened)) AS median,
        percentile_cont(0.9) WITHIN GROUP(ORDER BY extract(epoch FROM finished-opened)) AS p90,
        avg(reply_seconds)::float8 AS reply_seconds FROM closed WHERE opened IS NOT NULL GROUP BY definition,node,instructions
        ORDER BY p90 DESC,definition,node`,[who.tenant,days])).rows);
  }

  async flowReport(who:Identity,days:number){
    if(![7,14,30,90].includes(days))throw new InvalidAnswers('Choose a supported reporting period.');
    return this.command(who,'manager',async ({db})=>{
      const bounds=`WITH periods AS (
        SELECT ((today-($2::int-1))::timestamp AT TIME ZONE 'UTC') AS current_start,
          ((today-(2*$2::int-1))::timestamp AT TIME ZONE 'UTC') AS prior_start
        FROM (SELECT (now() AT TIME ZONE 'UTC')::date AS today) calendar
      ) `;
      const teams=await db.query(bounds+`, activity AS (
        SELECT e.event,e.occurred_at,CASE
          WHEN e.event IN ('task.claimed','task.released') THEN (e.cause::jsonb->>'team')::uuid
          WHEN e.event='task.team_changed' THEN (e.cause::jsonb->>'from')::uuid
          WHEN e.event='task.reassigned' AND next_move.seq IS NOT NULL THEN (next_move.cause::jsonb->>'from')::uuid
          ELSE t.team END AS team
        FROM kernel.tasks t JOIN kernel.events e USING(tenant,run,node) CROSS JOIN periods
        LEFT JOIN LATERAL (
          SELECT m.seq,m.cause FROM kernel.events m WHERE e.event='task.reassigned'
            AND (m.tenant,m.run,m.node)=(e.tenant,e.run,e.node) AND m.event='task.team_changed' AND m.seq>e.seq
          ORDER BY m.seq LIMIT 1
        ) next_move ON true
        WHERE e.tenant=$1 AND e.occurred_at>=prior_start AND t.team IS NOT NULL
          AND e.event IN ('task.completed','task.reassigned','task.team_changed','task.claimed','task.released')
      ) SELECT g.id,g.name,
        count(*) FILTER(WHERE e.event='task.completed' AND e.occurred_at>=current_start)::int AS completed,
        count(*) FILTER(WHERE e.event='task.completed' AND e.occurred_at<current_start)::int AS previous,
        count(*) FILTER(WHERE e.event='task.claimed' AND e.occurred_at>=current_start)::int AS claims,
        count(*) FILTER(WHERE e.event IN ('task.reassigned','task.team_changed') AND e.occurred_at>=current_start)::int AS transfers,
        count(*) FILTER(WHERE e.event='task.released' AND e.occurred_at>=current_start)::int AS releases
        FROM kernel.teams g CROSS JOIN periods LEFT JOIN activity e ON e.team=g.id WHERE g.tenant=$1
        GROUP BY g.id,g.name ORDER BY completed DESC,g.name,g.id`,[who.tenant,days]);
      const routes=await db.query(bounds+`SELECT e.definition,e.revision AS version,(SELECT v.number FROM kernel.versions v WHERE (v.tenant,v.definition,v.version)=($1,e.definition,e.revision)) AS number,e.node,
        count(*) FILTER(WHERE e.event='condition.matched')::int AS matched,count(*) FILTER(WHERE e.event='condition.otherwise')::int AS otherwise
        FROM kernel.events e CROSS JOIN periods WHERE e.tenant=$1 AND e.occurred_at>=current_start AND e.event IN ('condition.matched','condition.otherwise')
        GROUP BY e.definition,e.revision,e.node ORDER BY count(*) DESC,e.definition,e.revision,e.node`,[who.tenant,days]);
      return {teams:teams.rows,routes:routes.rows};
    });
  }

  async serviceReport(who: Identity) {
    return this.command(who, 'manager', async ({db}) => (await db.query(`
      SELECT definition, count(*)::int AS total,
        count(*) FILTER (WHERE state IN ('ready','waiting'))::int AS open,
        count(*) FILTER (WHERE state='completed')::int AS completed,
        count(*) FILTER (WHERE state='rejected')::int AS declined,
        count(*) FILTER (WHERE closure_kind='withdrawn')::int AS withdrawn,
        count(*) FILTER (WHERE closure_kind='failed')::int AS failed,
        count(*) FILTER (WHERE closure_kind='no_reply')::int AS no_reply,
        count(*) FILTER (WHERE closure_kind='false_alarm')::int AS false_alarm,
        count(*) FILTER (WHERE state='cancelled' AND (closure_kind IS NULL OR closure_kind='related'))::int AS other_closed
      FROM kernel.runs WHERE tenant=$1 GROUP BY definition ORDER BY definition`, [who.tenant])).rows);
  }

  async executionPage(who:Identity,filter:ExecutionFilter,page:number,term=''){
    return this.command(who,'designer',async ({db})=>{
      const dateRange=filter.startsWith('period-');
      const days=dateRange?Number(filter.slice(7)):0;
      const criteria=filter==='failed'?"r.closure_kind='failed'":filter==='no_reply'?"r.closure_kind='no_reply'":
        filter==='false_alarm'?"r.closure_kind='false_alarm'":filter==='open'?"r.state IN ('ready','waiting')":filter==='processing'?processingCriteria:
        filter==='week'?"completed.occurred_at>=date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'":
        dateRange?"completed.occurred_at>=(((now() AT TIME ZONE 'UTC')::date-($4::int-1))::timestamp AT TIME ZONE 'UTC')":'true';
      const list=await db.query(`WITH picked AS MATERIALIZED (SELECT r.run,coalesce(completed.occurred_at,r.queued_at) AS moved_at,r.definition,r.version,r.node,r.state,r.closure_kind,r.outcome,r.queued_at,r.wake_at,r.blocked_reason,r.waiting_signal,r.parent,
        t.kind,d.state AS delivery,extract(epoch FROM completed.occurred_at-started.occurred_at)::float8 AS duration
        FROM kernel.runs r LEFT JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node) AND t.completed_by IS NULL AND t.cancelled_at IS NULL
        LEFT JOIN kernel.deliveries d ON (d.tenant,d.run,d.node)=(r.tenant,r.run,r.node)
        LEFT JOIN kernel.events completed ON (completed.tenant,completed.run)=(r.tenant,r.run) AND completed.event='run.completed'
        LEFT JOIN kernel.events started ON (started.tenant,started.run)=(r.tenant,r.run) AND started.event='run.started'
        WHERE r.tenant=$1 AND strpos(lower(r.definition||' '||r.run),lower($3))>0 AND `+criteria+`),
        n AS (SELECT count(*)::int AS matched,least($2::int,greatest(0,(count(*)::int-1)/20)) AS page FROM picked)
        SELECT n.matched,n.page,p.* FROM n LEFT JOIN picked p ON true ORDER BY p.moved_at DESC,p.run LIMIT 20 OFFSET (SELECT page*20 FROM n)`,
        dateRange?[who.tenant,page,term,days]:[who.tenant,page,term]);
      return pageOf(list.rows,r=>r.run);
    });
  }

  async insights(who:Identity,role:'designer'|'manager',days:number) {
    if (![7,14,30,90].includes(days)) throw new InvalidAnswers('Choose a reporting period of 7, 14, 30 or 90 days.');
    return this.command(who,role,async ({db})=>{
      const daily=await db.query(`WITH dates AS (
        SELECT (now() AT TIME ZONE 'UTC')::date - i AS day FROM generate_series(0,$2::int-1) i
      ), events AS (
        SELECT (occurred_at AT TIME ZONE 'UTC')::date AS day,
          count(*) FILTER (WHERE event='run.started')::int AS created,
          count(*) FILTER (WHERE event='run.completed')::int AS completed,
          count(DISTINCT run) FILTER (WHERE event IN ('task.opened','task.queued','delivery.queued'))::int AS processing
        FROM kernel.events WHERE tenant=$1 AND event IN ('run.started','run.completed','task.opened','task.queued','delivery.queued')
          AND occurred_at >= ((SELECT min(day) FROM dates)::timestamp AT TIME ZONE 'UTC')
        GROUP BY 1
      ) SELECT dates.day::text,coalesce(created,0) AS created,coalesce(completed,0) AS completed,coalesce(processing,0) AS processing
        FROM dates LEFT JOIN events USING(day) ORDER BY day`,[who.tenant,days]);
      // Service mix tracks submissions in the chart window. Open work is a current snapshot.
      const services=await db.query(`SELECT r.definition,count(s.run)::int AS total,
        count(*) FILTER (WHERE r.state IN ('ready','waiting'))::int AS open
        FROM kernel.runs r LEFT JOIN kernel.events s ON s.tenant=r.tenant AND s.run=r.run AND s.event='run.started'
          AND s.occurred_at >= (((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')
        WHERE r.tenant=$1 GROUP BY r.definition ORDER BY total DESC,r.definition`,[who.tenant,days]);
      const timing=await db.query(`SELECT avg(extract(epoch FROM e.occurred_at-s.occurred_at))::float8 AS seconds
        FROM kernel.events e JOIN kernel.events s ON s.tenant=e.tenant AND s.run=e.run AND s.event='run.started'
        WHERE e.tenant=$1 AND e.event='run.completed' AND e.occurred_at >=
          (((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')`,[who.tenant,days]);
      const summary=await db.query(`SELECT
        (SELECT count(*)::int FROM kernel.runs r WHERE r.tenant=$1 AND `+processingCriteria+`) AS processing,
        (SELECT count(*)::int FROM kernel.tasks WHERE tenant=$1 AND completed_by IS NULL AND cancelled_at IS NULL AND
          (due_at AT TIME ZONE 'UTC')::date=(now() AT TIME ZONE 'UTC')::date) AS due,
        (SELECT count(*)::int FROM kernel.events WHERE tenant=$1 AND event='run.completed' AND occurred_at >=
          (date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')) AS weekly`,[who.tenant]);
      return {daily:daily.rows,services:services.rows,averageSeconds:timing.rows[0].seconds,summary:summary.rows[0]};
    });
  }

  async reportFalseAlarm(who:Identity,run:string,id:string,node:string,revision:number,reason:string){
    return this.command(who,'provider',async cmd=>{
      const r=(await cmd.db.query(`SELECT r.definition,r.version,r.state FROM kernel.runs r JOIN kernel.tasks t USING(tenant,run)
        WHERE r.tenant=$1 AND r.run=$2 AND t.node=$3 AND t.assignee=$4 AND t.assignment_revision=$5
          AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND ${monitoredTask}
          AND NOT EXISTS(SELECT FROM kernel.provisioning p WHERE (p.tenant,p.run,p.node)=(t.tenant,t.run,t.node))
        FOR UPDATE OF t`,[who.tenant,run,node,who.actor,revision])).rows[0];
      if(!r)throw Error('Task unavailable');
      return this.openWithdrawal(cmd,r,run,id,reason,true);
    });
  }

  async followClosed(who:Identity,run:string,key:string,details:string){
    return this.command(who,'initiator',cmd=>this.linkRequest(cmd,run,key,details));
  }

  private async linkRequest(cmd:Command,run:string,key:string,details:string){
    const {db,who}=cmd;
    const old=(await db.query(`SELECT r.definition,r.version,r.subject,r.requested_for,s.topic FROM kernel.runs r
      LEFT JOIN kernel.support_tickets s USING(tenant,run)
      WHERE r.tenant=$1 AND r.run=$2 AND (r.started_by=$3 OR r.requested_for=$3) AND r.parent IS NULL
      AND r.state IN ('completed','cancelled','rejected') FOR SHARE OF r`,[who.tenant,run,who.actor])).rows[0];
    if(!old||!details.trim()||details.length>760)throw new InvalidPublication('Choose your own closed request and describe what still needs attention.');
    const title=('Follow-up - '+(old.subject||old.definition)).slice(0,120);
    const next=await this.intakeGeneral(cmd,'follow/'+run+'/'+key,title,details.trim(),'',[],'general',old.requested_for);
    const changed=await db.query('UPDATE kernel.runs SET previous_request=$3 WHERE tenant=$1 AND run=$2 AND previous_request IS NULL',
      [who.tenant,next.run,run]);
    if(changed.rowCount){
      if(old.topic)await db.query(`INSERT INTO kernel.support_tickets(tenant,run,topic,revision)
        SELECT tenant,$2,$3,revision FROM kernel.support_portals WHERE tenant=$1 AND enabled`,[who.tenant,next.run,old.topic]);
      await record(cmd,{definition:old.definition,revision:old.version,run},'request.followed_up',next.run);
    }
    return next;
  }

  async noResponseReview(who:Identity,run:string,node:string,question:string,revision:number,key:string){
    return this.command(who,'provider',async cmd=>{
      const r=(await cmd.db.query(`SELECT r.definition,r.version,r.state FROM kernel.runs r
        JOIN kernel.tasks t USING(tenant,run,node) JOIN kernel.clarifications c USING(tenant,run,node)
        WHERE r.tenant=$1 AND r.run=$2 AND r.node=$3 AND r.parent IS NULL AND r.state='waiting'
        AND c.id=$4 AND c.answer IS NULL AND c.reminded_at IS NOT NULL AND c.withdrawn_at IS NULL
        AND t.assignee=$5 AND t.assignment_revision=$6 AND t.kind='humanTask' AND t.cancelled_at IS NULL
        AND t.completed_by IS NULL AND NOT EXISTS(SELECT FROM kernel.withdrawal_followups WHERE tenant=$1 AND run=$2)
        FOR UPDATE OF r,t,c`,[who.tenant,run,node,question,who.actor,revision])).rows[0];
      if(!r)throw new InvalidPublication('Select an assigned top-level request still awaiting a reply after a reminder.');
      return this.openWithdrawal(cmd,r,run,key,'A reminder was sent. A manager will review whether to close this request without a reply.',false,false,question);
    });
  }

  async requestRecovery(who:Identity,run:string,id:string,node:string,reason:string){
    return this.command(who,'designer',async cmd=>{
      // Match the family lock order used by reviewWithdrawal. Parentage is immutable.
      const root=(await cmd.db.query(`WITH RECURSIVE lineage AS (
        SELECT run,parent FROM kernel.runs WHERE tenant=$1 AND run=$2
        UNION SELECT p.run,p.parent FROM lineage l JOIN kernel.runs p ON p.tenant=$1 AND p.run=l.parent)
        SELECT r.run,r.definition,r.version,r.state FROM lineage l JOIN kernel.runs r USING(run)
        WHERE r.tenant=$1 AND l.parent IS NULL FOR UPDATE OF r`,[who.tenant,run])).rows[0];
      if(!root||root.state!=='waiting')throw new InvalidPublication('Choose a waiting request with a blocked step.');
      const blocked=await cmd.db.query(`SELECT FROM kernel.runs r LEFT JOIN kernel.deliveries d USING(tenant,run,node)
        WHERE r.tenant=$1 AND r.run=$2 AND r.node=$3 AND r.state='waiting'
        AND (r.blocked_reason IS NOT NULL OR d.state='blocked') FOR UPDATE OF r`,[who.tenant,run,node]);
      if(!blocked.rowCount)throw new InvalidPublication('Refresh history and choose a blocked workflow.');
      return this.openWithdrawal(cmd,root,root.run,id,reason,false,true,null,{run,node});
    });
  }

  async requestWithdrawal(who:Identity,run:string,id:string,reason:string){
    return this.command(who,'initiator',async cmd=>{
      const r=(await cmd.db.query('SELECT definition,version,state FROM kernel.runs WHERE tenant=$1 AND run=$2 AND (started_by=$3 OR requested_for=$3) AND parent IS NULL FOR UPDATE',[who.tenant,run,who.actor])).rows[0];
      if(!r)throw Error('Run unavailable');
      return this.openWithdrawal(cmd,r,run,id,reason,false);
    });
  }

  private async openWithdrawal(cmd:Command,r:{definition:string;version:number;state:string},run:string,id:string,reason:string,falseAlarm:boolean,recovery=false,unanswered:string|null=null,source?:{run:string;node:string}){
      const {who}=cmd;
      const prior=(await cmd.db.query('SELECT run,reason,requested_by,false_alarm,recovery,unanswered,recovery_run,recovery_node FROM kernel.withdrawals WHERE tenant=$1 AND id=$2',[who.tenant,id])).rows[0];
      if(prior?.run===run&&prior.reason===reason&&prior.requested_by===who.actor&&prior.false_alarm===falseAlarm&&prior.recovery===recovery&&prior.unanswered===unanswered&&prior.recovery_run===(source?.run??null)&&prior.recovery_node===(source?.node??null))return {id};
      if(prior||!reason.trim()||reason.length>500||!['ready','waiting'].includes(r.state))throw new InvalidPublication('Choose an open request and give a reason for withdrawal.');
      const added=await cmd.db.query("INSERT INTO kernel.withdrawals(tenant,id,run,requested_by,reason,false_alarm,recovery,unanswered,recovery_run,recovery_node) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id",[who.tenant,id,run,who.actor,reason,falseAlarm,recovery,unanswered,source?.run,source?.node]);
      if(!added.rowCount)throw new InvalidPublication('A withdrawal is already under review.');
      await record(cmd,{run,definition:r.definition,revision:r.version},'withdrawal.requested',id);
      if(recovery)await record(cmd,{run,definition:r.definition,revision:r.version},'recovery.requested',id);
      if(falseAlarm)await record(cmd,{run,definition:r.definition,revision:r.version},'source.false_alarm_reported',id);
      return {id};
  }

  async pendingWithdrawals(who:Identity){
    return this.command(who,'manager',async ({db})=>(await db.query(`SELECT w.id,w.run,w.reason,w.requested_at,w.false_alarm,w.recovery,w.unanswered,r.subject,r.definition,p.name AS requester
      FROM kernel.withdrawals w JOIN kernel.runs r USING(tenant,run) LEFT JOIN kernel.people p ON p.tenant=w.tenant AND p.actor=w.requested_by
      WHERE w.tenant=$1 AND w.state='pending' ORDER BY w.requested_at,w.id`,[who.tenant])).rows);
  }

  async withdrawalReview(who:Identity,id:string){return this.command(who,'manager',({db})=>reviewWithdrawal(db,who,id));}

  async withdrawalEvidence(who:Identity,run:string){
    return this.command(who,'manager',async cmd=>{
      const row=(await cmd.db.query(`SELECT f.evidence,r.definition,r.version FROM kernel.withdrawal_followups f
        JOIN kernel.runs r ON (r.tenant,r.run)=(f.tenant,f.run) WHERE f.tenant=$1 AND f.run=$2 AND f.reported_at IS NOT NULL`,[who.tenant,run])).rows[0];
      if(!row)throw Error('Run unavailable');
      await record(cmd,{run,definition:row.definition,revision:row.version},'withdrawal.evidence_viewed','manager review');
      return {evidence:row.evidence as string};
    });
  }
  async withdrawalFollowups(who:Identity,page:number){
    return this.command(who,'manager',async({db})=>{
      const {rows}=await db.query(`SELECT f.run,f.node,f.kind,f.disposition,f.reported_at,
        source.definition AS source,root.subject AS subject,r.state,r.subject AS title,
        CASE WHEN t.run IS NULL THEN f.provider ELSE t.assignee END AS assignee,
        owner.name AS provider,reporter.name AS reporter FROM kernel.withdrawal_followups f
        JOIN kernel.withdrawals w ON (w.tenant,w.id)=(f.tenant,f.withdrawal)
        JOIN kernel.runs source ON (source.tenant,source.run)=(f.tenant,f.effect_run)
        JOIN kernel.runs root ON (root.tenant,root.run)=(w.tenant,w.run)
        JOIN kernel.runs r ON (r.tenant,r.run)=(f.tenant,f.run)
        LEFT JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(f.tenant,f.run,'fulfill')
        LEFT JOIN kernel.people owner ON owner.tenant=f.tenant AND owner.actor=CASE WHEN t.run IS NULL THEN f.provider ELSE t.assignee END
        LEFT JOIN kernel.people reporter ON (reporter.tenant,reporter.actor)=(f.tenant,f.reported_by)
        WHERE f.tenant=$1 ORDER BY w.resolved_at DESC,f.run LIMIT 26 OFFSET $2`,[who.tenant,page*25]);
      return {rows:rows.slice(0,25),more:rows.length>25};
    });
  }
  async resolveWithdrawal(who:Identity,id:string,accept:boolean,token:string,note:string,followups:FollowupAssignment[]=[],retryReceipt:boolean|'children'|'all'=false){
    return this.command(who,'manager',async cmd=>{
      if(!note.trim()||note.length>500)throw new InvalidPublication('Explain the decision for the requester.');
      await cmd.db.query("SET LOCAL lock_timeout='1500ms'");
      const row=(await cmd.db.query(`SELECT w.run,w.state,w.resolution,w.resolved_by,w.false_alarm,w.recovery,w.recovery_run,w.recovery_node,w.unanswered,r.definition,r.version FROM kernel.withdrawals w JOIN kernel.runs r USING(tenant,run)
        WHERE w.tenant=$1 AND w.id=$2 FOR UPDATE OF r,w`,[who.tenant,id])).rows[0];
      if(!row)throw Error('Withdrawal unavailable');
      const retryEvent=retryReceipt==='all'?'recovery.family_retry':retryReceipt==='children'?'recovery.launch_retry':'recovery.retry_requested';
      if(retryReceipt&&(accept||followups.length||!row.recovery||!row.recovery_run))
        throw new InvalidPublication('Choose an open recovery review.');
      const state=accept?'accepted':'declined';
      const ordered=(items:FollowupAssignment[])=>items.map(f=>[f.run,f.node,f.kind,f.provider,f.instructions.trim()]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b),'en'));
      if(row.state===state&&row.resolved_by===who.actor&&row.resolution===note){
        if(row.recovery&&state==='declined'){
          const retried=await cmd.db.query("SELECT event FROM kernel.events WHERE tenant=$1 AND run=$2 AND event IN ('recovery.retry_requested','recovery.family_retry','recovery.launch_retry') AND cause=$3",[who.tenant,row.run,id]);
          if(retried.rows[0]?.event!==(retryReceipt?retryEvent:undefined))throw new InvalidPublication('This review has a different recovery decision.');
        }
        const previous=await cmd.db.query<FollowupAssignment>('SELECT effect_run AS run,node,kind,provider,instructions FROM kernel.withdrawal_followups WHERE tenant=$1 AND withdrawal=$2',[who.tenant,id]);
        if(JSON.stringify(ordered(previous.rows))!==JSON.stringify(ordered(followups)))throw new InvalidPublication('This withdrawal has a different follow-up decision.');
        return {state};
      }
      if(row.state!=='pending')throw new InvalidPublication('This withdrawal has already been resolved.');
      const subject={run:row.run,definition:row.definition,revision:row.version};
      if(retryReceipt){
        const snapshot=await reviewWithdrawal(cmd.db,who,id,true);
        if(snapshot.sending||snapshot.token!==token)throw new InvalidPublication('Work changed. Refresh the review before retrying.');
        const primary=snapshot.retries.find(t=>t.run===row.recovery_run&&t.node===row.recovery_node);
        if(!primary||retryReceipt!=='all'&&primary.kind!==(retryReceipt===true?'receipt':'children'))
          throw new InvalidPublication('The selected step is no longer blocked. Refresh the review.');
        const retries=retryReceipt==='all'?snapshot.retries:[primary];
        if(retryReceipt==='all'&&retries.length<2)throw new InvalidPublication('Review each blocked branch before retrying.');
        for(const target of retries){
          const args=[who.tenant,target.run,target.node];
          if(target.kind==='children'){
            const resumed=await cmd.db.query(`UPDATE kernel.runs r SET state='ready',blocked_reason=NULL,queued_at=clock_timestamp()
              WHERE tenant=$1 AND run=$2 AND node=$3 AND state='waiting' AND blocked_reason IS NOT NULL
              AND NOT EXISTS(SELECT FROM kernel.runs WHERE tenant=$1 AND parent=$2 AND parent_node=$3)
              RETURNING version`,args);
            if(!resumed.rowCount)throw new InvalidPublication('The launch has changed. Refresh the review.');
            await record(cmd,{run:target.run,node:target.node,definition:target.definition,revision:resumed.rows[0].version},'children.retried',id);
          }else{
            const delivery=(await cmd.db.query(`SELECT d.id,d.attempts FROM kernel.deliveries d JOIN kernel.runs r USING(tenant,run,node)
              WHERE d.tenant=$1 AND d.run=$2 AND d.node=$3 AND r.state='waiting' AND d.state='blocked'`,args)).rows[0];
            if(!delivery||!await this.queueReceipt(cmd,delivery.id,delivery.attempts,'Manager recovery review '+id))
              throw new InvalidPublication('This receipt is no longer blocked. Refresh the review.');
          }
        }
        await record(cmd,subject,retryEvent,id);
      }
      const review=accept?await reviewWithdrawal(cmd.db,who,id,true):null;
      if(review&&row.unanswered){
        const active=await cmd.db.query(`SELECT FROM kernel.clarifications c JOIN kernel.runs r USING(tenant,run,node)
          WHERE c.tenant=$1 AND c.run=$2 AND c.id=$3 AND c.answer IS NULL AND c.withdrawn_at IS NULL AND r.state='waiting' FOR UPDATE OF c`,[who.tenant,row.run,row.unanswered]);
        if(!active.rowCount)throw new InvalidPublication('The question has changed. Refresh the review.');
        if(review.effects.filter(canReconcile).length!==followups.length)throw new InvalidPublication('Assign verification for every completed or uncertain effect.');
      }
      if(review&&row.recovery){
        const blocked=await cmd.db.query(`SELECT FROM kernel.runs r LEFT JOIN kernel.deliveries d USING(tenant,run,node)
          WHERE r.tenant=$1 AND r.run=$2 AND ($3::text IS NULL OR r.node=$3) AND r.state='waiting'
          AND (r.blocked_reason IS NOT NULL OR d.state='blocked')`,[who.tenant,row.recovery_run??row.run,row.recovery_node]);
        if(!blocked.rowCount)throw new InvalidPublication('This workflow is no longer blocked. Keep it open.');
        if(review.effects.filter(canReconcile).length!==followups.length)
          throw new InvalidPublication('Assign verification for every completed or uncertain effect before closing.');
      }
      if(review&&review.token!==token)throw new InvalidPublication('Work changed. Refresh the review before closing this request.');
      if(followups.length){
        const selected=new Set<string>(),eligible=new Set(review?.effects.filter(canReconcile).map(e=>JSON.stringify([e.run,e.node,e.kind])));
        for(const f of followups){
          const key=JSON.stringify([f.run,f.node,f.kind]);
          if(!eligible.has(key)||selected.has(key)||!f.instructions.trim()||f.instructions.trim().length>500)
            throw new InvalidPublication('Choose each completed or uncertain effect once and give the provider instructions.');
          selected.add(key);
          if(!(await cmd.db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='provider'",[who.tenant,f.provider])).rowCount)
            throw new InvalidPublication('Choose a current workspace provider for each follow-up.');
        }
      }
      await cmd.db.query('UPDATE kernel.withdrawals SET state=$3,resolved_by=$4,resolution=$5,resolved_at=now() WHERE tenant=$1 AND id=$2',[who.tenant,id,state,who.actor,note]);
      if(review){
        await stopOpenWork(cmd.db,who.tenant,review,row.unanswered?'Closed, because no answer came after a reminder.':row.recovery?'It could not be done. A manager looked at it.':row.false_alarm?'Closed as a false alarm':'Cancelled',
          row.run,row.recovery?'failed':row.unanswered?'no_reply':row.false_alarm?'false_alarm':'withdrawn');
        if(row.recovery)await record(cmd,subject,'recovery.closed',id);
        if(row.false_alarm)await record(cmd,subject,'source.false_alarm_confirmed',id);
        for(const r of review.runs.filter(r=>r.state==='ready'||r.state==='waiting'))
          await record(cmd,{run:r.run,definition:r.definition,revision:r.version,node:r.node},'run.cancelled',id);
        if(followups.length){
          const definition=await this.generalDefinition(cmd);
          for(const f of followups){
            const effect=review.effects.find(e=>e.run===f.run&&e.node===f.node&&e.kind===f.kind)!;
            const title=('Withdrawal follow-up · '+effect.definition+' · '+f.node).slice(0,120);
            const run=await this.startRun(cmd,definition,1,'@withdrawal/'+randomUUID(),
              {subject:title,details:'Verify the disposition of work performed before the request was withdrawn.',context:''},[],true);
            await this.labelGeneral(cmd,run,title,'','general');
            await cmd.db.query(`INSERT INTO kernel.withdrawal_followups(tenant,withdrawal,effect_run,node,kind,run,provider,instructions)
              VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[who.tenant,id,f.run,f.node,f.kind,run,f.provider,f.instructions.trim()]);
            await record(cmd,subject,'withdrawal.followup_assigned',run);
          }
        }
      }else await record(cmd,subject,'withdrawal.declined',id);
      return {state};
    }).catch(error=>{
      if(error?.code==='55P03'||error?.code==='40P01')throw new InvalidPublication('Work is being updated. Refresh the review and try again.');
      throw error;
    });
  }

  async setPriority(who:Identity,run:string,priority:number,revision:number){
    return this.command(who,'manager',async cmd=>{
      if(!Number.isInteger(priority)||priority<0||priority>3||!Number.isSafeInteger(revision)||revision<1)
        throw new InvalidPublication('Choose a valid priority and revision.');
      const row=(await cmd.db.query('SELECT definition,version,state,priority,priority_revision FROM kernel.runs WHERE tenant=$1 AND run=$2 FOR UPDATE',[who.tenant,run])).rows[0];
      if(!row) throw Error('Request unavailable');
      if(row.priority===priority && row.priority_revision===revision+1)return {revision:row.priority_revision};
      if(row.state!=='ready' && row.state!=='waiting')throw new InvalidPublication('This request is closed.');
      if(row.priority_revision!==revision)throw new InvalidPublication('The priority changed. Review the current priority.');
      if(row.priority===priority)return {revision};
      await cmd.db.query('UPDATE kernel.runs SET priority=$3,priority_revision=priority_revision+1 WHERE tenant=$1 AND run=$2',[who.tenant,run,priority]);
      await record(cmd,{definition:row.definition,revision:row.version,run},'priority.changed',JSON.stringify({from:row.priority,to:priority}));
      return {revision:revision+1};
    });
  }

  async rescheduleTimer(who:Identity,run:string,node:string,expected:string,id:string,resumeAt:string,reason:string){
    return this.command(who,'manager',async cmd=>{
      const row=(await cmd.db.query('SELECT definition,version,state,node,wake_at FROM kernel.runs WHERE tenant=$1 AND run=$2 FOR UPDATE',[who.tenant,run])).rows[0];
      if(!row)throw Error('Run unavailable');
      const existing=(await cmd.db.query(`SELECT actor,cause::jsonb AS change FROM kernel.events WHERE tenant=$1 AND run=$2 AND event='timer.rescheduled' AND cause::jsonb->>'id'=$3`,[who.tenant,run,id])).rows[0];
      if(existing){
        const prior=existing.change;
        if(existing.actor===who.actor&&prior.node===node&&prior.expected===expected&&prior.resumeAt===resumeAt&&prior.reason===reason)return {changed:false};
        throw new InvalidPublication('This timer change was already recorded with different details.');
      }
      const revision=(await cmd.db.query("SELECT seq FROM kernel.events WHERE tenant=$1 AND run=$2 AND node=$3 AND event IN ('timer.started','timer.rescheduled') ORDER BY seq DESC LIMIT 1",[who.tenant,run,node])).rows[0]?.seq;
      if(!row.wake_at||row.state!=='waiting'||row.node!==node||revision!==expected)throw new InvalidPublication('The workflow timer changed. Refresh the request before rescheduling.');
      if(!reason.trim()||reason.length>500||!Number.isFinite(Date.parse(resumeAt)))throw new InvalidPublication('Choose a future resume time and explain the change.');
      const changed=await cmd.db.query('UPDATE kernel.runs SET wake_at=$3 WHERE tenant=$1 AND run=$2 AND wake_at>clock_timestamp() AND $3::timestamptz>clock_timestamp() AND wake_at<>$3 RETURNING run',[who.tenant,run,resumeAt]);
      if(!changed.rowCount)throw new InvalidPublication('Choose a different future time while the timer is still waiting.');
      await record(cmd,{run,node,definition:row.definition,revision:row.version},'timer.rescheduled',
        JSON.stringify({id,node,expected,previous:row.wake_at.toISOString(),resumeAt,reason}));
      return {changed:true};
    });
  }

  duplicateSearch(who:Identity,term:string,page:number){
    return this.command(who,'manager',async cmd=>{
      const result=await searchDuplicateRequests(cmd.db,who,term,page);
      await recordPrivateRead(cmd,{definition:'Duplicate request search',revision:1},'audit.duplicate_search_viewed',result.rows,page);
      return result;
    });
  }
  duplicateReview(who:Identity,run:string,page:number){
    return this.command(who,'manager',async cmd=>{
      const result=await duplicateReview(cmd.db,who,run,page);
      await recordPrivateRead(cmd,{definition:'Duplicate request review',revision:1,node:run},'audit.duplicate_review_viewed',[result],page);
      return result;
    });
  }
  decideDuplicate(who:Identity,decision:DuplicateDecision){
    return this.command(who,'manager',({db})=>decideDuplicate(db,who,decision));
  }

  async operations(who:Identity){
    return this.command(who,'manager',({db})=>operationRows(db,who));
  }
  async operationsPage(who:Identity,query:OperationsQuery){
    return this.command(who,'manager',({db})=>managerPage(db,who,query));
  }

  private async command<T>(who: Identity, role: Role, apply: (command: Command) => Promise<T>,exclusiveAccess=false): Promise<T> {
    return this.transaction(who,role,async cmd=>{
      const allowed = await cmd.db.query('SELECT 1 FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role=$3',
        [who.tenant, who.actor, role]);
      if (!allowed.rowCount) throw new Error('Access denied');
      return apply(cmd);
    },exclusiveAccess);
  }
  portalServices(who:Identity){return this.command(who,'designer',portalServices);}
  async portalSettings(who:Identity,input?:SupportInput){
    return this.command(who,'designer',async cmd=>{
      const settings=await configurePortal(cmd,input);
      if(!input&&settings)await recordPrivateRead(cmd,{definition:'Support portal',revision:settings.revision},'audit.portal_settings_viewed',[settings.revision]);
      return settings;
    });
  }
  async portalHost(host:string){
    return (await this.pool.query('SELECT kernel.portal_host($1) AS slug',[host])).rows[0]?.slug as string|null;
  }
  async portalLogo(slug:string){
    return (await this.pool.query('SELECT kernel.portal_logo($1) AS image',[slug])).rows[0]?.image;
  }
  // A company's own address (ADR-031). Only an admin of the workspace can see or change it.
  address(who:Identity){return this.command(who,'designer',readAddress);}
  startAddress(who:Identity,hostname:string,found:{zone:string;provider:string},base:string){
    return this.command(who,'designer',cmd=>startAddress(cmd,hostname,found,base));
  }
  stopAddress(who:Identity){return this.command(who,'designer',stopAddress);}
  // cause: 'portal.address_record_added' when NounIQ added the record in the company's DNS.
  retryAddress(who:Identity,cause='check'){return this.command(who,'designer',cmd=>retryAddress(cmd,cause));}
  claimAddress(who:Identity){return this.command(who,'worker',claimAddress);}
  settleAddress(who:Identity,job:AddressJob,result:AddressResult){return this.command(who,'worker',cmd=>settleAddress(cmd,job,result));}
  async portalFile(tenant:string,customer:string,run:string,id:string){
    return this.transaction({tenant,actor:'portal:'+customer},'initiator',async cmd=>{
      const ok=await cmd.db.query(`SELECT FROM kernel.support_tickets s JOIN kernel.support_portals p USING(tenant)
        WHERE s.tenant=$1 AND s.run=$2 AND p.enabled FOR SHARE OF p`,[tenant,run]);
      if(!ok.rowCount)throw Error('Run unavailable');
      return this.readFile(cmd,run,id);
    });
  }
  async portalUpload(tenant:string,customer:string,id:string){
    return this.transaction({tenant,actor:'portal:'+customer},'initiator',async cmd=>{
      const found=await cmd.db.query<{name:string;bytes:Buffer}>('SELECT name,bytes FROM kernel.support_uploads WHERE tenant=$1 AND actor=$2 AND id=$3',[tenant,cmd.who.actor,id]);
      if(!found.rowCount)throw Error('Run unavailable');
      return found.rows[0];
    });
  }
  async findPortal(slug:string){
    return (await this.pool.query('SELECT p.*,kernel.portal_draft_days($1) AS "draftDays" FROM kernel.public_portal($1) p',[slug])).rows[0];
  }
  // Only the portal host supplies this principal, from its separate Better Auth session.
  async support(tenant:string,customer:string,action:string,input:SupportInput){
    return this.transaction({tenant,actor:'portal:'+customer},'initiator',cmd=>supportCommand(cmd,action,input,
      async (key,subject,details,files,service,values)=>{
        if(!service)return this.intakeGeneral(cmd,key,subject,details,'',files,'general');
        const run=await this.startRun(cmd,service.definition,service.version,'@general/'+key,
          {[service.fields[0]]:subject,[service.fields[1]]:details,...values},files);
        return this.labelGeneral(cmd,run,subject,'','general');
      },
      (...args)=>this.answerQuestion(cmd,...args),(run,file)=>this.attach(cmd,run,'initiator',file),(run,key,details)=>this.linkRequest(cmd,run,key,details),
      async(run,id)=>{
        const r=(await cmd.db.query('SELECT definition,version,state FROM kernel.runs WHERE tenant=$1 AND run=$2 AND started_by=$3 AND parent IS NULL FOR UPDATE',[tenant,run,cmd.who.actor])).rows[0];
        if(!r)throw Error('Run unavailable');
        await this.openWithdrawal(cmd,r,run,id,'The customer says that it is solved.',false);
      }));
  }
  private async transaction<T>(who:Identity,role:Role,apply:(command:Command)=>Promise<T>,exclusiveAccess=false):Promise<T>{
    const db = await this.pool.connect();
    let discard = false;
    // A socket failure can arrive as both a rejected query and a client error event.
    const disconnected = () => { discard = true; };
    db.on('error', disconnected);
    try {
      await db.query('BEGIN');
      await db.query("SELECT set_config('nouniq.tenant',$1,true),set_config('nouniq.actor',$2,true)", [who.tenant,who.actor]);
      const lock=exclusiveAccess?'pg_advisory_xact_lock':'pg_advisory_xact_lock_shared';
      await db.query('SELECT '+lock+'(hashtextextended($1::uuid::text,87))',[who.tenant]);
      const result = await apply({ db, who, role });
      await db.query('COMMIT');
      return result;
    } catch (error) {
      if (!discard) {
        try { await db.query('ROLLBACK'); } catch { discard = true; }
      }
      throw error;
    } finally {
      db.release(discard);
      db.off('error', disconnected);
    }
  }

  async exportWorkflow(who:Identity,definition:string,version:number):Promise<WorkflowPackage>;
  async exportWorkflow(who:Identity,definition:string,version:number,signFile:true):Promise<WorkflowPackage|SignedWorkflowFile>;
  async exportWorkflow(who:Identity,definition:string,version:number,signFile=false){
    return this.command(who,'designer',async cmd=>{
      const found=await cmd.db.query(`SELECT v.graph FROM kernel.versions v JOIN kernel.service_directory s USING(tenant,definition)
        WHERE v.tenant=$1 AND v.definition=$2 AND v.version=$3 AND NOT s.managed`,[who.tenant,definition,version]);
      if(!found.rowCount)throw Error('Published version unavailable');
      const root={name:definition,version,graph:found.rows[0].graph},deps=new Map<string,PackageEntry>();
      const pending=[...childRefs(root.graph)];
      while(pending.length){
        const ref=pending.pop()!,key=entryKey(ref.definition,ref.version);
        if(deps.has(key))continue;
        if(deps.size>=64)throw new InvalidPublication('Too many dependencies to export.');
        const row=(await cmd.db.query('SELECT graph FROM kernel.versions WHERE tenant=$1 AND definition=$2 AND version=$3',[who.tenant,ref.definition,ref.version])).rows[0];
        if(!row)throw new InvalidPublication('A pinned child version is unavailable.');
        deps.set(key,{name:ref.definition,version:ref.version,graph:row.graph});pending.push(...childRefs(row.graph));
      }
      const value=readWorkflowPackage({...root,format:'nouniq.workflow.v2',dependencies:[...deps.values()]});
      if(Buffer.byteLength(JSON.stringify(value))>1048576)throw new InvalidPublication('The workflow package exceeds the 1 MiB import limit.');
      let file:WorkflowPackage|SignedWorkflowFile=value;
      if(signFile){
        try{file=await signWorkflow(who.tenant,value);}catch(e){throw new InvalidPublication((e as Error).message);}
      }
      const cause=file.format==='nouniq.signed-workflow.v1'?JSON.stringify({format:file.format,keyId:file.keyId}):file.format;
      await record(cmd,{definition,revision:version},'workflow.exported',cause);
      return file;
    });
  }
  async importWorkflow(who:Identity,name:string,input:unknown,mappings:unknown={},update?:PackageUpdateOptions){
    return this.command(who,'designer',async cmd=>{
      let source,provenance;
      try{const checked=await verifyWorkflow(who.tenant,input);source=checked.workflow;provenance=checked.provenance;}catch(e){throw new InvalidPublication((e as Error).message);}
      if(update&&(!provenance||source.format!=='nouniq.workflow.v2'))throw new InvalidPublication('Choose a signed workflow package for a draft update.');
      if(source.format==='nouniq.workflow.v1')return this.writeDraft(cmd,name,source.graph,0,{name:source.name,version:source.version,...(provenance?{provenance}:{})});
      const bundle=source;
      if(!name.trim()||name.length>100||!mappings||typeof mappings!=='object'||Array.isArray(mappings))throw new InvalidPublication('Choose a name and destination assignments.');
      const values=mappings as Record<string,string>;
      for(const ref of packageReferences(bundle)){
        const id=values[ref.key];
        if(typeof id!=='string'||!id||id.length>256)throw new InvalidPublication('Map each referenced person, team and directory group.');
        if(ref.kind==='group')continue;
        const eligible=ref.kind==='approvalGroup'?await cmd.db.query('SELECT FROM kernel.approval_groups WHERE tenant=$1 AND id::text=$2 AND NOT retired',[who.tenant,id]):
          ref.kind==='team'?await cmd.db.query('SELECT FROM kernel.teams WHERE tenant=$1 AND id::text=$2',[who.tenant,id]):
          await cmd.db.query('SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role=$3',[who.tenant,id,ref.kind]);
        if(!eligible.rowCount)throw new InvalidPublication('Choose an eligible destination '+ref.kind+'.');
      }
      if(update){
        if(!provenance)throw new InvalidPublication('Choose a signed workflow package.');
        const family=await cmd.db.query<PackageMember>(`SELECT b.*,d.graph AS current,d.revision,
          EXISTS(SELECT FROM kernel.versions v WHERE (v.tenant,v.definition,v.version)=(d.tenant,d.definition,d.revision)) AS published
          FROM kernel.package_baselines b JOIN kernel.drafts d USING(tenant,definition)
          WHERE b.tenant=$1 AND b.root=$2 AND b.issuer=$3 ORDER BY d.definition FOR UPDATE OF d,b`,[who.tenant,name,provenance.issuer]);
        let plan;
        try{plan=planPackageUpdate(name,bundle,family.rows,values,update);}catch(e){throw new InvalidPublication((e as Error).message);}
        const added=plan.items.filter(item=>item.revision===0).map(item=>item.name);
        if(added.length&&(await cmd.db.query('SELECT FROM kernel.drafts WHERE tenant=$1 AND definition=ANY($2::text[])',[who.tenant,added])).rowCount)
          throw new InvalidPublication('A new package dependency would reuse an existing destination name. Import a separate copy.');
        if(!update.apply)return plan;
        if(update.revision!==plan.revision||((update.token!==undefined||bundle.dependencies.length||plan.retained.length||plan.edited||update.publish)&&update.token!==plan.token))
          throw new InvalidPublication('The destination draft changed. Preview the update again.');
        if(!plan.ready)throw new InvalidPublication('Resolve the workflow differences and preview again.');
        for(const item of plan.items){
          const origin={name:item.sourceName,version:item.sourceVersion,provenance};
          if(item.write)await this.writeDraft(cmd,item.name,item.after,item.revision,origin);
          else await record(cmd,{definition:item.name,revision:item.revision},'workflow.imported',JSON.stringify(origin));
          if(!item.revision&&item.name!==name)await cmd.db.query('UPDATE kernel.service_directory SET child_only=true WHERE tenant=$1 AND definition=$2',[who.tenant,item.name]);
          await this.savePackageBaseline(cmd,name,item.name,origin,item.nextRevision,item.incoming);
          if(update.publish&&!item.published)await this.publishDraft(cmd,item.name,item.nextRevision);
        }
        return plan.items.at(-1)!.nextRevision;
      }
      let entries;
      try{entries=importEntries(bundle,name,values);}catch(e){throw new InvalidPublication((e as Error).message);}
      for(const item of entries){
        await this.writeDraft(cmd,item.name,item.graph,0,{name:item.source.name,version:item.source.version,...(provenance?{provenance}:{})});
        if(provenance)await this.savePackageBaseline(cmd,name,item.name,{...item.source,provenance},1,item.graph);
        if(item.source!==bundle)await cmd.db.query('UPDATE kernel.service_directory SET child_only=true WHERE tenant=$1 AND definition=$2',[who.tenant,item.name]);
      }
      return 1;
    });
  }
  private async savePackageBaseline(cmd:Command,root:string,definition:string,source:{name:string;version:number;provenance:{issuer:string}},revision:number,graph:unknown){
    await cmd.db.query(`INSERT INTO kernel.package_baselines(tenant,root,definition,issuer,source_name,source_version,imported_revision,graph)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(tenant,definition) DO UPDATE
      SET source_version=excluded.source_version,imported_revision=excluded.imported_revision,graph=excluded.graph`,
      [cmd.who.tenant,root,definition,source.provenance.issuer,source.name,source.version,revision,JSON.stringify(graph)]);
  }

  async saveDraft(who: Identity, definition: string, graph: unknown, expectedRevision = 0,source?:{name:string;version:number}) {
    return this.command(who,'designer',cmd=>this.writeDraft(cmd,definition,graph,expectedRevision,source));
  }

  private async writeDraft(cmd:Command,definition:string,graph:unknown,expectedRevision:number,source?:{name:string;version:number;provenance?:{issuer:string;keyId:string}}){
    const {who}=cmd;
      if((await cmd.db.query('SELECT FROM kernel.service_directory WHERE tenant=$1 AND definition=$2 AND managed',[who.tenant,definition])).rowCount)
        throw new InvalidPublication('Workspace intake is managed automatically.');
      const json = JSON.stringify(graph);
      const change = expectedRevision === 0
        ? await cmd.db.query(`INSERT INTO kernel.drafts(tenant,definition,revision,graph)
            VALUES($1,$2,1,$3) ON CONFLICT DO NOTHING RETURNING revision`, [who.tenant, definition, json])
        : await cmd.db.query(`UPDATE kernel.drafts SET revision=revision+1,graph=$3
            WHERE tenant=$1 AND definition=$2 AND revision=$4 RETURNING revision`, [who.tenant, definition, json, expectedRevision]);
      if(!change.rowCount && source)throw new InvalidPublication('A workflow already uses that name. Choose another name for the import.');
      if (!change.rowCount) throw new Error('Stale draft revision');
      const revision: number = change.rows[0].revision;
      await record(cmd, { definition, revision }, 'draft.saved', 'saveDraft/' + expectedRevision);
      if(source)await record(cmd,{definition,revision},'workflow.imported',JSON.stringify(source));
      return revision;
  }

  private async publicationApprovers(cmd:Command,definition:string,revision:number) {
    const draft = await cmd.db.query(`SELECT graph FROM kernel.drafts WHERE tenant=$1 AND definition=$2 AND revision=$3 FOR SHARE`,
      [cmd.who.tenant, definition, revision]);
    if (!draft.rowCount) throw new Error('Stale draft revision');
    let graph;
    try { graph = validate(draft.rows[0].graph); }
    catch (e) { throw new InvalidPublication(e instanceof Error ? e.message : 'Invalid workflow'); }
    const human = [...graph.nodes.values()].filter(node => node.type === 'humanTask' || node.type === 'approval');
    const eligible = await cmd.db.query(`SELECT actor,CASE role WHEN 'agent' THEN 'provider' ELSE role END AS role FROM kernel.memberships
      WHERE tenant=$1 AND actor=ANY($2::text[]) AND (role<>'agent' OR kernel.can_work(tenant,actor))`, [cmd.who.tenant, human.map(node => node.assignee)]);
    for(const step of graph.nodes.values()) if(step.type==='entraGroup' &&
      !(await cmd.db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='provider'",[cmd.who.tenant,step.fallback])).rowCount)
      throw new InvalidPublication('Choose a workspace provider for manual fulfillment.');
    const teamIds=[...graph.nodes.values()].flatMap(node=>node.type==='start' && node.ownerTeam?[node.ownerTeam]:
      node.type==='humanTask' && node.assignment==='team'?[node.assignee]:[]);
    const teams=await cmd.db.query('SELECT id::text FROM kernel.teams WHERE tenant=$1 AND id=ANY($2::uuid[])',[cmd.who.tenant,teamIds]);
    if(teamIds.some(id=>!teams.rows.some(t=>t.id===id))) throw new InvalidPublication('Choose a workspace team');
    const seats=Math.max(0,...human.map(n=>n.type==='approval'&&n.voting?votingRules[n.voting].size:0));
    if(seats&&(await cmd.db.query("SELECT count(*)::int AS total FROM kernel.memberships WHERE tenant=$1 AND role='manager'",[cmd.who.tenant])).rows[0].total<seats)
      throw new InvalidPublication('Add at least '+seats+' workspace managers before publishing this voting rule.');
    for (const node of human) {
      if(node.assignment) continue;
      if(node.type==='humanTask'&&node.requiredSkills?.length&&(await cmd.db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='agent'",[cmd.who.tenant,node.assignee])).rowCount)
        throw new InvalidPublication('An agent has no skills. Choose a person for this step.');
      const role = node.type === 'approval' ? 'manager' : 'provider';
      if (!eligible.rows.some(row => row.actor === node.assignee && row.role === role)) throw new Error('Assign each step to an eligible ' + role);
    }
    let descendants=0;
    const visitChildren=async(nodes:typeof graph.nodes,depth:number):Promise<void>=>{
      for(const step of nodes.values())if(step.type==='approval'&&step.assignment==='approvalGroup')await checkGroup(cmd,step);
      await checkQueues(cmd,[...nodes.values()].flatMap(n=>n.type==='humanTask'&&n.assignment==='team'?[{team:n.assignee,skills:n.requiredSkills}]:[]));
      for(const node of nodes.values()) if(node.type==='children') for(const child of node.workflows){
        if(++descendants>64 || depth>8) throw new InvalidPublication('Limit nested workflows to 8 levels and 64 calls.');
        const published=await cmd.db.query('SELECT graph FROM kernel.versions WHERE tenant=$1 AND definition=$2 AND version=$3',[cmd.who.tenant,child.definition,child.version]);
        if(!published.rowCount) throw new InvalidPublication('Choose an existing published child workflow');
        const validated=validate(published.rows[0].graph);
        const assignments=[...validated.nodes.values()].flatMap(s=>s.type==='entraGroup'?[{actor:s.fallback,role:'provider'}]:
          (s.type==='humanTask'||s.type==='approval')&&!s.assignment?[{actor:s.assignee,role:s.type==='approval'?'manager':'work'}]:[]);
        if(assignments.length){
          const unavailable=await cmd.db.query(`SELECT FROM jsonb_to_recordset($2::jsonb) AS a(actor text,role text)
            WHERE NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=$1 AND m.actor=a.actor AND CASE a.role WHEN 'work' THEN kernel.can_work(m.tenant,m.actor) ELSE m.role=a.role END)`,
            [cmd.who.tenant,JSON.stringify(assignments)]);
          if(unavailable.rowCount)throw new InvalidPublication('Update the assignee or fallback in '+child.definition+' before publishing this parent.');
        }
        const start=[...nodes.values()].find(s=>s.type==='start'),childStart=validated.nodes.get(validated.start);
        try{validateChildInputs(start?.questions??[],childStart?.type==='start'?childStart.questions??[]:[],child.inputs);}
        catch(error){throw new InvalidPublication(child.definition+' · '+(error as Error).message);}
        await visitChildren(validated.nodes,depth+1);
      }
    };
    await lockTeamAssignments(cmd);
    await visitChildren(graph.nodes,1);
    return human.filter(node=>node.type==='approval'&&!node.assignment).map(node=>node.assignee);
  }

  async publicationImpact(who:Identity,definition:string,revision:number) {
    return this.command(who,'designer',async cmd=>{
      const approvers=await this.publicationApprovers(cmd,definition,revision);
      const result=await cmd.db.query<Omit<PublicationImpact,'revision'>>(`WITH latest AS (
        SELECT version,graph FROM kernel.versions WHERE tenant=$1 AND definition=$2 ORDER BY version DESC LIMIT 1
      ), audience AS (
        SELECT m.actor<>ALL($3::text[]) AS proposed,
          EXISTS (SELECT FROM latest WHERE NOT EXISTS (
            SELECT FROM jsonb_array_elements(latest.graph->'nodes') n
            WHERE n->>'type'='approval' AND n->>'assignment' IS NULL AND n->>'assignee'=m.actor)) AS current
        FROM kernel.memberships m WHERE m.tenant=$1 AND m.role='initiator' AND kernel.service_available($1,$2,m.actor)
      ), active AS (
        SELECT version,count(*)::int AS runs FROM kernel.runs
        WHERE tenant=$1 AND definition=$2 AND state IN ('ready','waiting') GROUP BY version
      )
      SELECT (SELECT version FROM latest) AS published,
        count(*) FILTER (WHERE proposed)::int AS eligible,
        count(*) FILTER (WHERE proposed AND NOT current)::int AS gaining,
        count(*) FILTER (WHERE current AND NOT proposed)::int AS losing,
        (SELECT coalesce(jsonb_agg(to_jsonb(active) ORDER BY version),'[]'::jsonb) FROM active) AS "openVersions"
      FROM audience`,[who.tenant,definition,approvers]);
      return {revision,...result.rows[0]};
    });
  }

  async publish(who: Identity, definition: string, revision: number) {
    return this.command(who,'designer',cmd=>this.publishDraft(cmd,definition,revision));
  }
  // The number that people see for a version: 1, 2, 3.
  async versionNumber(who:Identity,definition:string,version:number):Promise<number|null>{
    return this.command(who,'designer',async ({db})=>(await db.query('SELECT number FROM kernel.versions WHERE tenant=$1 AND definition=$2 AND version=$3',[who.tenant,definition,version])).rows[0]?.number??null);
  }

  // The key of a version is the draft save. People see its number, which counts the versions: 1, 2, 3.
  private async publishDraft(cmd:Command,definition:string,revision:number){
    const {who}=cmd;
      await this.publicationApprovers(cmd,definition,revision);
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,118))',[who.tenant+'/'+definition]);
      const added = await cmd.db.query(`INSERT INTO kernel.versions(tenant,definition,version,number,graph)
        SELECT d.tenant,d.definition,d.revision,coalesce((SELECT max(v.number) FROM kernel.versions v WHERE (v.tenant,v.definition)=(d.tenant,d.definition)),0)+1,d.graph
        FROM kernel.drafts d WHERE d.tenant=$1 AND d.definition=$2 AND d.revision=$3
        ON CONFLICT DO NOTHING`, [who.tenant, definition, revision]);
      if (added.rowCount) {
        const policy=await cmd.db.query(`UPDATE kernel.service_directory SET responsible=$3,
          review_on=coalesce(review_on,current_date+90),
          hours=coalesce(nullif(btrim(hours),''),'Intake anytime. Fulfillment by arrangement.')
          WHERE tenant=$1 AND definition=$2 AND NOT managed AND NOT child_only AND NOT retired
          RETURNING review_on<current_date AS overdue`,[who.tenant,definition,who.actor]);
        if(policy.rows[0]?.overdue)throw new InvalidPublication('Complete the overdue service review before publishing.');
        await record(cmd, { definition, revision }, 'version.published', 'publish/' + revision);
      }
      return revision;
  }

  async installOnboarding(who:Identity,command:string,settings:OnboardingSettings){
    return this.command(who,'designer',async cmd=>{
      if(!settings.name.trim()||settings.name.length>70||settings.name.includes('\0')||!settings.manager ||
        settings.owners.length!==3||settings.owners.some(o=>!/^((team|provider)\/.+)$/.test(o)))
        throw new InvalidPublication('Choose a service name, three work owners and a readiness approver.');
      const added=await cmd.db.query(`INSERT INTO kernel.onboarding_installations(tenant,actor,command,settings)
        VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING command`,[who.tenant,who.actor,command,settings]);
      if(!added.rowCount){
        const same=await cmd.db.query('SELECT FROM kernel.onboarding_installations WHERE tenant=$1 AND actor=$2 AND command=$3 AND settings=$4::jsonb',[who.tenant,who.actor,command,settings]);
        if(!same.rowCount)throw new InvalidPublication('This installation command was already used with different settings.');
        return {name:settings.name};
      }
      for(const item of onboardingWorkflows(settings)){
        try{await this.writeDraft(cmd,item.name,item.graph,0);}
        catch(error){
          if(error instanceof Error&&error.message==='Stale draft revision')throw new InvalidPublication('A workflow already uses '+item.name+'. Choose a different service name.');
          throw error;
        }
        if(item.name!==settings.name)await cmd.db.query('UPDATE kernel.service_directory SET child_only=true WHERE tenant=$1 AND definition=$2',[who.tenant,item.name]);
        await this.publishDraft(cmd,item.name,1);
      }
      await record(cmd,{definition:settings.name,revision:1},'template.installed','employee-onboarding/v1');
      return {name:settings.name};
    });
  }

  async start(who: Identity, definition: string, version: number, key: string, input: unknown = {}, uploads:unknown = [],needs:string|null=null) {
    if (key.startsWith('@schedule/') || key.startsWith('@source/') || key.startsWith('@intake/') || key.startsWith('@general/') || key.startsWith('@child/')) throw new InvalidAnswers('Choose a new start key.');
    return this.command(who,'initiator',cmd=>this.startRun(cmd,definition,version,key,input,uploads,false,undefined,false,needs));
  }
  async mailIssue(who:Identity,source:string,messageId:string,reason?:string){
    const key=createHash('sha256').update(messageId).digest('hex');
    return this.command(who,'initiator',async cmd=>{
      const args=[who.tenant,source,key];
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,74))',[JSON.stringify(args)]);
      const received=await cmd.db.query('SELECT FROM kernel.inbound_email WHERE tenant=$1 AND source=$2 AND identifier=$3',args);
      if(received.rowCount)return {state:'received'};
      if(reason){
        const inserted=await cmd.db.query(`INSERT INTO kernel.mail_reviews(tenant,source,message_key,reason) VALUES($1,$2,$3,$4)
          ON CONFLICT(tenant,source,message_key) DO UPDATE SET state='held',revision=kernel.mail_reviews.revision+1,
          updated_at=now(),reason=excluded.reason WHERE kernel.mail_reviews.state='retry' RETURNING id`,[...args,reason]);
        if(inserted.rowCount)await record(cmd,{definition:'Inbound email',revision:1},'email.held',JSON.stringify({id:inserted.rows[0].id,source,reason}));
      }
      const row=await cmd.db.query('SELECT id AS review,state FROM kernel.mail_reviews WHERE tenant=$1 AND source=$2 AND message_key=$3',args);
      return row.rows[0]??{state:'unknown'};
    });
  }

  async mailReviews(who:Identity,change?:{id:string;revision:number;action:'retry'|'dismissed';note:string},state='held',page=0){
    return this.command(who,'designer',async cmd=>{
      if(change){
        if(!change.note.trim()||change.note.length>500)throw new InvalidPublication('Give a review reason.');
        const result=await cmd.db.query(`UPDATE kernel.mail_reviews SET state=$4,revision=revision+1,updated_at=now()
          WHERE tenant=$1 AND id=$2 AND revision=$3 AND (state='held' OR state='retry' AND $4='dismissed') RETURNING revision`,
          [who.tenant,change.id,change.revision,change.action]);
        if(!result.rowCount)throw new InvalidPublication('Email review changed. Refresh the queue.');
        await record(cmd,{definition:'Inbound email',revision:result.rows[0].revision},'email.reviewed',JSON.stringify(change));
      }
      const list=await cmd.db.query(`SELECT id,source,message_key,reason,state,revision,updated_at FROM kernel.mail_reviews
        WHERE tenant=$1 AND state=$2 ORDER BY updated_at DESC,id LIMIT 26 OFFSET $3`,[who.tenant,state,page*25]);
      return {rows:list.rows.slice(0,25),more:list.rows.length>25};
    });
  }

  async emailIntake(who:Identity,source:string,messageId:string,subject:string,body:string,inReplyTo:string|null,uploads:unknown[]){
    const identifier=createHash('sha256').update(messageId).digest('hex');
    return this.command(who,'initiator',async cmd=>{
      const args=[who.tenant,source,identifier],files=parseFiles(uploads);
      const digest=createHash('sha256').update(JSON.stringify([who.actor,subject,body,inReplyTo,manifest(files)])).digest('hex');
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,74))',[JSON.stringify(args)]);
      const old=(await cmd.db.query('SELECT digest,run FROM kernel.inbound_email WHERE tenant=$1 AND source=$2 AND identifier=$3',args)).rows[0];
      if(old){
        if(old.digest!==digest)throw new InvalidAnswers('This email ID has different content.');
        return {run:old.run};
      }
      const review=(await cmd.db.query('SELECT id,state FROM kernel.mail_reviews WHERE tenant=$1 AND source=$2 AND message_key=$3 FOR UPDATE',args)).rows[0];
      if(review&&(review.state==='held'||review.state==='dismissed'))return {review:review.id,state:review.state};
      let run:string;
      if(inReplyTo===null){
        const mailKey=createHash('sha256').update(JSON.stringify([source,identifier])).digest('hex');
        run=(await this.intakeGeneral(cmd,'mail/'+mailKey,subject,body,'',uploads,'general')).run;
      }else{
        const message=(await cmd.db.query(`SELECT m.run,m.node,m.event,e.cause AS question FROM kernel.mail m JOIN kernel.events e USING(tenant,seq)
          JOIN kernel.runs r ON (r.tenant,r.run)=(m.tenant,m.run) WHERE m.tenant=$1 AND m.id=$2 AND m.recipient=$3 AND (r.started_by=$3 OR r.requested_for=$3)
          AND m.event IN ('information.requested','information.reminded','provider.message') AND m.required_role='initiator'`,[who.tenant,inReplyTo,who.actor])).rows[0];
        if(!message)throw new InvalidAnswers('The reply does not identify a question sent to this requester.');
        run=message.run;
        if(message.event==='provider.message'){
          const original=(await cmd.db.query(`SELECT u.assignment_revision FROM kernel.request_updates u
            JOIN kernel.tasks t USING(tenant,run,node) JOIN kernel.runs r USING(tenant,run,node)
            WHERE u.tenant=$1 AND u.run=$2 AND u.node=$3 AND u.id=$4 AND u.role='provider'
              AND r.state='waiting' AND t.assignee=u.author AND u.assignment_revision=t.assignment_revision
              AND t.completed_by IS NULL AND t.cancelled_at IS NULL FOR UPDATE OF t`,
            [who.tenant,run,message.node,message.question])).rows[0];
          if(!original)throw new InvalidAnswers('The reply does not identify an active conversation with the same provider.');
          await requestUpdates(cmd,run,0,{node:message.node,revision:original.assignment_revision,id:randomUUID(),body});
        }else await this.answerQuestion(cmd,run,message.node,message.question,body);
        for(const upload of uploads)await this.attach(cmd,run,'initiator',upload);
      }
      await cmd.db.query('INSERT INTO kernel.inbound_email VALUES($1,$2,$3,$4,$5,$6)',[...args,who.actor,digest,run]);
      const r=(await cmd.db.query('SELECT definition,version FROM kernel.runs WHERE tenant=$1 AND run=$2',[who.tenant,run])).rows[0];
      if(review)await cmd.db.query("UPDATE kernel.mail_reviews SET state='received',revision=revision+1,updated_at=now() WHERE tenant=$1 AND id=$2",[who.tenant,review.id]);
      await record(cmd,{definition:r.definition,revision:r.version,run},'email.received',source+'/'+identifier);
      return {run};
    });
  }

  async consumeSourceBudget(who:Identity,source:string,limit:number){
    return this.command(who,'initiator',async ({db})=>{
      const admitted=await db.query(`INSERT INTO kernel.source_limits(tenant,source,window_start,used)
        VALUES($1,$2,date_trunc('minute',statement_timestamp()),1) ON CONFLICT(tenant,source) DO UPDATE
        SET window_start=excluded.window_start,used=CASE WHEN kernel.source_limits.window_start=excluded.window_start THEN kernel.source_limits.used+1 ELSE 1 END
        WHERE kernel.source_limits.window_start<excluded.window_start OR (kernel.source_limits.window_start=excluded.window_start AND kernel.source_limits.used<$3)
        RETURNING used`,[who.tenant,source,limit]);
      if(admitted.rowCount)return 0;
      return (await db.query(`SELECT greatest(1,ceil(extract(epoch FROM window_start+interval '1 minute'-clock_timestamp())))::int AS seconds
        FROM kernel.source_limits WHERE tenant=$1 AND source=$2`,[who.tenant,source])).rows[0].seconds as number;
    });
  }

  private async sourceCommand(cmd:Command,source:string,definition:string,eventId:string){
    const key='@source/'+source+'/'+createHash('sha256').update(eventId).digest('hex');
    const alias=(await cmd.db.query(`SELECT r.command FROM kernel.source_events e JOIN kernel.runs r USING(tenant,run)
      WHERE e.tenant=$1 AND e.actor=$2 AND e.source=$3 AND e.event_key=$4 AND r.definition=$5`,
      [cmd.who.tenant,cmd.who.actor,source,key,definition])).rows[0];
    return alias?.command??key;
  }

  async linkSourceEvent(who:Identity,source:string,definition:string,eventId:string,relatedTo:string,summary:string,heldSignals:readonly string[]=[]){
    const key='@source/'+source+'/'+createHash('sha256').update(eventId).digest('hex');
    return this.command(who,'initiator',async cmd=>{
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,91))',[JSON.stringify([who.tenant,who.actor,key])]);
      const parent=await this.sourceCommand(cmd,source,definition,relatedTo);
      const run=(await cmd.db.query('SELECT run,state,version FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3 AND definition=$4 FOR UPDATE',
        [who.tenant,who.actor,parent,definition])).rows[0];
      if(!run)throw Error('Run unavailable');
      const args=[who.tenant,who.actor,source,key];
      const prior=(await cmd.db.query('SELECT run,summary FROM kernel.source_events WHERE tenant=$1 AND actor=$2 AND source=$3 AND event_key=$4',args)).rows[0];
      if(prior){
        if(prior.run===run.run&&prior.summary===summary)return {run:run.run,linked:true};
        throw new InvalidAnswers('This source event was already linked with different details.');
      }
      if(!['ready','waiting'].includes(run.state))throw new InvalidAnswers('Choose an open incident for this event.');
      if((await cmd.db.query('SELECT FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3',[who.tenant,who.actor,key])).rowCount)
        throw new InvalidAnswers('This event already started a request.');
      await cmd.db.query('INSERT INTO kernel.source_events(tenant,actor,source,event_key,run,summary) VALUES($1,$2,$3,$4,$5,$6)',[...args,run.run,summary]);
      await record(cmd,{definition,revision:run.version,run:run.run},'source.event_linked',summary);
      await this.deliverPendingSignals(cmd,source,key,run.run,definition,run.version,heldSignals);
      return {run:run.run,linked:true};
    });
  }

  private async acceptSourceSignal(cmd:Command,source:string,definition:string,run:string,node:string,signal:string){
    const {who}=cmd;
    const r=(await cmd.db.query(`SELECT r.run,r.node,r.version,r.state,r.waiting_signal,v.graph FROM kernel.runs r JOIN kernel.versions v USING(tenant,definition,version)
      WHERE r.tenant=$1 AND r.run=$2 AND r.started_by=$3 AND r.definition=$4 FOR UPDATE OF r`,[who.tenant,run,who.actor,definition])).rows[0];
    if(!r)throw Error('Run unavailable');
    const graph=validate(r.graph),step=graph.nodes.get(node);
    if(step?.type!=='signal'||step.name!==signal)throw new InvalidAnswers('The signal does not match this publication.');
    if(!['ready','waiting'].includes(r.state) && !(await cmd.db.query('SELECT FROM kernel.source_signals WHERE tenant=$1 AND run=$2 AND node=$3 AND signal=$4 AND source=$5',[who.tenant,r.run,node,signal,source])).rowCount)
      throw new InvalidAnswers('This request has closed.');
    const inserted=await cmd.db.query('INSERT INTO kernel.source_signals(tenant,run,node,signal,source) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
      [who.tenant,r.run,node,signal,source]);
    if(inserted.rowCount){
      await record(cmd,{definition,revision:r.version,run:r.run,node},'source.signal_recorded',source);
      if(r.state==='waiting' && r.node===node && r.waiting_signal===signal){
        await cmd.db.query("UPDATE kernel.runs SET waiting_signal=NULL,state='ready',node=$3,queued_at=clock_timestamp() WHERE tenant=$1 AND run=$2",
          [who.tenant,r.run,graph.next.get(node)]);
        await record(cmd,{definition,revision:r.version,run:r.run,node},'signal.received',signal);
      }
    }
    return {run,accepted:true};
  }

  private async deliverPendingSignals(cmd:Command,source:string,key:string,run:string,definition:string,version:number,allowed:readonly string[]){
    const {who}=cmd;
    if(!allowed.length)return;
    const held=await cmd.db.query(`DELETE FROM kernel.pending_source_signals WHERE tenant=$1 AND actor=$2 AND source=$3 AND event_key=$4
      RETURNING definition,version,node,signal,expires_at>now() AS current`,[who.tenant,who.actor,source,key]);
    for(const row of held.rows)if(row.current&&row.definition===definition&&row.version===version&&allowed.includes(row.signal))
      await this.acceptSourceSignal(cmd,source,definition,run,row.node,row.signal);
  }

  async inboundSignal(who:Identity,source:string,definition:string,eventId:string,node:string,signal:string,holdVersion?:number){
    return this.command(who,'initiator',async cmd=>{
      const eventKey='@source/'+source+'/'+createHash('sha256').update(eventId).digest('hex');
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,91))',[JSON.stringify([who.tenant,who.actor,eventKey])]);
      const key=await this.sourceCommand(cmd,source,definition,eventId);
      const run=(await cmd.db.query('SELECT run FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3 AND definition=$4',[who.tenant,who.actor,key,definition])).rows[0];
      if(run)return this.acceptSourceSignal(cmd,source,definition,run.run,node,signal);
      if(holdVersion===undefined)throw Error('Run unavailable');
      if(!(await eligibleServices(cmd.db,who,definition,holdVersion)).rowCount)throw Error('Published version unavailable');
      const valid=await cmd.db.query(`SELECT FROM kernel.versions v CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') step
        WHERE tenant=$1 AND definition=$2 AND version=$3 AND step->>'type'='signal' AND step->>'id'=$4 AND step->>'name'=$5`,
        [who.tenant,definition,holdVersion,node,signal]);
      if(!valid.rowCount)throw new InvalidAnswers('The signal does not match this publication.');
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,92))',[JSON.stringify([who.tenant,source])]);
      await cmd.db.query('DELETE FROM kernel.pending_source_signals WHERE tenant=$1 AND source=$2 AND expires_at<=now()',[who.tenant,source]);
      const args=[who.tenant,who.actor,source,eventKey,node];
      const prior=(await cmd.db.query('SELECT definition,version,signal,expires_at FROM kernel.pending_source_signals WHERE tenant=$1 AND actor=$2 AND source=$3 AND event_key=$4 AND node=$5',args)).rows[0];
      if(prior){
        if(prior.definition!==definition||prior.version!==holdVersion||prior.signal!==signal)throw new InvalidAnswers('This event has a different pending signal.');
        return {state:'awaiting_request',expiresAt:prior.expires_at};
      }
      const count=await cmd.db.query('SELECT count(*)::integer AS total FROM kernel.pending_source_signals WHERE tenant=$1 AND source=$2',[who.tenant,source]);
      if(count.rows[0].total>=256)throw new InvalidAnswers('This source has 256 pending signals. Send the originating requests before retrying.');
      const inserted=await cmd.db.query(`INSERT INTO kernel.pending_source_signals(tenant,actor,source,event_key,node,definition,version,signal)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING expires_at`,[...args,definition,holdVersion,signal]);
      await record(cmd,{definition,revision:holdVersion,node},'source.signal_held',source);
      return {state:'awaiting_request',expiresAt:inserted.rows[0].expires_at};
    });
  }

  async sourceTimeline(who:Identity,source:string,definition:string,eventId:string,after:string){
    return this.command(who,'initiator',async cmd=>{
      const key=await this.sourceCommand(cmd,source,definition,eventId);
      const run=(await cmd.db.query('SELECT run FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3 AND definition=$4',[who.tenant,who.actor,key,definition])).rows[0]?.run;
      if(!run)throw Error('Run unavailable');
      const {rows}=await cmd.db.query(`SELECT seq,event,occurred_at,
        CASE WHEN event IN ('source.event_linked','requester.update') THEN cause END AS message FROM kernel.events
        WHERE tenant=$1 AND run=$2 AND event=ANY($3::text[]) AND seq>$4::bigint ORDER BY seq LIMIT 51`,[who.tenant,run,Object.keys(sourceStages),after]);
      const events=rows.slice(0,50).map(e=>({cursor:e.seq,event:e.event,occurredAt:e.occurred_at,summary:e.message||sourceStages[e.event]}));
      return {run,events,next:events.at(-1)?.cursor??after,more:rows.length>50};
    });
  }

  async inbound(who:Identity,source:string,definition:string,version:number,eventId:string,answers:unknown,statusOnly:boolean,diagnostic:string|null=null,heldSignals:readonly string[]=[]){
    const key='@source/'+source+'/'+createHash('sha256').update(eventId).digest('hex');
    return this.command(who,'initiator',async cmd=>{
      if(!statusOnly)await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,91))',[JSON.stringify([who.tenant,who.actor,key])]);
      const canonical=await this.sourceCommand(cmd,source,definition,eventId);
      if(statusOnly){
        const match=await cmd.db.query('SELECT run,state,outcome FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3 AND definition=$4',[who.tenant,who.actor,canonical,definition]);
        if(!match.rowCount)throw Error('Run unavailable');return match.rows[0];
      }
      if((await cmd.db.query('SELECT FROM kernel.source_events WHERE tenant=$1 AND actor=$2 AND source=$3 AND event_key=$4',[who.tenant,who.actor,source,key])).rowCount)
        throw new InvalidAnswers('This event already belongs to an existing request.');
      const previous=await cmd.db.query(`SELECT link.url FROM kernel.runs r
        LEFT JOIN kernel.source_diagnostics link USING(tenant,run) WHERE r.tenant=$1 AND r.started_by=$2 AND r.command=$3`,[who.tenant,who.actor,key]);
      if(previous.rowCount && previous.rows[0].url!==diagnostic)throw Error('Start key conflicts with prior input');
      const run=await this.startRun(cmd,definition,version,key,answers,[]);
      if(!previous.rowCount)await this.deliverPendingSignals(cmd,source,key,run,definition,version,heldSignals);
      if(diagnostic&&!previous.rowCount){
        await cmd.db.query('INSERT INTO kernel.source_diagnostics(tenant,run,url) VALUES ($1,$2,$3)',[who.tenant,run,diagnostic]);
        await record(cmd,{definition,revision:version,run},'source.diagnostics_attached',source);
      }
      return {run};
    });
  }
  createRequestDraft(who:Identity,id:string,definition:string,version:number,needs:string|null=null) {
    return this.command(who,'initiator',async cmd=>createIntake(cmd,id,definition,version,null,await personWhoNeeds(cmd,needs)));
  }
  requestDraft(who:Identity,id:string) {
    return this.command(who,'initiator',cmd=>readIntake(cmd,id));
  }
  requestDraftPath(who:Identity,id:string) {
    return this.command(who,'initiator',({db})=>draftPath(db,who.tenant,who.actor,id));
  }
  requestDraftFile(who:Identity,id:string,revision:number,fileId:string) {
    return this.command(who,'initiator',async ({db})=>{
      const result=await db.query<{name:string;bytes:Buffer}>(`SELECT f.name,f.bytes
        FROM kernel.intake_draft_files f JOIN kernel.intake_drafts d
          ON (d.tenant,d.actor,d.id)=(f.tenant,f.actor,f.draft)
        WHERE f.tenant=$1 AND f.actor=$2 AND f.draft=$3 AND d.revision=$4::bigint AND f.id=$5`,
        [who.tenant,who.actor,id,revision,fileId]);
      if (!result.rowCount) throw Error('Request draft unavailable');
      return result.rows[0];
    });
  }
  saveRequestDraft(who:Identity,id:string,revision:number,change:string,answers:unknown,files?:unknown) {
    return this.command(who,'initiator',cmd=>updateIntake(cmd,id,revision,change,answers,files));
  }
  discardRequestDraft(who:Identity,id:string,revision:number) {
    return this.command(who,'initiator',cmd=>discardIntake(cmd,id,revision));
  }
  submitRequestDraft(who:Identity,id:string,revision:number) {
    return this.command(who,'initiator',async cmd=>{
      const draft=await loadIntake(cmd,id,true);
      if (!draft) {
        const run=await previousSubmission(cmd,id);
        if (run) return {run};
        throw Error('Request draft unavailable');
      }
      if (!draft.eligible) throw new InvalidAnswers('This service is no longer available to you.');
      if (draft.revision!==revision) throw Error('Request draft changed. Reopen the saved draft to see the latest edits.');
      const files=await cmd.db.query('SELECT id,name,bytes FROM kernel.intake_draft_files WHERE tenant=$1 AND actor=$2 AND draft=$3',[who.tenant,who.actor,id]);
      const uploads=files.rows.map(f=>({id:f.id,name:f.name,data:f.bytes.toString('base64')}));
      const run=await this.startRun(cmd,draft.definition,draft.version,intakeKey(id),draft.answers,uploads,!!draft.request_type,undefined,false,draft.requested_for);
      if(draft.request_type)await this.labelGeneral(cmd,run,draft.answers.subject.trim(),draft.answers.context??'',draft.request_type);
      await discardIntake(cmd,id,revision,'submitted');
      return {run};
    });
  }
  private async startRun(cmd:Command,definition:string,version:number,key:string,input:unknown,uploads:unknown,managed=false,requester?:string,childRun=false,needed:string|null=null) {
      const who=requester?{tenant:cmd.who.tenant,actor:requester}:cmd.who;
      if (!key.trim() || key.length > 128) throw new Error('Supply a start key of 1–128 characters');
      if(requester && !(await cmd.db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='initiator'",[who.tenant,requester])).rowCount)
        throw new InvalidPublication('The requester no longer has access to start workflows.');
      // A related request belongs to the same person. The caller checked that person with the first request.
      const needs=childRun?needed:await personWhoNeeds({db:cmd.db,who},needed);
      const args = [who.tenant, definition, version];
      const published = await cmd.db.query('SELECT graph FROM kernel.versions WHERE tenant=$1 AND definition=$2 AND version=$3', args);
      if (!published.rowCount) throw new Error('Published version unavailable');
      const graph = validate(published.rows[0].graph);
      if ([...graph.nodes.values()].some(step => step.type === 'approval' && !step.assignment && step.assignee === who.actor)) {
        throw new Error('A different person must request this service because you are its approver');
      }
      if(needs&&[...graph.nodes.values()].some(s=>s.type==='approval'&&!s.assignment&&s.assignee===needs))
        throw new InvalidPublication('This person says yes or no to this request. They cannot get it for themselves.');
      const start = graph.nodes.get(graph.start)!;
      const answers = collectAnswers(start.type === 'start' ? start.questions ?? [] : [], input);
      const old=(await cmd.db.query('SELECT run,answers FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3',[who.tenant,who.actor,key])).rows[0];
      const service=await cmd.db.query(`SELECT managed,targets,revision,kernel.service_available(tenant,definition,$2,$4) AS allowed FROM kernel.service_directory
        WHERE tenant=$1 AND definition=$3 FOR SHARE`,[who.tenant,who.actor,definition,childRun]);
      if(!service.rowCount || service.rows[0].managed!==managed || !old && !managed && !service.rows[0].allowed)
        throw new InvalidAnswers('This service is no longer available to you.');
      for(const answer of answers){
        const q=start.type==='start'?start.questions?.find(q=>q.id===answer.id):undefined;
        if(q?.kind!=='asset' && q?.kind!=='place' && q?.kind!=='custom' && q?.kind!=='context') continue;
        const previous=old?.answers.find((a:Answer)=>a.id===answer.id && a.value===answer.value);
        if(previous){answer.display=previous.display;continue;}
        const found=await cmd.db.query(`SELECT reference,title FROM kernel.directory_records WHERE tenant=$1 AND id::text=$2
          AND ($3='context' OR kind=$3) AND NOT archived AND (custodian IS NULL OR custodian IN ($4,$5)) FOR SHARE`,
          [who.tenant,answer.value,q.kind,who.actor,needs??who.actor]);
        if(!found.rowCount) throw new InvalidAnswers('Choose an available record for '+q.label);
        answer.display=found.rows[0].reference+' · '+found.rows[0].title;
      }
      const encoded = JSON.stringify(answers);
      const files=parseFiles(uploads);
      const node = graph.start;
      const run = randomUUID();
      const inserted = await cmd.db.query(`INSERT INTO kernel.runs(tenant,definition,version,run,started_by,command,node,state,answers,targets,requested_for)
        VALUES($1,$2,$3,$4,$5,$6,$7,'ready',$8::jsonb,$9::jsonb,$10) ON CONFLICT (tenant,started_by,command) DO NOTHING`,
        [...args, run, who.actor, key, node, encoded,service.rows[0].targets?
          JSON.stringify({...service.rows[0].targets,revision:service.rows[0].revision}):null,childRun?null:needs]);
      if (inserted.rowCount) {
        await record(cmd, { definition, revision: version, run, node }, 'run.started', key);
        for (const file of files) {
          await insertFile(cmd.db,who.tenant,run,who.actor,file,true);
          await record(cmd,{definition,revision:version,run,node},'attachment.added',file.id);
        }
        return run;
      }
      const prior = await cmd.db.query('SELECT run,definition,version,requested_for,answers=$4::jsonb AS same_answers FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3',
        [who.tenant, who.actor, key, encoded]);
      if (!prior.rows[0].same_answers || prior.rows[0].definition !== definition || prior.rows[0].version !== version || !childRun && prior.rows[0].requested_for !== needs) throw new Error('Start key conflicts with prior input');
      const original=await cmd.db.query(`SELECT id,encode(sha256(convert_to(name,'UTF8')),'hex') AS name_hash,encode(sha256(bytes),'hex') AS content_hash
          FROM kernel.attachments WHERE tenant=$1 AND run=$2 AND at_intake
        UNION ALL SELECT id,name_hash,content_hash FROM kernel.attachment_disposals WHERE tenant=$1 AND run=$2 AND at_intake`,
        [who.tenant,prior.rows[0].run]);
      const supplied=manifest(files);
      if (original.rows.length!==supplied.length||!supplied.every(([id,name,hash])=>original.rows.some(r=>
        r.id===id&&r.content_hash===hash&&r.name_hash===createHash('sha256').update(name).digest('hex')))) throw Error('Start key conflicts with prior input');
      return prior.rows[0].run as string;
  }

  async expireAssignments(who:Identity){
    return this.command(who,'worker',async cmd=>{
      await lockTeamAssignments(cmd);
      const tasks=await cmd.db.query(`WITH due AS (
        SELECT t.run,t.node,t.assignee,t.team,r.definition,r.version AS revision FROM kernel.tasks t
        JOIN kernel.team_members tm ON (tm.tenant,tm.team,tm.actor)=(t.tenant,t.team,t.assignee)
        JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(t.tenant,t.run,t.node)
        WHERE t.tenant=$1 AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND cardinality(t.required_skills)>0
        AND NOT (kernel.current_skills(tm.skills,tm.staffing) @> t.required_skills)
        ORDER BY t.run LIMIT 100 FOR UPDATE OF t SKIP LOCKED)
        UPDATE kernel.tasks t SET assignee=NULL,assignment_revision=assignment_revision+1 FROM due
        WHERE (t.tenant,t.run,t.node)=($1,due.run,due.node) RETURNING due.*`,[who.tenant]);
      for(const task of tasks.rows){
        await record(cmd,task,'task.released',JSON.stringify({from:task.assignee,team:task.team,reason:'Required credential expired or removed'}));
        await record(cmd,task,'task.queued','Qualification review');
      }
      return tasks.rows.length;
    });
  }

  async expireDrafts(who:Identity){
    return this.command(who,'worker',async cmd=>{
      const count=(await cmd.db.query<{n:number}>('SELECT kernel.expire_drafts() AS n')).rows[0].n;
      if(count)await record(cmd,{definition:'Support portal',revision:1},'portal.drafts_expired',JSON.stringify({count}));
      return count;
    });
  }

  async expireSourceSignals(who:Identity){
    return this.command(who,'worker',async ({db})=>{
      const result=await db.query(`DELETE FROM kernel.pending_source_signals WHERE tenant=$1 AND ctid IN (
        SELECT ctid FROM kernel.pending_source_signals WHERE tenant=$1 AND expires_at<=now() ORDER BY expires_at LIMIT 256
      )`,[who.tenant]);
      return result.rowCount===256;
    });
  }

  // One database-local action per transaction. A disconnected worker releases its row lock.
  async advance(who: Identity) {
    return this.command(who, 'worker', async cmd => {
      const found = await cmd.db.query(`SELECT r.run,r.definition,r.version,r.node,r.started_by,r.requested_for,r.answers,r.wake_at,
        (SELECT count(*)::int FROM kernel.runs c WHERE (c.tenant,c.parent,c.parent_node)=(r.tenant,r.run,r.node)) AS children,v.graph FROM kernel.runs r
        JOIN kernel.versions v USING(tenant,definition,version) WHERE r.tenant=$1 AND (r.state='ready' OR r.state='waiting' AND (r.wake_at<=clock_timestamp() OR
          EXISTS(SELECT FROM kernel.runs c WHERE (c.tenant,c.parent,c.parent_node)=(r.tenant,r.run,r.node)) AND NOT EXISTS
          (SELECT FROM kernel.runs c WHERE (c.tenant,c.parent,c.parent_node)=(r.tenant,r.run,r.node) AND c.state IN ('ready','waiting'))))
        ORDER BY r.queued_at,r.run LIMIT 1 FOR UPDATE OF r SKIP LOCKED`, [who.tenant]);
      if (!found.rowCount) return false;
      const row = found.rows[0];
      const graph = validate(row.graph);
      const step = graph.nodes.get(row.node);
      if (!step) throw new Error('Execution cursor is absent from the pinned version');
      let next = graph.next.get(step.id) ?? step.id;
      let state = 'ready';
      let outcome: string | null = null;
      let facts = {};
      let event: string;
      switch (step.type) {
        case 'entraGroup':
          await cmd.db.query(`INSERT INTO kernel.provisioning(tenant,run,node,group_id,object_id,fallback,state)
            VALUES($1,$2,$3,$4,(SELECT object_id FROM kernel.entra_members WHERE tenant=$1 AND actor=$5),$6,'queued')`,
            [who.tenant,row.run,step.id,step.group,row.requested_for??row.started_by,step.fallback]);
          state='waiting';next=step.id;event='provisioning.queued';break;
        case 'delay':
          if(row.wake_at){
            await cmd.db.query('UPDATE kernel.runs SET wake_at=NULL WHERE tenant=$1 AND run=$2',[who.tenant,row.run]);
            event='timer.resumed';
          }else{
            await cmd.db.query("UPDATE kernel.runs SET wake_at=clock_timestamp()+$3::int*interval '1 minute' WHERE tenant=$1 AND run=$2",[who.tenant,row.run,step.minutes]);
            state='waiting';next=step.id;event='timer.started';
          }
          break;
        case 'signal':
          if((await cmd.db.query('SELECT FROM kernel.source_signals WHERE tenant=$1 AND run=$2 AND node=$3 AND signal=$4',[who.tenant,row.run,step.id,step.name])).rowCount){
            event='signal.received';break;
          }
          await cmd.db.query('UPDATE kernel.runs SET waiting_signal=$3 WHERE tenant=$1 AND run=$2',[who.tenant,row.run,step.name]);
          state='waiting';next=step.id;event='signal.waiting';break;
        case 'notify': {
          await record(cmd,{definition:row.definition,revision:row.version,run:row.run,node:step.id},'requester.update',step.message);
          await cmd.db.query(`INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event,node)
            SELECT tenant,run,seq,$4,'initiator',event,node FROM kernel.events WHERE tenant=$1 AND run=$2 AND node=$3
            AND event='requester.update' ORDER BY seq DESC LIMIT 1`,[who.tenant,row.run,step.id,row.started_by]);
          event='notification.queued';break;
        }
        case 'children': {
          if(row.children){
            const declined=await cmd.db.query("SELECT definition FROM kernel.runs WHERE tenant=$1 AND parent=$2 AND parent_node=$3 AND state='rejected' ORDER BY definition LIMIT 1",[who.tenant,row.run,step.id]);
            if(declined.rowCount){state='rejected';next=step.id;outcome='Declined in '+declined.rows[0].definition;}
            event=declined.rowCount?'children.declined':'children.completed';
          }else{
            state='waiting';next=step.id;
            await cmd.db.query('SAVEPOINT launch_children');
            try {
              for(const child of step.workflows){
                const version=await cmd.db.query('SELECT graph FROM kernel.versions WHERE tenant=$1 AND definition=$2 AND version=$3',[who.tenant,child.definition,child.version]);
                const entry=validate(version.rows[0].graph);const start=entry.nodes.get(entry.start);
                const answers=childAnswers(start?.type==='start'?start.questions??[]:[],child.inputs,row.answers);
                const key='@child/'+createHash('sha256').update(JSON.stringify([row.run,step.id,child])).digest('hex');
                const childRun=await this.startRun(cmd,child.definition,child.version,key,answers,[],false,row.started_by,true,row.requested_for);
                await cmd.db.query('UPDATE kernel.runs SET parent=$3,parent_node=$4,requested_for=$5 WHERE tenant=$1 AND run=$2',[who.tenant,childRun,row.run,step.id,row.requested_for]);
              }
              event='children.started';
            }catch(e){
              if(!(e instanceof InvalidAnswers) && !(e instanceof InvalidPublication) && !(e instanceof Error && e.message.startsWith('A different person must request'))) throw e;
              await cmd.db.query('ROLLBACK TO SAVEPOINT launch_children');
              await cmd.db.query('UPDATE kernel.runs SET blocked_reason=$3 WHERE tenant=$1 AND run=$2',[who.tenant,row.run,e.message]);
              event='children.blocked';
            }
            await cmd.db.query('RELEASE SAVEPOINT launch_children');
          }
          break;
        }
        case 'start': event = 'step.started'; break;
        case 'condition': {
          const matched=matchesCondition(step,row.answers);
          if(matched) next=step.matchTarget;
          event=matched?'condition.matched':'condition.otherwise';
          break;
        }
        case 'setValue':
          facts = { [step.key]: step.value };
          event = 'value.set';
          break;
        case 'issueReceipt':
          await cmd.db.query('INSERT INTO kernel.deliveries(tenant,run,node,scenario) VALUES($1,$2,$3,$4)',
            [who.tenant,row.run,step.id,step.scenario]);
          state = 'waiting';
          next = step.id;
          event = 'delivery.queued';
          break;
        case 'humanTask':
        case 'approval': {
          if(step.type==='approval' && matchesIntakeAnswer(step.bypassWhen,row.answers)){
            event='approval.bypassed';
            break;
          }
          await lockTeamAssignments(cmd);
          let team=step.assignment==='team'?step.assignee:null;
          const group=step.assignment==='approvalGroup'?step.assignee:null;
          let assignee:string|null=group?await chooseManager(cmd,group,row.started_by,[],row.requested_for):team || step.assignment==='triage'?null:step.assignee;
          const followup=step.assignment==='triage'?(await cmd.db.query('SELECT provider,instructions FROM kernel.withdrawal_followups WHERE tenant=$1 AND run=$2',[who.tenant,row.run])).rows[0]:undefined;
          if(followup)assignee=followup.provider;
          else if(step.assignment==='triage'&&row.started_by.startsWith('portal:')){
            const route=(await cmd.db.query('SELECT provider,team FROM kernel.support_tickets WHERE tenant=$1 AND run=$2',[who.tenant,row.run])).rows[0];
            assignee=route?.provider??null;
            team=route?.team??null;
          }
          const required=step.type==='humanTask'?step.requiredSkills??[]:[];
          if(team&&!required.length&&!await staffed(cmd,team))team=null;
          // A follow-up needs a report by a person, so an agent never gets it.
          if(assignee && !(await cmd.db.query(step.type==='approval'||followup?'SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role=$3':
            'SELECT WHERE $3::text IS NOT NULL AND kernel.can_work($1,$2)',[who.tenant,assignee,step.type==='approval'?'manager':'provider'])).rowCount)assignee=null;
          if(step.assignment==='requesterManager'){
            await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,71))',[who.tenant]);
            const line=await cmd.db.query(`SELECT l.manager FROM kernel.reporting_lines l JOIN kernel.memberships m
              ON (m.tenant,m.actor)=(l.tenant,l.manager) WHERE l.tenant=$1 AND l.actor=$2 AND m.role='manager'`,[who.tenant,row.requested_for??row.started_by]);
            // Nobody says yes to what they asked for, also when it is for somebody on their team.
            assignee=line.rows[0]?.manager??null;
            if(assignee===row.started_by)assignee=null;
          }
          await cmd.db.query(`INSERT INTO kernel.tasks(tenant,run,node,assignee,instructions,kind,due_at,team,deadline_policy,confirmation_required,required_skills,voting,approval_group) VALUES($1,$2,$3,$4,$5,$6,kernel.working_deadline(clock_timestamp(),$7::int*interval '1 minute',$8::jsonb),$9,$8::jsonb,$10,$11,$12,$13)`,
            [who.tenant, row.run, step.id, assignee, followup?.instructions??step.instructions, step.type,step.deadline?.minutes,step.deadline?JSON.stringify(step.deadline):null,team,step.type==='humanTask'&&step.requireConfirmation===true,required,step.type==='approval'?step.voting:null,group]);
          state = 'waiting';
          next = step.id;
          event=team?'task.queued':step.type==='approval'?(assignee?'approval.requested':'approval.unrouted'):(assignee?'task.opened':'task.unrouted');
          break;
        }
        case 'end':
          state = 'completed';
          outcome = step.outcome;
          event = 'run.completed';
          break;
      }
      await cmd.db.query(`UPDATE kernel.runs SET node=$3,state=$4,outcome=$5,facts=facts || $6::jsonb,
        queued_at=clock_timestamp() WHERE tenant=$1 AND run=$2`, [who.tenant, row.run, next, state, outcome, JSON.stringify(facts)]);
      await record(cmd, { definition: row.definition, revision: row.version, run: row.run, node: step.id }, event, step.type==='condition'?'route/'+next:'dispatch/' + step.id);
      if(event==='approval.requested')await reconcileCoverage(cmd,row.run);
      return true;
    });
  }

  async directoryPreflight(who:Identity){
    return this.command(who,'worker',async ({db})=>{
      const routes=(await db.query<{definition:string;version:number;step:string;group_id:string;staffed:boolean}>(`
        WITH latest AS (SELECT DISTINCT ON (definition) definition,version,graph FROM kernel.versions
          WHERE tenant=$1 ORDER BY definition,version DESC)
        SELECT definition,version,n->>'id' AS step,n->>'group' AS group_id,
          EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=$1 AND m.actor=n->>'fallback' AND m.role='provider') AS staffed
        FROM latest CROSS JOIN LATERAL jsonb_array_elements(graph->'nodes') n WHERE n->>'type'='entraGroup' ORDER BY definition,step`,[who.tenant])).rows;
      const coverage=(await db.query(`SELECT count(*)::int AS requesters,count(e.actor)::int AS mapped,
        (SELECT directory_paused FROM kernel.workspaces WHERE tenant=$1) AS paused FROM kernel.memberships m
        LEFT JOIN kernel.entra_members e USING(tenant,actor) WHERE m.tenant=$1 AND m.role='initiator'`,[who.tenant])).rows[0];
      return {coverage,routes};
    });
  }

  async entraMappings(who:Identity,member?:string){
    return this.command(who,'designer',async cmd=>{
      const rows=(await cmd.db.query(`SELECT actor,object_id FROM kernel.entra_members
        WHERE tenant=$1 AND ($2::text IS NULL OR actor=$2) ORDER BY actor`,[who.tenant,member??null])).rows;
      await recordPrivateRead(cmd,{definition:'Entra directory',node:member,revision:1},'audit.identity_mappings_viewed',rows);
      return rows;
    });
  }
  async mapEntra(who:Identity,actor:string,objectId:string|null,expected?:string|null){
    return this.command(who,'designer',async cmd=>{
      await cmd.db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,118))',[JSON.stringify([who.tenant,actor])]);
      const member=await cmd.db.query(`SELECT m.object_id FROM kernel.people p LEFT JOIN kernel.entra_members m USING(tenant,actor)
        WHERE p.tenant=$1 AND p.actor=$2`,[who.tenant,actor]);
      if(!member.rowCount)throw new InvalidPublication('Choose a workspace member.');
      const current=member.rows[0].object_id;
      if(current===(objectId?.toLowerCase()??null))return {saved:true};
      if(expected!==undefined&&current!==(expected?.toLowerCase()??null))
        throw Error('Identity mapping changed. Reload the current mapping to review your edit.');
      if(objectId){
        try{await cmd.db.query('INSERT INTO kernel.entra_members VALUES($1,$2,$3) ON CONFLICT(tenant,actor) DO UPDATE SET object_id=EXCLUDED.object_id',[who.tenant,actor,objectId]);}
        catch(e){if((e as {code?:string}).code==='23505') throw new InvalidPublication('This Entra identity already belongs to a member.');throw e;}
      }else await cmd.db.query('DELETE FROM kernel.entra_members WHERE tenant=$1 AND actor=$2',[who.tenant,actor]);
      await record(cmd,{definition:'Entra directory',revision:1},'identity.mapping_changed',JSON.stringify({actor,objectId}));
      return {saved:true};
    });
  }

  async webhooks(who:Identity){
    return this.command(who,'designer',async({db})=>{
      const subscriptions=(await db.query('SELECT id,connection,definition,events,enabled,revision FROM kernel.webhook_subscriptions WHERE tenant=$1 ORDER BY connection,definition',[who.tenant])).rows;
      const deliveries=(await db.query(`SELECT j.id,s.connection,s.definition,j.payload->>'event' AS event,j.state,j.attempts,j.problem
        FROM kernel.webhook_deliveries j JOIN kernel.webhook_subscriptions s ON (s.tenant,s.id)=(j.tenant,j.subscription)
        WHERE j.tenant=$1 ORDER BY (j.state='blocked') DESC,j.seq DESC LIMIT 50`,[who.tenant])).rows;
      return {subscriptions,deliveries};
    });
  }
  async subscribe(who:Identity,connection:string,definition:string,events:string[]){
    return this.command(who,'designer',async cmd=>{
      const id=randomUUID();
      const added=await cmd.db.query(`INSERT INTO kernel.webhook_subscriptions(tenant,id,connection,definition,events)
        SELECT $1,$2,$3,$4,$5::text[] WHERE EXISTS(SELECT FROM kernel.versions WHERE tenant=$1 AND definition=$4)
        ON CONFLICT DO NOTHING RETURNING id`,[who.tenant,id,connection,definition,events]);
      if(!added.rowCount)throw new InvalidPublication('Choose a published workflow and a connection it does not already use.');
      await record(cmd,{definition,revision:1},'webhook.subscribed',JSON.stringify({connection,events}));
      return {id};
    });
  }
  async setWebhook(who:Identity,id:string,revision:number,enabled:boolean){
    return this.command(who,'designer',async cmd=>{
      const changed=await cmd.db.query(`UPDATE kernel.webhook_subscriptions SET enabled=$4,revision=revision+1
        WHERE tenant=$1 AND id=$2 AND revision=$3 RETURNING definition,revision`,[who.tenant,id,revision,enabled]);
      if(!changed.rowCount)throw new InvalidPublication('The subscription changed. Reload before retrying.');
      await record(cmd,changed.rows[0],enabled?'webhook.enabled':'webhook.disabled',id);
      return {updated:true};
    });
  }
  async claimWebhook(who:Identity):Promise<WebhookJob|undefined>{
    return this.command(who,'worker',async({db})=>(await db.query<WebhookJob>(`WITH picked AS(
      SELECT j.tenant,j.id,s.connection FROM kernel.webhook_deliveries j JOIN kernel.webhook_subscriptions s ON (s.tenant,s.id)=(j.tenant,j.subscription)
      WHERE j.tenant=$1 AND s.enabled AND j.state IN ('queued','sending') AND j.due_at<=clock_timestamp() ORDER BY j.due_at,j.id LIMIT 1 FOR UPDATE OF j SKIP LOCKED)
      UPDATE kernel.webhook_deliveries j SET state='sending',cycle=cycle+1,attempts=attempts+1,lease=gen_random_uuid(),due_at=clock_timestamp()+interval '30 seconds'
      FROM picked p WHERE (j.tenant,j.id)=(p.tenant,p.id) RETURNING j.id,j.lease,j.payload,j.cycle,p.connection`,[who.tenant])).rows[0]);
  }
  async finishWebhook(who:Identity,job:WebhookJob,result:{ok:boolean;retryable:boolean;problem:string}){
    return this.command(who,'worker',async cmd=>{
      const state=result.ok?'sent':result.retryable && job.cycle<3?'queued':'blocked';
      const changed=await cmd.db.query(`UPDATE kernel.webhook_deliveries SET state=$4,problem=$5,lease=NULL,due_at=clock_timestamp()+cycle*interval '5 seconds'
        WHERE tenant=$1 AND id=$2 AND lease=$3 AND state='sending' AND due_at>clock_timestamp() RETURNING payload`,[who.tenant,job.id,job.lease,state,result.ok?null:result.problem]);
      if(!changed.rowCount)return false;
      const p=changed.rows[0].payload;
      await record(cmd,{definition:p.workflow,revision:p.workflowVersion,run:p.request,node:p.step},'webhook.'+state,job.id);return true;
    });
  }
  async retryWebhook(who:Identity,id:string,attempts:number){
    return this.command(who,'designer',async cmd=>{
      const result=await cmd.db.query(`UPDATE kernel.webhook_deliveries j SET state='queued',cycle=0,due_at=clock_timestamp(),problem=NULL
        WHERE j.tenant=$1 AND j.id=$2 AND j.attempts=$3 AND state='blocked' AND EXISTS(SELECT FROM kernel.webhook_subscriptions s
        WHERE (s.tenant,s.id)=(j.tenant,j.subscription) AND s.enabled) RETURNING payload`,[who.tenant,id,attempts]);
      if(!result.rowCount)throw new InvalidPublication('Enable the subscription and reload its blocked delivery.');
      const p=result.rows[0].payload;await record(cmd,{definition:p.workflow,revision:p.workflowVersion,run:p.request,node:p.step},'webhook.retried',id);return {queued:true};
    });
  }

  async schedules(who:Identity){
    return this.command(who,'designer',async({db})=>(await db.query(`SELECT s.id,s.definition,s.version,p.name AS requester,
      s.minutes,s.next_at,s.state,s.revision,s.last_run,s.problem FROM kernel.schedules s JOIN kernel.people p ON (p.tenant,p.actor)=(s.tenant,s.requester)
      WHERE s.tenant=$1 ORDER BY s.next_at,s.id`,[who.tenant])).rows);
  }
  async schedule(who:Identity,id:string,definition:string,version:number,first:string,minutes:number|null,input:unknown){
    return this.command(who,'designer',async cmd=>{
      const found=await cmd.db.query(`SELECT graph FROM kernel.versions WHERE tenant=$1 AND definition=$2 AND version=$3
        AND kernel.service_available($1,$2,$4) AND EXISTS(SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$4 AND role='initiator')`,
        [who.tenant,definition,version,who.actor]);
      if(!found.rowCount)throw new InvalidPublication('Choose a published service available to you.');
      const graph=validate(found.rows[0].graph),entry=graph.nodes.get(graph.start);
      if([...graph.nodes.values()].some(n=>n.type==='approval' && !n.assignment && n.assignee===who.actor))throw new InvalidPublication('The requester cannot approve this service.');
      const answers=Object.fromEntries(collectAnswers(entry?.type==='start'?entry.questions??[]:[],input).map(a=>[a.id,a.value]));
      const args=[who.tenant,id,definition,version,who.actor,minutes,JSON.stringify(answers),first];
      const saved=await cmd.db.query(`INSERT INTO kernel.schedules(tenant,id,definition,version,requester,minutes,answers,start_at,next_at,state)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8,'active') ON CONFLICT DO NOTHING RETURNING id`,args);
      if(!saved.rowCount && !(await cmd.db.query(`SELECT FROM kernel.schedules WHERE tenant=$1 AND id=$2 AND definition=$3 AND version=$4 AND requester=$5
        AND minutes IS NOT DISTINCT FROM $6 AND answers=$7::jsonb AND start_at=$8`,args)).rowCount)throw new InvalidPublication('This schedule ID is already in use.');
      if(saved.rowCount)await record(cmd,{definition,revision:version},'schedule.created',id);
      return {id};
    });
  }
  async setSchedule(who:Identity,id:string,revision:number,active:boolean){
    return this.command(who,'designer',async cmd=>{
      const result=await cmd.db.query(`UPDATE kernel.schedules SET state=$4,revision=revision+1,problem=NULL,
        next_at=CASE WHEN $4='active' THEN greatest(next_at,clock_timestamp()) ELSE next_at END
        WHERE tenant=$1 AND id=$2 AND revision=$3 AND state<>'finished' RETURNING definition,version`,[who.tenant,id,revision,active?'active':'paused']);
      if(!result.rowCount)throw new InvalidPublication('The schedule changed. Reload its current state.');
      const s=result.rows[0];await record(cmd,{definition:s.definition,revision:s.version},active?'schedule.resumed':'schedule.paused',id);
      return {updated:true};
    });
  }
  async reschedule(who:Identity,id:string,revision:number,next:string){
    return this.command(who,'designer',async cmd=>{
      const updated=await cmd.db.query(`UPDATE kernel.schedules SET next_at=$4,revision=revision+1
        WHERE tenant=$1 AND id=$2 AND revision=$3 AND state IN ('paused','active') AND $4::timestamptz>clock_timestamp()
        RETURNING definition,version`,[who.tenant,id,revision,next]);
      if(!updated.rowCount)throw new InvalidPublication('Choose a future start and refresh the current schedule.');
      const row=updated.rows[0];await record(cmd,{definition:row.definition,revision:row.version},'schedule.rescheduled',JSON.stringify({id,next}));
      return {updated:true};
    });
  }
  async dispatchSchedule(who:Identity){
    return this.command(who,'worker',async cmd=>{
      const s=(await cmd.db.query(`SELECT * FROM kernel.schedules WHERE tenant=$1 AND state='active' AND next_at<=clock_timestamp()
        ORDER BY next_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,[who.tenant])).rows[0];
      if(!s)return false;
      await cmd.db.query('SAVEPOINT scheduled_start');
      try{
        const key='@schedule/'+s.id+'/'+new Date(s.next_at).toISOString();
        const run=await this.startRun(cmd,s.definition,s.version,key,s.answers,[],false,s.requester);
        await cmd.db.query(`UPDATE kernel.schedules SET last_run=$3,revision=revision+1,
          state=CASE WHEN minutes IS NULL THEN 'finished' ELSE 'active' END,
          next_at=CASE WHEN minutes IS NULL THEN next_at ELSE next_at+
            (floor(extract(epoch FROM clock_timestamp()-next_at)/(minutes*60))+1)*minutes*interval '1 minute' END
          WHERE tenant=$1 AND id=$2`,[who.tenant,s.id,run]);
        await record(cmd,{definition:s.definition,revision:s.version,run},'schedule.started',s.id);
      }catch(e){
        if(!(e instanceof InvalidAnswers || e instanceof InvalidPublication))throw e;
        await cmd.db.query('ROLLBACK TO SAVEPOINT scheduled_start');
        await cmd.db.query("UPDATE kernel.schedules SET state='blocked',revision=revision+1,problem=$3 WHERE tenant=$1 AND id=$2",[who.tenant,s.id,e.message]);
        await record(cmd,{definition:s.definition,revision:s.version},'schedule.blocked',s.id);
      }
      return true;
    });
  }

  async directoryDispatch(who:Identity,change?:{paused:boolean;revision:number;reason:string}){
    return this.command(who,'designer',async cmd=>{
      if(change){
        if(!change.reason.trim()||change.reason.length>500)throw new InvalidPublication('Explain the directory dispatch change.');
        const updated=await cmd.db.query(`UPDATE kernel.workspaces SET directory_paused=$2,directory_revision=directory_revision+1,
          directory_changed_at=clock_timestamp(),directory_reason=$3 WHERE tenant=$1 AND directory_revision=$4 AND directory_paused<>$2 RETURNING directory_revision`,
          [who.tenant,change.paused,change.reason.trim(),change.revision]);
        if(!updated.rowCount)throw new InvalidPublication('Directory dispatch changed. Refresh the settings before continuing.');
        await record(cmd,{definition:'Microsoft Entra',revision:updated.rows[0].directory_revision},change.paused?'directory.dispatch_paused':'directory.dispatch_resumed',change.reason.trim());
      }
      const state=(await cmd.db.query(`SELECT directory_paused AS paused,directory_revision AS revision,directory_reason AS reason,directory_changed_at AS changed_at
        FROM kernel.workspaces WHERE tenant=$1`,[who.tenant])).rows[0];
      const counts=(await cmd.db.query(`SELECT count(*) FILTER(WHERE state='queued')::int AS queued,count(*) FILTER(WHERE state='sending')::int AS sending,
        count(*) FILTER(WHERE state='confirmed')::int AS confirmed,count(*) FILTER(WHERE state='manual')::int AS manual
        FROM kernel.provisioning WHERE tenant=$1`,[who.tenant])).rows[0];
      return {...state,...counts};
    },Boolean(change));
  }

  async claimProvision(who:Identity){
    return this.command(who,'worker',async ({db})=>(await db.query(`WITH candidate AS (
      SELECT p.tenant,p.run,p.node FROM kernel.provisioning p WHERE p.tenant=$1 AND p.state IN ('queued','sending')
        AND NOT EXISTS(SELECT FROM kernel.workspaces w WHERE w.tenant=p.tenant AND w.directory_paused)
        AND p.due_at<=clock_timestamp() ORDER BY p.due_at,p.run LIMIT 1 FOR UPDATE SKIP LOCKED)
      UPDATE kernel.provisioning p SET state='sending',attempts=attempts+1,lease=gen_random_uuid(),due_at=clock_timestamp()+interval '2 minutes'
      FROM candidate c WHERE (p.tenant,p.run,p.node)=(c.tenant,c.run,c.node)
      RETURNING p.run,p.node,p.lease,p.group_id,p.object_id,p.attempts`,[who.tenant])).rows[0]);
  }
  async settleProvision(who:Identity,job:{run:string;node:string;lease:string},result:{verified:boolean;retryable:boolean;reason:string}){
    return this.command(who,'worker',async cmd=>{
      const row=(await cmd.db.query(`SELECT p.fallback,p.attempts,r.definition,r.version,v.graph FROM kernel.provisioning p
        JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(p.tenant,p.run,p.node) JOIN kernel.versions v ON (v.tenant,v.definition,v.version)=(r.tenant,r.definition,r.version)
        WHERE p.tenant=$1 AND p.run=$2 AND p.node=$3 AND p.lease=$4 AND p.state='sending' AND p.due_at>clock_timestamp() AND r.state='waiting' FOR UPDATE OF p,r`,
        [who.tenant,job.run,job.node,job.lease])).rows[0];
      if(!row) return false;
      const subject={definition:row.definition,revision:row.version,run:job.run,node:job.node};
      const state=result.verified?'confirmed':result.retryable && row.attempts<3?'queued':'manual';
      await cmd.db.query(`UPDATE kernel.provisioning SET state=$4,problem=$5,lease=NULL,due_at=clock_timestamp()+attempts*interval '5 seconds'
        WHERE tenant=$1 AND run=$2 AND node=$3`,[who.tenant,job.run,job.node,state,result.verified?null:result.reason]);
      if(state==='confirmed'){
        const next=validate(row.graph).next.get(job.node);
        await cmd.db.query("UPDATE kernel.runs SET node=$3,state='ready',queued_at=clock_timestamp() WHERE tenant=$1 AND run=$2",[who.tenant,job.run,next]);
      }else if(state==='manual'){
        const eligible=await cmd.db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='provider'",[who.tenant,row.fallback]);
        await cmd.db.query(`INSERT INTO kernel.tasks(tenant,run,node,assignee,instructions)
          VALUES($1,$2,$3,$4,$5)`,[who.tenant,job.run,job.node,eligible.rowCount?row.fallback:null,'Verify Entra membership and fulfill manually. '+result.reason]);
        await record(cmd,subject,eligible.rowCount?'task.opened':'task.unrouted','provisioning fallback');
      }
      await record(cmd,subject,'provisioning.'+state,result.reason);
      return true;
    });
  }

  async declineAccess(who:Identity,run:string,node:string,revision:number,reason:AccessFailure){
    if(!Object.hasOwn(accessOutcomes,reason))throw new InvalidPublication('Choose why access could not be granted.');
    return this.command(who,'provider',async cmd=>{
      const args=[who.tenant,run,node,who.actor,revision];
      const task=(await cmd.db.query(`SELECT t.completed_by,t.decision,r.outcome,r.definition,r.version,r.state,r.node
        FROM kernel.tasks t JOIN kernel.provisioning p USING(tenant,run,node) JOIN kernel.runs r USING(tenant,run)
        WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.assignee=$4 AND t.assignment_revision=$5
          AND t.kind='humanTask' AND t.cancelled_at IS NULL AND p.state='manual' FOR UPDATE OF t,r`,args)).rows[0];
      if(!task)throw Error('Task unavailable');
      const outcome=accessOutcomes[reason];
      if(task.completed_by){
        if(task.decision==='rejected'&&task.outcome===outcome)return {recorded:false};
        throw new InvalidPublication('Another result was already recorded for this task.');
      }
      if(task.state!=='waiting'||task.node!==node)throw Error('Task unavailable');
      if((await cmd.db.query('SELECT FROM kernel.clarifications WHERE tenant=$1 AND run=$2 AND node=$3 AND answer IS NULL AND withdrawn_at IS NULL',args.slice(0,3))).rowCount)
        throw new InvalidPublication('Wait for the requester to reply before closing this task.');
      await cmd.db.query(`UPDATE kernel.tasks SET completed_by=$4,decision='rejected'
        WHERE tenant=$1 AND run=$2 AND node=$3`,args.slice(0,4));
      await cmd.db.query(`UPDATE kernel.runs SET state='rejected',outcome=$3,queued_at=clock_timestamp()
        WHERE tenant=$1 AND run=$2`,[who.tenant,run,outcome]);
      await record(cmd,{definition:task.definition,revision:task.version,run,node},'provisioning.unavailable',reason);
      return {recorded:true};
    });
  }

  async resumeWorkflow(who:Identity,run:string,node:string,signal:string|null){
    return this.command(who,'designer',async cmd=>{
      const row=(await cmd.db.query(`SELECT r.definition,r.version,r.waiting_signal,r.blocked_reason,v.graph FROM kernel.runs r
        JOIN kernel.versions v USING(tenant,definition,version) WHERE r.tenant=$1 AND r.run=$2 AND r.node=$3 AND r.state='waiting'
        FOR UPDATE OF r`,[who.tenant,run,node])).rows[0];
      if(!row || (signal===null?!row.blocked_reason:row.waiting_signal!==signal)) throw new InvalidPublication('This workflow is no longer waiting for that action.');
      const next=signal===null?node:validate(row.graph).next.get(node);
      await cmd.db.query("UPDATE kernel.runs SET node=$3,state='ready',blocked_reason=NULL,waiting_signal=NULL,queued_at=clock_timestamp() WHERE tenant=$1 AND run=$2",[who.tenant,run,next]);
      await record(cmd,{definition:row.definition,revision:row.version,run,node},signal===null?'children.retried':'signal.received',signal??'operator retry');
      return {resumed:true};
    });
  }

  async escalate(who: Identity) {
    return this.command(who,'worker',async cmd=>{
      const due=await cmd.db.query(`SELECT t.run,t.node,t.due_at,t.deadline_policy->>'onTimeout' AS timeout_outcome,r.definition,r.version FROM kernel.tasks t
        JOIN kernel.runs r USING(tenant,run) WHERE t.tenant=$1 AND t.completed_by IS NULL AND t.cancelled_at IS NULL
        AND t.escalated_at IS NULL AND t.due_at<=clock_timestamp()
        ORDER BY t.due_at,t.run,t.node LIMIT 1 FOR UPDATE OF t,r SKIP LOCKED`,[who.tenant]);
      if (!due.rowCount) return false;
      const task=due.rows[0];
      if(task.timeout_outcome){
        const args=[who.tenant,task.run,task.node];
        const result=await cmd.db.query(`UPDATE kernel.runs SET state='rejected',outcome=$4,queued_at=clock_timestamp()
          WHERE tenant=$1 AND run=$2 AND node=$3 AND state='waiting'`,[...args,task.timeout_outcome]);
        if(!result.rowCount)throw Error('The approval is no longer current.');
        await cmd.db.query(`UPDATE kernel.tasks SET cancelled_at=clock_timestamp()
          WHERE tenant=$1 AND run=$2 AND node=$3`,args);
        await record(cmd,{definition:task.definition,revision:task.version,run:task.run,node:task.node},
          'approval.timed_out',task.due_at.toISOString());
        return true;
      }
      await cmd.db.query('UPDATE kernel.tasks SET escalated_at=clock_timestamp() WHERE tenant=$1 AND run=$2 AND node=$3',[who.tenant,task.run,task.node]);
      await record(cmd,{definition:task.definition,revision:task.version,run:task.run,node:task.node},'task.escalated',task.due_at.toISOString());
      return true;
    });
  }

  async claimMail(who: Identity):Promise<MailClaim|null> {
    return this.command(who,'worker',async ({db})=>{
      const ready=await db.query(`SELECT id,cycle FROM kernel.mail WHERE tenant=$1 AND state IN ('queued','sending')
        AND due_at<=clock_timestamp() ORDER BY due_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`,[who.tenant]);
      if (!ready.rowCount) return null;
      const {id,cycle}=ready.rows[0];
      if (cycle>=3) {
        await db.query("UPDATE kernel.mail SET state='blocked',lease=NULL,problem='Delivery acknowledgement timed out' WHERE tenant=$1 AND id=$2",[who.tenant,id]);
        return null;
      }
      const lease=randomUUID();
      await db.query(`UPDATE kernel.mail SET state='sending',lease=$3,attempts=attempts+1,cycle=cycle+1,
        due_at=clock_timestamp()+interval '30 seconds' WHERE tenant=$1 AND id=$2`,[who.tenant,id,lease]);
      const claim=(await db.query<MailClaim&{recipient?:string}>(`SELECT m.id,m.lease,m.tenant,m.run,m.event,m.required_role,r.definition,w.title AS workspace,
        CASE WHEN m.recipient LIKE 'person:%' THEN needs.name END AS person,asker.name AS asked_by,m.recipient,
        CASE WHEN m.recipient LIKE 'portal:%' THEN p.title END AS site,c.question,c.confirmation,a.hostname,a.problem,CASE
          WHEN m.event IN ('information.requested','information.reminded') AND (c.id IS NULL OR c.withdrawn_at IS NOT NULL OR c.answer IS NOT NULL) THEN NULL
          -- An address email waits for no request. It goes only while the address is still in the state that it tells about.
          WHEN m.run IS NULL AND a.hostname IS NULL THEN NULL
          WHEN r.state='cancelled' AND m.event<>'run.cancelled' THEN NULL
          WHEN m.recipient LIKE 'portal:%' THEN kernel.support_address(m.id,m.lease)
          -- A person without an account (ADR-042). The address is in People, and only while the request is for them.
          WHEN m.recipient LIKE 'person:%' THEN (SELECT needs.email WHERE r.requested_for=m.recipient AND NOT EXISTS(
            SELECT FROM kernel.mail_preferences pref WHERE (pref.tenant,pref.actor)=(m.tenant,m.recipient) AND NOT pref.enabled))
          ELSE kernel.mail_address(m.id,m.lease) END AS recipient_email,
          CASE WHEN m.recipient LIKE 'portal:%' THEN p.slug END AS portal,CASE WHEN p.verified AND m.recipient LIKE 'portal:%' THEN p.domain END AS domain
        FROM kernel.mail m LEFT JOIN kernel.runs r USING(tenant,run) JOIN kernel.workspaces w ON w.tenant=m.tenant
        LEFT JOIN kernel.people needs ON (needs.tenant,needs.actor)=(m.tenant,m.recipient) LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(r.tenant,r.started_by)
        LEFT JOIN kernel.support_portals p ON p.tenant=m.tenant
        LEFT JOIN kernel.events ae ON m.run IS NULL AND ae.tenant=m.tenant AND ae.seq=m.seq AND ae.event IN ('portal.address_live','portal.address_stuck')
        LEFT JOIN kernel.portal_addresses a ON a.tenant=ae.tenant AND a.hostname=(ae.cause::jsonb)->>'address'
          AND a.state=CASE ae.event WHEN 'portal.address_live' THEN 'active' ELSE 'stuck' END
        LEFT JOIN kernel.events e ON e.tenant=m.tenant AND e.seq=m.seq AND e.event IN ('information.requested','information.reminded')
        LEFT JOIN kernel.clarifications c ON (e.tenant,e.run,e.node,e.cause)=(c.tenant,c.run,c.node,c.id::text)
        WHERE m.tenant=$1 AND m.id=$2`,[who.tenant,id])).rows[0];
      const {recipient,...mail}=claim;
      if(mail.person&&mail.run&&mail.recipient_email)mail.key=await newRequestLink(db,who.tenant,mail.run,recipient!);
      return mail;
    });
  }
  // The page behind that link. It has no sign-in, so it shows and does only what belongs to this one request.
  async openRequestLink(key:string){return this.withLink(key,readRequestLink);}
  async answerRequestLink(key:string,node:string,id:string,answer:string,verdict?:'confirmed'|'needs_work'){
    return this.withLink(key,async(cmd,run)=>{await this.answerQuestion(cmd,run,node,id,answer,verdict);return readRequestLink(cmd,run);});
  }
  async requestLinkMail(key:string,enabled:boolean){
    return this.withLink(key,async(cmd,run)=>{
      await cmd.db.query('INSERT INTO kernel.mail_preferences(tenant,actor,enabled) VALUES($1,$2,$3) ON CONFLICT(tenant,actor) DO UPDATE SET enabled=excluded.enabled',[cmd.who.tenant,cmd.who.actor,enabled]);
      return readRequestLink(cmd,run);
    });
  }
  private async withLink<T>(key:string,apply:(cmd:Command,run:string)=>Promise<T>):Promise<T>{
    const link=(await this.pool.query<{link:{tenant:string;run:string;person:string}|null}>('SELECT kernel.open_request_link($1) AS link',[linkDigest(key)])).rows[0].link;
    if(!link)throw Error('Run unavailable');
    return this.transaction({tenant:link.tenant,actor:link.person},'initiator',cmd=>apply(cmd,link.run));
  }
  // For somebody who asks for another person: the names and jobs, and nothing else.
  peopleToAskFor(who:Identity,term:string,id?:string){return this.command(who,'initiator',cmd=>peopleToAskFor(cmd,term,id));}

  async finishMail(who:Identity,claim:MailClaim,result:'sent'|'suppressed'|'failed') {
    return this.command(who,'worker',async ({db})=>{
      const updated=await db.query(`UPDATE kernel.mail SET lease=NULL,
        state=CASE WHEN $4='failed' AND cycle>=3 THEN 'blocked' WHEN $4='failed' THEN 'queued' ELSE $4 END,
        sent_at=CASE WHEN $4='sent' THEN clock_timestamp() END,
        problem=CASE WHEN $4='failed' THEN 'SMTP delivery failed' WHEN $4='suppressed' THEN 'Email disabled or recipient unavailable' END,
        due_at=clock_timestamp()+interval '2 seconds'*cycle
        WHERE tenant=$1 AND id=$2 AND lease=$3 AND state='sending'`,[who.tenant,claim.id,claim.lease,result]);
      return !!updated.rowCount;
    });
  }

  async mailPreference(who:Identity,role:Exclude<Role,'worker'>,enabled?:boolean) {
    return this.command(who,role,async ({db})=>{
      if (enabled!==undefined) await db.query(`INSERT INTO kernel.mail_preferences(tenant,actor,enabled) VALUES($1,$2,$3)
        ON CONFLICT(tenant,actor) DO UPDATE SET enabled=excluded.enabled`,[who.tenant,who.actor,enabled]);
      const pref=await db.query('SELECT enabled FROM kernel.mail_preferences WHERE tenant=$1 AND actor=$2',[who.tenant,who.actor]);
      return {enabled:pref.rows[0]?.enabled ?? true};
    });
  }

  navCounts(who:Identity,role:NavRole){
    return this.command(who,role,navCounts);
  }
  stuck(who:Identity){
    return this.command(who,'manager',({db})=>stuckList(db,who));
  }
  openWork(who:Identity,query:WorkQuery){
    return this.command(who,'manager',({db})=>workPage(db,who,query));
  }
  finishedWork(who:Identity,term:string,page:number){
    return this.command(who,'manager',({db})=>finishedWork(db,who,term,page));
  }
  openRequest(who:Identity,run:string){
    return this.command(who,'manager',cmd=>oneRequest(cmd,run));
  }
  // Similar requests share words from private answers, so a manager who reads them leaves a trace.
  lookAlike(who:Identity){
    return this.command(who,'manager',async cmd=>{
      const groups=await findAlike(cmd);
      await recordPrivateRead(cmd,{definition:'Look-alike requests',revision:1},'audit.duplicate_search_viewed',groups);
      return groups;
    });
  }
  dismissAlike(who:Identity,runs:string[]){
    return this.command(who,'manager',cmd=>dismissAlike(cmd,runs));
  }
  timeReport(who:Identity,days:number){
    return this.command(who,'manager',cmd=>timeReport(cmd,days));
  }
  workflowList(who:Identity){
    return this.command(who,'designer',workflowList);
  }
  ownService(who:Identity,id:string,revision:number){
    return this.command(who,'designer',cmd=>ownService(cmd,id,revision));
  }
  settingsPage(who:Identity){
    return this.command(who,'designer',settingsPage);
  }
  adminNames(who:Identity){
    return this.command(who,'designer',adminNames);
  }
  accessPage(who:Identity,term:string,page:number,role=''){
    return this.command(who,'designer',async cmd=>{
      const found=await accessPage(cmd,term,page,role);
      // The time of the last action changes when somebody looks, so it is not a part of the fingerprint.
      await recordPrivateRead(cmd,{definition:'Workspace access',revision:1,node:'table'},'audit.member_access_viewed',found.rows.map(({last,...row})=>row),found.page);
      return found;
    });
  }
  teamLoad(who:Identity){
    return this.command(who,'manager',teamLoad);
  }
  ratingSummary(who:Identity,days:number){
    return this.command(who,'manager',cmd=>ratingSummary(cmd,days));
  }

  async inboxCount(who:Identity,role:'initiator'|'provider'|'manager'|'designer'){
    return this.command(who,role,async ({db})=>(await db.query(`SELECT count(*)::int AS unread
      FROM kernel.mail m JOIN kernel.runs r USING(tenant,run)
      LEFT JOIN kernel.notification_reads n ON (n.tenant,n.actor,n.mail)=(m.tenant,m.recipient,m.id)
      WHERE n.mail IS NULL AND `+inboxVisible,[who.tenant,who.actor])).rows[0]);
  }

  async inbox(who:Identity,role:'initiator'|'provider'|'manager'|'designer',readId?:string|string[],unread=false){
    return this.command(who,role,async ({db})=>{
      const args=[who.tenant,who.actor];
      if(readId) await db.query(`INSERT INTO kernel.notification_reads(tenant,actor,mail)
        SELECT m.tenant,m.recipient,m.id FROM kernel.mail m JOIN kernel.runs r USING(tenant,run)
        WHERE `+inboxVisible+' AND m.id=ANY($3::uuid[]) ON CONFLICT DO NOTHING',[...args,Array.isArray(readId)?readId:[readId]]);
      return (await db.query(`SELECT m.id,m.run,m.required_role AS role,m.event,m.created_at,r.definition,r.subject,
        (n.mail IS NOT NULL) AS read,author.name AS by,CASE WHEN r.started_by LIKE 'portal:%' THEN 'a customer' ELSE asker.name END AS requester,
        CASE WHEN m.event IN ('information.requested','information.reminded') THEN (SELECT c.question FROM kernel.clarifications c
          WHERE (c.tenant,c.run,c.node)=(m.tenant,m.run,m.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL LIMIT 1) END AS question,
        CASE WHEN m.event IN ('approval.approved','approval.rejected') AND (r.started_by=$2 OR r.requested_for=$2) THEN (SELECT t.decision_message FROM kernel.tasks t WHERE (t.tenant,t.run,t.node)=(m.tenant,m.run,m.node)) END AS note
        FROM kernel.mail m JOIN kernel.runs r USING(tenant,run)
        LEFT JOIN kernel.events e ON (e.tenant,e.seq)=(m.tenant,m.seq) LEFT JOIN kernel.people author ON (author.tenant,author.actor)=(e.tenant,e.actor)
        LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(r.tenant,r.started_by)
        LEFT JOIN kernel.notification_reads n ON (n.tenant,n.actor,n.mail)=(m.tenant,m.recipient,m.id)
        WHERE `+inboxVisible+(unread?' AND n.mail IS NULL':'')+' ORDER BY m.created_at DESC,m.seq DESC LIMIT 50',args)).rows;
    });
  }

  async mailReport(who:Identity,source:string,event:string,id:string,status:'delivered'|'bounced'|'delayed',code:string){
    return this.command(who,'designer',async cmd=>{
      const key=createHash('sha256').update(event).digest('hex');
      const mail=(await cmd.db.query(`SELECT m.run,m.node,coalesce(r.definition,'Support portal') AS definition,coalesce(r.version,1) AS version
        FROM kernel.mail m LEFT JOIN kernel.runs r USING(tenant,run)
        WHERE m.tenant=$1 AND m.id=$2 AND m.attempts>0 AND m.state<>'suppressed' FOR UPDATE OF m`,[who.tenant,id])).rows[0];
      if(!mail)throw new InvalidPublication('Notification unavailable for a delivery report.');
      const args=[who.tenant,source,key,id,status,code];
      const added=await cmd.db.query(`INSERT INTO kernel.mail_reports(tenant,source,event_key,mail,status,code) VALUES($1,$2,$3,$4,$5,$6)
        ON CONFLICT DO NOTHING`,args);
      if(!added.rowCount){
        const same=await cmd.db.query(`SELECT FROM kernel.mail_reports WHERE tenant=$1 AND source=$2 AND event_key=$3 AND mail=$4 AND status=$5 AND code=$6`,args);
        if(!same.rowCount)throw new InvalidPublication('This gateway event was already recorded with different details.');
        return {recorded:false};
      }
      await cmd.db.query(`UPDATE kernel.mail SET state='sent',sent_at=coalesce(sent_at,now()),lease=NULL,problem=NULL
        WHERE tenant=$1 AND id=$2 AND state<>'sent'`,[who.tenant,id]);
      await record(cmd,{run:mail.run,node:mail.node,definition:mail.definition,revision:mail.version},'mail.'+status,JSON.stringify({id,source,code}));
      return {recorded:true};
    });
  }

  async mailHistory(who:Identity,filter='all',page=0,term='') {
    return this.command(who,'designer',async ({db})=>pageOf((await db.query(`WITH picked AS MATERIALIZED (SELECT m.id,m.run,m.event,m.state,m.attempts,m.problem,m.seq,
      m.created_at,coalesce(r.definition,'Support page') AS definition,p.name AS recipient,g.gateway,
      coalesce((SELECT jsonb_agg(q ORDER BY q.received_at DESC,q.source,q.code) FROM (
        SELECT source,status,code,received_at FROM kernel.mail_reports x WHERE (x.tenant,x.mail)=(m.tenant,m.id)
        ORDER BY received_at DESC,source,code LIMIT 6) q),'[]'::jsonb) AS reports
      FROM kernel.mail m LEFT JOIN kernel.runs r USING(tenant,run)
      LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(m.tenant,m.recipient)
      CROSS JOIN LATERAL(SELECT CASE WHEN bool_or(status='bounced') AND bool_or(status='delivered') THEN 'conflicting'
        WHEN bool_or(status='bounced') THEN 'bounced' WHEN bool_or(status='delivered') THEN 'delivered'
        WHEN bool_or(status='delayed') THEN 'delayed' END AS gateway FROM kernel.mail_reports x WHERE (x.tenant,x.mail)=(m.tenant,m.id)) g
      WHERE m.tenant=$1 AND ($2='all' OR g.gateway=$2 OR m.state=$2)
        AND strpos(lower(concat_ws(' ',coalesce(r.definition,'Support page'),p.name,m.run)),lower($4))>0),
      n AS (SELECT count(*)::int AS matched,least($3::int,greatest(0,(count(*)::int-1)/20)) AS page FROM picked)
      SELECT n.matched,n.page,p.* FROM n LEFT JOIN picked p ON true
      ORDER BY (p.state='blocked') DESC,p.created_at DESC,p.seq DESC,p.id LIMIT 20 OFFSET (SELECT page*20 FROM n)`,[who.tenant,filter,page,term])).rows,r=>r.id));
  }

  async retryMail(who:Identity,id:string,attempts:number) {
    return this.command(who,'designer',async cmd=>{
      const updated=await cmd.db.query(`UPDATE kernel.mail SET state='queued',cycle=0,due_at=clock_timestamp(),problem=NULL
        WHERE tenant=$1 AND id=$2 AND attempts=$3 AND state='blocked' RETURNING run,node`,[who.tenant,id,attempts]);
      if (!updated.rowCount) return false;
      const {run,node}=updated.rows[0];
      const row=run?(await cmd.db.query('SELECT definition,version FROM kernel.runs WHERE tenant=$1 AND run=$2',[who.tenant,run])).rows[0]:{definition:'Support portal',version:1};
      await record(cmd,{run,node,definition:row.definition,revision:row.version},'mail.retry_requested',id);
      return true;
    });
  }

  async restrictedFiles(who:Identity,page:number){
    if(!Number.isSafeInteger(page)||page<0||page>1000000)throw new InvalidPublication('Choose a valid page.');
    return this.command(who,'designer',async cmd=>{
      const rows=(await cmd.db.query(`SELECT run,count(*) FILTER(WHERE quarantined)::int AS blocked,
        count(*) FILTER(WHERE hold)::int AS held,max(added_at) AS newest
        FROM kernel.attachments WHERE tenant=$1 AND (quarantined OR hold)
        GROUP BY run ORDER BY newest DESC,run LIMIT 21 OFFSET $2`,[who.tenant,page*20])).rows;
      const items=rows.slice(0,20);
      await recordPrivateRead(cmd,{definition:'Restricted files',revision:1},'audit.restricted_files_viewed',items,page);
      return {items,more:rows.length>20,scanner:!!process.env.NOUNIQ_CLAMD_SOCKET};
    });
  }

  backupReview(who:Identity,page:number,edit?:BackupEdit){
    return this.command(who,'designer',cmd=>backups(cmd,page,edit),!!edit);
  }
  findRun(who:Identity,start:string){
    return this.command(who,'designer',cmd=>fullRun(cmd,start));
  }
  messageHold(who:Identity,run:string,edit?:{hold:boolean;revision:number}){
    return this.command(who,'designer',cmd=>conversationHold(cmd,run,edit),true);
  }
  retention(who:Identity,next?:Policy){
    return this.command(who,'designer',cmd=>next?savePolicy(cmd,next):policy(cmd),!!next);
  }
  retentionBatch(who:Identity,revision:number,expected?:string){
    return this.command(who,'designer',cmd=>cleanup(cmd,revision,expected),true);
  }

  async disposeAttachment(who:Identity,run:string,id:string,revision:number,digest:string,reason:string){
    return this.command(who,'designer',async cmd=>{
      if(!['expired','mistake','privacy'].includes(reason)||!/^[a-f0-9]{64}$/.test(digest))
        throw new InvalidPublication('Review the file fingerprint and select a disposal reason.');
      const args=[who.tenant,run,id,revision,digest,reason];
      const result=await cmd.db.query(`SELECT r.definition,r.version,kernel.dispose_attachment(r.run,$3,$4,$5,$6) AS removed
        FROM kernel.runs r WHERE r.tenant=$1 AND r.run=$2`,args);
      if(result.rows[0]?.removed){
        await record(cmd,{definition:result.rows[0].definition,revision:result.rows[0].version,run},
          'attachment.disposed',JSON.stringify({id,revision,reason}));
      }else if(!(await cmd.db.query(`SELECT FROM kernel.attachment_disposals WHERE tenant=$1 AND run=$2 AND id=$3
         AND revision=$4 AND content_hash=$5 AND reason=$6 AND actor=$7`,[...args,who.actor])).rowCount)
        throw new InvalidPublication('Only unheld files on closed requests can be removed. Refresh the file review.');
      return {disposed:true};
    });
  }

  async fileControls(who:Identity,run:string,change?:{id:string;revision:number;action:string;reason:string}){
    return this.command(who,'designer',async cmd=>{
      const args=[who.tenant,run];
      if(change){
        const {id,revision,action,reason}=change;
        if(!reason.trim()||reason.length>300||!['quarantine','release','hold','unhold'].includes(action))
          throw new InvalidPublication('Choose a file action and explain it.');
        const field=action==='hold'||action==='unhold'?'hold':'quarantined',value=action==='hold'||action==='quarantine';
        const updated=await cmd.db.query(`UPDATE kernel.attachments a SET `+field+`=$5,control_revision=control_revision+1
          FROM kernel.runs r WHERE a.tenant=$1 AND a.run=$2 AND a.id=$3 AND a.control_revision=$4 AND a.`+field+`<>$5
          AND (a.tenant,a.run)=(r.tenant,r.run) RETURNING r.definition,r.version`,[...args,id,revision,value]);
        if(!updated.rowCount)throw new InvalidPublication('The file changed or is unavailable. Load the request again.');
        const row=updated.rows[0];
        await record(cmd,{definition:row.definition,revision:row.version,run},'attachment.'+action,JSON.stringify({id,revision,reason:reason.trim()}));
      }
      const files=(await cmd.db.query(`SELECT id,content_type,octet_length(bytes) AS size,encode(sha256(bytes),'hex') AS digest,
        added_at,quarantined,hold,control_revision,
        EXISTS(SELECT FROM kernel.runs r WHERE r.tenant=$1 AND r.run=$2 AND r.state IN ('completed','cancelled','rejected')) AS closed
        FROM kernel.attachments WHERE tenant=$1 AND run=$2 ORDER BY added_at,id`,args)).rows;
      await recordPrivateRead(cmd,{definition:'File controls',revision:1,node:run},'audit.file_controls_viewed',files);
      return files;
    });
  }

  async listFiles(who:Identity,run:string,role:FileRole) {
    return this.command(who,role,async ({db})=>{
      await requireFileAccess(db,who.tenant,who.actor,run,role,false);
      return (await db.query('SELECT id,name,quarantined,octet_length(bytes) AS size FROM kernel.attachments WHERE tenant=$1 AND run=$2 ORDER BY added_at,id',[who.tenant,run])).rows;
    });
  }

  async getFile(who:Identity,run:string,role:FileRole,id:string) {
    return this.command(who,role,cmd=>this.readFile(cmd,run,id,role));
  }
  private async readFile(cmd:Command,run:string,id:string,role:FileRole='initiator'){
      const {who}=cmd;
      const context=await requireFileAccess(cmd.db,who.tenant,who.actor,run,role,false,true);
      const item=await cmd.db.query<{name:string;bytes:Buffer}>('SELECT name,bytes FROM kernel.attachments WHERE tenant=$1 AND run=$2 AND id=$3 AND NOT quarantined FOR SHARE',[who.tenant,run,id]);
      if(!item.rowCount)throw Error('Run unavailable');
      await record(cmd,{run,definition:context.definition,revision:context.version},'attachment.download_authorized',id);
      return item.rows[0];
  }

  async addFile(who:Identity,run:string,role:FileRole,upload:unknown) {
    return this.command(who,role,cmd=>this.attach(cmd,run,role,upload));
  }
  private async attach(cmd:Command,run:string,role:FileRole,upload:unknown){
    const who=cmd.who;
    const [file]=parseFiles([upload]);
    await requireFileAccess(cmd.db,who.tenant,who.actor,run,role,true);
    const existing=await cmd.db.query('SELECT uploader,name,bytes=$4 AS matches FROM kernel.attachments WHERE tenant=$1 AND run=$2 AND id=$3',
      [who.tenant,run,file.id,file.bytes]);
    if (existing.rowCount) {
      const row=existing.rows[0];
      if (row.uploader===who.actor && row.name===file.name && row.matches) return false;
      throw new InvalidAnswers('File reference already in use.');
    }
    const count=await cmd.db.query('SELECT count(*)::int AS count FROM kernel.attachments WHERE tenant=$1 AND run=$2',[who.tenant,run]);
    if (count.rows[0].count>=maxFiles) throw new InvalidAnswers('Each request can hold up to ten files.');
    await insertFile(cmd.db,who.tenant,run,who.actor,file,false);
    const r=(await cmd.db.query('SELECT definition,version,node FROM kernel.runs WHERE tenant=$1 AND run=$2',[who.tenant,run])).rows[0];
    await record(cmd,{definition:r.definition,revision:r.version,node:r.node,run},'attachment.added',file.id);
    return true;
  }
  async deliveries(who: Identity) {
    return this.command(who, 'designer', async ({db}) => (await db.query(`
      SELECT d.id,d.run,d.node,r.definition,r.version,d.state,d.attempts,d.problem,d.receipt,d.changed_at,d.due_at
      FROM kernel.deliveries d JOIN kernel.runs r USING(tenant,run) WHERE d.tenant=$1
      ORDER BY (d.state='confirmed'), d.changed_at DESC`, [who.tenant])).rows);
  }

  async claimDelivery(who: Identity): Promise<DeliveryClaim | null> {
    return this.command(who, 'worker', async cmd => {
      const selected = await cmd.db.query(`SELECT d.*,r.definition,r.version AS revision FROM kernel.deliveries d
        JOIN kernel.runs r USING(tenant,run) WHERE d.tenant=$1 AND d.state IN ('queued','retrying','sending')
        AND d.due_at<=clock_timestamp() ORDER BY d.due_at,d.id LIMIT 1 FOR UPDATE OF d SKIP LOCKED`, [who.tenant]);
      if (!selected.rowCount) return null;
      const d=selected.rows[0];
      if (d.cycle_attempts >= 3) {
        await cmd.db.query(`UPDATE kernel.deliveries SET state='blocked',lease=NULL,
          problem='Worker stopped before confirmation',changed_at=clock_timestamp() WHERE tenant=$1 AND id=$2`,[who.tenant,d.id]);
        await record(cmd,d,'delivery.blocked','lease expired / '+d.id);
        return null;
      }
      const lease=randomUUID();
      await cmd.db.query(`UPDATE kernel.deliveries SET state='sending',attempts=attempts+1,cycle_attempts=cycle_attempts+1,
        due_at=clock_timestamp()+interval '10 seconds',lease=$3,changed_at=clock_timestamp() WHERE tenant=$1 AND id=$2`,
        [who.tenant,d.id,lease]);
      await record(cmd,d,'delivery.attempted',d.id+' / attempt '+(d.attempts+1));
      return {id:d.id,lease,scenario:d.scenario};
    });
  }

  async settleDelivery(who: Identity, claim: DeliveryClaim, result: DeliveryResult) {
    return this.command(who,'worker',async cmd => {
      const selected=await cmd.db.query(`SELECT d.*,r.definition,r.version AS revision,v.graph FROM kernel.deliveries d
        JOIN kernel.runs r USING(tenant,run) JOIN kernel.versions v USING(tenant,definition,version)
        WHERE d.tenant=$1 AND d.id=$2 AND d.lease=$3 AND d.state='sending'
        AND r.node=d.node AND r.state='waiting' FOR UPDATE OF d,r`,[who.tenant,claim.id,claim.lease]);
      if (!selected.rowCount) return false;
      const d=selected.rows[0];
      if ('receipt' in result) {
        const next=validate(d.graph).next.get(d.node);
        await cmd.db.query(`UPDATE kernel.deliveries SET state='confirmed',receipt=$3,lease=NULL,problem=NULL,
          changed_at=clock_timestamp() WHERE tenant=$1 AND id=$2`,[who.tenant,d.id,result.receipt]);
        await cmd.db.query(`UPDATE kernel.runs SET node=$3,state='ready',queued_at=clock_timestamp()
          WHERE tenant=$1 AND run=$2`,[who.tenant,d.run,next]);
        await record(cmd,d,'delivery.confirmed',result.receipt);
      } else {
        const retry=result.retryable && d.cycle_attempts < 3;
        const delay=2**(d.cycle_attempts-1)+Math.random();
        await cmd.db.query(`UPDATE kernel.deliveries SET state=$3,lease=NULL,problem=$4,
          due_at=clock_timestamp()+$5*interval '1 second',changed_at=clock_timestamp() WHERE tenant=$1 AND id=$2`,
          [who.tenant,d.id,retry?'retrying':'blocked',result.problem,delay]);
        await record(cmd,d,retry?'delivery.retry_scheduled':'delivery.blocked',result.problem);
      }
      return true;
    });
  }

  async retryDelivery(who: Identity, id: string, attempts: number, reason: string) {
    return this.command(who,'designer',cmd=>this.queueReceipt(cmd,id,attempts,reason));
  }

  private async queueReceipt(cmd:Command,id:string,attempts:number,reason:string){
      const {who}=cmd;
      const updated=await cmd.db.query(`UPDATE kernel.deliveries d SET state='queued',cycle_attempts=0,
        due_at=clock_timestamp(),changed_at=clock_timestamp() FROM kernel.runs r
        WHERE (r.tenant,r.run)=(d.tenant,d.run) AND d.tenant=$1 AND d.id=$2 AND d.attempts=$3 AND d.state='blocked'
        RETURNING d.run,d.node,r.definition,r.version AS revision`,[who.tenant,id,attempts]);
      if (!updated.rowCount) return false;
      await record(cmd,updated.rows[0] as Subject,'delivery.retry_requested',reason);
      return true;
  }

  async assigned(who:Identity){return this.command(who,'provider',({db})=>assignedRows(db,who));}
  async taskPage(who:Identity,query:QueueQuery){return this.command(who,'provider',({db})=>assignedPage(db,who,query));}

  async ask(who: Identity, run:string, node:string, id:string, question:string,confirmation=false,revision?:number) {
    return this.command(who,'provider',cmd=>this.askQuestion(cmd,who.actor,run,node,id,question,confirmation,revision));
  }
  // owner has the job. The actor of the command is a different person only when a manager sends the words of an agent.
  private async askQuestion(cmd:Command,owner:string,run:string,node:string,id:string,question:string,confirmation:boolean,revision?:number){
      const who=cmd.who;
      if (!question.trim() || question.length>500) throw new InvalidAnswers('Use 1–500 characters for the question.');
      const task = await cmd.db.query(`SELECT r.definition,r.version,t.completed_by,t.assignment_revision FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
        WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.assignee=$4 AND t.kind='humanTask' AND t.cancelled_at IS NULL FOR UPDATE OF t`,
        [who.tenant,run,node,owner]);
      if (!task.rowCount) throw new Error('Task unavailable');
      const existing = await cmd.db.query(`SELECT id,asked_by,question,confirmation FROM kernel.clarifications
        WHERE tenant=$1 AND run=$2 AND node=$3 AND (id=$4 OR answer IS NULL AND withdrawn_at IS NULL) ORDER BY (id=$4) DESC LIMIT 1`,[who.tenant,run,node,id]);
      if (existing.rowCount) {
        const prior=existing.rows[0];
        if (prior.id===id && prior.asked_by===owner && prior.question===question.trim() && prior.confirmation===confirmation) return false;
        throw new Error('Question changed. Review the current conversation.');
      }
      if (task.rows[0].completed_by) throw new Error('Task unavailable');
      if(revision!==undefined&&revision!==task.rows[0].assignment_revision)
        throw new InvalidPublication('The assignment changed. Review the current task and try again.');
      await cmd.db.query('INSERT INTO kernel.clarifications(tenant,run,node,id,asked_by,question,confirmation) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [who.tenant,run,node,id,owner,question.trim(),confirmation]);
      const subject={definition:task.rows[0].definition,revision:task.rows[0].version,run,node};
      const paused=await cmd.db.query(`UPDATE kernel.tasks SET paused_remaining=kernel.working_time(clock_timestamp(),due_at,deadline_policy),due_at=NULL
        WHERE tenant=$1 AND run=$2 AND node=$3 AND deadline_policy->>'pauseOnReply'='true' AND due_at>clock_timestamp()`,[who.tenant,run,node]);
      if(paused.rowCount)await record(cmd,subject,'deadline.paused',id);
      if(confirmation)await record(cmd,subject,'resolution.proposed',id);
      await record(cmd,subject,'information.requested',id);
      return true;
  }

  private async resumeAfterQuestion(cmd:Command,subject:{definition:string;revision:number;run:string;node:string},id:string){
    const {run,node}=subject,who=cmd.who;
    const resumed=await cmd.db.query(`UPDATE kernel.tasks SET due_at=kernel.working_deadline(clock_timestamp(),paused_remaining,deadline_policy),paused_remaining=NULL
      WHERE tenant=$1 AND run=$2 AND node=$3 AND paused_remaining IS NOT NULL`,[who.tenant,run,node]);
    if(resumed.rowCount)await record(cmd,subject,'deadline.resumed',id);
  }

  private async clearNoResponse(cmd:Command,run:string,node:string,id:string){
    const closed=await cmd.db.query(`UPDATE kernel.withdrawals SET state='superseded',resolved_at=now()
      WHERE tenant=$1 AND run=$2 AND state='pending' AND unanswered=$3 RETURNING id`,[cmd.who.tenant,run,id]);
    if(closed.rowCount){
      const row=(await cmd.db.query('SELECT definition,version AS revision FROM kernel.runs WHERE tenant=$1 AND run=$2',[cmd.who.tenant,run])).rows[0];
      await record(cmd,{...row,run,node},'review.superseded',closed.rows[0].id);
    }
  }

  async followQuestion(who:Identity,run:string,node:string,id:string,revision:number,action:'remind'|'withdraw'){
    return this.command(who,'provider',async cmd=>{
      const args=[who.tenant,run,node,id];
      const task=(await cmd.db.query(`SELECT r.definition,r.version AS revision FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
        WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.assignee=$4 AND t.assignment_revision=$5
        AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL FOR UPDATE OF t`,
        [who.tenant,run,node,who.actor,revision])).rows[0];
      if(!task)throw new Error('Task unavailable');
      const entry=(await cmd.db.query(`SELECT answer,confirmation,withdrawn_at,reminded_at FROM kernel.clarifications
        WHERE tenant=$1 AND run=$2 AND node=$3 AND id=$4 FOR UPDATE`,args)).rows[0];
      if(!entry||entry.answer!==null)throw new InvalidAnswers('Review the latest conversation before continuing.');
      const subject={...task,run,node};
      if(action==='remind'){
        if(entry.withdrawn_at)throw new InvalidAnswers('This question has been withdrawn.');
        if(entry.reminded_at)return false;
        await cmd.db.query('UPDATE kernel.clarifications SET reminded_at=clock_timestamp() WHERE tenant=$1 AND run=$2 AND node=$3 AND id=$4',args);
        await record(cmd,subject,'information.reminded',id);
      }else{
        if(action!=='withdraw'||entry.confirmation)throw new InvalidAnswers('Only an ordinary question can be withdrawn.');
        if(entry.withdrawn_at)return false;
        await cmd.db.query('UPDATE kernel.clarifications SET withdrawn_at=clock_timestamp() WHERE tenant=$1 AND run=$2 AND node=$3 AND id=$4',args);
        await this.resumeAfterQuestion(cmd,subject,id);
        await this.clearNoResponse(cmd,run,node,id);
        await record(cmd,subject,'information.withdrawn',id);
      }
      return true;
    });
  }

  async reply(who: Identity, run:string, node:string, id:string, answer:string,verdict?:'confirmed'|'needs_work') {
    return this.command(who,'initiator',cmd=>this.answerQuestion(cmd,run,node,id,answer,verdict));
  }
  private async answerQuestion(cmd:Command,run:string,node:string,id:string,answer:string,verdict?:'confirmed'|'needs_work'){
    const who=cmd.who;
    if (!answer.trim() || answer.length>1000) throw new InvalidAnswers('Use 1–1,000 characters for the reply.');
    await cmd.db.query('SELECT t.node FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND (r.started_by=$4 OR r.requested_for=$4) FOR UPDATE OF t',[who.tenant,run,node,who.actor]);
    const result=await cmd.db.query(`SELECT c.answer,c.confirmation,c.withdrawn_at,c.verdict,r.definition,r.version,r.state FROM kernel.clarifications c
      JOIN kernel.runs r USING(tenant,run) WHERE c.tenant=$1 AND c.run=$2 AND c.node=$3 AND c.id=$4
      AND (r.started_by=$5 OR r.requested_for=$5) FOR UPDATE OF c`,[who.tenant,run,node,id,who.actor]);
    if (!result.rowCount) throw new Error('Run unavailable');
    const prior=result.rows[0];
    if(prior.withdrawn_at)throw new InvalidAnswers('The provider withdrew this question. No reply is needed.');
    if(prior.confirmation!==Boolean(verdict))throw new InvalidAnswers(prior.confirmation?'Choose a resolution outcome in the requester portal.':'This question needs a written reply.');
    if (prior.answer===answer.trim()&&prior.verdict===(verdict??null)) return false;
    if (prior.answer!==null) throw new Error('Question changed. A reply was already recorded.');
    if(prior.state==='cancelled')throw new InvalidAnswers('This request was withdrawn.');
    await cmd.db.query('UPDATE kernel.clarifications SET answer=$5,verdict=$6,answered_at=clock_timestamp() WHERE tenant=$1 AND run=$2 AND node=$3 AND id=$4',
      [who.tenant,run,node,id,answer.trim(),verdict??null]);
    await this.clearNoResponse(cmd,run,node,id);
    const subject={definition:prior.definition,revision:prior.version,run,node};
    await this.resumeAfterQuestion(cmd,subject,id);
    if(verdict)await record(cmd,subject,verdict==='confirmed'?'resolution.confirmed':'resolution.needs_work',id);
    await record(cmd,subject,'information.received',id);
    return true;
  }
  async complete(who: Identity, run: string, node: string, decision?: 'approved' | 'rejected',report?:{disposition:Disposition;evidence:string},review?:{message:string;revision:number},revision?:number) {
    return this.command(who, decision ? 'manager' : 'provider', cmd=>this.finishTask(cmd,who.actor,run,node,decision,report,review,revision));
  }
  private async finishTask(cmd:Command,owner:string,run:string,node:string,decision?:'approved'|'rejected',report?:{disposition:Disposition;evidence:string},review?:{message:string;revision:number},revision?:number){
      const who=cmd.who;
      if(decision){
        const prior=(await cmd.db.query(`SELECT ballots->>$4 AS choice FROM kernel.tasks WHERE tenant=$1 AND run=$2 AND node=$3
          AND voting IS NOT NULL FOR UPDATE`,[who.tenant,run,node,owner])).rows[0];
        if(prior?.choice){
          if(prior.choice!==decision||review?.message.trim())throw new InvalidPublication('A different vote was already recorded.');
          return false;
        }
      }
      const task = await cmd.db.query(`SELECT approval_group,ballots,completed_by,decision,decision_message,assignment_revision,confirmation_required,(SELECT verdict FROM kernel.clarifications c
          WHERE c.tenant=$1 AND c.run=$2 AND c.node=$3 AND c.confirmation ORDER BY c.asked_at DESC,c.id DESC LIMIT 1) AS confirmation_verdict,(SELECT row_to_json(f) FROM (
          SELECT disposition,evidence,kind,node FROM kernel.withdrawal_followups WHERE tenant=$1 AND run=$2) f) AS followup FROM kernel.tasks
        WHERE tenant=$1 AND run=$2 AND node=$3 AND assignee=$4 AND kind=$5 AND cancelled_at IS NULL
          AND (completed_by IS NOT NULL OR cardinality(required_skills)=0 OR EXISTS(
            SELECT FROM kernel.team_members tm WHERE (tm.tenant,tm.team,tm.actor)=(tasks.tenant,tasks.team,tasks.assignee)
              AND kernel.current_skills(tm.skills,tm.staffing) @> tasks.required_skills))
          AND kernel.group_allows(tenant,approval_group,$4)
          AND (completed_by IS NOT NULL OR (kernel.coverage_valid(tenant,coverage_id)
            AND (deadline_policy->>'onTimeout' IS NULL OR due_at>clock_timestamp()))) FOR UPDATE`, [who.tenant, run, node, owner, decision ? 'approval' : 'humanTask']);
      if (!task.rowCount) throw new Error('Task unavailable');
      if(revision!==undefined&&revision!==task.rows[0].assignment_revision)
        throw new InvalidPublication('The assignment changed. Review the current task and try again.');
      if(task.rows[0].completed_by&&!decision&&task.rows[0].decision==='rejected')throw new InvalidPublication('This task closed without granting access.');
      if (task.rows[0].completed_by && decision && task.rows[0].decision !== decision) throw new Error('A different decision was already recorded');
      const message=review?.message.trim()||null;
      if(review&&(!decision||review.message.length>500||review.revision!==task.rows[0].assignment_revision))
        throw new InvalidPublication('Check the explanation and reload the current approval before deciding.');
      if(decision&&task.rows[0].completed_by&&task.rows[0].decision_message!==message)
        throw new InvalidPublication('A different explanation was already recorded.');
      const followup=task.rows[0].followup;
      if(followup&&(!report||!['reversed','retained','no_effect'].includes(report.disposition)||!report.evidence.trim()||report.evidence.trim().length>500))
        throw new InvalidPublication('Record what happened and how you verified the follow-up.');
      if(!followup&&report)throw new InvalidPublication('This task has no withdrawal follow-up.');
      if(task.rows[0].completed_by){
        if(report&&(followup.disposition!==report.disposition||followup.evidence!==report.evidence.trim()))throw new InvalidPublication('A different disposition was already recorded.');
        return false;
      }
      if(!decision&&(await cmd.db.query("SELECT FROM kernel.withdrawals WHERE tenant=$1 AND run=$2 AND state='pending' AND false_alarm",
        [who.tenant,run])).rowCount)throw new InvalidPublication('Wait for the manager to review the reported false alarm.');
      if (!decision && (await cmd.db.query('SELECT 1 FROM kernel.clarifications WHERE tenant=$1 AND run=$2 AND node=$3 AND answer IS NULL AND withdrawn_at IS NULL',
        [who.tenant,run,node])).rowCount) throw new Error('Waiting for the requester to reply.');
      if(!decision&&(await cmd.db.query(`SELECT FROM kernel.equipment_returns er JOIN kernel.equipment_loans l ON (l.tenant,l.id)=(er.tenant,er.loan)
        WHERE er.tenant=$1 AND er.run=$2 AND l.returned_at IS NULL`,[who.tenant,run])).rowCount)
        throw new InvalidPublication('Record the equipment return before completing this request.');
      if(!decision&&(task.rows[0].confirmation_required||task.rows[0].confirmation_verdict==='needs_work')&&task.rows[0].confirmation_verdict!=='confirmed')
        throw new InvalidPublication('Request confirmation of the resolution before completing this task.');
      const current = await cmd.db.query(`SELECT r.started_by,r.requested_for,r.definition,r.version,v.graph FROM kernel.runs r
        JOIN kernel.versions v USING(tenant,definition,version)
        WHERE r.tenant=$1 AND r.run=$2 AND r.node=$3 AND r.state='waiting' FOR UPDATE OF r`, [who.tenant, run, node]);
      if (!current.rowCount) throw new Error('Task is no longer current');
      const row = current.rows[0];
      const graph = validate(row.graph);
      const step = graph.nodes.get(node);
      if(report){
        if(followup.kind==='equipment loan'){
          const loan=(await cmd.db.query('SELECT returned_at FROM kernel.equipment_loans WHERE tenant=$1 AND id=$2 FOR UPDATE',[who.tenant,followup.node])).rows[0];
          if(!loan||report.disposition!==(loan.returned_at?'reversed':'retained'))
            throw new InvalidPublication('Record the equipment return before reporting a reversal, or report the current loan as retained.');
        }
        await cmd.db.query(`UPDATE kernel.withdrawal_followups SET disposition=$3,evidence=$4,reported_by=$5,reported_at=now()
          WHERE tenant=$1 AND run=$2`,[who.tenant,run,report.disposition,report.evidence.trim(),owner]);
        await record(cmd,{definition:row.definition,revision:row.version,run,node},'withdrawal.followup_reported',report.disposition);
      }
      if(decision&&step?.type==='approval'&&step.voting){
        if(owner===row.started_by||owner===row.requested_for||message||!review)throw new InvalidPublication('Review the current vote. Group decisions require a distinct manager and no personal explanation.');
        const {required,size}=votingRules[step.voting];
        const ballots={...task.rows[0].ballots,[owner]:decision};
        const cast=Object.values(ballots),yes=cast.filter(v=>v==='approved').length;
        const subject={definition:row.definition,revision:row.version,run,node};
        await cmd.db.query('UPDATE kernel.tasks SET ballots=$4 WHERE tenant=$1 AND run=$2 AND node=$3',[who.tenant,run,node,JSON.stringify(ballots)]);
        await record(cmd,subject,'approval.voted',JSON.stringify({decision,yes,cast:cast.length,required,size}));
        const outcome=voteOutcome(step.voting,yes,cast.length);
        if(!outcome){
          const next=await chooseManager(cmd,task.rows[0].approval_group,row.started_by,Object.keys(ballots),row.requested_for);
          await cmd.db.query(`UPDATE kernel.tasks SET coverage_id=NULL,assignee=$4,assignment_revision=assignment_revision+1
            WHERE tenant=$1 AND run=$2 AND node=$3`,[who.tenant,run,node,next]);
          await record(cmd,subject,next?'approval.requested':'approval.unrouted','Additional independent vote required');
          if(next)await reconcileCoverage(cmd,run);
          return true;
        }
        decision=outcome;
      }
      const rejected = decision === 'rejected' && step?.type === 'approval';
      await cmd.db.query('UPDATE kernel.tasks SET completed_by=$4,decision=$5,decision_message=$6 WHERE tenant=$1 AND run=$2 AND node=$3', [who.tenant, run, node, owner, decision,message]);
      await cmd.db.query('UPDATE kernel.runs SET state=$3,node=$4,outcome=$5,queued_at=clock_timestamp() WHERE tenant=$1 AND run=$2',
        [who.tenant, run, rejected ? 'rejected' : 'ready', rejected ? node : graph.next.get(node), rejected ? step.onReject : null]);
      await record(cmd, { definition: row.definition, revision: row.version, run, node }, decision ? 'approval.' + decision : 'task.completed', 'complete/' + node);
      return true;
  }

  agentTickets(who:Identity){return this.command(who,'agent',agentTickets);}
  async agentTicket(who:Identity,run:string){
    const ticket=await this.command(who,'agent',cmd=>agentTicket(cmd,run));
    return {...ticket,private_notes:(await this.handoff(who,'agent',run)).filter(e=>e.body).map(e=>({by:e.author,at:e.occurred_at,note:e.body}))};
  }
  agentFile(who:Identity,run:string,id:string){
    return this.command(who,'agent',async cmd=>{await mayOpenFile(cmd,run,id);return this.readFile(cmd,run,id,'provider');});
  }
  agentNote(who:Identity,run:string,step:string,body:string){
    const {revision,node}=readStep(step);
    return this.addHandoffNote(who,'agent',run,node,revision,noteId(run,step,body),body);
  }
  submitDraft(who:Identity,run:string,step:string,kind:DraftKind,body:string,files:string[]=[]){
    return this.command(who,'agent',cmd=>submitDraft(cmd,run,step,kind,body,files));
  }
  startAgentFile(who:Identity,run:string,step:string,name:string){return this.command(who,'agent',cmd=>startFile(cmd,run,step,name));}
  // The address of an upload has a secret and no sign-in. The agent must still be an agent with this ticket.
  agentUpload(secret:string){return findUpload(this.pool,secret);}
  putAgentFile(u:AgentUpload,bytes:Buffer){return this.command({tenant:u.tenant,actor:u.agent},'agent',cmd=>putFile(cmd,u.run,u.id,bytes));}
  agentDraftFile(who:Identity,run:string,id:string){return this.command(who,'manager',cmd=>draftFile(cmd,run,id));}
  agentDrafts(who:Identity){return this.command(who,'manager',agentDrafts);}
  // The only way out for the words of an agent. A manager sends them, and the job stays with the agent.
  reviewDraft(who:Identity,run:string,id:string,action:ReviewAction,text:string){
    return this.command(who,'manager',cmd=>reviewDraft(cmd,run,id,action,text,async d=>{
      if(d.kind==='message')return postForAgent(cmd,d);
      if(d.kind==='finish')return this.finishTask(cmd,d.agent,d.run,d.node,undefined,undefined,undefined,d.revision);
      return this.askQuestion(cmd,d.agent,d.run,d.node,d.id,d.words,d.kind==='confirmation',d.revision);
    }));
  }
  agentConnectionEnded(who:Identity,actor:string){
    return this.command(who,'designer',cmd=>record(cmd,{definition:'Workspace membership',revision:1},'agent.connection_ended',JSON.stringify({actor})));
  }
  // Settings shows the connections of the agents. The account side has them, so the web host asks here first.
  agentsOf(who:Identity){
    return this.command(who,'designer',async({db})=>(await db.query("SELECT actor FROM kernel.memberships WHERE tenant=$1 AND role='agent' ORDER BY actor",[who.tenant])).rows.map(r=>r.actor as string));
  }

  async searchWork(who:Identity,role:'initiator'|'provider'|'designer'|'manager',term:string){
    return this.command(who,role,async({db})=>{
      const sources={
        initiator:`SELECT 'Service' AS kind,l.definition AS title,l.definition AS target,l.definition AS keywords,NULL::timestamptz AS submitted FROM
          (SELECT DISTINCT ON (definition) definition,graph FROM kernel.versions WHERE tenant=$1 ORDER BY definition,version DESC) l
          WHERE kernel.service_available($1,l.definition,$2) AND NOT EXISTS(SELECT FROM jsonb_array_elements(l.graph->'nodes') n WHERE n->>'type'='approval' AND n->>'assignment' IS NULL AND n->>'assignee'=$2)
          UNION ALL SELECT CASE kind WHEN 'asset' THEN 'Equipment' WHEN 'place' THEN 'Location' ELSE 'Workspace record' END,title,id::text,reference||' '||title,NULL
            FROM kernel.directory_records WHERE tenant=$1 AND NOT archived AND (custodian IS NULL OR custodian=$2)
          UNION ALL SELECT 'Workspace record',r.title,r.id::text,$3,NULL FROM kernel.noun_items i
            JOIN kernel.directory_records r USING(tenant,id) JOIN kernel.noun_types t ON t.tenant=i.tenant AND t.id=i.type_id
            JOIN kernel.noun_schemas s ON (s.tenant,s.type_id,s.version)=(t.tenant,t.id,t.revision)
            WHERE i.tenant=$1 AND NOT r.archived AND (r.custodian IS NULL OR r.custodian=$2) AND
            (jsonb_to_tsvector('simple',i.properties-ARRAY(SELECT f->>'key' FROM jsonb_array_elements(s.fields) f
              WHERE f->>'restricted'='true'),'["string"]') @@ plainto_tsquery('simple',$3) OR strpos(lower(t.title),lower($3))>0)
          UNION ALL SELECT 'My request',coalesce(subject,definition),run::text,concat_ws(' ',subject,definition,run),queued_at FROM kernel.runs WHERE tenant=$1 AND (started_by=$2 OR requested_for=$2)`,
        provider:`SELECT 'Assigned task' AS kind,coalesce(r.subject,r.definition) AS title,r.run::text AS target,concat_ws(' ',r.run,r.subject,r.definition,t.instructions) AS keywords
          FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) WHERE t.tenant=$1 AND t.assignee=$2 AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL
          UNION ALL SELECT 'Team task',concat_ws(' / ',q.definition,q.team,left(q.run::text,8)),q.run::text,concat_ws(' ',q.definition,q.team,q.run)
          FROM (${unclaimedWork}) q
          UNION ALL SELECT 'Person',p.name,p.actor,p.name FROM kernel.people p WHERE p.tenant=$1
            AND (p.actor LIKE 'person:%' OR EXISTS(SELECT FROM kernel.memberships ms WHERE (ms.tenant,ms.actor)=(p.tenant,p.actor) AND ms.role<>'worker'))
          UNION ALL SELECT CASE d.kind WHEN 'asset' THEN 'Equipment' ELSE 'Location' END,d.title,d.id::text,d.reference||' '||d.title
            FROM kernel.directory_records d WHERE d.tenant=$1 AND d.kind IN ('asset','place') AND NOT d.archived AND (d.custodian IS NULL OR d.custodian=$2)`,
        manager:`SELECT 'Assignment' AS kind,coalesce(r.subject,r.definition) AS title,r.run::text AS target,concat_ws(' ',r.run,r.subject,r.definition) AS keywords
          FROM kernel.runs r JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node)
          WHERE r.tenant=$1 AND r.state='waiting' AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND $2::text IS NOT NULL`,
        designer:`SELECT 'Workflow' AS kind,definition AS title,definition AS target,definition AS keywords FROM kernel.service_directory WHERE tenant=$1 AND NOT managed AND $2::text IS NOT NULL
          UNION ALL SELECT 'Member',p.name,p.actor,p.name FROM kernel.people p WHERE p.tenant=$1 AND p.actor<>$2
            AND NOT EXISTS(SELECT FROM kernel.memberships ms WHERE (ms.tenant,ms.actor)=(p.tenant,p.actor) AND ms.role IN ('designer','worker'))
          UNION ALL SELECT 'Execution',r.definition||' / '||left(r.run::text,8),r.run::text,r.run::text FROM kernel.runs r
            WHERE r.tenant=$1 AND length($3)>=8`
      };
      // A repeated service name can fill every result slot with historical requests.
      const order=role==='initiator'
        ? `(kind='My request'),kind,title,submitted DESC,target`
        : 'kind,title,target';
      // A worker searches five kinds of things. Each kind keeps some room in the result.
      if(role==='provider')return (await db.query(`SELECT kind,title,target,code FROM (
          SELECT s.*,lower(title)=lower($3) AS exact,(SELECT d.reference FROM kernel.directory_records d WHERE d.tenant=$1 AND s.kind IN ('Equipment','Location') AND d.id::text=s.target) AS code,
            row_number() OVER(PARTITION BY kind ORDER BY (lower(title)=lower($3)) DESC,title,target) AS pos
          FROM (SELECT DISTINCT * FROM (${sources.provider}) a WHERE strpos(lower(keywords),lower($3))>0) s) ranked
        WHERE pos<=5 ORDER BY exact DESC,kind,pos`,[who.tenant,who.actor,term])).rows;
      return (await db.query(`SELECT kind,title,target FROM (SELECT DISTINCT kind,title,target,lower(title)=lower($3) AS exact`+
        (role==='initiator'?',submitted':'')+` FROM (`+sources[role]+`) s
        WHERE strpos(lower(keywords),lower($3))>0) matches ORDER BY exact DESC,`+order+' LIMIT 12',[who.tenant,who.actor,term])).rows;
    });
  }

  auditTable(who:Identity,search:string,page:number,filter:AuditFilter){
    return this.command(who,'designer',async cmd=>{
      const found=await auditTable(cmd,search,page,filter);
      await record(cmd,{definition:'Audit history',revision:1},'audit.page_viewed',JSON.stringify({count:found.rows.length,first:found.rows[0]?.seq,last:found.rows.at(-1)?.seq}));
      return found;
    });
  }
  async auditPage(who:Identity,search:string,before:string|null,exportPage=false,filter:AuditFilter={}){
    return this.command(who,'designer',async cmd=>{
      const found=await auditRows(cmd,search,before,filter),rows=found.slice(0,50);
      await record(cmd,{definition:'Audit history',revision:1},exportPage?'audit.exported':'audit.page_viewed',
        JSON.stringify({count:rows.length,first:rows[0]?.seq,last:rows.at(-1)?.seq}));
      return {rows,next:found.length>50?rows[49].seq:null};
    });
  }

  async inspect(who: Identity, run: string) {
    return this.command(who, 'designer', async cmd => {
      const {db}=cmd;
      const result = await db.query<RunView>(`SELECT run,definition,version,node,state,outcome,facts FROM kernel.runs
        WHERE tenant=$1 AND run=$2 FOR SHARE`, [who.tenant, run]);
      if (!result.rowCount) throw new Error('Run unavailable');
      // Concurrent tabs inspecting the same history share a single access event for that snapshot.
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,95))',[JSON.stringify([who.tenant,who.actor,run])]);
      const history = await db.query<HistoryEntry>(`SELECT seq,event,actor,authority,node,cause,occurred_at FROM kernel.events
        WHERE tenant=$1 AND run=$2 AND event<>'audit.execution_viewed' ORDER BY seq`,[who.tenant,run]);
      const snapshot=history.rows.at(-1)?.seq??'0';
      const recent=await db.query(`SELECT FROM kernel.events WHERE tenant=$1 AND run=$2 AND actor=$3
        AND event='audit.execution_viewed' AND cause=$4 AND occurred_at>now()-interval '15 minutes' LIMIT 1`,[who.tenant,run,who.actor,snapshot]);
      if(!recent.rowCount)await record(cmd,{definition:result.rows[0].definition,revision:result.rows[0].version,run},'audit.execution_viewed',snapshot);
      return { ...result.rows[0], history: history.rows };
    });
  }
}
