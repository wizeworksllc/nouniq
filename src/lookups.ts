import type {PoolClient} from 'pg';
import type {NounField} from './noun-records.ts';
import type {Command,Identity} from './kernel.ts';
import {loanFields,loanJoin} from './equipment.ts';

// Looking up people, places and things for the people who do the work.
// A worker sees directory records that are open to everybody, and only the jobs that are theirs.
// An administrator already manages the directory, so nothing is left out for that role.
export type LookupRole='provider'|'designer';
export const thingFilters=['all','loan','late','shelf'] as const;
export type ThingFilter=typeof thingFilters[number];
export const placeFilters=['all','jobs','used','unused'] as const;
export type PlaceFilter=typeof placeFilters[number];
export type LookupQuery={term:string;page:number;filter:ThingFilter;place?:PlaceFilter};

// active: can sign in. invited: got the email, and did not join yet. none: is only in the list. stopped: the access is taken away.
export const accountStates=['active','invited','none','stopped'] as const;
export type AccountState=typeof accountStates[number];
export const personRoles=['initiator','provider','manager','designer','agent'] as const;
export type PersonRole=typeof personRoles[number];
export type PeopleFilter={account?:AccountState;role?:PersonRole;team?:string};
// invite is the id of an email that waits. The id of a row starts with "invite:" when we know only the address.
export type PersonRow={actor:string;name:string;job:string|null;manager:string|null;teams:string[];roles:PersonRole[];account:AccountState;invite:string|null};
export type Job={run:string;title:string;definition:string;request_type:string|null;requester:string|null;instructions:string;due_at:string|null;waiting:boolean};
export type Held={loan:string;asset:string;reference:string;title:string;issued_at:string;due:string|null;today:string};
export type PersonCard=PersonRow&{manager_id:string|null;email:string|null;phone:string|null;team:string|null;revision:number;requests:number;jobs:Job[];things:Held[]};
export type PlaceRow={id:string;reference:string;title:string;archived:boolean;only:string|null;jobs:number};
export type PlaceCard=Omit<PlaceRow,'jobs'>&{jobs:Job[]};
export type ThingRow={id:string;reference:string;title:string;holder:string|null;holder_id:string|null;keeper:string|null;keeper_id:string|null;since:string|null;due:string|null;today:string;jobs:number;archived:boolean};
export type Turn={loan:string;borrower:string;issued_at:string;issued_by:string|null;returned_at:string|null;returned_by:string|null;due:string|null};
export type ThingCard=ThingRow&{jobs_open:Job[];turns:Turn[];added_at:string|null;added_by:string|null};
export type Found<T>={rows:T[];matched:number;page:number;total:number};

// Full request details belong to the person who has the job. A job that nobody took yet shows only its kind, in the team queue.
const myJobs=`SELECT t.run,coalesce(r.subject,r.definition) AS title,r.definition,r.request_type,coalesce(r.requested_for,r.started_by) AS needs,r.answers,
  CASE WHEN r.started_by LIKE 'portal:%' THEN 'A customer' ELSE asker.name END AS requester,t.instructions,t.due_at,
  EXISTS(SELECT FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL) AS waiting
  FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(r.tenant,coalesce(r.requested_for,r.started_by))
  WHERE t.tenant=$1 AND t.assignee=$2 AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL`;
const jobFields='j.run,j.title,j.definition,j.request_type,j.requester,j.instructions,j.due_at,j.waiting';
// A request names a place or a thing in one of its answers.
const about=(id:string)=>`EXISTS(SELECT FROM jsonb_array_elements(j.answers) a WHERE a->>'value'=${id}::text)`;
// A record that is for one person only stays hidden from everybody else who looks it up.
const open=(role:LookupRole)=>role==='designer'?'$2::text IS NOT NULL':'NOT d.archived AND (d.custodian IS NULL OR d.custodian=$2)';
const heldNow=`LEFT JOIN kernel.equipment_loans l ON (l.tenant,l.asset)=(d.tenant,d.id) AND l.returned_at IS NULL
  LEFT JOIN kernel.people h ON (h.tenant,h.actor)=(l.tenant,l.borrower)`;

