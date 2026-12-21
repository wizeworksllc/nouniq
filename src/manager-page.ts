import type {PoolClient} from 'pg';
import type {Identity} from './kernel.ts';
import {taskOpenedAt} from './task-page.ts';

export type OperationsQuery={
  term:string;owner:string;service:string;state:string;approvalTerm?:string;systemTerm?:string;
  assignmentPage:number;approvalPage:number;systemPage:number;
};

export const details=`SELECT r.run,r.priority,r.priority_revision,r.subject,r.parent,r.wake_at,
        CASE WHEN r.wake_at IS NOT NULL THEN (SELECT e.seq FROM kernel.events e WHERE e.tenant=r.tenant AND e.run=r.run AND e.node=r.node AND e.event IN ('timer.started','timer.rescheduled') ORDER BY seq DESC LIMIT 1) END::text AS timer_revision,
        r.node AS workflow_node,r.waiting_signal,r.blocked_reason,r.definition,r.state,r.closure_kind,r.outcome,r.queued_at,t.kind,d.state AS delivery,${taskOpenedAt},
        EXISTS(SELECT FROM kernel.provisioning x WHERE (x.tenant,x.run,x.node)=(r.tenant,r.run,r.node) AND x.state IN ('queued','sending')) AS verifying_access,
        EXISTS(SELECT FROM kernel.provisioning job JOIN kernel.workspaces w USING(tenant)
          WHERE (job.tenant,job.run,job.node)=(r.tenant,r.run,r.node) AND job.state='queued' AND w.directory_paused) AS directory_waiting,
        EXISTS(SELECT FROM kernel.runs c WHERE (c.tenant,c.parent,c.parent_node)=(r.tenant,r.run,r.node) AND r.state='waiting') AS waiting_children,
        COALESCE(p.name,g.name,CASE WHEN t.voting IS NOT NULL THEN 'Additional manager needed' WHEN t.kind='approval' THEN 'Reporting manager needed' ELSE 'Awaiting assignment' END) AS assignee,
        CASE WHEN t.kind='humanTask' THEN kernel.triage_step(t.tenant,t.run,t.node) END AS triage,
        (SELECT g.name FROM kernel.approval_groups g WHERE (g.tenant,g.id)=(t.tenant,t.approval_group)) AS group_name,
        t.voting,(SELECT count(*)::int FROM jsonb_each_text(t.ballots)) AS cast_count,
        (SELECT count(*)::int FROM jsonb_each_text(t.ballots) WHERE value='approved') AS yes_count,
        t.required_skills,t.team,t.kind IS NOT NULL AND t.assignee IS NULL AS unassigned,t.kind='approval' AND t.assignee IS NULL AS missing_manager,t.team IS NOT NULL AND t.assignee IS NULL AS queued_team,COALESCE(t.assignee,t.team::text,'unrouted') AS assignee_id,t.paused_remaining IS NOT NULL AS deadline_paused,t.due_at,t.escalated_at,t.deadline_policy ? 'onTimeout' AS auto_decline,t.assignment_revision,t.coverage_id,t.assignee=$2 AND kernel.coverage_valid(t.tenant,t.coverage_id) AS mine,t.node,t.instructions,
        CASE WHEN (t.assignee=$2 AND t.kind='approval' AND kernel.coverage_valid(t.tenant,t.coverage_id) OR r.subject IS NOT NULL AND (t.assignee IS NULL OR r.started_by LIKE 'portal:%')) THEN (
          SELECT coalesce(jsonb_agg(answer ORDER BY pos),'[]'::jsonb) FROM jsonb_array_elements(
            r.answers || COALESCE((SELECT s.responses FROM kernel.support_tickets s
              WHERE (s.tenant,s.run)=(r.tenant,r.run)),'[]'::jsonb)
          ) WITH ORDINALITY a(answer,pos) WHERE NOT (answer @> '{"providerOnly":true}'::jsonb)
        ) END AS answers,
        EXISTS(SELECT 1 FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(r.tenant,r.run,r.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL) AS needs_reply FROM kernel.runs r
        LEFT JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node) AND t.completed_by IS NULL AND t.cancelled_at IS NULL
        LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(t.tenant,t.assignee)
        LEFT JOIN kernel.teams g ON (g.tenant,g.id)=(t.tenant,t.team)
        LEFT JOIN kernel.deliveries d ON (d.tenant,d.run,d.node)=(r.tenant,r.run,r.node)
        WHERE r.tenant=$1`;

export async function operationRows(db:PoolClient,who:Identity){
  return (await db.query(details+' ORDER BY r.queued_at DESC',[who.tenant,who.actor])).rows;
}

