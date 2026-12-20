import type {Command} from './kernel.ts';
import {knownMinutes} from './spare-time.ts';

// Who has too much work and who has room. Hours show only when the workspace knows them:
// the shift of today, and how long jobs of this kind took before. Otherwise the page counts jobs.
export type Load='full'|'room'|'fine'|'off';
export type LoadPerson={actor:string;name:string;on:boolean;planned:boolean;teams:string[];skills:string[];open:number;late:number;slots:number|null;
  day:number|null;booked:number|null;next:string|null;days:string[];load:Load};
export type Move={from:string;to:string;run:string;node:string;revision:number;title:string};
export type TeamLoad={people:LoadPerson[];teams:{id:string;name:string;waiting:number}[];week:string[];move:Move|null};
type Job={run:string;node:string;definition:string;title:string;team:string|null;assignee:string;assignment_revision:number;required_skills:string[];priority:number;due_at:string|null;asking:boolean;soon:boolean};
const heavy=6;

export function loadOf(p:{on:boolean;open:number;slots:number|null;day:number|null;booked:number|null}):Load{
  if(!p.on)return 'off';
  if(p.day&&p.booked!==null)return p.booked>p.day?'full':p.booked<=p.day*.75?'room':'fine';
  if(p.slots!==null)return p.open>=p.slots?'full':p.open<=p.slots*.5?'room':'fine';
  return p.open>=heavy?'full':p.open<=heavy/3?'room':'fine';
}
// One move that helps: from the fullest person to somebody in the same team with room and the right skills.
export function bestMove(people:(LoadPerson&{spare:number|null;known:Record<string,string[]>})[],jobs:Job[]):Move|null{
  const weight=(p:LoadPerson)=>p.day&&p.booked!==null?p.booked/p.day:p.slots?p.open/p.slots:p.open/heavy;
  for(const from of people.filter(p=>p.load==='full').sort((a,b)=>weight(b)-weight(a)||a.name.localeCompare(b.name))){
    // The least urgent job moves, and never one that waits for an answer.
    const own=jobs.filter(j=>j.assignee===from.actor&&j.team&&!j.asking).sort((a,b)=>a.priority-b.priority||(b.due_at??'9').localeCompare(a.due_at??'9')||a.run.localeCompare(b.run));
    for(const job of own){
      const to=people.filter(p=>p.load==='room'&&p.actor!==from.actor&&p.teams.includes(job.team!)&&p.spare!==0&&job.required_skills.every(s=>p.known[job.team!]?.includes(s))).sort((a,b)=>weight(a)-weight(b)||a.name.localeCompare(b.name))[0];
      if(to)return {from:from.actor,to:to.actor,run:job.run,node:job.node,revision:job.assignment_revision,title:job.title};
    }
  }
  return null;
}

