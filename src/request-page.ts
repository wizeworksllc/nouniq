import type {PoolClient} from 'pg';
import type {Identity} from './kernel.ts';
import {readPaths} from './request-path.ts';

// Only walk up from currently unanswered questions. Recheck ownership at every level.
export const replyTree=`WITH RECURSIVE awaiting(run,parent) AS (
  SELECT r.run,r.parent FROM kernel.clarifications c JOIN kernel.runs r USING(tenant,run,node)
  WHERE c.tenant=$1 AND c.answer IS NULL AND c.withdrawn_at IS NULL AND (r.started_by=$2 OR r.requested_for=$2) AND r.state='waiting'
  UNION
  SELECT r.run,r.parent FROM awaiting a JOIN kernel.runs r ON r.tenant=$1 AND r.run=a.parent
  WHERE (r.started_by=$2 OR r.requested_for=$2) AND r.state='waiting'
)`;
const latestUpdate=`(SELECT e.occurred_at FROM kernel.events e WHERE (e.tenant,e.run)=(r.tenant,r.run) AND e.event NOT IN ('attachment.download_authorized','audit.execution_viewed','request.duplicate_reviewed','request.rated','request.rating_removed') ORDER BY e.seq DESC LIMIT 1)`;
const details=`SELECT r.run,r.priority,r.subject,r.parent,
        CASE WHEN r.subject IS NOT NULL AND r.state IN ('ready','waiting') THEN
          (SELECT a->>'value' FROM jsonb_array_elements(r.answers) a WHERE a->>'id'='context' LIMIT 1) END AS context_record,${latestUpdate} AS updated_at,r.wake_at,r.waiting_signal,r.blocked_reason,r.definition,r.state,r.closure_kind,r.outcome,r.queued_at,t.kind,d.state AS delivery,
        EXISTS(SELECT FROM kernel.provisioning p WHERE (p.tenant,p.run,p.node)=(r.tenant,r.run,r.node) AND p.state IN ('queued','sending')) AS verifying_access,
        EXISTS(SELECT FROM kernel.provisioning job JOIN kernel.workspaces w USING(tenant)
          WHERE (job.tenant,job.run,job.node)=(r.tenant,r.run,r.node) AND job.state='queued' AND w.directory_paused) AS directory_waiting,
        EXISTS(SELECT FROM kernel.runs c WHERE (c.tenant,c.parent,c.parent_node)=(r.tenant,r.run,r.node) AND r.state='waiting') AS waiting_children,
        t.assignee IS NULL AS unassigned,t.team IS NOT NULL AND t.assignee IS NULL AS queued_team,t.kind='approval' AND t.assignee IS NULL AS missing_manager,
        jsonb_array_length(v.graph->'nodes') AS total_steps,
        (SELECT count(DISTINCT e.node)::int FROM kernel.events e WHERE (e.tenant,e.run)=(r.tenant,r.run)
         AND e.event IN ('step.started','condition.matched','condition.otherwise','value.set','task.completed','approval.bypassed','approval.approved','approval.rejected','approval.timed_out','delivery.confirmed','timer.resumed','signal.received','children.completed','notification.queued','provisioning.confirmed','run.completed')) AS finished_steps,
        r.run IN (SELECT run FROM awaiting) AS needs_reply,r.request_type,
        (SELECT o.name FROM kernel.people o WHERE o.tenant=r.tenant AND o.actor=r.requested_for AND o.actor<>$2) AS for_name,
        (SELECT o.name FROM kernel.people o WHERE o.tenant=r.tenant AND o.actor=r.started_by AND o.actor<>$2) AS asked_by,
        (SELECT jsonb_build_object('id',c.id,'node',c.node,'question',c.question,'confirmation',c.confirmation,'by',asker.name)
          FROM kernel.clarifications c LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(c.tenant,c.asked_by)
          WHERE (c.tenant,c.run,c.node)=(r.tenant,r.run,r.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL AND r.state='waiting' LIMIT 1) AS question
        FROM kernel.runs r
        JOIN kernel.versions v USING(tenant,definition,version)
        LEFT JOIN kernel.deliveries d ON (d.tenant,d.run,d.node)=(r.tenant,r.run,r.node)
        LEFT JOIN kernel.tasks t ON (t.tenant,t.run,t.node)=(r.tenant,r.run,r.node) AND t.completed_by IS NULL AND t.cancelled_at IS NULL
        WHERE r.tenant=$1 AND (r.started_by=$2 OR r.requested_for=$2)`;
