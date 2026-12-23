import {InvalidPublication,record,type Command} from './kernel.ts';
import {backups} from './retention.ts';
import {serviceReadiness} from './service-routing.ts';

// The pages of an administrator. Each number comes from the records. A page shows nothing that the app does not know.
export type Service={id:string;definition:string;retired:boolean;child_only:boolean;audience:string|null;hours:string;review_on:string|null;revision:number;targets:unknown;version:number|null;owner:string|null;issues:string[]};
export type WorkflowRow=Service&{draft:number;changed:boolean;summary:string;asked:number;open:number};
export const noOwner='Choose an owner team or republish with a responsible administrator';

export async function workflowList(cmd:Command):Promise<WorkflowRow[]>{
  const {db,who}=cmd,services=await serviceReadiness(cmd) as Service[];
  const facts=(await db.query(`SELECT d.definition,d.revision AS draft,d.graph IS DISTINCT FROM v.graph AS changed,
      coalesce((SELECT n->>'summary' FROM jsonb_array_elements(d.graph->'nodes') n WHERE n->>'type'='start'),'') AS summary,
      coalesce(r.asked,0) AS asked,coalesce(r.open,0) AS open
    FROM kernel.drafts d LEFT JOIN LATERAL (SELECT graph FROM kernel.versions v WHERE (v.tenant,v.definition)=(d.tenant,d.definition) ORDER BY version DESC LIMIT 1) v ON true
    LEFT JOIN (SELECT definition,count(*) FILTER(WHERE queued_at>now()-interval '90 days')::int AS asked,
        count(*) FILTER(WHERE state IN ('ready','waiting'))::int AS open FROM kernel.runs WHERE tenant=$1 GROUP BY definition) r ON r.definition=d.definition
    WHERE d.tenant=$1`,[who.tenant])).rows;
  return services.map(s=>({...s,...facts.find(f=>f.definition===s.definition)}));
}
// A service without an owner stays without help. An administrator can take it with one click.
export async function ownService(cmd:Command,id:string,revision:number){
  const saved=(await cmd.db.query(`UPDATE kernel.service_directory SET responsible=$4,revision=revision+1
    WHERE tenant=$1 AND id=$2 AND revision=$3 AND NOT managed RETURNING definition,revision`,[cmd.who.tenant,id,revision,cmd.who.actor])).rows[0];
  if(!saved)throw new InvalidPublication('The service changed. Reload the page and try again.');
  await record(cmd,saved,'service.owner_changed',JSON.stringify({actor:cmd.who.actor}));
  return {revision:saved.revision as number};
}

export type Asks={approvals:number;held:number;mail:number;receipts:number;stopped:number;schedules:number;files:number;paused:boolean;
  webhooks:{connection:string;definition:string;count:number}[];services:{id:string;definition:string;issue:string}[];backup:'none'|'late'|'failed'|'fine'};
export type Settings={asks:Asks;facts:{people:number;workers:number;managers:number;administrators:number;suspended:number;invites:number;teams:number;covers:number;
  live:number;types:number;schedules:number;mapped:number;connections:number;mail:number;emails:string[]|null;topics:number|null;keeps:number;backupHours:number|null;latest:string|null}};
