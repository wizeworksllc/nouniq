import type {PoolClient} from 'pg';
import type {Identity} from './kernel.ts';
import {recordKinds} from './lookups.ts';
import {readPaths} from './request-path.ts';
export const taskOpenedAt=`(SELECT min(e.occurred_at) FROM kernel.events e WHERE (e.tenant,e.run,e.node)=(t.tenant,t.run,t.node)
  AND e.event IN ('task.opened','task.unrouted','approval.requested','task.queued','approval.unrouted')) AS opened_at`;
// Signed starts can serve other business processes. Only surface this action for monitored work.
export const monitoredTask=`r.parent IS NULL AND r.command LIKE '@source/%' AND EXISTS (
  SELECT FROM kernel.versions v WHERE (v.tenant,v.definition,v.version)=(r.tenant,r.definition,r.version)
    AND v.graph->'nodes' @> '[{"type":"signal"}]'::jsonb)`;
const assignedDetails=`SELECT (SELECT jsonb_build_object('minutes',e.minutes,'revision',e.revision)
      FROM kernel.task_effort e WHERE (e.tenant,e.run,e.node,e.assignment_revision,e.actor)=
      (t.tenant,t.run,t.node,t.assignment_revision,t.assignee)) AS effort,r.run,r.priority,r.request_type,t.confirmation_required,
      CASE WHEN ${monitoredTask} THEN COALESCE((SELECT w.state FROM kernel.withdrawals w
        WHERE w.tenant=r.tenant AND w.run=r.run AND w.false_alarm ORDER BY w.requested_at DESC LIMIT 1),'available') END AS alert_review,
      EXISTS(SELECT FROM kernel.provisioning job WHERE (job.tenant,job.run,job.node)=(t.tenant,t.run,t.node) AND job.state='manual') AS manual_access,
      EXISTS(SELECT FROM kernel.equipment_returns er JOIN kernel.equipment_loans l ON (l.tenant,l.id)=(er.tenant,er.loan)
        WHERE (er.tenant,er.run)=(t.tenant,t.run) AND l.returned_at IS NULL) AS return_pending,t.node,(SELECT jsonb_strip_nulls(jsonb_build_object('run',f.effect_run,'node',f.node,'kind',f.kind,'workflow',source.definition,
        'receipt',d.receipt,'delivery',d.id,'group',p.group_id,'member',p.object_id))
        FROM kernel.withdrawal_followups f JOIN kernel.runs source ON (source.tenant,source.run)=(f.tenant,f.effect_run)
        LEFT JOIN kernel.deliveries d ON f.kind='receipt' AND (d.tenant,d.run,d.node)=(f.tenant,f.effect_run,f.node)
        LEFT JOIN kernel.provisioning p ON f.kind='directory membership' AND (p.tenant,p.run,p.node)=(f.tenant,f.effect_run,f.node)
        WHERE (f.tenant,f.run)=(t.tenant,t.run)) AS reconciliation,instructions,r.definition,r.queued_at,r.answers || COALESCE((SELECT s.responses FROM kernel.support_tickets s
          WHERE (s.tenant,s.run)=(r.tenant,r.run)),'[]'::jsonb) AS answers,(SELECT s.description FROM kernel.support_tickets s WHERE (s.tenant,s.run)=(r.tenant,r.run)) AS description,t.paused_remaining IS NOT NULL AS deadline_paused,t.due_at,t.escalated_at,
      r.subject,CASE WHEN r.started_by LIKE 'portal:%' THEN 'Support portal' ELSE p.name END AS requester,CASE WHEN r.started_by NOT LIKE 'portal:%' THEN coalesce(r.requested_for,r.started_by) END AS requester_id,(SELECT b.name FROM kernel.people b WHERE r.requested_for IS NOT NULL AND (b.tenant,b.actor)=(r.tenant,r.started_by)) AS asked_by,
      (SELECT g.name FROM kernel.teams g WHERE (g.tenant,g.id)=(t.tenant,t.team)) AS team_name,r.version,t.team,t.assignment_revision,${taskOpenedAt},
      COALESCE((SELECT jsonb_agg(jsonb_build_object('id',c.id,'question',c.question,'answer',c.answer,'confirmation',c.confirmation,'verdict',c.verdict,'reminded_at',c.reminded_at,'withdrawn_at',c.withdrawn_at,'asked_at',c.asked_at,'answered_at',c.answered_at) ORDER BY c.asked_at,c.id)
        FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node)), '[]'::jsonb) AS clarifications FROM kernel.tasks t
      JOIN kernel.runs r USING(tenant,run) LEFT JOIN kernel.people p ON p.tenant=r.tenant AND p.actor=coalesce(r.requested_for,r.started_by)
      WHERE t.tenant=$1 AND assignee=$2 AND kind='humanTask' AND completed_by IS NULL AND cancelled_at IS NULL`;
