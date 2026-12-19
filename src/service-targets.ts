import {validate,type Deadline} from './definition.ts';
import {InvalidPublication,type Command} from './kernel.ts';

export type ServiceClock=Deadline&{regions?:Deadline[]};
export type Targets={clock:ServiceClock;responseClock?:ServiceClock;response:number;byPriority?:Record<string,{response:number;resolution:number;alwaysOn?:boolean}>};
export function parseTargets(value:unknown):Targets|null{
  if(value===null)return null;
  const v=value as Targets;
  if(!v?.clock||!Number.isInteger(v.response)||v.response<1||v.response>v.clock.minutes)
    throw new InvalidPublication('Choose a response target no longer than the resolution target.');
  const overrides=v.byPriority;
  if(overrides!==undefined&&(!overrides||typeof overrides!=='object'||Array.isArray(overrides)||
    Object.entries(overrides).some(([key,o])=>!['0','2','3'].includes(key)||!o||o.alwaysOn!==undefined&&typeof o.alwaysOn!=='boolean'||!Number.isInteger(o.response)||
      !Number.isInteger(o.resolution)||o.response<1||o.response>o.resolution||o.resolution>43200)))
    throw new InvalidPublication('Check priority targets. Use 1 to 43200 minutes and respond before resolution.');
  const byPriority=Object.fromEntries(Object.entries(overrides??{}).map(([k,{response,resolution,alwaysOn}])=>[k,{response,resolution,...(alwaysOn?{alwaysOn:true}:{})}]));
  function checked(clock:Deadline){
    const graph=validate({nodes:[{type:'start',id:'start'},{type:'humanTask',id:'work',assignee:'provider',
      instructions:'Target',deadline:clock},{type:'end',id:'end',outcome:'Done'}],
      edges:[{from:'start',to:'work'},{from:'work',to:'end'}]});
    const n=graph.nodes.get('work');
    if(n?.type==='humanTask'&&n.deadline)return n.deadline;
    throw Error('Clock required');
  }
  function regional({regions,...primary}:ServiceClock):ServiceClock{
    const clock=checked(primary);
    if(regions===undefined)return clock;
    if(clock.calendar!=='weekdays'||!Array.isArray(regions)||regions.length>3)throw Error('Regional hours required');
    const zones=new Set([clock.zone]);
    const desks=regions.map(d=>{
      if(!d||d.calendar!=='weekdays'||d.pauseOnReply!==undefined||zones.has(d.zone))throw Error('Choose separate coverage zones');
      zones.add(d.zone);
      return checked({...d,minutes:clock.minutes});
    });
    return desks.length?{...clock,regions:desks}:clock;
  }
  try{
    const clock=regional(v.clock);
    if(v.responseClock!==undefined&&(!v.responseClock||v.responseClock.pauseOnReply!==undefined||Array.isArray(v.responseClock)))
      throw Error('First response cannot pause');
    const responseClock=v.responseClock?regional({...v.responseClock,minutes:v.response}):undefined;
    return {clock,response:v.response,...(responseClock?{responseClock}:{}),...(Object.keys(byPriority).length?{byPriority}:{})};
  }catch{throw new InvalidPublication('Check both calendars, holidays and working hours. Choose distinct time zones within each target. Only resolution can pause.');}
}

