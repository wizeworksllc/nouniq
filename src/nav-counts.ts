import type {Command} from './kernel.ts';
import {waitingDrafts} from './agent-work.ts';
import {openCount,stuckCount} from './stuck.ts';
export type NavRole='initiator'|'provider'|'manager'|'designer';
// Small numbers beside the menu. Each one counts only what the role can already open.
export async function navCounts({db,who,role}:Command):Promise<Record<string,number>>{
  const one=async(sql:string,args:unknown[]=[who.tenant])=>(await db.query(sql,args)).rows[0] as Record<string,number>;
  if(role==='provider')return one(`SELECT
    (SELECT count(*)::int FROM kernel.tasks WHERE tenant=$1 AND assignee=$2 AND kind='humanTask' AND completed_by IS NULL AND cancelled_at IS NULL) AS mine,
    (SELECT count(*)::int FROM kernel.tasks t JOIN kernel.team_members m ON (m.tenant,m.team)=(t.tenant,t.team) AND m.actor=$2
      WHERE t.tenant=$1 AND t.assignee IS NULL AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL) AS team`,[who.tenant,who.actor]);
  if(role==='manager')return {open:await openCount(db,who.tenant),stuck:await stuckCount(db,who)+(await one(`SELECT count(*)::int AS n FROM (${waitingDrafts}) d`)).n};
  if(role==='designer')return one(`SELECT (SELECT count(*)::int FROM kernel.service_directory WHERE tenant=$1 AND NOT managed AND NOT retired) AS workflows,
    (SELECT count(DISTINCT m.actor)::int FROM kernel.memberships m WHERE m.tenant=$1 AND m.role<>'worker') AS people,
    (SELECT count(*)::int FROM kernel.directory_records WHERE tenant=$1 AND kind='place' AND NOT archived) AS places,
    (SELECT count(*)::int FROM kernel.directory_records WHERE tenant=$1 AND kind='asset' AND NOT archived) AS things`);
  return {};
}
