import {InvalidPublication,record,type Command} from './kernel.ts';

export type Rating={revision:number;satisfaction:number|null;ease:number|null};
export type ExperienceRow={
  service:string;channel:'Workspace'|'Portal';total:number;responded:number;median:number|null;p90:number|null;
  open_unanswered:number;closed:number;followed:number;rework:number;responses:number;
  satisfied:number|null;ease:number|null;pending:{run:string;opened:string}[]|null;
};
const score=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=5;

export async function rateRequest(cmd:Command,run:string,input:Record<string,unknown>){
  const {who,db}=cmd,{revision,satisfaction,ease}=input;
  if(typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0||
    !(score(satisfaction)&&score(ease)||satisfaction===null&&ease===null&&revision>0))
    throw new InvalidPublication('Choose both ratings from 1 to 5 or remove your existing response.');
  const args=[who.tenant,run,who.actor];
  const subject=(await db.query(`SELECT definition,version AS revision,run FROM kernel.runs
    WHERE tenant=$1 AND run=$2 AND (started_by=$3 OR requested_for=$3) AND parent IS NULL
    AND state IN ('completed','cancelled','rejected') FOR UPDATE`,args)).rows[0];
  if(!subject)throw new InvalidPublication('Choose one of your own closed requests.');
  const prior=(await db.query('SELECT revision,satisfaction,ease FROM kernel.request_ratings WHERE tenant=$1 AND run=$2',args.slice(0,2))).rows[0];
  if(prior?.revision===revision+1&&prior.satisfaction===satisfaction&&prior.ease===ease)return prior;
  if((prior?.revision??0)!==revision)throw new InvalidPublication('Your ratings changed. Reopen the request to review them.');
  if(prior&&prior.satisfaction===satisfaction&&prior.ease===ease)return prior;
  const saved=(await db.query(`INSERT INTO kernel.request_ratings(tenant,run,revision,satisfaction,ease) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT(tenant,run) DO UPDATE SET revision=excluded.revision,satisfaction=excluded.satisfaction,ease=excluded.ease,
    updated_at=clock_timestamp() RETURNING revision,satisfaction,ease`,[who.tenant,run,revision+1,satisfaction,ease])).rows[0];
  await record(cmd,subject,satisfaction===null?'request.rating_removed':'request.rated','revision/'+saved.revision);
  return saved;
}

