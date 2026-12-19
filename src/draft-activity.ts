import type {PoolClient} from 'pg';
import {InvalidPublication,type Command} from './kernel.ts';

export type DraftTotals={channel:string;created:number;submitted:number;discarded:number;pending:number;inactive:number};
export async function countDraft(db:PoolClient,tenant:string,channel:'Workspace'|'Portal',action:'created'|'submitted'|'discarded'){
  await db.query(`INSERT INTO kernel.draft_activity(tenant,day,channel,action,total)
    VALUES($1,(now() AT TIME ZONE 'UTC')::date,$2,$3,1)
    ON CONFLICT(tenant,day,channel,action) DO UPDATE SET total=kernel.draft_activity.total+1`,[tenant,channel,action]);
}

export async function draftTotals({db,who}:Command,days:number){
  if(![7,14,30,90].includes(days))throw new InvalidPublication('Choose a reporting period.');
  return (await db.query<DraftTotals>(`WITH activity AS (
    SELECT channel,sum(total) FILTER(WHERE action='created')::int AS created,
      sum(total) FILTER(WHERE action='submitted')::int AS submitted,
      sum(total) FILTER(WHERE action='discarded')::int AS discarded
    FROM kernel.draft_activity WHERE tenant=$1 AND day BETWEEN (now() AT TIME ZONE 'UTC')::date-($2::int-1)
      AND (now() AT TIME ZONE 'UTC')::date GROUP BY channel
  )
  SELECT channel,coalesce(created,0) AS created,coalesce(submitted,0) AS submitted,coalesce(discarded,0) AS discarded,
    coalesce(pending,0) AS pending,coalesce(inactive,0) AS inactive
  FROM kernel.current_draft_counts() LEFT JOIN activity USING(channel)
  ORDER BY channel DESC`,[who.tenant,days])).rows;
}
