import type { PoolClient } from 'pg';
import type { Identity } from './kernel.ts';
import { manifest, parseFiles } from './attachments.ts';
import {countDraft} from './draft-activity.ts';
import { collectAnswers, InvalidAnswers, visibleQuestions,type Question } from './intake.ts';

type Row = {
  id:string; definition:string; version:number; revision:number; last_change:string|null;
  request_type:'asset'|'place'|'custom'|'general'|null;answers:Record<string,string>; questions:Question[]; current_version:number; eligible:boolean;requested_for:string|null;for_name:string|null;
};
type Context = { db:PoolClient; who:Identity };
const scope = (who:Identity,id:string) => [who.tenant,who.actor,id];
export const intakeKey = (id:string) => '@intake/' + id;

export async function previousSubmission({db,who}:Context,id:string):Promise<string|undefined> {
  return (await db.query('SELECT run FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3',
    [who.tenant,who.actor,intakeKey(id)])).rows[0]?.run;
}
export async function loadIntake({db,who}:Context,id:string,lock=false) {
  const result = await db.query<Row>(`SELECT d.id,d.definition,d.version,d.requested_for,(SELECT o.name FROM kernel.people o WHERE (o.tenant,o.actor)=(d.tenant,d.requested_for)) AS for_name,d.request_type,d.revision,d.answers,d.last_change,
      COALESCE(node->'questions','[]') AS questions, latest.version AS current_version,
      (d.request_type IS NOT NULL OR kernel.service_available(d.tenant,d.definition,d.actor)) AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(latest.graph->'nodes') s
        WHERE s->>'type'='approval' AND s->>'assignment' IS NULL AND s->>'assignee'=d.actor) AS eligible
    FROM kernel.intake_drafts d JOIN kernel.versions v USING(tenant,definition,version)
    CROSS JOIN LATERAL jsonb_array_elements(v.graph->'nodes') node
    CROSS JOIN LATERAL (SELECT version,graph FROM kernel.versions
      WHERE tenant=d.tenant AND definition=d.definition ORDER BY version DESC LIMIT 1) latest
    WHERE d.tenant=$1 AND d.actor=$2 AND d.id=$3 AND node->>'type'='start'` + (lock?' FOR UPDATE OF d':''),scope(who,id));
  const item=result.rows[0];
  if(item?.request_type)item.questions=item.questions.filter(q=>q.id!=='context'||item.request_type!=='general').map(q=>q.id==='context'?{...q,kind:item.request_type as 'asset'|'place'|'custom'}:q);
  return item as Row|undefined;
}
async function prefillIntake(ctx:Context,id:string){
  const {db,who}=ctx;
  const draft=await loadIntake(ctx,id);
  if(!draft?.questions.some(q=>q.prefill))return;
  // A form about somebody else starts with their name, manager and things.
  const needs=draft.requested_for??who.actor;
  const person=(await db.query(`SELECT p.name AS requester,m.name AS manager FROM kernel.people p
    LEFT JOIN kernel.reporting_lines l ON (l.tenant,l.actor)=(p.tenant,p.actor)
    LEFT JOIN kernel.people m ON (m.tenant,m.actor)=(l.tenant,l.manager) WHERE p.tenant=$1 AND p.actor=$2`,[who.tenant,needs])).rows[0];
  const assigned=await db.query(`SELECT kind,min(id::text) AS id FROM kernel.directory_records WHERE tenant=$1 AND custodian=$2
    AND NOT archived GROUP BY kind HAVING count(*)=1`,[who.tenant,needs]);
  const values:Record<string,string>=Object.create(null);
  for(const q of draft.questions){
    if(!q.prefill||!visibleQuestions(draft.questions,values).includes(q))continue;
    const value=q.prefill==='assigned'?assigned.rows.find(r=>r.kind===q.kind)?.id:person?.[q.prefill];
    if(value)values[q.id]=value;
  }
  if(Object.keys(values).length)await db.query('UPDATE kernel.intake_drafts SET answers=$4::jsonb WHERE tenant=$1 AND actor=$2 AND id=$3',[...scope(who,id),JSON.stringify(values)]);
}