export async function settingsPage(cmd:Command):Promise<Settings>{
  const {db,who}=cmd,services=(await serviceReadiness(cmd) as Service[]).filter(s=>!s.retired&&s.version!==null);
  const n=(await db.query(`SELECT
    (SELECT count(*)::int FROM kernel.tasks WHERE tenant=$1 AND kind='approval' AND assignee IS NULL AND completed_by IS NULL AND cancelled_at IS NULL) AS approvals,
    (SELECT count(*)::int FROM kernel.mail_reviews WHERE tenant=$1 AND state='held') AS held,
    (SELECT count(*)::int FROM kernel.mail WHERE tenant=$1 AND state='blocked') AS mail_blocked,
    (SELECT count(*)::int FROM kernel.deliveries WHERE tenant=$1 AND state='blocked') AS receipts,
    (SELECT count(*)::int FROM kernel.runs WHERE tenant=$1 AND state IN ('ready','waiting') AND blocked_reason IS NOT NULL) AS stopped,
    (SELECT count(*)::int FROM kernel.schedules WHERE tenant=$1 AND state='blocked') AS schedules_blocked,
    (SELECT count(*)::int FROM kernel.attachments WHERE tenant=$1 AND quarantined) AS files,
    (SELECT directory_paused FROM kernel.workspaces WHERE tenant=$1) AS paused,
    (SELECT count(*)::int FROM kernel.people p WHERE p.tenant=$1 AND NOT EXISTS(SELECT FROM kernel.memberships m WHERE (m.tenant,m.actor)=(p.tenant,p.actor) AND m.role='worker')) AS people,
    (SELECT count(*)::int FROM kernel.memberships WHERE tenant=$1 AND role='provider') AS workers,
    (SELECT count(*)::int FROM kernel.memberships WHERE tenant=$1 AND role='manager') AS managers,
    (SELECT count(*)::int FROM kernel.memberships WHERE tenant=$1 AND role='designer') AS administrators,
    (SELECT count(*)::int FROM kernel.member_access WHERE tenant=$1 AND suspended) AS suspended,
    (SELECT count(*)::int FROM kernel.invites WHERE tenant=$1 AND redeemed_by IS NULL AND revoked_at IS NULL AND expires_at>now()) AS invites,
    (SELECT domains FROM kernel.email_rules WHERE tenant=$1 AND enabled) AS emails,
    (SELECT count(*)::int FROM kernel.teams WHERE tenant=$1) AS teams,
    (SELECT count(*)::int FROM kernel.approval_coverage WHERE tenant=$1 AND cancelled_at IS NULL AND starts_at<=now() AND ends_at>now()) AS covers,
    (SELECT count(*)::int FROM kernel.noun_types WHERE tenant=$1) AS types,
    (SELECT count(*)::int FROM kernel.schedules WHERE tenant=$1 AND state='active') AS schedules,
    (SELECT count(*)::int FROM kernel.entra_members WHERE tenant=$1) AS mapped,
    (SELECT count(*)::int FROM kernel.webhook_subscriptions WHERE tenant=$1 AND enabled) AS connections,
    (SELECT count(*)::int FROM kernel.mail WHERE tenant=$1 AND state='sent' AND sent_at>now()-interval '7 days') AS mail,
    (SELECT (SELECT count(*)::int FROM jsonb_array_elements(p.forms) f WHERE f->>'off' IS NULL) FROM kernel.support_portals p WHERE tenant=$1 AND enabled) AS topics,
    (SELECT num_nonnulls(file_days,draft_days,message_days) FROM kernel.retention_policies WHERE tenant=$1) AS keeps`,[who.tenant])).rows[0];
  const webhooks=(await db.query(`SELECT s.connection,s.definition,count(*)::int AS count FROM kernel.webhook_deliveries j JOIN kernel.webhook_subscriptions s ON (s.tenant,s.id)=(j.tenant,j.subscription)
    WHERE j.tenant=$1 AND j.state='blocked' GROUP BY 1,2 ORDER BY 1,2`,[who.tenant])).rows;
  const copy=(await backups(cmd,0)).schedule;
  return {asks:{approvals:n.approvals,held:n.held,mail:n.mail_blocked,receipts:n.receipts,stopped:n.stopped,schedules:n.schedules_blocked,files:n.files,paused:!!n.paused&&n.mapped>0,webhooks,
      services:services.filter(s=>s.issues.length).map(s=>({id:s.id,definition:s.definition,issue:s.issues[0]})),
      backup:!copy?'none':copy.failed&&(!copy.latest||new Date(copy.failed)>new Date(copy.latest))?'failed':copy.overdue?'late':'fine'},
    facts:{people:n.people,workers:n.workers,managers:n.managers,administrators:n.administrators,suspended:n.suspended,invites:n.invites,teams:n.teams,covers:n.covers,live:services.filter(s=>!s.child_only).length,
      types:n.types,schedules:n.schedules,mapped:n.mapped,connections:n.connections,mail:n.mail,emails:n.emails,topics:n.topics,keeps:n.keeps??0,backupHours:copy?.hours??null,latest:copy?.latest??null}};
}