async function paged<T>(db:PoolClient,source:string,order:string,keep:string,args:unknown[],page:number,size=20,more:unknown[]=[]):Promise<Found<T>>{
  // $1 and $2 are the workspace and the viewer. $3 is the search text, $4 the page. The rest is for the filters.
  return (await db.query(`WITH source AS MATERIALIZED(${source}),matches AS MATERIALIZED(
      SELECT s.*,row_number() OVER(ORDER BY ${order}) AS pos FROM source s WHERE ($3='' OR strpos(lower(s.words),lower($3))>0) AND ${keep}
    ),counts AS(SELECT count(*)::int AS matched,least(greatest(0,(count(*)::int-1)/${size}),$4::int) AS page FROM matches)
    SELECT matched,page,(SELECT count(*)::int FROM source) AS total,coalesce((SELECT jsonb_agg(to_jsonb(m)-'pos'-'words' ORDER BY pos) FROM matches m
      WHERE pos>page*${size} AND pos<=page*${size}+${size}),'[]'::jsonb) AS rows FROM counts`,[...args,page,...more])).rows[0];
}

const waitingInvite=`i.sent_at IS NOT NULL AND i.redeemed_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>now()`;
// Only an administrator sees invites and people whose access is gone.
const personFields=`p.actor,p.name,p.job,boss.name AS manager,ARRAY(SELECT g.name FROM kernel.teams g WHERE g.tenant=p.tenant
    AND (g.id=p.team OR EXISTS(SELECT FROM kernel.team_members m WHERE (m.tenant,m.team,m.actor)=(g.tenant,g.id,p.actor))) ORDER BY g.name) AS teams,
  CASE WHEN cardinality(ms.roles)=0 AND inv.role IS NOT NULL THEN ARRAY[inv.role] ELSE ms.roles END AS roles,
  CASE WHEN cardinality(ms.roles)>0 THEN 'active' WHEN p.actor NOT LIKE 'person:%' THEN 'stopped' WHEN inv.id IS NOT NULL THEN 'invited' ELSE 'none' END AS account,
  CASE WHEN cardinality(ms.roles)=0 THEN inv.id END AS invite`;
const personJoin=(role:LookupRole)=>`FROM kernel.people p LEFT JOIN kernel.reporting_lines line ON (line.tenant,line.actor)=(p.tenant,p.actor)
  LEFT JOIN kernel.people boss ON (boss.tenant,boss.actor)=(line.tenant,line.manager)
  CROSS JOIN LATERAL (SELECT coalesce(array_agg(m.role ORDER BY m.role),'{}') AS roles FROM kernel.memberships m WHERE (m.tenant,m.actor)=(p.tenant,p.actor)) ms
  LEFT JOIN LATERAL (SELECT i.id,i.role FROM kernel.invites i WHERE ${role==='designer'} AND i.tenant=p.tenant AND i.address=p.email AND ${waitingInvite} ORDER BY i.id LIMIT 1) inv ON true
  WHERE p.tenant=$1 AND $2::text IS NOT NULL AND NOT 'worker'=ANY(ms.roles) AND (${role==='designer'} OR p.actor LIKE 'person:%' OR cardinality(ms.roles)>0)`;