// Group by the original opening time. A later follow-up or survey can change an older cohort.
// Only a human response counts here. The deadline policy has its own resolution fallback.
export async function experience({db,who}:Command,days:number){
  if(![7,14,30,90].includes(days))throw new InvalidPublication('Choose a reporting period.');
  const rows=await db.query<ExperienceRow>(`WITH starts AS (
    SELECT run,min(occurred_at) AS opened FROM kernel.events WHERE tenant=$1 AND event='run.started'
      AND occurred_at>=(((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')
      AND occurred_at<=now() GROUP BY run
  ), sample AS (
    SELECT r.run,r.started_by,coalesce(t.topic,r.definition) AS service,
      CASE WHEN t.run IS NULL THEN 'Workspace' ELSE 'Portal' END AS channel,s.opened,
      r.state IN ('completed','cancelled','rejected') AS closed,
      extract(epoch FROM (first_response.stamp-s.opened))::double precision AS seconds,
      EXISTS(SELECT FROM kernel.runs other WHERE other.tenant=r.tenant AND other.previous_request=r.run) AS followed,
      EXISTS(SELECT FROM kernel.clarifications c WHERE c.tenant=r.tenant AND c.run=r.run AND c.verdict='needs_work') AS rework,
      v.satisfaction,v.ease
    FROM starts s JOIN kernel.runs r ON r.run=s.run AND r.tenant=$1
    LEFT JOIN kernel.support_tickets t ON t.tenant=$1 AND t.run=s.run
    LEFT JOIN kernel.request_ratings v ON v.tenant=$1 AND v.run=s.run
    LEFT JOIN LATERAL (
      SELECT min(occurred_at) AS stamp FROM kernel.events e WHERE e.tenant=$1 AND e.run=s.run
        AND e.authority IN ('provider','manager') AND e.occurred_at>=s.opened
        AND event IN ('provider.message','information.requested','task.completed','approval.approved','approval.rejected')
    ) first_response ON true
    WHERE r.parent IS NULL
  )
  SELECT channel,service,count(*)::int AS total,count(seconds)::int AS responded,
    percentile_cont(0.5) WITHIN GROUP(ORDER BY seconds) AS median,
    percentile_cont(0.9) WITHIN GROUP(ORDER BY seconds) AS p90,
    count(*) FILTER(WHERE NOT closed AND seconds IS NULL)::int AS open_unanswered,
    count(*) FILTER(WHERE closed)::int AS closed,count(*) FILTER(WHERE followed)::int AS followed,
    count(*) FILTER(WHERE rework)::int AS rework,count(satisfaction)::int AS responses,
    CASE WHEN count(DISTINCT started_by) FILTER(WHERE satisfaction IS NOT NULL)>=3
      THEN round(100.0*count(*) FILTER(WHERE satisfaction>=4)/nullif(count(satisfaction),0))::int END AS satisfied,
    CASE WHEN count(DISTINCT started_by) FILTER(WHERE satisfaction IS NOT NULL)>=3
      THEN round(avg(ease),1)::float END AS ease,
    (array_agg(jsonb_build_object('run',run,'opened',opened) ORDER BY opened,run)
      FILTER(WHERE NOT closed AND seconds IS NULL))[1:25] AS pending
  FROM sample GROUP BY channel,service ORDER BY open_unanswered DESC,service,channel`,[who.tenant,days]);
  return rows.rows;
}
// How people said it went, in three words. A row shows only when three or more different people answered,
// and the total adds up the shown rows. So nobody can work out what one person said.
export type RatingRow={service:string;people:number;ratings:number;easy:number;okay:number;hard:number;satisfied:number};
export async function ratingSummary({db,who}:Command,days:number):Promise<{total:Omit<RatingRow,'service'>|null;services:RatingRow[]}>{
  if(![7,14,30,90].includes(days))throw new InvalidPublication('Choose a reporting period.');
  const told=`FROM kernel.request_ratings v JOIN kernel.runs r USING(tenant,run) LEFT JOIN kernel.support_tickets t USING(tenant,run)
    WHERE v.tenant=$1 AND v.ease IS NOT NULL AND v.updated_at>=(((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')`;
  const counts=`count(DISTINCT r.started_by)::int AS people,count(*)::int AS ratings,count(*) FILTER(WHERE v.ease>=4)::int AS easy,count(*) FILTER(WHERE v.ease=3)::int AS okay,
    count(*) FILTER(WHERE v.ease<=2)::int AS hard,count(*) FILTER(WHERE v.satisfaction>=4)::int AS satisfied`;
  const services=(await db.query<RatingRow>(`SELECT coalesce(t.topic,r.definition) AS service,${counts} ${told} GROUP BY 1 HAVING count(DISTINCT r.started_by)>=3 ORDER BY hard DESC,ratings DESC,service`,[who.tenant,days])).rows;
  if(!services.length){
    const all=(await db.query(`SELECT ${counts} ${told}`,[who.tenant,days])).rows[0];
    return {services,total:all.people>=3?all:null};
  }
  const people=(await db.query(`SELECT count(DISTINCT r.started_by)::int AS n ${told} AND coalesce(t.topic,r.definition)=ANY($3::text[])`,[who.tenant,days,services.map(s=>s.service)])).rows[0].n as number;
  const add=(key:'ratings'|'easy'|'okay'|'hard'|'satisfied')=>services.reduce((n,s)=>n+s[key],0);
  return {services,total:{people,ratings:add('ratings'),easy:add('easy'),okay:add('okay'),hard:add('hard'),satisfied:add('satisfied')}};
}
