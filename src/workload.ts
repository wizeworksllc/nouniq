import {InvalidPublication,record,type Command} from './kernel.ts';

export type Limits={actor:string;revision:number;daily:number;concurrent:number|null};
export async function saveLimits(cmd:Command,input:Limits){
  const {db,who}=cmd;
  const {actor,revision,daily,concurrent}=input;
  if(!Number.isInteger(daily)||daily<1||daily>1440||
     concurrent!==null&&(!Number.isInteger(concurrent)||concurrent<0||concurrent>1000))
    throw new InvalidPublication('Choose 1 to 1440 scheduled minutes and up to 1000 concurrent team tasks.');
  if(!(await db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='provider'",[who.tenant,actor])).rowCount)
    throw new InvalidPublication('Choose a current provider.');
  const prior=(await db.query('SELECT revision,daily_minutes,concurrent FROM kernel.provider_limits WHERE tenant=$1 AND actor=$2',[who.tenant,actor])).rows[0];
  if(prior?.revision===revision+1&&prior.daily_minutes===daily&&prior.concurrent===concurrent)return {revision:prior.revision};
  if((prior?.revision??0)!==revision)throw new InvalidPublication('Shared limits changed. Reload providers before editing.');
  await db.query(`INSERT INTO kernel.provider_limits(tenant,actor,daily_minutes,concurrent) VALUES($1,$2,$3,$4)
    ON CONFLICT(tenant,actor) DO UPDATE SET daily_minutes=$3,concurrent=$4,revision=kernel.provider_limits.revision+1`,
    [who.tenant,actor,daily,concurrent]);
  await record(cmd,{definition:'Organization',revision:revision+1},'provider.limits_changed',JSON.stringify({actor,daily,concurrent}));
  return {revision:revision+1};
}

export type Effort={run:string;node:string;assignment:number;revision:number;minutes:number};
export async function saveEffort(cmd:Command,input:Effort){
  const {db,who}=cmd;
  const {run,node,assignment,revision,minutes}=input;
  if(!Number.isInteger(minutes)||minutes<0||minutes>100000)throw new InvalidPublication('Enter 0 to 100000 whole minutes.');
  const args=[who.tenant,run,node,assignment,who.actor];
  const task=(await db.query(`SELECT team FROM kernel.tasks WHERE tenant=$1 AND run=$2 AND node=$3
    AND assignment_revision=$4 AND assignee=$5 AND kind='humanTask' AND completed_by IS NULL AND cancelled_at IS NULL
    FOR UPDATE`,args)).rows[0];
  if(!task?.team)throw new InvalidPublication('This team task is no longer assigned to you. Refresh your work.');
  const prior=(await db.query(`SELECT minutes,revision FROM kernel.task_effort WHERE tenant=$1 AND run=$2 AND node=$3
    AND assignment_revision=$4 AND actor=$5`,args)).rows[0];
  if(prior?.revision===revision+1&&prior.minutes===minutes)return {revision:prior.revision,minutes};
  if((prior?.revision??0)!==revision)throw new InvalidPublication('Time changed. Reload your task before editing.');
  await db.query(`INSERT INTO kernel.task_effort(tenant,run,node,assignment_revision,actor,team,minutes)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(tenant,run,node,assignment_revision)
    DO UPDATE SET minutes=$7,revision=kernel.task_effort.revision+1`,[...args,task.team,minutes]);
  await record(cmd,{definition:'Team workload',revision:revision+1},'effort.saved',JSON.stringify({run,node,assignment}));
  return {revision:revision+1,minutes};
}
