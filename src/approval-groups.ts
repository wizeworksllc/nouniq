import {InvalidPublication,record,type Command} from './kernel.ts';
import {reconcileCoverage} from './approval-coverage.ts';
import {votingRules,type Step} from './definition.ts';

export type ApprovalGroup={retired?:boolean;id:string;revision:number;name:string;members:string[]};
export async function checkGroup({db,who}:Command,step:Step){
  if(step.type!=='approval'||step.assignment!=='approvalGroup')return;
  const required=step.voting?votingRules[step.voting].size:1;
  const row=(await db.query(`SELECT count(*)::int AS total FROM kernel.approval_groups g
    JOIN kernel.memberships m ON m.tenant=g.tenant AND m.actor=ANY(g.members) AND m.role='manager'
    WHERE g.tenant=$1 AND g.id=$2 AND NOT g.retired`,[who.tenant,step.assignee])).rows[0];
  if(row.total<required)throw new InvalidPublication('Choose an approval group with at least '+required+' active manager'+(required===1?'':'s')+'.');
}

// Use the same eligibility and load ordering on first assignment, further votes and repair.
export async function chooseManager({db,who}:Command,group:string|null,requester:string,voted:string[],needs:string|null=null){
  const row=(await db.query(`SELECT m.actor FROM kernel.memberships m WHERE m.tenant=$1 AND m.role='manager'
    AND m.actor<>$2 AND m.actor IS DISTINCT FROM $5 AND NOT (m.actor=ANY($3::text[])) AND kernel.group_allows(m.tenant,$4,m.actor)
    ORDER BY (SELECT count(*) FROM kernel.tasks t WHERE t.tenant=m.tenant AND t.assignee=m.actor
      AND t.kind='approval' AND t.completed_by IS NULL AND t.cancelled_at IS NULL),m.actor LIMIT 1`,
    [who.tenant,requester,voted,group,needs])).rows[0];
  return row?.actor??null;
}

async function repair(cmd:Command,id:string){
  const {who,db}=cmd;
  const pending=await db.query(`SELECT t.run,t.node,t.ballots,t.assignee,t.coverage_id,r.definition,r.version AS revision,r.started_by,r.requested_for
    FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
    WHERE t.tenant=$1 AND t.approval_group=$2 AND t.completed_by IS NULL AND t.cancelled_at IS NULL
      AND (t.assignee IS NULL OR NOT kernel.group_allows(t.tenant,$2,t.assignee)
        OR EXISTS(SELECT FROM kernel.approval_coverage c WHERE c.tenant=t.tenant AND c.id=t.coverage_id
           AND NOT kernel.group_allows(t.tenant,$2,c.owner)))
    ORDER BY r.queued_at,t.run FOR UPDATE OF t`,[who.tenant,id]);
  let changes=0;
  for(const task of pending.rows){
    const next=await chooseManager(cmd,id,task.started_by,Object.keys(task.ballots),task.requested_for);
    if(!task.coverage_id&&next===task.assignee)continue;
    await db.query(`UPDATE kernel.tasks SET coverage_id=NULL,assignee=$4,assignment_revision=assignment_revision+1
      WHERE tenant=$1 AND run=$2 AND node=$3`,[who.tenant,task.run,task.node,next]);
    await record(cmd,task,next?'approval.requested':'approval.unrouted','Approval group membership changed');
    if(next)await reconcileCoverage(cmd,task.run);
    changes++;
  }
  return changes;
}

export async function saveGroup(cmd:Command,input:ApprovalGroup){
  const {who,db}=cmd;
  const name=input.name.trim(),members=input.members;
  if(!name||name.length>100||!Array.isArray(members)||!members.length||members.length>100||
    members.some(v=>typeof v!=='string')||new Set(members).size!==members.length)
    throw new InvalidPublication('Name the group and select 1 to 100 distinct managers.');
  if((await db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND role='manager' AND actor=ANY($2::text[])",[who.tenant,members])).rowCount!==members.length)
    throw new InvalidPublication('Select only active managers in this workspace.');
  if((await db.query('SELECT FROM kernel.approval_groups WHERE tenant=$1 AND lower(name)=lower($2) AND id<>$3',[who.tenant,name,input.id])).rowCount)
    throw new InvalidPublication('This group name is already in use.');
  if(input.retired!==undefined&&typeof input.retired!=='boolean')throw new InvalidPublication('Check approval group status.');
  const args=[who.tenant,input.id,name,[...members].sort(),input.retired??null];
  const result=input.revision===0?
    await db.query('INSERT INTO kernel.approval_groups(tenant,id,name,members,retired) VALUES($1,$2,$3,$4,coalesce($5,false)) ON CONFLICT DO NOTHING RETURNING revision,retired',args):
    await db.query('UPDATE kernel.approval_groups SET name=$3,members=$4,retired=coalesce($5,retired),revision=revision+1 WHERE tenant=$1 AND id=$2 AND revision=$6 RETURNING revision,retired',[...args,input.revision]);
  if(!result.rowCount)throw new InvalidPublication('The group changed. Reload before editing.');
  const revision=result.rows[0].revision;
  await record(cmd,{definition:'Approval groups',revision},'approval_group.saved',JSON.stringify({id:input.id,members:args[3],retired:result.rows[0].retired}));
  return {id:input.id,revision,rerouted:await repair(cmd,input.id)};
}

export async function revokeGroups(cmd:Command,actor:string){
  const groups=await cmd.db.query(`UPDATE kernel.approval_groups SET members=array_remove(members,$2),revision=revision+1
    WHERE tenant=$1 AND $2=ANY(members) RETURNING id,revision`,[cmd.who.tenant,actor]);
  for(const group of groups.rows){
    await record(cmd,{definition:'Approval groups',revision:group.revision},'approval_group.member_removed',JSON.stringify({id:group.id,actor}));
    await repair(cmd,group.id);
  }
}