export async function managerPage(db:PoolClient,who:Identity,q:OperationsQuery){
  // Workload totals use all open assignments. Only visible records need answers, external state and handoff details.
  const result=await db.query(`WITH human AS MATERIALIZED(
    SELECT r.run,r.subject,r.definition,r.priority,r.queued_at,t.node,t.instructions,t.escalated_at,t.kind,t.assignee,t.coverage_id,
      coalesce(t.assignee,t.team::text,'unrouted') AS owner,
      coalesce(p.name,g.name,CASE WHEN t.kind='approval' THEN 'Reporting manager needed' ELSE 'Awaiting assignment' END) AS owner_name,
      ${taskOpenedAt}
    FROM kernel.runs r JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node)
    LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(t.tenant,t.assignee)
    LEFT JOIN kernel.teams g ON (g.tenant,g.id)=(t.tenant,t.team)
    WHERE r.tenant=$1 AND r.state='waiting' AND t.completed_by IS NULL AND t.cancelled_at IS NULL
  ), assignments AS (
    SELECT run,row_number() OVER(ORDER BY (escalated_at IS NOT NULL) DESC,priority DESC,opened_at NULLS LAST,run) AS pos
    FROM human h WHERE ($3='' OR strpos(lower(concat_ws(' ',run,subject,definition,instructions)),lower($3))>0)
      AND ($4='' OR owner=$4) AND ($5='' OR definition=$5) AND CASE $6
        WHEN 'approval' THEN kind='approval' WHEN 'escalated' THEN escalated_at IS NOT NULL
        WHEN 'reply' THEN EXISTS(SELECT FROM kernel.clarifications c WHERE c.tenant=$1 AND (c.run,c.node)=(h.run,h.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL)
        ELSE true END
  ), approvals AS (
    SELECT run,row_number() OVER(ORDER BY queued_at DESC,run) AS pos FROM human WHERE assignee=$2 AND kind='approval' AND kernel.coverage_valid($1,coverage_id)
      AND ($10='' OR strpos(lower(concat_ws(' ',run,subject,definition,instructions)),lower($10))>0)
  ), systems AS (
    SELECT r.run,row_number() OVER(ORDER BY r.queued_at DESC,r.run) AS pos FROM kernel.runs r
    WHERE r.tenant=$1 AND r.state='waiting' AND NOT EXISTS(SELECT FROM human h WHERE h.run=r.run)
      AND ($11='' OR strpos(lower(concat_ws(' ',r.run,r.subject,r.definition,r.waiting_signal)),lower($11))>0)
  ), recent AS (
    SELECT run,queued_at FROM kernel.runs WHERE tenant=$1 AND outcome IS NOT NULL ORDER BY queued_at DESC,run LIMIT 25
  ), ranked AS MATERIALIZED(
    SELECT 'assignments' AS bucket,run,pos FROM assignments UNION ALL SELECT 'approvals',run,pos FROM approvals
    UNION ALL SELECT 'systems',run,pos FROM systems UNION ALL SELECT 'outcomes',run,row_number() OVER(ORDER BY queued_at DESC,run) FROM recent
  ), pages AS (
    SELECT b.bucket,count(r.run)::int AS total,b.size,least(b.requested,greatest(count(r.run)::int-1,0)/b.size) AS page
    FROM (VALUES ('assignments',$7::int,10),('approvals',$8::int,10),('systems',$9::int,10),('outcomes',0,25)) b(bucket,requested,size)
    LEFT JOIN ranked r USING(bucket) GROUP BY b.bucket,b.size,b.requested
  ), visible AS MATERIALIZED(
    SELECT r.* FROM ranked r JOIN pages p USING(bucket) WHERE r.pos BETWEEN p.page*p.size+1 AND (p.page+1)*p.size
  ), records AS MATERIALIZED(
    SELECT d.* FROM (SELECT DISTINCT run FROM visible) v CROSS JOIN LATERAL (${details} AND r.run=v.run OFFSET 0) d
  ), people AS (
    SELECT owner AS id,min(owner_name) AS name,count(*)::int AS count FROM human GROUP BY owner
  ), waits AS (
    SELECT definition AS service,node,(array_agg(instructions ORDER BY queued_at DESC,run))[1] AS name,
      min(opened_at) AS since,count(*)::int AS count FROM human WHERE opened_at IS NOT NULL
    GROUP BY definition,node ORDER BY since,definition,node LIMIT 4
  )
  SELECT jsonb_object_agg(bucket,jsonb_build_object('total',total,'page',page,'rows',coalesce((
    SELECT jsonb_agg(to_jsonb(d) ORDER BY v.pos) FROM visible v JOIN records d USING(run) WHERE v.bucket=p.bucket
  ),'[]'))) AS queues,
    (SELECT count(*)::int FROM human) AS total,
    (SELECT coalesce(jsonb_agg(to_jsonb(people) ORDER BY count DESC,name,id),'[]') FROM people) AS owners,
    ARRAY(SELECT DISTINCT definition FROM human ORDER BY definition) AS services,
    (SELECT coalesce(jsonb_agg(to_jsonb(waits) ORDER BY since,service,node),'[]') FROM waits) AS waits
  FROM pages p`,[who.tenant,who.actor,q.term,q.owner,q.service,q.state,q.assignmentPage,q.approvalPage,q.systemPage,q.approvalTerm??'',q.systemTerm??'']);
  return result.rows[0];
}
