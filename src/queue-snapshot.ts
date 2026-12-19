import type pg from 'pg';
export type Queue={queue:string;outstanding:number;due:number;paused:number;blocked:number;leased:number;
  expired_leases:number;retries:number;oldest_due_seconds:number|null};
type Activity={observed_at:Date;latest_event_at:Date|null;human_work:number;waiting_for_signal:number;early_signals:number;current_source_usage:number};


export async function queueSnapshot(db:pg.Client|pg.PoolClient,tenant:string){
    const queues=await db.query<Queue>(`WITH work(queue,state,eligible,attempts,paused) AS (
      SELECT 'workflow',CASE WHEN blocked_reason IS NULL THEN 'ready' ELSE 'blocked' END,queued_at,0,false
        FROM kernel.runs WHERE tenant=$1 AND (state='ready' OR state='waiting' AND blocked_reason IS NOT NULL)
      UNION ALL SELECT 'timer','waiting',wake_at,0,false FROM kernel.runs
        WHERE tenant=$1 AND state='waiting' AND wake_at IS NOT NULL
      UNION ALL SELECT 'schedule',state,next_at,0,state='paused' FROM kernel.schedules
        WHERE tenant=$1 AND state IN ('active','paused','blocked')
      UNION ALL SELECT 'deadline','waiting',due_at,0,paused_remaining IS NOT NULL FROM kernel.tasks
        WHERE tenant=$1 AND completed_by IS NULL AND cancelled_at IS NULL AND escalated_at IS NULL
          AND (due_at IS NOT NULL OR paused_remaining IS NOT NULL)
      UNION ALL SELECT 'receipt',state,due_at,attempts,false FROM kernel.deliveries
        WHERE tenant=$1 AND state IN ('queued','retrying','sending','blocked')
      UNION ALL SELECT 'mail',state,due_at,attempts,false FROM kernel.mail
        WHERE tenant=$1 AND state IN ('queued','sending','blocked')
      UNION ALL SELECT 'webhook',j.state,j.due_at,j.attempts,NOT s.enabled
        FROM kernel.webhook_deliveries j JOIN kernel.webhook_subscriptions s ON (j.tenant,j.subscription)=(s.tenant,s.id)
        WHERE j.tenant=$1 AND j.state IN ('queued','sending','blocked')
      UNION ALL SELECT 'directory',p.state,p.due_at,p.attempts,
        EXISTS(SELECT FROM kernel.workspaces w WHERE w.tenant=p.tenant AND w.directory_paused)
        FROM kernel.provisioning p WHERE p.tenant=$1 AND p.state IN ('queued','sending')
    ), classified AS (
      SELECT *,NOT paused AND state<>'blocked' AND eligible<=now() AS due FROM work
    )
    SELECT queue,count(*)::int AS outstanding,
      count(*) FILTER(WHERE due)::int AS due,
      count(*) FILTER(WHERE paused AND state<>'blocked')::int AS paused,
      count(*) FILTER(WHERE state='blocked')::int AS blocked,
      count(*) FILTER(WHERE state='sending' AND eligible>now())::int AS leased,
      count(*) FILTER(WHERE state='sending' AND eligible<=now())::int AS expired_leases,
      count(*) FILTER(WHERE attempts>0 AND state IN ('retrying','queued'))::int AS retries,
      floor(extract(epoch FROM now()-min(eligible) FILTER(WHERE due)))::float8 AS oldest_due_seconds
      FROM classified GROUP BY queue ORDER BY queue`,[tenant]);
    const activity=await db.query<Activity>(`SELECT now() AS observed_at,
      (SELECT max(occurred_at) FROM kernel.events WHERE tenant=$1) AS latest_event_at,
      (SELECT count(*)::int FROM kernel.tasks WHERE tenant=$1 AND completed_by IS NULL AND cancelled_at IS NULL) AS human_work,
      (SELECT count(*)::int FROM kernel.runs WHERE tenant=$1 AND state='waiting' AND waiting_signal IS NOT NULL) AS waiting_for_signal,
      (SELECT count(*)::int FROM kernel.pending_source_signals WHERE tenant=$1 AND expires_at>now()) AS early_signals,
      (SELECT coalesce(sum(used),0)::int FROM kernel.source_limits WHERE tenant=$1 AND window_start>now()-interval '1 minute') AS current_source_usage`,[tenant]);
    return {...activity.rows[0],queues:queues.rows};
}