export type AccessRow={actor:string;name:string;teams:string[];roles:string[];suspended:boolean;revision:number;protected:boolean;me:boolean;last:string|null};
export type AccessPage={rows:AccessRow[];total:number;matched:number;page:number;size:number};
const size=25;
export async function accessPage({db,who}:Command,term:string,page:number,role=''):Promise<AccessPage>{
  const from=`FROM kernel.people p LEFT JOIN kernel.member_access a USING(tenant,actor)
    LEFT JOIN LATERAL (SELECT coalesce(array_agg(m.role ORDER BY m.role),'{}') AS roles FROM kernel.memberships m WHERE (m.tenant,m.actor)=(p.tenant,p.actor)) m ON true
    LEFT JOIN LATERAL (SELECT coalesce(array_agg(g.name ORDER BY g.name),'{}') AS teams FROM kernel.team_members tm JOIN kernel.teams g ON (g.tenant,g.id)=(tm.tenant,tm.team)
      WHERE (tm.tenant,tm.actor)=(p.tenant,p.actor)) g ON true
    WHERE p.tenant=$1 AND NOT 'worker'=ANY(m.roles) AND (cardinality(m.roles)>0 OR a.suspended)`,only=`AND ($5='' OR $5=ANY(m.roles) OR $5='removed' AND coalesce(a.suspended,false))`;
  const total=(await db.query(`SELECT count(*)::int AS total,count(*) FILTER(WHERE ($2='' OR strpos(lower(p.name||' '||array_to_string(g.teams,' ')),lower($2))>0) ${only.replaceAll('$5','$3')})::int AS matched `+from,[who.tenant,term,role])).rows[0];
  const at=Math.min(page,Math.max(0,Math.ceil(total.matched/size)-1));
  const rows=(await db.query(`SELECT p.actor,p.name,g.teams,m.roles,coalesce(a.suspended,false) AS suspended,coalesce(a.revision,0) AS revision,
      p.actor=$3 OR 'designer'=ANY(m.roles) AS protected,p.actor=$3 AS me,
      (SELECT to_json(e.occurred_at)#>>'{}' FROM kernel.events e WHERE (e.tenant,e.actor)=(p.tenant,p.actor) ORDER BY e.seq DESC LIMIT 1) AS last `+from+`
      AND ($2='' OR strpos(lower(p.name||' '||array_to_string(g.teams,' ')),lower($2))>0) ${only} ORDER BY (p.actor=$3) DESC,p.name,p.actor LIMIT ${size} OFFSET $4`,[who.tenant,term,who.actor,at*size,role])).rows;
  return {rows,...total,page:at,size};
}
// Names for the fields where an administrator picks a person or a team.
export type Names={people:{actor:string;name:string;roles:string[]}[];teams:{id:string;name:string}[];services:string[]};
export async function adminNames({db,who}:Command):Promise<Names>{
  const people=(await db.query(`SELECT p.actor,p.name,array_agg(m.role ORDER BY m.role) AS roles FROM kernel.people p JOIN kernel.memberships m USING(tenant,actor)
    WHERE p.tenant=$1 AND m.role<>'worker' GROUP BY p.actor,p.name ORDER BY p.name,p.actor`,[who.tenant])).rows;
  const teams=(await db.query('SELECT id::text,name FROM kernel.teams WHERE tenant=$1 ORDER BY name',[who.tenant])).rows;
  const services=(await db.query('SELECT definition FROM kernel.service_directory WHERE tenant=$1 AND NOT managed AND NOT retired ORDER BY definition',[who.tenant])).rows.map(r=>r.definition as string);
  return {people,teams,services};
}

