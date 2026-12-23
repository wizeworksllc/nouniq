import {InvalidPublication,record,type Command} from './kernel.ts';

export type CoverageInput={id:string;delegate:string;startsAt:string;endsAt:string;reason:string};

export async function readCoverage({db,who}:Command){
  const managers=await db.query(`SELECT m.actor,p.name,
      (SELECT jsonb_agg(jsonb_build_object('from',c.starts_at,'until',c.ends_at) ORDER BY c.starts_at) FROM kernel.approval_coverage c
        WHERE (c.tenant,c.owner)=(m.tenant,m.actor) AND c.cancelled_at IS NULL AND c.ends_at>statement_timestamp()) AS away
    FROM kernel.memberships m JOIN kernel.people p USING(tenant,actor)
    WHERE m.tenant=$1 AND m.role='manager' AND m.actor<>$2 ORDER BY p.name,m.actor`,[who.tenant,who.actor]);
  const periods=await db.query(`SELECT c.id,c.starts_at,c.ends_at,c.owner=$2 AS outgoing,
      CASE WHEN c.owner=$2 THEN c.reason END AS reason,p.name,c.starts_at<=statement_timestamp() AS active,
      (SELECT count(*)::int FROM kernel.tasks t WHERE t.tenant=c.tenant AND t.coverage_id=c.id
        AND t.completed_by IS NULL AND t.cancelled_at IS NULL) AS pending
    FROM kernel.approval_coverage c JOIN kernel.people p
      ON p.tenant=c.tenant AND p.actor=CASE WHEN c.owner=$2 THEN c.delegate ELSE c.owner END
    WHERE c.tenant=$1 AND $2 IN (c.owner,c.delegate) AND c.ends_at>statement_timestamp() AND c.cancelled_at IS NULL
    ORDER BY c.starts_at,c.id`,[who.tenant,who.actor]);
  return {managers:managers.rows,periods:periods.rows};
}

// Schedule edits and membership changes use the exclusive workspace access lock.
export async function scheduleCoverage(cmd:Command,input:CoverageInput){
  const {db,who}=cmd;
  const start=Date.parse(input.startsAt),end=Date.parse(input.endsAt),reason=input.reason.trim();
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||!reason||reason.length>500||input.delegate===who.actor)
    throw new InvalidPublication('Choose another manager, a valid time range and a reason.');
  const args=[who.tenant,input.id,who.actor,input.delegate,new Date(start),new Date(end),reason];
  const previous=await db.query(`SELECT owner=$3 AND delegate=$4 AND starts_at=$5 AND ends_at=$6 AND reason=$7 AS same
    FROM kernel.approval_coverage WHERE tenant=$1 AND id=$2`,args);
  if(previous.rowCount){
    if(!previous.rows[0].same)throw new InvalidPublication('This coverage submission was already used.');
    return {id:input.id};
  }
  const result=await db.query(`INSERT INTO kernel.approval_coverage(tenant,id,owner,delegate,starts_at,ends_at,reason)
    SELECT $1,$2,$3,$4,$5,$6,$7 WHERE $6::timestamptz>statement_timestamp()
      AND EXISTS(SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$4 AND role='manager')
      AND NOT EXISTS(SELECT FROM kernel.approval_coverage c WHERE c.tenant=$1 AND c.cancelled_at IS NULL
        AND c.starts_at<$6 AND c.ends_at>$5 AND c.ends_at>statement_timestamp()
        AND (c.owner IN ($3,$4) OR c.delegate=$3))`,args);
  if(!result.rowCount)throw new InvalidPublication('Check the end time, manager access and overlapping coverage for both managers.');
  await record(cmd,{definition:'Approval coverage',revision:1,node:input.id},'coverage.scheduled',
    JSON.stringify({owner:who.actor,delegate:input.delegate,start:new Date(start),end:new Date(end)}));
  await reconcileCoverage(cmd);
  return {id:input.id};
}

