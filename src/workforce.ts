import {InvalidPublication,type Command} from './kernel.ts';
import {deadlineZones,skillList} from './definition.ts';
import type {DemandSeries,HistoryDay,FutureDay} from './forecast.ts';

export async function demandSeries({db,who}:Command,team:string,zone:string,weeks:number,days:number,skills:unknown):Promise<DemandSeries>{
  if(!deadlineZones.some(z=>z===zone)||![4,8,12].includes(weeks)||![7,14,28,90].includes(days))
    throw new InvalidPublication('Choose a supported forecast period and time zone.');
  let tags:string[];
  try{tags=skillList(skills);}catch{throw new InvalidPublication('Check the selected skills.');}
  const args=[who.tenant,team,zone,tags];
  const snapshot=(await db.query(`SELECT to_char(now() AT TIME ZONE $3,'YYYY-MM-DD') AS today,now() AS stamp,
    count(t.run)::int AS backlog,count(t.run) FILTER(WHERE t.assignee IS NULL)::int AS unassigned
    FROM kernel.teams g LEFT JOIN kernel.tasks t ON t.tenant=g.tenant AND t.team=g.id AND t.kind='humanTask'
      AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.required_skills @> $4::text[]
    WHERE g.tenant=$1 AND g.id=$2 GROUP BY g.id`,args)).rows[0];
  if(!snapshot)throw new InvalidPublication('Choose a team in this workspace.');
  // Follow the initial queue and actual transfers, not the last assignee. A transfer
  // also emits task.queued. Only the transfer event contributes that arrival.
  const history=await db.query<HistoryDay>(`WITH candidates AS (
    SELECT e.tenant,e.run,e.node,e.seq,e.occurred_at,e.event,e.cause,t.team
    FROM kernel.events e JOIN kernel.tasks t USING(tenant,run,node)
    WHERE e.tenant=$1 AND e.event IN ('task.queued','task.team_changed') AND t.kind='humanTask'
      AND t.required_skills @> $4::text[]
      AND e.occurred_at>=($5::date-$6::int)::timestamp AT TIME ZONE $3
      AND e.occurred_at<$5::date::timestamp AT TIME ZONE $3
    ), arrivals AS (
      SELECT (e.occurred_at AT TIME ZONE $3)::date AS local_day FROM candidates e
      WHERE CASE WHEN e.event='task.team_changed' THEN e.cause::jsonb->>'to'=$2::uuid::text
        ELSE NOT EXISTS (SELECT FROM kernel.events old WHERE (old.tenant,old.run,old.node)=(e.tenant,e.run,e.node)
          AND old.seq<e.seq AND old.event IN ('task.queued','task.team_changed'))
        AND coalesce((SELECT m.cause::jsonb->>'from' FROM kernel.events m WHERE
          (m.tenant,m.run,m.node)=(e.tenant,e.run,e.node) AND m.event='task.team_changed' AND m.seq>e.seq ORDER BY m.seq LIMIT 1),
          e.team::text)=$2::uuid::text END
    ), start_day AS (
      SELECT least((SELECT min(local_day) FROM arrivals),
        (SELECT min((occurred_at AT TIME ZONE $3)::date)+1 FROM kernel.events
          WHERE tenant=$1 AND event='team.created' AND cause=$2::uuid::text),$5::date) AS first_day
    )
    SELECT to_char(date_key,'YYYY-MM-DD') AS day,count(a.local_day)::int AS arrivals
    FROM (SELECT $5::date-i AS date_key FROM generate_series(1,$6::int) i) calendar
    CROSS JOIN start_day LEFT JOIN arrivals a ON a.local_day=date_key
    WHERE date_key>=first_day GROUP BY date_key ORDER BY date_key`,[...args,snapshot.today,weeks*7]);
  // The planner overestimates the cross product of dates and shift endpoints.
  // Avoid compiling a new plan for each short report. Reset at transaction end.
  await db.query('SET LOCAL jit TO off');
  const future=await db.query<FutureDay>(scheduledHours,[...args,snapshot.today,days]);
  // Time is recorded on individual assignments. Sum each completing team's
  // contributions once per task, excluding incomplete and cancelled work.
  const effort=(await db.query(`WITH finished AS (
    SELECT t.run,t.node,(SELECT sum(x.minutes) FROM kernel.task_effort x
      WHERE (x.tenant,x.run,x.node,x.team)=(t.tenant,t.run,t.node,t.team) AND x.minutes>0) AS minutes
    FROM kernel.tasks t WHERE t.tenant=$1 AND t.team=$2 AND t.kind='humanTask' AND t.completed_by IS NOT NULL
      AND t.cancelled_at IS NULL AND t.required_skills @> $4::text[]
      AND EXISTS(SELECT FROM kernel.events e WHERE (e.tenant,e.run,e.node)=(t.tenant,t.run,t.node)
        AND e.event='task.completed' AND e.occurred_at>=($5::date-$6::int)::timestamp AT TIME ZONE $3
        AND e.occurred_at<$5::date::timestamp AT TIME ZONE $3)
    ) SELECT count(*)::int AS completed,count(minutes)::int AS measured,
      round(avg(minutes))::int AS average,percentile_disc(0.5) WITHIN GROUP(ORDER BY minutes)::int AS median,
      percentile_disc(0.9) WITHIN GROUP(ORDER BY minutes)::int AS p90
      FROM finished`,[...args,snapshot.today,weeks*7])).rows[0];
  return {effort,history:history.rows,future:future.rows,backlog:snapshot.backlog,unassigned:snapshot.unassigned,asOf:snapshot.stamp};
}