export async function assignedRows(db:PoolClient,who:Identity){
  return (await db.query(assignedDetails+' ORDER BY r.queued_at,run',[who.tenant,who.actor])).rows;
}
export async function assignedTicket(db:PoolClient,who:Identity,run:string){
  return (await db.query(assignedDetails+" AND t.run=$3 AND r.state='waiting' AND r.node=t.node",[who.tenant,who.actor,run])).rows[0];
}
export type QueueQuery={term:string;service:string;filter:string;order:string;zone:string;selected:string|null;page:number};
export async function assignedPage(db:PoolClient,who:Identity,q:QueueQuery){
  const order=q.order==='Do first'?'place,due_at NULLS LAST,priority DESC,run':q.order==='Highest priority'?'priority DESC,due_at NULLS LAST,run':q.order==='Service name'?'definition,run':q.order==='Oldest step'?'opened_at NULLS LAST,run':'due_at NULLS LAST,run';
  const opened=q.order==='Oldest step'?taskOpenedAt:'NULL::timestamptz AS opened_at';
  const result=await db.query(`WITH queue AS MATERIALIZED(
    SELECT q.*,CASE WHEN waiting THEN 2 WHEN overdue OR today THEN 0 ELSE 1 END AS place FROM (SELECT r.run,r.priority,r.definition,r.subject,CASE WHEN r.started_by LIKE 'portal:%' THEN 'Support portal' ELSE p.name END AS requester,t.instructions,t.due_at,${opened},
      t.due_at<=now() AS overdue,(t.due_at AT TIME ZONE $6)::date=(now() AT TIME ZONE $6)::date AS today,
      EXISTS(SELECT FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL) AS waiting
    FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(r.tenant,coalesce(r.requested_for,r.started_by))
    WHERE t.tenant=$1 AND t.assignee=$2 AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL) q
  ), matches AS MATERIALIZED(
    SELECT run,row_number() OVER(ORDER BY ${order}) AS pos FROM queue
    WHERE ($3='' OR strpos(lower(concat_ws(' ',subject,definition,instructions,requester,run)),lower($3))>0)
    AND ($4='' OR definition=$4) AND CASE $5 WHEN 'High or urgent' THEN priority>=2 WHEN 'Due today' THEN today WHEN 'Overdue' THEN overdue WHEN 'Awaiting reply' THEN waiting ELSE true END
  ), counts AS(SELECT count(*)::int AS matched FROM matches), bounds AS(
    SELECT matched,least(greatest(0,(matched-1)/10),coalesce((SELECT ((pos-1)/10)::int FROM matches WHERE run=$7::uuid),$8::int)) AS page FROM counts
  ), visible AS MATERIALIZED (SELECT m.run,m.pos FROM matches m,bounds b WHERE m.pos>b.page*10 AND m.pos<=b.page*10+10)
  SELECT b.matched,b.page,(SELECT count(*)::int FROM queue) AS total,
    (SELECT count(*)::int FROM queue WHERE today) AS today,(SELECT count(*)::int FROM queue WHERE place=0) AS now,(SELECT count(*)::int FROM queue WHERE waiting) AS waiting,
    (SELECT count(*)::int FROM queue WHERE overdue) AS overdue,ARRAY(SELECT DISTINCT definition FROM queue ORDER BY definition) AS services,
    coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY v.pos) FROM visible v CROSS JOIN LATERAL (${assignedDetails} AND t.run=v.run OFFSET 0) d),'[]'::jsonb) AS rows
  FROM bounds b`,[who.tenant,who.actor,q.term,q.service,q.filter,q.zone,q.selected,q.page]);
  const report=result.rows[0],runs=report.rows.map((r:{run:string})=>r.run);
  const paths=await readPaths(db,who.tenant,runs,who.actor,false),kinds=await recordKinds(db,who.tenant,runs);
  for(const row of report.rows){
    row.path=paths.get(row.run)??[];
    row.answers=row.answers?.map((a:{id:string})=>kinds.get(row.run)?.[a.id]?{...a,kind:kinds.get(row.run)![a.id]}:a);
  }
  return report;
}
