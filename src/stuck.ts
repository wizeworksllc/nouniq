import type {PoolClient} from 'pg';
import type {Identity} from './kernel.ts';
import {taskOpenedAt} from './task-page.ts';

// A request is stuck when nothing can move until a person acts, and that person has had a fair chance.
// The rule uses only recorded facts: deadlines, owners, open questions and blocked systems.
export type StuckReason='decide'|'blocked'|'no_approver'|'nobody'|'late'|'question'|'decision'|'unclaimed';
export type OpenRow={run:string;node:string;kind:string|null;title:string;definition:string;request_type:string|null;requester:string|null;requester_id:string|null;
  assignee:string|null;assignee_name:string|null;team:string|null;team_name:string|null;triage:boolean|null;assignment_revision:number|null;
  queued_at:string;opened_at:string|null;due_at:string|null;escalated_at:string|null;wake_at:string|null;waiting_signal:string|null;children:boolean;parent_title:string|null;
  since:string;reason:StuckReason|null;problem:string|null;question_id:string|null;question:string|null;reminded:boolean|null;priority:number;priority_revision:number};
export type StuckRow=OpenRow&{reason:StuckReason};
// Every open request, with the reason when it is stuck. $1 is the workspace and $2 is the manager who looks.
export const openWork=`SELECT s.*,CASE reason WHEN 'late' THEN due_at WHEN 'question' THEN asked_at WHEN 'blocked' THEN queued_at ELSE coalesce(opened_at,queued_at) END AS since FROM (
  SELECT w.*,CASE
    WHEN kind='approval' AND assignee=$2 THEN 'decide'
    WHEN blocked_reason IS NOT NULL OR delivery='blocked' THEN 'blocked'
    WHEN kind='approval' AND assignee IS NULL THEN 'no_approver'
    WHEN kind='humanTask' AND assignee IS NULL AND team IS NULL THEN 'nobody'
    WHEN question_id IS NULL AND due_at<now() THEN 'late'
    WHEN question_id IS NOT NULL AND asked_at<now()-interval '1 day' THEN 'question'
    WHEN kind='approval' AND opened_at<now()-interval '1 day' THEN 'decision'
    WHEN kind='humanTask' AND assignee IS NULL AND opened_at<now()-interval '1 day' THEN 'unclaimed' END AS reason
  FROM (SELECT r.run,r.node,r.definition,r.request_type,r.priority,r.priority_revision,coalesce(r.subject,r.definition) AS title,r.queued_at,r.blocked_reason,t.kind,t.assignee,p.name AS assignee_name,
      t.team::text,g.name AS team_name,t.assignment_revision,t.due_at,t.escalated_at,${taskOpenedAt},d.state AS delivery,coalesce(r.blocked_reason,d.problem) AS problem,
      CASE WHEN t.kind='humanTask' THEN kernel.triage_step(t.tenant,t.run,t.node) END AS triage,r.wake_at,r.waiting_signal,
      EXISTS(SELECT FROM kernel.runs k WHERE (k.tenant,k.parent,k.parent_node)=(r.tenant,r.run,r.node)) AS children,
      (SELECT coalesce(up.subject,up.definition) FROM kernel.runs up WHERE (up.tenant,up.run)=(r.tenant,r.parent)) AS parent_title,
      CASE WHEN r.started_by LIKE 'portal:%' THEN 'A customer' ELSE asker.name END AS requester,CASE WHEN asker.actor IS NOT NULL THEN coalesce(r.requested_for,r.started_by) END AS requester_id,
      c.id AS question_id,c.question,c.asked_at,c.reminded_at IS NOT NULL AS reminded
    FROM kernel.runs r
    LEFT JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node) AND t.completed_by IS NULL AND t.cancelled_at IS NULL
    LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(t.tenant,t.assignee) LEFT JOIN kernel.teams g ON (g.tenant,g.id)=(t.tenant,t.team)
    LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(r.tenant,coalesce(r.requested_for,r.started_by))
    LEFT JOIN kernel.deliveries d ON (d.tenant,d.run,d.node)=(r.tenant,r.run,r.node)
    LEFT JOIN kernel.clarifications c ON (c.tenant,c.run,c.node)=(r.tenant,r.run,r.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL
    WHERE r.tenant=$1 AND r.state IN ('ready','waiting')) w) s`;
const stuckWork=openWork+' WHERE reason IS NOT NULL';
// A person who wants to stop a request also waits for a manager.
const wantsToStop="SELECT w.run FROM kernel.withdrawals w JOIN kernel.runs r USING(tenant,run) WHERE w.tenant=$1 AND w.state='pending' AND r.state IN ('ready','waiting')";
export async function openCount(db:PoolClient,tenant:string):Promise<number>{
  return (await db.query("SELECT count(*)::int AS n FROM kernel.runs WHERE tenant=$1 AND state IN ('ready','waiting')",[tenant])).rows[0].n;
}
export async function stuckCount(db:PoolClient,who:Identity):Promise<number>{
  return (await db.query(`SELECT count(*)::int AS n FROM (SELECT run FROM (${stuckWork}) x UNION ${wantsToStop}) y`,[who.tenant,who.actor])).rows[0].n;
}
export async function stuckList(db:PoolClient,who:Identity){
  const rows=(await db.query<StuckRow>(`SELECT * FROM (${stuckWork}) x ORDER BY (reason='decide') DESC,since,run LIMIT 100`,[who.tenant,who.actor])).rows;
  const stops=(await db.query(`SELECT count(*)::int AS n FROM (${wantsToStop}) y`,[who.tenant])).rows[0].n as number;
  return {rows,stops,open:await openCount(db,who.tenant),total:await stuckCount(db,who)};
}