// Split at every local midnight, shift endpoint and offset change. The supported
// zones use whole-hour DST changes on UTC hour boundaries. On a repeated hour
// test both occurrences of every wall-clock endpoint. on_shift remains the
// single source of truth for rotation, overlapping shifts and time off.
export const scheduledHours=`WITH dates AS MATERIALIZED (
  SELECT $5::date+i AS day,($5::date+i)::timestamp AT TIME ZONE $3 AS starts,
    ($5::date+i+1)::timestamp AT TIME ZONE $3 AS ends FROM generate_series(1,$6::int) i
), people AS MATERIALIZED (
  SELECT tm.actor,coalesce(l.daily_minutes,480) AS budget FROM kernel.team_members tm
  JOIN kernel.memberships m USING(tenant,actor) LEFT JOIN kernel.provider_limits l USING(tenant,actor)
  WHERE tm.tenant=$1 AND tm.team=$2 AND tm.work_slots>0 AND m.role='provider'
    AND l.concurrent IS DISTINCT FROM 0 AND tm.skills @> $4::text[]
), desks AS MATERIALIZED (
  SELECT p.actor,p.budget,tm.team,tm.skills,tm.staffing,tm.staffing->>'zone' AS zone
  FROM people p JOIN kernel.team_members tm ON tm.tenant=$1 AND tm.actor=p.actor WHERE tm.work_slots>0
), zones AS MATERIALIZED (SELECT DISTINCT zone FROM desks),
 transitions AS MATERIALIZED (
  SELECT zone,h AS mark FROM zones CROSS JOIN generate_series(
    date_trunc('hour',(SELECT min(starts) FROM dates)),(SELECT max(ends) FROM dates),interval '1 hour') h
  WHERE (h AT TIME ZONE zone)-((h-interval '1 hour') AT TIME ZONE zone)<>interval '1 hour'
), endpoints AS MATERIALIZED (
  SELECT DISTINCT actor,zone,clock FROM desks CROSS JOIN LATERAL (
    SELECT time '00:00' AS clock UNION ALL
    SELECT unnest(ARRAY[(s->>'opens')::time,(s->>'closes')::time]) FROM jsonb_array_elements(staffing->'shifts') s
  ) times
), points AS MATERIALIZED (
  SELECT p.actor,d.day,unnest(ARRAY[d.starts,d.ends]) AS mark FROM people p CROSS JOIN dates d
  UNION
  SELECT s.actor,d.day,t.mark FROM desks s JOIN transitions t USING(zone) JOIN dates d ON t.mark>d.starts AND t.mark<d.ends
  UNION
  SELECT e.actor,d.day,b.mark FROM endpoints e CROSS JOIN dates d
    CROSS JOIN LATERAL generate_series((d.starts AT TIME ZONE e.zone)::date::timestamp,
      (d.ends AT TIME ZONE e.zone)::date::timestamp,interval '1 day') local_day
    CROSS JOIN LATERAL (SELECT ((local_day::date+e.clock) AT TIME ZONE e.zone)+off_hours*interval '1 hour' AS mark
      FROM generate_series(-1,1) off_hours) b
    WHERE b.mark>d.starts AND b.mark<d.ends AND (b.mark AT TIME ZONE e.zone)=local_day::date+e.clock
), slices AS MATERIALIZED (
  SELECT actor,day,mark,extract(epoch FROM lead(mark) OVER(PARTITION BY actor,day ORDER BY mark)-mark)/60 AS duration FROM points
), active AS (
  SELECT s.actor,s.day,s.mark,s.duration,p.budget,count(*) AS teams,
    bool_or(p.team=$2 AND kernel.current_skills(p.skills,p.staffing,s.mark) @> $4::text[]) AS eligible
  FROM slices s JOIN desks p USING(actor)
  WHERE s.duration>0 AND kernel.on_shift(p.staffing,s.mark)
  GROUP BY s.actor,s.day,s.mark,s.duration,p.budget
), shares AS (
  SELECT actor,day,least(budget,sum(duration)) * (sum(duration/teams) FILTER(WHERE eligible) / sum(duration)) AS minutes,
    least(budget,sum(duration) FILTER(WHERE eligible)) AS standalone
  FROM active GROUP BY actor,day,budget HAVING bool_or(eligible)
)
SELECT to_char(d.day,'YYYY-MM-DD') AS day,coalesce(sum(a.minutes),0)::float8/60 AS hours,
  count(a.actor)::int AS providers,count(*) FILTER(WHERE a.standalone-a.minutes>0.000001)::int AS shared,
  coalesce(sum(a.standalone-a.minutes) FILTER(WHERE a.standalone-a.minutes>0.000001),0)::float8/60 AS reserved
FROM dates d LEFT JOIN shares a USING(day) GROUP BY d.day ORDER BY d.day`;
