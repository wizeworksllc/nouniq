import type {PoolClient} from 'pg';
import {createHash} from 'node:crypto';
import {InvalidPublication,type Identity} from './kernel.ts';

type RunRow={blocked_launch:boolean;run:string;definition:string;version:number;node:string;state:string};
type Effect={run:string;definition:string;node:string;kind:string;state:string;attempts:number;owner:string|null;revision:number};
export type WithdrawalReview={retries:{run:string;definition:string;node:string;kind:'receipt'|'children'}[];failure?:{run:string;node:string;definition:string};token:string;runs:RunRow[];effects:Effect[];sending:boolean};
const columns='run,definition,version,node,state,wake_at,blocked_reason IS NOT NULL AS blocked_launch,queued_at';

async function family(db:PoolClient,tenant:string,root:string,lock:boolean){
  const suffix=lock?' FOR UPDATE':'';
  let level=(await db.query<RunRow>('SELECT '+columns+' FROM kernel.runs WHERE tenant=$1 AND run=$2 AND parent IS NULL'+suffix,[tenant,root])).rows;
  const runs:RunRow[]=[];
  // Lock parents before discovering their children. A worker also locks its parent before launching new branches.
  while(level.length){
    runs.push(...level);
    level=(await db.query<RunRow>('SELECT '+columns+' FROM kernel.runs WHERE tenant=$1 AND parent=ANY($2::uuid[]) ORDER BY run'+suffix,[tenant,level.map(r=>r.run)])).rows;
  }
  return runs;
}

export async function reviewWithdrawal(db:PoolClient,who:Identity,id:string,lock=false):Promise<WithdrawalReview>{
  const item=(await db.query('SELECT run,recovery_run,recovery_node FROM kernel.withdrawals WHERE tenant=$1 AND id=$2 AND state=\'pending\'',[who.tenant,id])).rows[0];
  if(!item)throw Error('Withdrawal unavailable');
  const runs=await family(db,who.tenant,item.run,lock);
  const args=[who.tenant,runs.map(r=>r.run)];
  if(lock){
    await db.query('SELECT id FROM kernel.equipment_loans WHERE tenant=$1 AND issue_run=ANY($2::uuid[]) ORDER BY id FOR UPDATE',args);
    for(const table of ['tasks','deliveries','provisioning'])
      await db.query('SELECT run FROM kernel.'+table+' WHERE tenant=$1 AND run=ANY($2::uuid[]) ORDER BY run,node FOR UPDATE',args);
  }
  const effects=(await db.query<Effect>(`SELECT e.*,r.definition FROM (
    SELECT t.run,t.node,t.kind,CASE WHEN t.cancelled_at IS NOT NULL THEN 'cancelled' WHEN t.completed_by IS NOT NULL THEN coalesce(t.decision,'completed') ELSE 'open' END AS state,
      0 AS attempts,p.name AS owner,t.assignment_revision AS revision FROM kernel.tasks t LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(t.tenant,t.assignee)
      WHERE t.tenant=$1 AND t.run=ANY($2::uuid[])
    UNION ALL SELECT l.issue_run,l.id::text,'equipment loan',CASE WHEN l.returned_at IS NULL THEN 'issued' ELSE 'returned' END,
      0,d.reference||' · '||d.title,0 FROM kernel.equipment_loans l JOIN kernel.directory_records d ON (d.tenant,d.id)=(l.tenant,l.asset)
      WHERE l.tenant=$1 AND l.issue_run=ANY($2::uuid[])
    UNION ALL SELECT d.run,d.node,'receipt',d.state,d.attempts,NULL,0 FROM kernel.deliveries d WHERE d.tenant=$1 AND d.run=ANY($2::uuid[])
    UNION ALL SELECT p.run,p.node,'directory membership',p.state,p.attempts,NULL,0 FROM kernel.provisioning p WHERE p.tenant=$1 AND p.run=ANY($2::uuid[])
    ) e JOIN kernel.runs r ON r.tenant=$1 AND r.run=e.run ORDER BY e.run,e.node,e.kind`,args)).rows;
  const source=runs.find(r=>r.run===item.recovery_run);
  if(item.recovery_run&&!source)throw new InvalidPublication('The failed step is outside this workflow.');
  const failure=source?{run:source.run,node:item.recovery_node as string,definition:source.definition}:undefined;
  const retries:WithdrawalReview['retries']=[];
  if(source)for(const r of runs){
    if(r.state!=='waiting')continue;
    const {run,node,definition}=r;
    if(r.blocked_launch)retries.push({run,node,definition,kind:'children'});
    else if(effects.some(e=>e.run===run&&e.node===node&&e.kind==='receipt'&&e.state==='blocked'))
      retries.push({run,node,definition,kind:'receipt'});
  }
  // Include the failure generation so a second block cannot reuse an older approval.
  const generations=source?(await db.query(`SELECT run,max(seq) AS seq FROM kernel.events
    WHERE tenant=$1 AND run=ANY($2::uuid[]) AND event='children.blocked' GROUP BY run ORDER BY run`,args)).rows:[];
  return {runs,effects,failure,retries,sending:effects.some(e=>e.state==='sending'),token:createHash('sha256').update(JSON.stringify([id,runs,effects,generations])).digest('hex')};
}

export async function stopOpenWork(db:PoolClient,tenant:string,review:WithdrawalReview,outcome:string,
  root:string,kind:'failed'|'withdrawn'|'false_alarm'|'no_reply'){
  const ids=review.runs.filter(r=>r.state==='ready'||r.state==='waiting').map(r=>r.run);
  const args=[tenant,ids];
  if(review.sending)throw new InvalidPublication('An external action is in flight. Review again after it settles.');
  await db.query('UPDATE kernel.tasks SET cancelled_at=now() WHERE tenant=$1 AND run=ANY($2::uuid[]) AND completed_by IS NULL AND cancelled_at IS NULL',args);
  await db.query("UPDATE kernel.deliveries SET state='cancelled',lease=NULL WHERE tenant=$1 AND run=ANY($2::uuid[]) AND state IN ('queued','retrying','blocked')",args);
  await db.query("UPDATE kernel.provisioning SET state='cancelled',lease=NULL WHERE tenant=$1 AND run=ANY($2::uuid[]) AND state='queued'",args);
  await db.query("UPDATE kernel.mail SET state='suppressed',problem='Request closed',lease=NULL WHERE tenant=$1 AND run=ANY($2::uuid[]) AND state IN ('queued','blocked')",args);
  await db.query(`UPDATE kernel.runs SET state='cancelled',outcome=CASE WHEN run=$4 OR run=$5 THEN $3 ELSE 'Related workflow stopped after review' END,
      closure_kind=CASE WHEN run=$4 OR run=$5 THEN $6 ELSE 'related' END,
      wake_at=NULL,waiting_signal=NULL,blocked_reason=NULL,queued_at=clock_timestamp() WHERE tenant=$1 AND run=ANY($2::uuid[])`,
    [...args,outcome,root,review.failure?.run??null,kind]);
}
