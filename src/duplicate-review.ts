import type {PoolClient} from 'pg';
import {InvalidPublication,type Identity} from './kernel.ts';

export type DuplicateDecision={run:string;primary:string|null;expected:number;id:string;reason:string};
const root=`r.tenant=$1 AND r.parent IS NULL AND NOT EXISTS(
  SELECT FROM kernel.withdrawal_followups f WHERE (f.tenant,f.run)=(r.tenant,r.run))`;
const members=`FROM kernel.duplicate_decisions link JOIN kernel.runs m ON (m.tenant,m.run)=(link.tenant,link.run)
  WHERE link.tenant=$1 AND link.primary_run=$2 AND NOT EXISTS(SELECT FROM kernel.duplicate_decisions newer
    WHERE (newer.tenant,newer.run)=(link.tenant,link.run) AND newer.revision>link.revision)`;
export async function searchDuplicateRequests(db:PoolClient,who:Identity,term:string,page:number){
  const rows=(await db.query(`WITH matches AS MATERIALIZED(
    SELECT r.tenant,r.run,coalesce(r.subject,r.definition) AS title,r.state,r.queued_at FROM kernel.runs r
    WHERE ${root} AND strpos(lower(concat_ws(' ',r.run,r.subject,r.definition)),lower($2))>0
    ORDER BY r.queued_at DESC,r.run LIMIT 11 OFFSET $3)
    SELECT m.run,m.title,m.state,l.primary_run,coalesce(p.subject,p.definition) AS primary_title
    FROM matches m LEFT JOIN LATERAL(SELECT primary_run FROM kernel.duplicate_decisions
      WHERE tenant=m.tenant AND run=m.run ORDER BY revision DESC LIMIT 1) l ON true
    LEFT JOIN kernel.runs p ON (p.tenant,p.run)=(m.tenant,l.primary_run) ORDER BY m.queued_at DESC,m.run`,[who.tenant,term,page*10])).rows;
  return {rows:rows.slice(0,10),more:rows.length>10};
}
export async function duplicateReview(db:PoolClient,who:Identity,run:string,page:number){
  const row=(await db.query(`SELECT r.run,coalesce(r.subject,r.definition) AS title,r.state,
    coalesce(l.revision,0) AS revision,l.reason,l.primary_run,coalesce(p.subject,p.definition) AS primary_title,
    (SELECT coalesce(json_agg(sub),'[]') FROM (SELECT m.run,coalesce(m.subject,m.definition) AS title,m.state ${members}
      ORDER BY link.reviewed_at DESC,m.run LIMIT 11 OFFSET $3) sub) AS members
    FROM kernel.runs r LEFT JOIN LATERAL(SELECT revision,primary_run,reason FROM kernel.duplicate_decisions
      WHERE tenant=r.tenant AND run=r.run ORDER BY revision DESC LIMIT 1) l ON true
    LEFT JOIN kernel.runs p ON (p.tenant,p.run)=(r.tenant,l.primary_run) WHERE ${root} AND r.run=$2`,[who.tenant,run,page*10])).rows[0];
  if(!row)throw new InvalidPublication('Request unavailable for duplicate review.');
  return {...row,members:row.members.slice(0,10),more:row.members.length>10};
}
export async function decideDuplicate(db:PoolClient,who:Identity,d:DuplicateDecision){
  if(!d.reason.trim()||d.reason.trim().length>500||d.primary===d.run)throw new InvalidPublication('Choose a different primary request and enter the reason for this review.');
  const reason=d.reason.trim();
  // Serialize group changes so opposing links cannot create a cycle between reviews.
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,119))',[who.tenant]);
  const replay=(await db.query('SELECT run,primary_run,actor,reason,revision FROM kernel.duplicate_decisions WHERE tenant=$1 AND command=$2',[who.tenant,d.id])).rows[0];
  if(replay){
    if(replay.run!==d.run||replay.primary_run!==d.primary||replay.actor!==who.actor||replay.reason!==reason||replay.revision!==d.expected+1)
      throw new InvalidPublication('This review submission was already used with different details.');
    return {revision:replay.revision};
  }
  const sources=(await db.query(`SELECT r.run,r.definition,r.version,l.primary_run,coalesce(l.revision,0) AS revision FROM kernel.runs r
    LEFT JOIN LATERAL(SELECT primary_run,revision FROM kernel.duplicate_decisions
      WHERE tenant=r.tenant AND run=r.run ORDER BY revision DESC LIMIT 1) l ON true
    WHERE ${root} AND r.run=ANY($2::uuid[])`,[who.tenant,d.primary?[d.run,d.primary]:[d.run]])).rows;
  const source=sources.find(r=>r.run===d.run),primary=sources.find(r=>r.run===d.primary);
  if(!source||(d.primary&&!primary))throw new InvalidPublication('Request unavailable for duplicate review.');
  if(source.revision!==d.expected)throw Error('Duplicate review changed. Reload the review before saving.');
  if(source.primary_run===d.primary)throw new InvalidPublication('Choose a change to the duplicate link.');
  if(primary?.primary_run)throw new InvalidPublication('This request already points to a primary request. Select its primary request.');
  if(primary&&(await db.query('SELECT 1 '+members+' LIMIT 1',[who.tenant,d.run])).rowCount)
    throw new InvalidPublication('This request is the primary for other requests. Move or clear those links first.');
  const revision=d.expected+1;
  await db.query(`INSERT INTO kernel.duplicate_decisions(tenant,run,revision,primary_run,command,actor,reason)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[who.tenant,d.run,revision,d.primary,d.id,who.actor,reason]);
  // Audit both sides of a move without publishing the private subject or notes to either requester.
  const affected=[d.run,source.primary_run,d.primary].filter(Boolean);
  await db.query(`INSERT INTO kernel.events(tenant,run,definition,revision,actor,authority,event,cause)
    SELECT tenant,run,definition,version,$3,'manager','request.duplicate_reviewed',$4 FROM kernel.runs
    WHERE tenant=$1 AND run=ANY($2::uuid[])`,[who.tenant,affected,who.actor,JSON.stringify({request:d.run,previous:source.primary_run,primary:d.primary,revision,reason})]);
  return {revision};
}
