import type {PoolClient} from 'pg';
import type {Identity} from './kernel.ts';

// How much free time a worker has today, and how long each kind of job takes.
// Both come from facts in the workspace: planned shifts, and the minutes that people wrote down for finished jobs.
// Without enough facts the answer is "not known". The queue then makes no promise about what fits.
export type Known={definition:string;node:string;minutes:number};
export type Spare={free:number|null;off:boolean;unskilled:number;teams:string[];known:Known[]};
const enough=3,step=15;

// Half of the past jobs took less time than this, and half took more.
export async function knownMinutes(db:PoolClient,tenant:string):Promise<Known[]>{
  return (await db.query<Known>(`SELECT definition,node,percentile_disc(0.5) WITHIN GROUP(ORDER BY minutes)::int AS minutes FROM (
      SELECT r.definition,t.node,(SELECT sum(x.minutes) FROM kernel.task_effort x WHERE (x.tenant,x.run,x.node)=(t.tenant,t.run,t.node)) AS minutes
      FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) WHERE t.tenant=$1 AND t.kind='humanTask' AND t.completed_by IS NOT NULL AND t.cancelled_at IS NULL
        AND EXISTS(SELECT FROM kernel.task_effort x WHERE (x.tenant,x.run,x.node)=(t.tenant,t.run,t.node) AND x.minutes>0)) done
    GROUP BY definition,node HAVING count(*)>=${enough}`,[tenant])).rows;
}

export async function spareTime(db:PoolClient,who:Identity):Promise<Spare>{
  const args=[who.tenant,who.actor];
  const teams=(await db.query<{name:string;on:boolean;planned:boolean}>(`SELECT g.name,kernel.on_shift(m.staffing) AS on,jsonb_array_length(m.staffing->'shifts')>0 AS planned
    FROM kernel.team_members m JOIN kernel.teams g ON (g.tenant,g.id)=(m.tenant,m.team) WHERE m.tenant=$1 AND m.actor=$2 ORDER BY g.name`,args)).rows;
  const known=await knownMinutes(db,who.tenant);
  const unskilled=(await db.query(`SELECT count(*)::int AS n FROM kernel.team_members m JOIN kernel.tasks t ON (t.tenant,t.team)=(m.tenant,m.team)
    JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(t.tenant,t.run,t.node) WHERE m.tenant=$1 AND m.actor=$2 AND kernel.on_shift(m.staffing)
    AND NOT kernel.current_skills(m.skills,m.staffing) @> t.required_skills AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL`,args)).rows[0].n as number;
  const base={off:teams.length>0&&!teams.some(t=>t.on),unskilled,teams:teams.map(t=>t.name),known};
  if(!known.length||!teams.some(t=>t.planned&&t.on))return {...base,free:null};
  // A shift counts once, also when two teams planned the same hours.
  const left=(await db.query(`SELECT least(count(*)*${step},coalesce((SELECT daily_minutes FROM kernel.provider_limits WHERE tenant=$1 AND actor=$2),480))::int AS minutes
    FROM generate_series(0,95) i WHERE EXISTS(SELECT FROM kernel.team_members m WHERE m.tenant=$1 AND m.actor=$2 AND jsonb_array_length(m.staffing->'shifts')>0
      AND ((now()+i*interval '${step} minutes') AT TIME ZONE (m.staffing->>'zone'))::date=(now() AT TIME ZONE (m.staffing->>'zone'))::date
      AND kernel.on_shift(m.staffing,now()+i*interval '${step} minutes'))`,args)).rows[0].minutes as number;
  const mine=(await db.query(`SELECT r.definition,t.node FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) WHERE t.tenant=$1 AND t.assignee=$2 AND t.kind='humanTask'
    AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND t.due_at<now()+interval '1 day'
    AND NOT EXISTS(SELECT FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL)`,args)).rows as {definition:string;node:string}[];
  let planned=0;
  for(const job of mine){
    const size=known.find(k=>k.definition===job.definition&&k.node===job.node);
    // One job of unknown length can fill the whole day.
    if(!size)return {...base,free:null};
    planned+=size.minutes;
  }
  return {...base,free:Math.max(0,left-planned)};
}