// The audit log. A person picks a kind, a person and a number of days. Reading this list is also in the list.
const starts=(...names:string[])=>`e.event ~ '^(${names.join('|')})\\.'`;
export const auditKinds={
  changes:`e.authority<>'worker' AND NOT ${starts('audit')}`,
  people:`(${starts('person','membership','invitation','team','reporting_line','approval_group','identity')} OR e.event='agent.connection_ended' OR e.event='provider.limits_changed')`,
  workflows:starts('draft','version','service','workflow','template','schedule'),
  settings:`e.run IS NULL AND ${starts('retention','portal','webhook','backup','directory','noun','mail','email')}`,
  requests:`e.run IS NOT NULL AND NOT ${starts('audit')}`,
  looks:starts('audit'),
  all:'true'
} as const;
export type AuditKind=keyof typeof auditKinds;
export const isAuditKind=(v:unknown):v is AuditKind=>typeof v==='string'&&Object.hasOwn(auditKinds,v);
export type AuditRow={seq:string;occurred_at:string;event:string;actor:string;name:string|null;authority:string;definition:string;revision:number;number?:number|null;run:string|null;node:string|null;cause:string;about:string|null;team:string|null};
export type AuditFilter={kind?:AuditKind;person?:string;days?:number;event?:string};
export type AuditPage={rows:AuditRow[];matched:number;page:number;events:string[]};
export const auditSize=12;
const auditFrom=`FROM kernel.events e LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(e.tenant,e.actor)`;
// $1 workspace, $2 words, $3 before this number, $4 person, $5 days, $6 event
const auditWhere=(f:AuditFilter)=>`e.tenant=$1 AND ($3::bigint IS NULL OR e.seq<$3) AND ($2='' OR
      strpos(lower(concat_ws(' ',e.event,e.actor,p.name,e.definition,e.run::text,e.node,
        (SELECT x.name FROM kernel.people x WHERE x.tenant=e.tenant AND x.actor=CASE WHEN e.cause IS JSON OBJECT THEN e.cause::jsonb->>'actor' END))),lower($2))>0)
      AND ${auditKinds[f.kind??'all']} AND ($4='' OR e.actor=$4) AND ($5::int IS NULL OR e.occurred_at>now()-$5::int*interval '1 day') AND ($6='' OR e.event=$6)`;
export async function auditRows({db,who}:Command,search:string,before:string|null,f:AuditFilter={},limit=51,skip=0):Promise<AuditRow[]>{
  return (await db.query<AuditRow>(`SELECT e.seq,e.occurred_at,e.event,e.actor,p.name,e.authority,e.definition,e.revision,e.run,e.node,e.cause,
      (SELECT x.name FROM kernel.people x WHERE x.tenant=e.tenant AND x.actor=c.about) AS about,
      (SELECT g.name FROM kernel.teams g WHERE g.tenant=e.tenant AND g.id::text=c.team) AS team,
      (SELECT v.number FROM kernel.versions v WHERE e.event='version.published' AND (v.tenant,v.definition,v.version)=(e.tenant,e.definition,e.revision)) AS number
    ${auditFrom} LEFT JOIN LATERAL (SELECT CASE WHEN e.cause IS JSON OBJECT THEN e.cause::jsonb->>'actor' END AS about,CASE WHEN e.cause IS JSON OBJECT THEN e.cause::jsonb->>'team' END AS team) c ON true
    WHERE ${auditWhere(f)} ORDER BY e.seq DESC LIMIT $7 OFFSET $8`,[who.tenant,search,before,f.person??'',f.days??null,f.event??'',limit,skip])).rows;
}
// One page of the log, with the number of entries and the actions that the other filters leave.
export async function auditTable(cmd:Command,search:string,page:number,f:AuditFilter):Promise<AuditPage>{
  const args=(event:string)=>[cmd.who.tenant,search,null,f.person??'',f.days??null,event];
  const {matched}=(await cmd.db.query(`SELECT count(*)::int AS matched ${auditFrom} WHERE ${auditWhere(f)}`,args(f.event??''))).rows[0];
  const at=Math.min(page,Math.max(0,Math.ceil(matched/auditSize)-1));
  const events=(await cmd.db.query(`SELECT DISTINCT e.event ${auditFrom} WHERE ${auditWhere(f)} ORDER BY e.event`,args(''))).rows.map(r=>r.event as string);
  return {rows:await auditRows(cmd,search,null,f,auditSize,at*auditSize),matched,page:at,events};
}