export const peoplePage=12;
export function findPeople({db,who}:Command,role:LookupRole,q:LookupQuery,f:PeopleFilter={}){
  const people=`SELECT x.*,x.team_ids AS teams_in FROM (SELECT ${personFields},p.name||' '||concat_ws(' ',p.job,p.email,boss.name) AS words,
    ARRAY(SELECT m.team FROM kernel.team_members m WHERE (m.tenant,m.actor)=(p.tenant,p.actor))||p.team AS team_ids ${personJoin(role)}) x`;
  // Somebody who got an invite and is not in the list yet. We know only the address.
  const asked=`SELECT 'invite:'||i.id,i.address,NULL,NULL,'{}'::text[],ARRAY[i.role],'invited',i.id,i.address,'{}'::uuid[],'{}'::uuid[] FROM kernel.invites i
    WHERE i.tenant=$1 AND ${waitingInvite} AND NOT EXISTS(SELECT FROM kernel.people p WHERE p.tenant=i.tenant AND p.email=i.address)`;
  return paged<PersonRow>(db,`SELECT y.actor,y.name,y.job,y.manager,y.teams,y.roles,y.account,y.invite,y.words||' '||array_to_string(y.teams,' ') AS words,y.teams_in FROM (${people}${role==='designer'?' UNION ALL '+asked:''}) y`,
    `(lower(s.name)=lower($3)) DESC,(strpos(lower(s.name),lower($3))>0) DESC,lower(s.name),s.actor`,
    `($5='' OR s.account=$5) AND ($6='' OR $6=ANY(s.roles)) AND ($7::uuid IS NULL OR $7=ANY(s.teams_in))`,
    [who.tenant,who.actor,q.term],q.page,peoplePage,[f.account??'',f.role??'',f.team??null]).then(async found=>({...found,rows:found.rows.map(({teams_in:_,...row}:PersonRow&{teams_in?:string[]})=>row as PersonRow),
      choices:(await db.query<{id:string;name:string}>('SELECT id,name FROM kernel.teams WHERE tenant=$1 ORDER BY name',[who.tenant])).rows}));
}
export async function readPerson({db,who}:Command,role:LookupRole,actor:string):Promise<PersonCard>{
  const person=(await db.query(`SELECT ${personFields},boss.actor AS manager_id,p.email,p.phone,p.team,p.revision,
    (SELECT count(*)::int FROM kernel.runs r WHERE r.tenant=p.tenant AND coalesce(r.requested_for,r.started_by)=p.actor) AS requests ${personJoin(role)} AND p.actor=$3`,[who.tenant,who.actor,actor])).rows[0];
  if(!person)throw Error('Workspace record unavailable');
  const jobs=(await db.query(`SELECT ${jobFields} FROM (${myJobs}) j WHERE j.needs=$3 ORDER BY j.due_at NULLS LAST,j.run`,[who.tenant,who.actor,actor])).rows;
  const things=(await db.query(`SELECT l.id AS loan,d.id AS asset,d.reference,d.title,l.issued_at,${loanFields} FROM kernel.equipment_loans l
    JOIN kernel.directory_records d ON (d.tenant,d.id)=(l.tenant,l.asset) ${loanJoin}
    WHERE l.tenant=$1 AND l.borrower=$3 AND l.returned_at IS NULL AND ${open(role)} ORDER BY l.issued_at DESC,l.id LIMIT 50`,[who.tenant,who.actor,actor])).rows;
  return {...person,jobs,things};
}

// The requests of one person, for an administrator. Titles and answers are private, so only the kind of request is here.
export type PersonRequest={run:string;definition:string;state:string;closure_kind:string|null;queued_at:string;by:string|null};
export function personRequests({db,who}:Command,actor:string,q:LookupQuery,state:''|'open'|'closed'){
  return paged<PersonRequest>(db,`SELECT r.run,r.definition,r.state,r.closure_kind,r.queued_at,b.name AS by,concat_ws(' ',r.definition,r.run,b.name) AS words FROM kernel.runs r LEFT JOIN kernel.people b ON (b.tenant,b.actor)=(r.tenant,r.started_by)
    WHERE r.tenant=$1 AND $2::text IS NOT NULL AND coalesce(r.requested_for,r.started_by)=$5`,
    's.queued_at DESC,s.run',`($6='' OR (s.state IN ('ready','waiting'))=($6='open'))`,[who.tenant,who.actor,q.term],q.page,peoplePage,[actor,state]);
}

export function findPlaces({db,who}:Command,role:LookupRole,q:LookupQuery){
  const keep:Record<PlaceFilter,string>={all:'true',jobs:'s.jobs>0',used:'NOT s.archived',unused:'s.archived'};
  return paged<PlaceRow>(db,`SELECT d.id,d.reference,d.title,d.archived,(SELECT c.name FROM kernel.people c WHERE (c.tenant,c.actor)=(d.tenant,d.custodian)) AS only,(SELECT count(*)::int FROM (${myJobs}) j WHERE ${about('d.id')}) AS jobs,d.title||' '||d.reference AS words
    FROM kernel.directory_records d WHERE d.tenant=$1 AND d.kind='place' AND ${open(role)}`,'s.archived,s.title,s.id',keep[q.place??'all'],[who.tenant,who.actor,q.term],q.page);
}
export async function readPlace({db,who}:Command,role:LookupRole,id:string):Promise<PlaceCard>{
  const place=(await db.query(`SELECT d.id,d.reference,d.title,d.archived,(SELECT c.name FROM kernel.people c WHERE (c.tenant,c.actor)=(d.tenant,d.custodian)) AS only FROM kernel.directory_records d WHERE d.tenant=$1 AND d.kind='place' AND d.id=$3 AND ${open(role)}`,[who.tenant,who.actor,id])).rows[0];
  if(!place)throw Error('Workspace record unavailable');
  return {...place,jobs:await jobsAbout(db,who,id)};
}
async function jobsAbout(db:PoolClient,who:Identity,id:string):Promise<Job[]>{
  return (await db.query(`SELECT ${jobFields} FROM (${myJobs}) j WHERE ${about('$3')} ORDER BY j.due_at NULLS LAST,j.run`,[who.tenant,who.actor,id])).rows;
}

