import {createHash,randomBytes} from 'node:crypto';
import type {PoolClient} from 'pg';
import {InvalidPublication,type Command} from './kernel.ts';
import {readPaths,type PathStep} from './request-path.ts';

// A person can ask for something for another person (ADR-042).
type Context=Pick<Command,'db'|'who'>;
// Somebody who can need something: a person without an account, or one who can sign in. Never an agent.
const canNeed=`p.tenant=$1 AND (p.actor LIKE 'person:%' OR EXISTS(SELECT FROM kernel.memberships m WHERE (m.tenant,m.actor)=(p.tenant,p.actor) AND m.role NOT IN ('agent','worker')))`;

export async function personWhoNeeds({db,who}:Context,id:string|null):Promise<string|null>{
  if(!id||id===who.actor)return null;
  if(!(await db.query('SELECT FROM kernel.people p WHERE '+canNeed+' AND p.actor=$2 FOR SHARE',[who.tenant,id])).rowCount)
    throw new InvalidPublication('This person is not here anymore. Pick somebody else.');
  return id;
}

export type Needer={id:string;name:string;job:string|null};
export async function peopleToAskFor({db,who}:Context,term:string,id?:string):Promise<Needer[]>{
  return (await db.query<Needer>(`SELECT p.actor AS id,p.name,p.job FROM kernel.people p WHERE ${canNeed} AND p.actor<>$2
    AND CASE WHEN $4::text IS NOT NULL THEN p.actor=$4 ELSE length($3)>=2 AND strpos(lower(concat_ws(' ',p.name,p.job)),lower($3))>0 END
    ORDER BY (strpos(lower(p.name),lower($3))=1) DESC,lower(p.name),p.actor LIMIT 8`,[who.tenant,who.actor,term.trim(),id??null])).rows;
}

export const linkDigest=(key:string)=>createHash('sha256').update(key).digest('hex');
// Each email has its own key, so an old email still opens the request for 30 days.
export async function newRequestLink(db:PoolClient,tenant:string,run:string,person:string){
  const key=randomBytes(24).toString('base64url');
  await db.query('DELETE FROM kernel.request_links WHERE tenant=$1 AND expires_at<=now()',[tenant]);
  await db.query('INSERT INTO kernel.request_links(digest,tenant,run,person) VALUES($1,$2,$3,$4)',[linkDigest(key),tenant,run,person]);
  return key;
}

// No answers, messages or files: an email can be forwarded, and this page asks for no password.
export type LinkedRequest={workspace:string;title:string;asked_by:string|null;state:string;outcome:string|null;queued_at:string;mail:boolean;path:PathStep[];
  question:{id:string;node:string;question:string;confirmation:boolean;by:string|null}|null};
export async function readRequestLink({db,who}:Context,run:string):Promise<LinkedRequest>{
  const row=(await db.query(`SELECT w.title AS workspace,coalesce(r.subject,r.definition) AS title,asker.name AS asked_by,r.state,r.outcome,r.queued_at,
      NOT EXISTS(SELECT FROM kernel.mail_preferences f WHERE (f.tenant,f.actor)=($1,$2) AND NOT f.enabled) AS mail,
      (SELECT jsonb_build_object('id',c.id,'node',c.node,'question',c.question,'confirmation',c.confirmation,'by',b.name) FROM kernel.clarifications c
        LEFT JOIN kernel.people b ON (b.tenant,b.actor)=(c.tenant,c.asked_by)
        WHERE (c.tenant,c.run,c.node)=(r.tenant,r.run,r.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL AND r.state='waiting' LIMIT 1) AS question
    FROM kernel.runs r JOIN kernel.workspaces w USING(tenant) LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(r.tenant,r.started_by)
    WHERE r.tenant=$1 AND r.run=$3 AND r.requested_for=$2`,[who.tenant,who.actor,run])).rows[0];
  if(!row)throw Error('Run unavailable');
  return {...row,path:(await readPaths(db,who.tenant,[run],who.actor,false)).get(run)??[]};
}
