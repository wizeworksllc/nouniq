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
export type LookupQuery={term:string;page:number;filter:ThingFilter};
const size=20;

export type PersonRow={actor:string;name:string;manager:string|null;teams:string[]};
export type Job={run:string;title:string;definition:string;request_type:string|null;requester:string|null;instructions:string;due_at:string|null;waiting:boolean};
export type Held={loan:string;asset:string;reference:string;title:string;issued_at:string;due:string|null;today:string};
export type PersonCard=PersonRow&{manager_id:string|null;jobs:Job[];things:Held[]};
export type PlaceRow={id:string;reference:string;title:string;jobs:number};
export type PlaceCard=Omit<PlaceRow,'jobs'>&{jobs:Job[]};
export type ThingRow={id:string;reference:string;title:string;holder:string|null;holder_id:string|null;keeper:string|null;keeper_id:string|null;since:string|null;due:string|null;today:string;jobs:number;archived:boolean};
export type Turn={loan:string;borrower:string;issued_at:string;issued_by:string|null;returned_at:string|null;returned_by:string|null;due:string|null};
export type ThingCard=ThingRow&{jobs_open:Job[];turns:Turn[];added_at:string|null;added_by:string|null};
export type Found<T>={rows:T[];matched:number;page:number;total:number};

// Full request details belong to the person who has the job. A job that nobody took yet shows only its kind, in the team queue.
const myJobs=`SELECT t.run,coalesce(r.subject,r.definition) AS title,r.definition,r.request_type,r.started_by,r.answers,
  CASE WHEN r.started_by LIKE 'portal:%' THEN 'A customer' ELSE asker.name END AS requester,t.instructions,t.due_at,
  EXISTS(SELECT FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL) AS waiting
  FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(r.tenant,r.started_by)
  WHERE t.tenant=$1 AND t.assignee=$2 AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL`;
const jobFields='j.run,j.title,j.definition,j.request_type,j.requester,j.instructions,j.due_at,j.waiting';
// A request names a place or a thing in one of its answers.
const about=(id:string)=>`EXISTS(SELECT FROM jsonb_array_elements(j.answers) a WHERE a->>'value'=${id}::text)`;
// A record that is for one person only stays hidden from everybody else who looks it up.
const open=(role:LookupRole)=>role==='designer'?'$2::text IS NOT NULL':'NOT d.archived AND (d.custodian IS NULL OR d.custodian=$2)';
const heldNow=`LEFT JOIN kernel.equipment_loans l ON (l.tenant,l.asset)=(d.tenant,d.id) AND l.returned_at IS NULL
  LEFT JOIN kernel.people h ON (h.tenant,h.actor)=(l.tenant,l.borrower)`;

async function paged<T>(db:PoolClient,source:string,order:string,keep:string,args:unknown[],page:number):Promise<Found<T>>{
  // $1 and $2 are the workspace and the viewer. $3 is the search text.
  return (await db.query(`WITH source AS MATERIALIZED(${source}),matches AS MATERIALIZED(
      SELECT s.*,row_number() OVER(ORDER BY ${order}) AS pos FROM source s WHERE ($3='' OR strpos(lower(s.words),lower($3))>0) AND ${keep}
    ),counts AS(SELECT count(*)::int AS matched,least(greatest(0,(count(*)::int-1)/${size}),$4::int) AS page FROM matches)
    SELECT matched,page,(SELECT count(*)::int FROM source) AS total,coalesce((SELECT jsonb_agg(to_jsonb(m)-'pos'-'words' ORDER BY pos) FROM matches m
      WHERE pos>page*${size} AND pos<=page*${size}+${size}),'[]'::jsonb) AS rows FROM counts`,[...args,page])).rows[0];
}

const personFields=`p.actor,p.name,boss.name AS manager,ARRAY(SELECT g.name FROM kernel.team_members m JOIN kernel.teams g ON (g.tenant,g.id)=(m.tenant,m.team)
  WHERE (m.tenant,m.actor)=(p.tenant,p.actor) ORDER BY g.name) AS teams`;
const personJoin=`FROM kernel.people p LEFT JOIN kernel.reporting_lines line ON (line.tenant,line.actor)=(p.tenant,p.actor)
  LEFT JOIN kernel.people boss ON (boss.tenant,boss.actor)=(line.tenant,line.manager)
  WHERE p.tenant=$1 AND $2::text IS NOT NULL AND EXISTS(SELECT FROM kernel.memberships ms WHERE (ms.tenant,ms.actor)=(p.tenant,p.actor) AND ms.role<>'worker')`;
export function findPeople({db,who}:Command,q:LookupQuery){
  return paged<PersonRow>(db,`SELECT ${personFields},p.name||' '||coalesce(boss.name,'')||' '||coalesce((SELECT string_agg(g.name,' ') FROM kernel.team_members m
    JOIN kernel.teams g ON (g.tenant,g.id)=(m.tenant,m.team) WHERE (m.tenant,m.actor)=(p.tenant,p.actor)),'') AS words ${personJoin}`,
    `(lower(s.name)=lower($3)) DESC,(strpos(lower(s.name),lower($3))>0) DESC,s.name,s.actor`,'true',[who.tenant,who.actor,q.term],q.page);
}
export async function readPerson({db,who}:Command,role:LookupRole,actor:string):Promise<PersonCard>{
  const person=(await db.query(`SELECT ${personFields},boss.actor AS manager_id ${personJoin} AND p.actor=$3`,[who.tenant,who.actor,actor])).rows[0];
  if(!person)throw Error('Workspace record unavailable');
  const jobs=(await db.query(`SELECT ${jobFields} FROM (${myJobs}) j WHERE j.started_by=$3 ORDER BY j.due_at NULLS LAST,j.run`,[who.tenant,who.actor,actor])).rows;
  const things=(await db.query(`SELECT l.id AS loan,d.id AS asset,d.reference,d.title,l.issued_at,${loanFields} FROM kernel.equipment_loans l
    JOIN kernel.directory_records d ON (d.tenant,d.id)=(l.tenant,l.asset) ${loanJoin}
    WHERE l.tenant=$1 AND l.borrower=$3 AND l.returned_at IS NULL AND ${open(role)} ORDER BY l.issued_at DESC,l.id LIMIT 50`,[who.tenant,who.actor,actor])).rows;
  return {...person,jobs,things};
}

export function findPlaces({db,who}:Command,role:LookupRole,q:LookupQuery){
  return paged<PlaceRow>(db,`SELECT d.id,d.reference,d.title,(SELECT count(*)::int FROM (${myJobs}) j WHERE ${about('d.id')}) AS jobs,d.title||' '||d.reference AS words
    FROM kernel.directory_records d WHERE d.tenant=$1 AND d.kind='place' AND ${open(role)}`,'s.title,s.id','true',[who.tenant,who.actor,q.term],q.page);
}
export async function readPlace({db,who}:Command,role:LookupRole,id:string):Promise<PlaceCard>{
  const place=(await db.query(`SELECT d.id,d.reference,d.title FROM kernel.directory_records d WHERE d.tenant=$1 AND d.kind='place' AND d.id=$3 AND ${open(role)}`,[who.tenant,who.actor,id])).rows[0];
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