const thingFields=()=>`d.id,d.reference,d.title,d.archived,h.name AS holder,l.borrower AS holder_id,d.custodian AS keeper_id,
  (SELECT c.name FROM kernel.people c WHERE (c.tenant,c.actor)=(d.tenant,d.custodian)) AS keeper,l.issued_at AS since,
  (SELECT x.due FROM (SELECT ${loanFields}) x) AS due,(now() AT TIME ZONE 'UTC')::date::text AS today,
  (SELECT count(*)::int FROM (${myJobs}) j WHERE ${about('d.id')}) AS jobs`;
const keepThing:Record<ThingFilter,string>={all:'true',loan:'s.holder_id IS NOT NULL',late:'s.due<s.today',shelf:'s.holder_id IS NULL AND s.keeper_id IS NULL'};
export async function findThings({db,who}:Command,role:LookupRole,q:LookupQuery){
  const source=`SELECT ${thingFields()},concat_ws(' ',d.title,d.reference,h.name) AS words FROM kernel.directory_records d ${heldNow} ${loanJoin}
    WHERE d.tenant=$1 AND d.kind='asset' AND ${open(role)}`;
  const found=await paged<ThingRow>(db,source,'(s.due<s.today) DESC NULLS LAST,s.title,s.reference,s.id',keepThing[q.filter],[who.tenant,who.actor,q.term],q.page);
  const counts=(await db.query(`SELECT count(*) FILTER(WHERE ${keepThing.loan})::int AS loan,count(*) FILTER(WHERE ${keepThing.late})::int AS late,
    count(*) FILTER(WHERE ${keepThing.shelf})::int AS shelf FROM (${source}) s`,[who.tenant,who.actor])).rows[0] as Record<'loan'|'late'|'shelf',number>;
  return {...found,counts};
}
export async function readThing({db,who}:Command,role:LookupRole,id:string):Promise<ThingCard>{
  const thing=(await db.query(`SELECT ${thingFields()} FROM kernel.directory_records d ${heldNow} ${loanJoin}
    WHERE d.tenant=$1 AND d.kind='asset' AND d.id=$3 AND ${open(role)}`,[who.tenant,who.actor,id])).rows[0];
  if(!thing)throw Error('Workspace record unavailable');
  const turns=(await db.query(`SELECT l.id AS loan,borrower.name AS borrower,l.issued_at,giver.name AS issued_by,l.returned_at,taker.name AS returned_by,${loanFields}
    FROM kernel.equipment_loans l ${loanJoin} JOIN kernel.people borrower ON (borrower.tenant,borrower.actor)=(l.tenant,l.borrower)
    LEFT JOIN kernel.people giver ON (giver.tenant,giver.actor)=(l.tenant,l.issued_by) LEFT JOIN kernel.people taker ON (taker.tenant,taker.actor)=(l.tenant,l.returned_by)
    WHERE l.tenant=$1 AND l.asset=$2 ORDER BY l.issued_at DESC,l.id LIMIT 50`,[who.tenant,id])).rows;
  const added=(await db.query(`SELECT e.occurred_at,p.name FROM kernel.events e LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(e.tenant,e.actor)
    WHERE e.tenant=$1 AND e.definition='Directory' AND e.event='directory.created' AND e.cause LIKE '{%' AND e.cause::jsonb->>'id'=$2::text ORDER BY e.seq LIMIT 1`,[who.tenant,id])).rows[0];
  return {...thing,jobs_open:await jobsAbout(db,who,id),turns,added_at:added?.occurred_at??null,added_by:added?.name??null};
}

// Says for each request which answers name a place, a thing or another record.
export async function recordKinds(db:PoolClient,tenant:string,runs:string[]):Promise<Map<string,Record<string,NounField['target']>>>{
  const rows=runs.length?(await db.query(`SELECT r.run,r.request_type,coalesce((SELECT jsonb_object_agg(q->>'id',q->>'kind') FROM jsonb_array_elements(v.graph->'nodes') n,
    jsonb_array_elements(coalesce(n->'questions','[]')) q WHERE n->>'type'='start' AND q->>'kind' IN ('asset','place','custom')),'{}') AS kinds
    FROM kernel.runs r JOIN kernel.versions v USING(tenant,definition,version) WHERE r.tenant=$1 AND r.run=ANY($2::uuid[])`,[tenant,runs])).rows:[];
  return new Map(rows.map(r=>[r.run,{...r.kinds,...(['asset','place','custom'].includes(r.request_type)?{context:r.request_type}:{})}]));
}
