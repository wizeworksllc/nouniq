import type {PoolClient} from 'pg';
import type {Command,Identity} from './kernel.ts';
import {details} from './manager-page.ts';
import {readPaths,type PathStep} from './request-path.ts';
import {openWork,type OpenRow} from './stuck.ts';
import type {WorkOrder,WorkState} from './work-filter.ts';

// All open work on one page. A manager can find it, sort it and act on it.
export type WorkQuery={term:string;state:WorkState;order:WorkOrder;owner:string;service:string;page:number};
export type DoneRow={run:string;title:string;definition:string;request_type:string|null;requester:string|null;state:string;closure_kind:string|null;outcome:string|null;finished:string|null};
export type WorkPage={rows:OpenRow[];matched:number;page:number;counts:{all:number;stuck:number;nobody:number};owners:{id:string;name:string;count:number}[];services:string[]};
const size=20;
const states:Record<string,string>={'':'true',stuck:'reason IS NOT NULL',nobody:'kind IS NOT NULL AND assignee IS NULL',approval:"kind='approval'",
  reply:'question_id IS NOT NULL',escalated:'escalated_at IS NOT NULL OR due_at<now()',system:'kind IS NULL'};
const orders:Record<string,string>={due:'due_at NULLS LAST,queued_at,run',priority:'priority DESC,due_at NULLS LAST,queued_at,run',oldest:'queued_at,run'};

export async function workPage(db:PoolClient,who:Identity,q:WorkQuery):Promise<WorkPage>{
  return (await db.query(`WITH work AS MATERIALIZED(SELECT o.*,coalesce(assignee,team,'unrouted') AS owner FROM (${openWork}) o
  ), matches AS MATERIALIZED(
    SELECT w.*,row_number() OVER(ORDER BY ${orders[q.order]}) AS pos FROM work w WHERE (${states[q.state]??'false'})
      AND ($3='' OR strpos(lower(concat_ws(' ',run,title,definition,requester,assignee_name,team_name)),lower($3))>0) AND ($4='' OR owner=$4) AND ($5='' OR definition=$5)
  ), found AS (SELECT count(*)::int AS matched,least($6::int,greatest(count(*)::int-1,0)/${size}) AS page FROM matches)
  SELECT matched,page,(SELECT coalesce(jsonb_agg(to_jsonb(m)-'pos' ORDER BY pos),'[]') FROM matches m WHERE pos>page*${size} AND pos<=(page+1)*${size}) AS rows,
    (SELECT jsonb_build_object('all',count(*),'stuck',count(reason),'nobody',count(*) FILTER(WHERE ${states.nobody})) FROM work) AS counts,
    (SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY name,id),'[]') FROM (SELECT owner AS id,min(CASE WHEN kind IS NULL THEN NULL ELSE coalesce(assignee_name,team_name,'Nobody') END) AS name,count(*)::int AS count
      FROM work WHERE kind IS NOT NULL GROUP BY owner) x) AS owners,
    (SELECT coalesce(jsonb_agg(DISTINCT definition),'[]') FROM work) AS services FROM found`,[who.tenant,who.actor,q.term,q.owner,q.service,q.page])).rows[0];
}
// The newest finished requests.
export async function finishedWork(db:PoolClient,who:Identity,term:string,page:number):Promise<{rows:DoneRow[];more:boolean;page:number}>{
  const rows=(await db.query<DoneRow>(`SELECT r.run,coalesce(r.subject,r.definition) AS title,r.definition,r.request_type,r.state,r.closure_kind,r.outcome,
      CASE WHEN r.started_by LIKE 'portal:%' THEN 'A customer' ELSE p.name END AS requester,
      (SELECT max(e.occurred_at) FROM kernel.events e WHERE (e.tenant,e.run)=(r.tenant,r.run) AND e.event IN ('run.completed','run.cancelled','approval.rejected','approval.timed_out','provisioning.unavailable')) AS finished
    FROM kernel.runs r LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(r.tenant,coalesce(r.requested_for,r.started_by))
    WHERE r.tenant=$1 AND r.state NOT IN ('ready','waiting') AND ($2='' OR strpos(lower(concat_ws(' ',r.run,r.subject,r.definition,p.name)),lower($2))>0)
    ORDER BY r.queued_at DESC,r.run LIMIT ${size+1} OFFSET $3`,[who.tenant,term,page*size])).rows;
  return {rows:rows.slice(0,size),more:rows.length>size,page};
}
// One request, open or closed. The answers keep the same rule as the old queue:
// a manager reads them to decide, or to find the right person for a general request. A customer question is open to every manager.
export async function oneRequest({db,who}:Command,run:string){
  const row=(await db.query(`SELECT d.*,x.version,x.request_type,x.started,x.requester,x.requester_id,x.asked_by,link.primary_run,link.primary_title,link.others,
    CASE WHEN d.answers IS NOT NULL THEN (SELECT s.description FROM kernel.support_tickets s WHERE s.tenant=$1 AND s.run=d.run) END AS description FROM (${details} AND r.run=$3) d JOIN LATERAL (
      SELECT r.version,r.request_type,CASE WHEN r.started_by LIKE 'portal:%' THEN 'A customer' ELSE p.name END AS requester,CASE WHEN p.actor IS NOT NULL THEN coalesce(r.requested_for,r.started_by) END AS requester_id,(SELECT b.name FROM kernel.people b WHERE r.requested_for IS NOT NULL AND (b.tenant,b.actor)=(r.tenant,r.started_by)) AS asked_by,
        (SELECT min(e.occurred_at) FROM kernel.events e WHERE e.tenant=$1 AND e.run=r.run AND e.event='run.started') AS started
      FROM kernel.runs r LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(r.tenant,coalesce(r.requested_for,r.started_by)) WHERE r.tenant=$1 AND r.run=d.run) x ON true
    LEFT JOIN LATERAL (SELECT (SELECT l.primary_run FROM kernel.duplicate_decisions l WHERE l.tenant=$1 AND l.run=d.run ORDER BY revision DESC LIMIT 1) AS primary_run,
        (SELECT coalesce(m.subject,m.definition) FROM kernel.duplicate_decisions l JOIN kernel.runs m ON (m.tenant,m.run)=(l.tenant,l.primary_run) WHERE l.tenant=$1 AND l.run=d.run ORDER BY l.revision DESC LIMIT 1) AS primary_title,
        (SELECT count(*)::int FROM kernel.duplicate_decisions l WHERE l.tenant=$1 AND l.primary_run=d.run AND NOT EXISTS(SELECT FROM kernel.duplicate_decisions n WHERE (n.tenant,n.run)=(l.tenant,l.run) AND n.revision>l.revision)) AS others) link ON true`,
    [who.tenant,who.actor,run])).rows[0];
  if(!row)throw Error('Run unavailable');
  const now=(await db.query<OpenRow>(`SELECT * FROM (${openWork}) o WHERE run=$3`,[who.tenant,who.actor,run])).rows[0]??null;
  const path:PathStep[]=(await readPaths(db,who.tenant,[run],who.actor,true)).get(run)??[];
  return {...row,reason:now?.reason??null,since:now?.since??null,question:now?.question??null,problem:now?.problem??null,path};
}