export async function createIntake(ctx:Context,id:string,definition:string,version:number,category:'asset'|'place'|'custom'|'general'|null=null,needs:string|null=null) {
  const {db,who} = ctx;
  const row = await db.query(`INSERT INTO kernel.intake_drafts(tenant,actor,id,definition,version,request_type,requested_for)
    SELECT $1,$2,$3,$4,$5,$7,$8 FROM (SELECT version,graph FROM kernel.versions
      WHERE tenant=$1 AND definition=$4 ORDER BY version DESC LIMIT 1) latest
    WHERE version=$5 AND (kernel.service_available($1,$4,$2) AND $7::text IS NULL OR $7 IS NOT NULL AND EXISTS
      (SELECT FROM kernel.service_directory WHERE tenant=$1 AND definition=$4 AND managed)) AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(graph->'nodes') s
      WHERE s->>'type'='approval' AND s->>'assignment' IS NULL AND s->>'assignee' IN ($2,$8))
    AND NOT EXISTS (SELECT 1 FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$6)
    ON CONFLICT DO NOTHING RETURNING id`,[...scope(who,id),definition,version,intakeKey(id),category,needs]);
  if(row.rowCount)await countDraft(db,who.tenant,'Workspace','created');
  if(row.rowCount && !category)await prefillIntake(ctx,id);
  if (!row.rowCount) {
    const existing = await loadIntake(ctx,id);
    if (existing?.definition!==definition || existing.version!==version || existing.request_type!==category || existing.requested_for!==needs) throw new InvalidAnswers('The service changed. Reopen it from the catalog.');
  }
  return {id};
}
export async function readIntake(ctx:Context,id:string) {
  const draft = await loadIntake(ctx,id,true);
  if (!draft) {
    const run = await previousSubmission(ctx,id);
    if (run) return {run};
    throw Error('Request draft unavailable');
  }
  const files = await ctx.db.query(`SELECT id,name,octet_length(bytes) AS size FROM kernel.intake_draft_files
    WHERE tenant=$1 AND actor=$2 AND draft=$3 ORDER BY name,id`,scope(ctx.who,id));
  return {draft:{...draft,files:files.rows}};
}
export async function updateIntake(ctx:Context,id:string,revision:number,change:string,answers:unknown,uploads:unknown) {
  const draft = await loadIntake(ctx,id,true);
  if (!draft) throw Error('Request draft unavailable');
  const params = scope(ctx.who,id);
  if (draft.last_change===change && draft.revision===revision+1) {
    const same=await ctx.db.query('SELECT answers=$4::jsonb AS answers FROM kernel.intake_drafts WHERE tenant=$1 AND actor=$2 AND id=$3',
      [...params,JSON.stringify(answers)]);
    let sameFiles=true;
    if (uploads!==undefined) {
      const stored=await ctx.db.query('SELECT id,name,bytes FROM kernel.intake_draft_files WHERE tenant=$1 AND actor=$2 AND draft=$3',params);
      sameFiles=JSON.stringify(manifest(stored.rows))===JSON.stringify(manifest(parseFiles(uploads)));
    }
    if (!same.rows[0].answers || !sameFiles) throw Error('Request draft changed. Use a new change ID for different edits.');
    return {revision:draft.revision};
  }
  if (draft.revision!==revision) throw Error('Request draft changed. Reopen the saved draft to see the latest edits.');
  // Check field IDs and bounds while retaining partially entered text verbatim.
  collectAnswers(draft.questions,answers,true);
  if (uploads!==undefined) {
    const files = parseFiles(uploads);
    await ctx.db.query('DELETE FROM kernel.intake_draft_files WHERE tenant=$1 AND actor=$2 AND draft=$3',params);
    for (const f of files) await ctx.db.query('INSERT INTO kernel.intake_draft_files(tenant,actor,draft,id,name,bytes) VALUES($1,$2,$3,$4,$5,$6)',
      [...params,f.id,f.name,f.bytes]);
  }
  await ctx.db.query(`UPDATE kernel.intake_drafts SET answers=$4,revision=revision+1,last_change=$5,updated_at=now()
    WHERE tenant=$1 AND actor=$2 AND id=$3`,[...params,JSON.stringify(answers),change]);
  return {revision:revision+1};
}
export async function discardIntake({db,who}:Context,id:string,revision:number,action:'submitted'|'discarded'='discarded') {
  const result=await db.query('DELETE FROM kernel.intake_drafts WHERE tenant=$1 AND actor=$2 AND id=$3 AND revision=$4',
    [...scope(who,id),revision]);
  if (!result.rowCount) throw Error('Request draft changed. Reopen the saved draft to see the latest edits.');
  await countDraft(db,who.tenant,'Workspace',action);
  return {discarded:true};
}