export async function teamLoad({db,who}:Command):Promise<TeamLoad>{
  const args=[who.tenant];
  const teams=(await db.query(`SELECT g.id::text,g.name,(SELECT count(*)::int FROM kernel.tasks t WHERE (t.tenant,t.team)=(g.tenant,g.id) AND t.kind='humanTask' AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL) AS waiting
    FROM kernel.teams g WHERE g.tenant=$1 ORDER BY g.name`,args)).rows;
  const rows=(await db.query(`SELECT m.actor,p.name,tm.team::text,tm.work_slots,kernel.on_shift(tm.staffing) AS on_shift,coalesce(jsonb_array_length(tm.staffing->'shifts')>0,false) AS planned,
      kernel.current_skills(tm.skills,tm.staffing) AS skills,kernel.shared_room(m.tenant,m.actor) AS room,l.concurrent,coalesce(l.daily_minutes,480) AS daily
    FROM kernel.memberships m JOIN kernel.people p USING(tenant,actor) LEFT JOIN kernel.team_members tm USING(tenant,actor) LEFT JOIN kernel.provider_limits l USING(tenant,actor)
    WHERE m.tenant=$1 AND m.role='provider' ORDER BY p.name,m.actor`,args)).rows;
  // Shifts of today, in steps of 15 minutes. A shift counts once, also when two teams planned the same hours.
  const hours=new Map((await db.query(`SELECT tm.actor,count(DISTINCT x.mark)::int*15 AS minutes FROM kernel.team_members tm CROSS JOIN LATERAL (
      SELECT ((now() AT TIME ZONE (tm.staffing->>'zone'))::date+i*interval '15 minutes') AT TIME ZONE (tm.staffing->>'zone') AS mark FROM generate_series(0,95) i) x
    WHERE tm.tenant=$1 AND jsonb_array_length(tm.staffing->'shifts')>0 AND kernel.on_shift(tm.staffing,x.mark) GROUP BY tm.actor`,args)).rows.map(r=>[r.actor as string,r.minutes as number]));
  const week=(await db.query(`SELECT to_char(date_trunc('week',now())::date+7+i,'YYYY-MM-DD') AS day FROM generate_series(0,6) i ORDER BY i`)).rows.map(r=>r.day as string);
  const works=(await db.query(`SELECT DISTINCT tm.actor,to_char(d.day,'YYYY-MM-DD') AS day FROM kernel.team_members tm CROSS JOIN unnest($2::date[]) d(day) CROSS JOIN generate_series(0,47) i
    WHERE tm.tenant=$1 AND jsonb_array_length(tm.staffing->'shifts')>0 AND kernel.on_shift(tm.staffing,(d.day+i*interval '30 minutes') AT TIME ZONE (tm.staffing->>'zone'))`,[who.tenant,week])).rows as {actor:string;day:string}[];
  // Without shifts a person counts for every working day, except the days off.
  const free=(await db.query(`SELECT tm.actor,jsonb_array_elements_text(tm.staffing->'off') AS day FROM kernel.team_members tm WHERE tm.tenant=$1`,args)).rows as {actor:string;day:string}[];
  const jobs=(await db.query<Job>(`SELECT t.run,t.node,r.definition,coalesce(r.subject,r.definition) AS title,t.team::text,t.assignee,t.assignment_revision,t.required_skills,r.priority,to_json(t.due_at)#>>'{}' AS due_at,
      EXISTS(SELECT FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL) AS asking,coalesce(t.due_at<now()+interval '1 day',false) AS soon
    FROM kernel.tasks t JOIN kernel.runs r ON (r.tenant,r.run,r.node)=(t.tenant,t.run,t.node) WHERE t.tenant=$1 AND t.kind='humanTask' AND t.assignee IS NOT NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL`,args)).rows;
  const sizes=await knownMinutes(db,who.tenant);
  const people=[...new Set(rows.map(r=>r.actor as string))].map(actor=>{
    const own=rows.filter(r=>r.actor===actor),mine=jobs.filter(j=>j.assignee===actor),inTeams=own.filter(r=>r.team);
    const planned=inTeams.some(r=>r.planned),on=!inTeams.length||inTeams.some(r=>r.on_shift);
    const slots=inTeams.length&&inTeams.every(r=>r.work_slots!==null)?Math.min(inTeams.reduce((n,r)=>n+r.work_slots,0),own[0].concurrent??Infinity):own[0].concurrent as number|null;
    const day=planned?Math.min(hours.get(actor)??0,own[0].daily):null;
    let booked:number|null=0;
    for(const j of mine.filter(j=>j.soon&&!j.asking)){const size=sizes.find(k=>k.definition===j.definition&&k.node===j.node);booked=size&&booked!==null?booked+size.minutes:null;}
    const off=free.filter(f=>f.actor===actor).map(f=>f.day),next=mine.filter(j=>j.due_at&&!j.asking).sort((a,b)=>a.due_at!.localeCompare(b.due_at!))[0];
    const p={actor,name:own[0].name as string,on,planned,teams:inTeams.map(r=>r.team as string),skills:[...new Set(inTeams.flatMap(r=>r.skills as string[]))].sort(),open:mine.length,
      late:mine.filter(j=>j.due_at&&Date.parse(j.due_at)<Date.now()&&!j.asking).length,slots,day,booked:day===null||!sizes.length?null:booked,next:next?.title??null,
      days:planned?works.filter(w=>w.actor===actor).map(w=>w.day).sort():week.slice(0,5).filter(d=>!off.includes(d))};
    return {...p,load:loadOf(p),spare:own[0].room as number|null,known:Object.fromEntries(inTeams.filter(r=>r.on_shift).map(r=>[r.team,r.skills as string[]]))};
  }).filter(p=>p.teams.length||p.open);
  return {teams,week,move:bestMove(people.map(p=>({...p,teams:Object.keys(p.known)})),jobs),people:people.map(({spare:_spare,known:_known,...p})=>p)};
}