export async function targetReport({db,who}:Command,days:number){
  if(![7,14,30,90].includes(days))throw new InvalidPublication('Choose a reporting period.');
  const result=await db.query(`WITH sample AS (
    SELECT r.run,r.state,r.definition,r.targets,e.occurred_at AS opened,r.priority,
      min(a.seq) FILTER(WHERE a.event IN ('provider.message','information.requested','task.completed','run.completed')) AS first_seq,
      min(a.occurred_at) FILTER(WHERE a.event IN ('provider.message','information.requested','task.completed')) AS response,
      min(a.occurred_at) FILTER(WHERE a.event='run.completed') AS resolved
    FROM kernel.runs r JOIN kernel.events e USING(tenant,run) LEFT JOIN kernel.events a USING(tenant,run)
    WHERE r.tenant=$1 AND r.parent IS NULL AND r.targets IS NOT NULL AND e.event='run.started'
      AND e.occurred_at>=(((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')
      AND r.state NOT IN ('cancelled','rejected')
    GROUP BY r.run,r.state,r.definition,r.targets,e.occurred_at,r.priority
  ), bands AS (
    SELECT sample.*,CASE WHEN first_seq IS NULL THEN priority ELSE coalesce((
      SELECT (p.cause::jsonb->>'to')::int FROM kernel.events p
      WHERE p.tenant=$1 AND p.run=sample.run AND p.event='priority.changed' AND p.seq<sample.first_seq
      ORDER BY p.seq DESC LIMIT 1),1) END AS response_priority FROM sample
  ), times AS (SELECT *,
    kernel.working_deadline(opened,coalesce(targets->'byPriority'->(response_priority::text)->>'response',targets->>'response')::int*interval '1 minute',CASE
      WHEN targets->'byPriority'->(response_priority::text) @> '{"alwaysOn":true}' THEN '{"calendar":"elapsed","zone":"UTC"}'::jsonb
      ELSE coalesce(targets->'responseClock',targets->'clock') END) AS respond_by,
    kernel.resolution_deadline($1,run,opened,coalesce(targets->'byPriority'->(priority::text)->>'resolution',targets->'clock'->>'minutes')::int*interval '1 minute',CASE
      WHEN targets->'byPriority'->(priority::text) @> '{"alwaysOn":true}' THEN targets->'clock'||'{"calendar":"elapsed"}'::jsonb
      ELSE targets->'clock' END,resolved) AS resolve_by
    FROM bands), deadlines AS (SELECT *,response IS NOT NULL OR coalesce(resolve_by<respond_by,false) AS resolution_first FROM times)
  SELECT definition,targets,count(*)::int AS total,
    count(*) FILTER(WHERE coalesce(response,resolved,now())>respond_by)::int AS late_response,
    count(*) FILTER(WHERE coalesce(resolved,now())>resolve_by)::int AS late_resolution,
    percentile_cont(0.5) WITHIN GROUP(ORDER BY extract(epoch FROM (coalesce(response,resolved)-opened)))::float8 AS median,
    count(*) FILTER(WHERE state='waiting')::int AS waiting,
    (array_agg(jsonb_build_object('run',run,'priority',priority,'responded',response IS NOT NULL,
      'resolution_first',resolution_first,'due',CASE WHEN resolution_first THEN resolve_by ELSE respond_by END)
      ORDER BY CASE WHEN resolution_first THEN resolve_by ELSE respond_by END,run)
      FILTER(WHERE state='waiting'))[1:25] AS upcoming,
    (array_agg(jsonb_build_object('run',run,'state',state,'response_priority',response_priority,'priority',priority,'respond_by',respond_by,'resolve_by',resolve_by,
      'response',coalesce(response,resolved),'resolution',resolved) ORDER BY opened DESC,run)
      FILTER(WHERE coalesce(response,resolved,now())>respond_by OR coalesce(resolved,now())>resolve_by))[1:25] AS misses
    FROM deadlines GROUP BY definition,targets ORDER BY definition,targets`,[who.tenant,days]);
  return result.rows;
}

// A reminder or a pending review is not evidence of a closure. Classify each
// question once, using the decision tied to that specific question.
export async function replyReport({db,who}:Command,days:number){
  if(![7,14,30,90].includes(days))throw new InvalidPublication('Choose a reporting period.');
  return (await db.query(`WITH sample AS (
    SELECT r.definition,c.run,c.asked_at,c.answered_at,c.reminded_at,c.withdrawn_at,
      r.state='waiting' AND r.node=c.node AND c.answer IS NULL AND c.withdrawn_at IS NULL AS waiting,
      EXISTS(SELECT FROM kernel.withdrawals w WHERE (w.tenant,w.run,w.unanswered)=(c.tenant,c.run,c.id)
        AND w.state='accepted') AS closed
    FROM kernel.clarifications c JOIN kernel.runs r USING(tenant,run)
    WHERE c.tenant=$1 AND c.asked_at>=(((now() AT TIME ZONE 'UTC')::date-($2::int-1))::timestamp AT TIME ZONE 'UTC')
  ) SELECT definition,count(*)::int AS asked,count(answered_at)::int AS answered,
    count(*) FILTER(WHERE reminded_at IS NOT NULL AND answered_at IS NOT NULL)::int AS after_reminder,
    count(*) FILTER(WHERE closed)::int AS closed,count(*) FILTER(WHERE waiting)::int AS waiting,
    count(*) FILTER(WHERE NOT closed AND NOT waiting AND answered_at IS NULL)::int AS other,
    (array_agg(jsonb_build_object('run',run,'asked',asked_at,'reminded',reminded_at)
      ORDER BY asked_at,run) FILTER(WHERE waiting))[1:25] AS pending
    FROM sample GROUP BY definition ORDER BY definition`,[who.tenant,days])).rows;
}