export async function endCoverage(cmd:Command,actor:string,id?:string){
  const {db,who}=cmd;
  const values=[who.tenant,actor,id??null];
  const changed=await db.query(`UPDATE kernel.approval_coverage SET cancelled_at=clock_timestamp()
    WHERE tenant=$1 AND $2 IN (owner,delegate) AND ($3::uuid IS NULL OR id=$3) AND cancelled_at IS NULL
    AND ends_at>statement_timestamp() RETURNING id,owner,delegate`,values);
  if(id&&!changed.rowCount&&!(await db.query(`SELECT FROM kernel.approval_coverage
    WHERE tenant=$1 AND $2 IN (owner,delegate) AND id=$3`,values)).rowCount)
    throw new InvalidPublication('Coverage is unavailable.');
  for(const row of changed.rows)await record(cmd,{definition:'Approval coverage',revision:2,node:row.id},
    'coverage.ended',JSON.stringify({owner:row.owner,delegate:row.delegate}));
  await reconcileCoverage(cmd);
  return {ended:true};
}

// A completed decision or explicit reroute wins over a later change to the schedule.
// The worker can resume at either boundary, even when the app was offline.
export async function reconcileCoverage(cmd:Command,run?:string){
  const {db,who}=cmd;
  const pending=await db.query(`SELECT 1 WHERE EXISTS(SELECT FROM kernel.approval_coverage WHERE tenant=$1
    AND cancelled_at IS NULL AND starts_at<=now() AND ends_at>now()) OR EXISTS(SELECT FROM kernel.tasks
    WHERE tenant=$1 AND coverage_id IS NOT NULL AND completed_by IS NULL AND cancelled_at IS NULL)`,[who.tenant]);
  if(!pending.rowCount)return false;
  const returned=run?{rows:[],rowCount:0}:await db.query(`UPDATE kernel.tasks t SET coverage_id=NULL,assignment_revision=t.assignment_revision+1,
      assignee=CASE WHEN EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=c.tenant AND m.actor=c.owner AND m.role='manager')
        AND kernel.group_allows(t.tenant,t.approval_group,c.owner) AND NOT t.ballots ? c.owner THEN c.owner END
    FROM kernel.approval_coverage c,kernel.runs r WHERE t.tenant=$1 AND (t.tenant,t.coverage_id)=(c.tenant,c.id)
      AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND (r.tenant,r.run)=(t.tenant,t.run)
      AND NOT kernel.coverage_valid(t.tenant,t.coverage_id)
    RETURNING t.run,t.node,t.assignee,c.id,r.definition,r.version AS revision`,[who.tenant]);
  for(const task of returned.rows){
    await record(cmd,task,'coverage.returned',task.id);
    await record(cmd,task,task.assignee?'approval.requested':'approval.unrouted','Coverage ended');
  }
  const transferred=await db.query(`UPDATE kernel.tasks t SET coverage_id=c.id,assignment_revision=t.assignment_revision+1,
      assignee=c.delegate FROM kernel.approval_coverage c,kernel.runs r
    WHERE t.tenant=$1 AND ($2::uuid IS NULL OR t.run=$2) AND t.tenant=c.tenant AND t.assignee=c.owner AND t.kind='approval' AND t.coverage_id IS NULL
      AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND (r.tenant,r.run)=(t.tenant,t.run)
      AND kernel.group_allows(t.tenant,t.approval_group,c.delegate) AND r.started_by<>c.delegate AND r.requested_for IS DISTINCT FROM c.delegate AND NOT t.ballots ? c.delegate AND c.cancelled_at IS NULL AND c.starts_at<=statement_timestamp() AND c.ends_at>statement_timestamp()
    RETURNING t.run,t.node,c.id,c.owner,c.delegate,r.definition,r.version AS revision`,[who.tenant,run??null]);
  for(const task of transferred.rows){
    await record(cmd,task,'approval.delegated',JSON.stringify({from:task.owner,to:task.delegate,coverage:task.id}));
    await record(cmd,task,'approval.requested','Scheduled coverage');
  }
  return !!(returned.rowCount||transferred.rowCount);
}
