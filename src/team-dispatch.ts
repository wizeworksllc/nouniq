import {createHash} from 'node:crypto';
import {InvalidPublication,type Command} from './kernel.ts';

type Provider={room:number|null;skills:string[];actor:string;name:string;allocation_revision:string;slots:number;assigned:number};
type Work={required_skills:string[];run:string;node:string;definition:string;priority:number;due_at:Date|null;assignment_revision:number};
export type DispatchPlan={token:string;changes:(Work&{provider:string;name:string;after:number;slots:number})[];unmatched:string[];blocked:{skills:number;shared:number;full:number};more:boolean};

// Recompute this plan under the workspace write lock before committing any change.
export async function planDispatch({db,who}:Command,team:string):Promise<DispatchPlan>{
  const args=[who.tenant,team];
  if(!(await db.query('SELECT FROM kernel.teams WHERE tenant=$1 AND id=$2',args)).rowCount)
    throw new InvalidPublication('Choose a current team.');
  const staff=(await db.query<Provider>(`WITH load AS (
    SELECT assignee,count(*)::int AS assigned FROM kernel.tasks WHERE tenant=$1 AND team=$2
      AND completed_by IS NULL AND cancelled_at IS NULL GROUP BY assignee
    ) SELECT kernel.shared_room(tm.tenant,tm.actor) AS room,kernel.current_skills(tm.skills,tm.staffing) AS skills,tm.actor,p.name,tm.allocation_revision,tm.work_slots AS slots,coalesce(l.assigned,0) AS assigned
      FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor) JOIN kernel.people p USING(tenant,actor)
      LEFT JOIN load l ON l.assignee=tm.actor
      WHERE tm.tenant=$1 AND tm.team=$2 AND m.role='provider' AND tm.work_slots>0 AND kernel.on_shift(tm.staffing)
      ORDER BY p.name,tm.actor`,args)).rows;
  const queue=(await db.query<Work>(`SELECT t.required_skills,t.run,t.node,r.definition,r.priority,t.due_at,t.assignment_revision
    FROM kernel.tasks t JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(t.tenant,t.run,t.node)
    WHERE t.tenant=$1 AND t.team=$2 AND t.kind='humanTask' AND t.assignee IS NULL
      AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND r.state='waiting'
    ORDER BY r.priority DESC,t.due_at NULLS LAST,r.queued_at,t.run LIMIT 501`,args)).rows;
  const token=createHash('sha256').update(JSON.stringify([who.tenant,team,staff,queue])).digest('hex');
  const changes:DispatchPlan['changes']=[];
  const unmatched=new Set<string>(),blocked={skills:0,shared:0,full:0};
  const proposed=new Map<Provider,Work[]>(staff.map(p=>[p,[]]));
  const assigned=(p:Provider)=>p.assigned+proposed.get(p)!.length;
  const qualified=(p:Provider,t:Work)=>t.required_skills.every(skill=>p.skills.includes(skill));
  // Preserve priority. Move a proposal only when doing so admits another task
  // without dropping an earlier one. Existing assignments never move.
  function place(task:Work,seen:Set<Provider>):boolean{
    const options=staff.filter(p=>!seen.has(p)&&qualified(p,task));
    let next:Provider|undefined;
    for(const p of options){
      if(assigned(p)>=p.slots||proposed.get(p)!.length>=(p.room??Infinity))continue;
      if(!next||assigned(p)*next.slots<assigned(next)*p.slots)next=p;
    }
    if(next){proposed.get(next)!.push(task);return true;}
    for(const p of options){
      if(seen.has(p)||!proposed.get(p)!.length)continue;
      seen.add(p);
      const tasks=proposed.get(p)!;
      for(let i=tasks.length-1;i>=0;i--){
        if(place(tasks[i],seen)){tasks[i]=task;return true;}
      }
    }
    return false;
  }
  let count=0;
  for(const task of queue.slice(0,500)){
    if(count===50)break;
    if(place(task,new Set())){count++;continue;}
    const candidates=staff.filter(p=>qualified(p,task));
    if(!candidates.length){
      if(task.required_skills.length)unmatched.add(task.required_skills.join(', '));
      blocked.skills++;
    }else if(candidates.some(p=>assigned(p)<p.slots))blocked.shared++;
    else blocked.full++;
  }
  const owners=new Map<Work,Provider>();
  for(const [p,work] of proposed)for(const task of work)owners.set(task,p);
  for(const task of queue){
    const next=owners.get(task);
    if(next)changes.push({...task,provider:next.actor,name:next.name,after:++next.assigned,slots:next.slots});
  }
  return {token,changes,blocked,unmatched:[...unmatched],more:queue.length>changes.length};
}
