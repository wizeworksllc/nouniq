import {InvalidAnswers} from './intake.ts';
import type {Command} from './kernel.ts';

// Where the days go between "I asked" and "it is done", from the events of finished requests.
export type TimeRow={definition:string;done:number;total:number;held:number;decision:number;unclaimed:number;answer:number;planned:number;other:number};
const opens:Record<string,string[]>={
  held:['task.opened','task.claimed','task.reassigned','information.received','information.withdrawn','provisioning.manual'],
  decision:['approval.requested','approval.unrouted'],
  unclaimed:['task.queued','task.unrouted','task.released','task.team_changed'],
  answer:['information.requested'],
  planned:['timer.started'],
  other:['run.started','task.completed','approval.approved','approval.bypassed','timer.resumed','signal.waiting','signal.received','delivery.queued','delivery.confirmed','children.started','children.completed','provisioning.queued','provisioning.confirmed'],
};
const states=Object.entries(opens).map(([state,events])=>`WHEN e.event IN ('${events.join("','")}') THEN '${state}'`).join(' ');
const all=Object.values(opens).flat();
const sum=(state:string)=>`(coalesce(sum(seconds) FILTER(WHERE state='${state}'),0)/count(DISTINCT run))::float8 AS ${state}`;

export async function timeReport({db,who}:Command,days:number){
  if(![7,14,30,90].includes(days))throw new InvalidAnswers('Choose a reporting period of 7, 14, 30 or 90 days.');
  const since=`(((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')`;
  const services=(await db.query<TimeRow>(`WITH done AS (
      SELECT r.tenant,r.run,r.definition,min(s.occurred_at) AS began,max(e.occurred_at) AS ended FROM kernel.events e JOIN kernel.runs r USING(tenant,run)
      JOIN kernel.events s ON (s.tenant,s.run)=(r.tenant,r.run) AND s.event='run.started'
      WHERE e.tenant=$1 AND e.event='run.completed' AND e.occurred_at>=${since} AND r.parent IS NULL AND r.state='completed' GROUP BY r.tenant,r.run,r.definition
    ), parts AS (
      SELECT d.run,d.definition,CASE ${states} END AS state,
        greatest(0,extract(epoch FROM coalesce(lead(e.occurred_at) OVER(PARTITION BY d.run ORDER BY e.seq),d.ended)-e.occurred_at)) AS seconds
      FROM done d JOIN kernel.events e ON (e.tenant,e.run)=(d.tenant,d.run) WHERE e.event=ANY($3::text[])
    ), whole AS (SELECT definition,count(*)::int AS done,avg(extract(epoch FROM ended-began))::float8 AS total FROM done GROUP BY definition)
    SELECT w.*,p.held,p.decision,p.unclaimed,p.answer,p.planned,p.other FROM whole w JOIN (
      SELECT definition,${Object.keys(opens).map(sum).join(',')} FROM parts GROUP BY definition) p USING(definition) ORDER BY total DESC,definition`,[who.tenant,days,all])).rows;
  // How this manager decided. Somebody who always says yes may not need to be asked.
  const decided=(await db.query<{definition:string;yes:number;total:number}>(`SELECT e.definition,count(*) FILTER(WHERE e.event='approval.approved')::int AS yes,count(*)::int AS total FROM kernel.events e
    WHERE e.tenant=$1 AND e.actor=$4 AND e.event=ANY($3::text[]) AND e.occurred_at>=${since} GROUP BY e.definition`,[who.tenant,days,['approval.approved','approval.rejected'],who.actor])).rows;
  return {services,decided};
}