export async function requesterRows(db:PoolClient,who:Identity){
  return (await db.query(replyTree+' '+details+' ORDER BY updated_at DESC NULLS LAST,r.queued_at DESC,r.run',[who.tenant,who.actor])).rows;
}

export type RequestPageQuery={page:number;status:string;term:string;anchor:string};
export async function requestPage(db:PoolClient,who:Identity,q:RequestPageQuery){
  const result=await db.query(`${replyTree},roots AS MATERIALIZED(
    SELECT r.tenant,r.run,r.state,r.closure_kind,r.subject,r.definition,r.outcome,r.queued_at FROM kernel.runs r
    WHERE r.tenant=$1 AND (r.started_by=$2 OR r.requested_for=$2) AND r.parent IS NULL
  ), ranked AS MATERIALIZED(
    SELECT r.run,row_number() OVER(ORDER BY ${latestUpdate} DESC NULLS LAST,r.queued_at DESC,r.run) AS pos
    FROM roots r
    WHERE ($4='' OR strpos(lower(concat_ws(' ',r.run,r.subject,r.definition,r.outcome)),lower($4))>0)
      AND ($3='all' OR r.closure_kind=$3 OR ($3='reply' AND r.run IN (SELECT run FROM awaiting))
        OR ($3='open' AND r.state IN ('ready','waiting')) OR ($3='closed' AND r.state NOT IN ('ready','waiting')))
  ), stats AS (
    SELECT count(*)::int AS matched,coalesce((max(pos) FILTER(WHERE run=$5::uuid)-1)/10,
      least($6::int,greatest(count(*)::int-1,0)/10))::int AS page FROM ranked
  ), child AS (
    SELECT run FROM kernel.runs WHERE tenant=$1 AND (started_by=$2 OR requested_for=$2) AND run=$5 AND parent IS NOT NULL
  ), visible AS (
    SELECT run,pos FROM ranked,stats WHERE pos BETWEEN page*10+1 AND (page+1)*10 AND NOT EXISTS(SELECT FROM child)
    UNION ALL SELECT run,1 FROM child
  )
  SELECT stats.*,(SELECT count(*)::int FROM awaiting WHERE parent IS NULL) AS awaiting_reply,(SELECT count(*)::int FROM roots) AS total,(SELECT count(*)::int FROM roots WHERE state IN ('ready','waiting')) AS open,
    coalesce((SELECT json_agg(row_to_json(d) ORDER BY item.pos) FROM visible item
      CROSS JOIN LATERAL(${details} AND r.run=item.run OFFSET 0) d),'[]') AS runs FROM stats`,
    [who.tenant,who.actor,q.status,q.term,q.anchor||null,q.page]);
  const page=result.rows[0];
  const paths=await readPaths(db,who.tenant,page.runs.map((r:{run:string})=>r.run),who.actor,false);
  for(const run of page.runs)run.path=paths.get(run.run)??[];
  return page;
}

export async function similarRequests(db:PoolClient,who:Identity,subject:string,context:string,service:string){
  const title=subject.trim().replace(/\s+/g,' ').toLowerCase();
  return (await db.query(`SELECT r.run,r.subject,r.definition FROM kernel.runs r
    WHERE r.tenant=$1 AND r.started_by=$2 AND r.parent IS NULL AND r.state IN ('ready','waiting')
    AND (($3<>'' AND EXISTS(SELECT FROM jsonb_array_elements(r.answers) a WHERE a->>'id'='context' AND a->>'value'=$3))
      OR (length($4)>=3 AND lower(trim(regexp_replace(r.subject,'[[:space:]]+',' ','g')))=$4)
      OR ($5<>'' AND r.definition=$5)) ORDER BY ${latestUpdate} DESC NULLS LAST,r.queued_at DESC,r.run LIMIT 5`,
    [who.tenant,who.actor,context,title,service])).rows;
}
