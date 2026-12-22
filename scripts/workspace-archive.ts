import pg from 'pg';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {open,readFile,unlink} from 'node:fs/promises';
import {createGzip,createGunzip} from 'node:zlib';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';
import {applyKernelMigrations} from './kernel-migrations.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
export const identifier=(value:string)=>'"'+value.replaceAll('"','""')+'"';
type Table={name:string;columns:string[];signature:string;parents:string[]};

export async function catalog(db:pg.Client){
  const {rows}=await db.query<Table>(`SELECT t.relname AS name,array_agg(a.attname::text ORDER BY a.attnum) AS columns,
    string_agg(a.attname||':'||format_type(a.atttypid,a.atttypmod)||':'||a.attnotnull||':'||a.attidentity::text,',' ORDER BY a.attnum) AS signature,
    ARRAY(SELECT DISTINCT ref.relname::text FROM pg_constraint fk JOIN pg_class ref ON ref.oid=fk.confrelid
      WHERE fk.contype='f' AND fk.conrelid=t.oid AND fk.confrelid<>t.oid ORDER BY 1) AS parents
    FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_attribute a ON a.attrelid=t.oid
    WHERE n.nspname='kernel' AND t.relkind IN ('r','p') AND t.relname<>'migrations' AND a.attnum>0 AND NOT a.attisdropped
    GROUP BY t.oid,t.relname ORDER BY t.relname COLLATE "C"`);
  if(!rows.length||rows.some(t=>!t.columns.includes('tenant')))throw Error('Unsupported workspace schema.');
  const tables:Table[]=[],done=new Set<string>();
  while(tables.length<rows.length){
    const t=rows.find(t=>!done.has(t.name)&&t.parents.every(p=>done.has(p)));
    if(!t)throw Error('Unsupported workspace table dependencies.');
    done.add(t.name);tables.push(t);
  }
  const versions=(await db.query('SELECT name FROM kernel.migrations ORDER BY name COLLATE "C"')).rows.map(m=>m.name);
  return {tables,schema:sha(JSON.stringify([versions,tables]))};
}

function digestTap(hash:ReturnType<typeof createHash>){
  return new Transform({transform(chunk,_,next){hash.update(chunk);next(null,chunk);}});
}

export async function exportWorkspace(db:pg.Client,tenant:string,file:string){
  if(!uuid.test(tenant))throw Error('Supply the workspace UUID.');
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  let created=false;
  try{
    if(!(await db.query('SELECT FROM kernel.workspaces WHERE tenant=$1',[tenant])).rowCount)throw Error('Workspace unavailable.');
    const {tables,schema}=await catalog(db),counts:Record<string,number>={};
    async function* lines(){
      yield JSON.stringify({format:'nouniq.workspace/1',tenant,schema})+'\n';
      for(const t of tables){
        const name=identifier(t.name);yield 'TABLE '+t.name+'\n';let count=0;
        await db.query('DECLARE archive_rows NO SCROLL CURSOR FOR SELECT row_to_json(r)::text AS data FROM kernel.'+name+' r WHERE r.tenant=$1',[tenant]);
        for(;;){
          const {rows}=await db.query('FETCH FORWARD 16 FROM archive_rows');
          if(!rows.length)break;
          for(const row of rows){yield row.data+'\n';count++;}
        }
        await db.query('CLOSE archive_rows');yield 'END '+count+'\n';counts[t.name]=count;
      }
      yield 'COMPLETE\n';
    }
    const output=await open(file,'wx',0o600);created=true;
    const digest=createHash('sha256');
    try{await pipeline(Readable.from(lines()),createGzip(),digestTap(digest),output.createWriteStream());}
    finally{await output.close();}
    await db.query('COMMIT');return {tenant,digest:digest.digest('hex'),counts};
  }catch(e){await db.query('ROLLBACK');if(created)await unlink(file);throw e;}
}

async function loadWorkspace(db:pg.Client,file:string,expected:string){
  const {tables,schema}=await catalog(db),counts:Record<string,number>={};
  const hash=createHash('sha256'),unzip=createGunzip();
  const stream=pipeline(createReadStream(file),digestTap(hash),unzip);
  // Attach rejection immediately, including while the importer is waiting on PostgreSQL.
  void stream.catch(()=>{});
  const reader=createInterface({input:unzip,crlfDelay:Infinity}),lines=reader[Symbol.asyncIterator]();
  const next=async()=>{const line=await lines.next();if(line.done)throw Error('Incomplete workspace archive.');return line.value;};
  try{
    const header=JSON.parse(await next());
    if(header?.format!=='nouniq.workspace/1'||!uuid.test(header.tenant)||schema!==header.schema)throw Error('Workspace archive and destination schema do not match.');
    const tenant=String(header.tenant);
    for(const t of tables){
      if(await next()!=='TABLE '+t.name)throw Error('Unexpected archive table.');
      const table='kernel.'+identifier(t.name);
      // Suppress application enqueue triggers only. Foreign keys, checks and uniqueness remain enforced.
      await db.query('ALTER TABLE '+table+' DISABLE TRIGGER USER');
      await db.query('CREATE TEMP TABLE incoming (LIKE '+table+') ON COMMIT DROP');
      let count=0,batch:string[]=[],size=0;
      async function flush(){
        if(!batch.length)return;
        await db.query('INSERT INTO pg_temp.incoming SELECT * FROM json_populate_recordset(NULL::'+table+',$1::json)',['['+batch.join(',')+']']);
        batch=[];size=0;
      }
      for(;;){
        const line=await next();
        if(line==='END '+count){await flush();break;}
        if(!line.startsWith('{'))throw Error('Invalid archive row or count in '+t.name);
        batch.push(line);size+=line.length;count++;
        if(batch.length>=100||size>=1024*1024)await flush();
      }
      if((await db.query('SELECT FROM pg_temp.incoming WHERE tenant IS DISTINCT FROM $1::uuid LIMIT 1',[tenant])).rowCount)throw Error('Archive contains records from another workspace.');
      await db.query('INSERT INTO '+table+' OVERRIDING SYSTEM VALUE SELECT * FROM pg_temp.incoming');
      await db.query('DROP TABLE pg_temp.incoming');
      await db.query('ALTER TABLE '+table+' ENABLE TRIGGER USER');counts[t.name]=count;
    }
    if(counts.workspaces!==1||await next()!=='COMPLETE'||!(await lines.next()).done)throw Error('Incomplete workspace archive.');
    await stream;if(hash.digest('hex')!==expected)throw Error('Workspace archive checksum changed during import.');
    const seq=(await db.query('SELECT coalesce(max(seq),0)+1 AS next FROM kernel.events')).rows[0].next;
    if(!/^[0-9]+$/.test(seq))throw Error('Invalid event sequence.');
    await db.query('ALTER SEQUENCE kernel.events_seq_seq RESTART WITH '+seq);
    return {tenant,counts};
  }finally{reader.close();unzip.destroy();await stream.catch(()=>{});}
}

export async function stageWorkspace(ownerUrl:string,file:string,expected:string){
  if(!/^[0-9a-f]{64}$/.test(expected))throw Error('Supply the SHA-256 digest from export.');
  const check=createHash('sha256');for await(const chunk of createReadStream(file))check.update(chunk);
  if(check.digest('hex')!==expected)throw Error('Workspace archive checksum mismatch.');
  const admin=new pg.Client({connectionString:ownerUrl}),name='nouniq_stage_'+randomUUID().replaceAll('-','');
  const dest=new URL(ownerUrl);dest.pathname='/'+name;dest.searchParams.delete('dbname');
  const db=new pg.Client({connectionString:dest.toString()});
  let created=false,connected=false;
  await admin.connect();
  try{
    await admin.query('CREATE DATABASE '+name+' TEMPLATE template0 ALLOW_CONNECTIONS false');created=true;
    await admin.query('REVOKE CONNECT ON DATABASE '+name+' FROM PUBLIC');
    await admin.query('ALTER DATABASE '+name+' ALLOW_CONNECTIONS true');
    await db.connect();connected=true;
    if((await db.query("SELECT has_database_privilege('nouniq_app',current_database(),'CONNECT') OR has_database_privilege('nouniq_auth',current_database(),'CONNECT') AS allowed")).rows[0].allowed)
      throw Error('Staging database permits application connections.');
    await db.query(await readFile(new URL('../db/001-kernel.sql',import.meta.url),'utf8'));
    await applyKernelMigrations(db);
    await db.query('BEGIN');
    await db.query('SET CONSTRAINTS ALL IMMEDIATE');
    const result=await loadWorkspace(db,file,expected);
    await db.query('CREATE SCHEMA recovery');
    await db.query('REVOKE ALL ON SCHEMA recovery FROM PUBLIC');
    await db.query('CREATE TABLE recovery.archive(tenant uuid PRIMARY KEY,digest text NOT NULL,activated_at timestamptz,approval text)');
    await db.query('INSERT INTO recovery.archive(tenant,digest) VALUES($1,$2)',[result.tenant,expected]);
    // Never replay an imported lease or infer login rights from an archived membership.
    const review=(await db.query(`SELECT
      (SELECT count(DISTINCT actor)::int FROM kernel.memberships WHERE tenant=$1 AND role<>'worker') AS identities_to_map,
      (SELECT count(*)::int FROM kernel.runs WHERE tenant=$1 AND state IN ('waiting','ready')) AS unfinished,
      (SELECT count(*)::int FROM kernel.tasks t WHERE t.tenant=$1 AND completed_by IS NULL AND cancelled_at IS NULL
         AND t.assignee IS NOT NULL AND NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=$1 AND m.actor=t.assignee
           AND (t.approval_group IS NULL OR EXISTS(SELECT FROM kernel.approval_groups g
            WHERE (g.tenant,g.id)=(t.tenant,t.approval_group) AND m.actor=ANY(g.members)))
          AND m.role=CASE WHEN t.kind='approval' THEN 'manager' ELSE 'provider' END)) AS invalid_assignments,
      (SELECT count(*)::int FROM kernel.attachments WHERE tenant=$1 AND quarantined) AS quarantined,
      (SELECT count(*)::int FROM kernel.attachments WHERE tenant=$1 AND hold) AS retained,
      (SELECT count(*)::int FROM kernel.deliveries WHERE tenant=$1 AND state IN ('sending','blocked','queued','retrying')) AS receipts,
      (SELECT count(*)::int FROM kernel.provisioning WHERE tenant=$1 AND state IN ('sending','queued')) AS directory_jobs,
      (SELECT count(*)::int FROM kernel.mail WHERE tenant=$1 AND state IN ('sending','blocked','queued')) AS notices,
      (SELECT count(*)::int FROM kernel.webhook_deliveries WHERE tenant=$1 AND state IN ('sending','blocked','queued')) AS webhooks`,[result.tenant])).rows[0];

    await db.query('COMMIT');
    return {database:name,...result,review,activated:false};
  }catch(e){
    if(connected){await db.end();connected=false;}
    if(created)await admin.query('DROP DATABASE '+name);
    throw e;
  }finally{if(connected)await db.end();await admin.end();}
}

// Compare only fixed table names. Hash rows in PostgreSQL so no filenames,
// request answers or file contents are loaded into the operator process.
async function custodyState(client:pg.Client,tenant:string){
  await client.query("SET LOCAL TIME ZONE 'UTC'");
  const groups={
    files:['attachments','attachment_disposals'],
    drafts:['draft_activity','intake_drafts','intake_draft_files','support_drafts','support_uploads','agent_files','saved_views'],
    visibility:['request_ratings','service_advisories','advisory_responses','retention_policies','support_portals','noun_types','noun_schemas','noun_items','directory_records'],
    work:['request_updates','handoff_notes','agent_drafts','clarifications','approval_groups','provider_limits','task_effort','equipment_loans','equipment_terms','equipment_returns','tasks','runs','withdrawals','team_members','approval_coverage']
  };
  const result:Record<string,string>={};
  for(const [group,tables] of Object.entries(groups)){
    const parts=tables.map(table=>`SELECT '`+table+`' AS resource,encode(sha256(convert_to(to_jsonb(r)::text,'UTF8')),'hex') AS fingerprint
      FROM kernel.`+table+` r WHERE r.tenant=$1`);
    const rows=await client.query(`SELECT encode(sha256(convert_to(coalesce(string_agg(resource||fingerprint,',' ORDER BY resource COLLATE "C",fingerprint COLLATE "C"),''),'UTF8')),'hex') AS digest
      FROM (`+parts.join(' UNION ALL ')+') fingerprints',[tenant]);
    result[group]=rows.rows[0].digest;
  }
  return result;
}

// A stage can become a separately addressable kernel database. Nothing here
// changes the source, copies credentials, starts workers or switches the host.
export async function reviewActivation(ownerUrl:string,name:string,digest:string,approval?:string){
  if(!/^nouniq_stage_[a-f0-9]{32}$/.test(name)||!/^[a-f0-9]{64}$/.test(digest))throw Error('Choose a staged workspace and its archive digest.');
  const target=new URL(ownerUrl);target.pathname='/'+name;target.searchParams.delete('dbname');
  const db=new pg.Client({connectionString:target.toString()}),source=new pg.Client({connectionString:ownerUrl});
  await source.connect();
  try{
    await db.connect();await db.query('BEGIN');
    const manifest=(await db.query('SELECT * FROM recovery.archive WHERE digest=$1 FOR UPDATE',[digest])).rows[0];
    if(!manifest||manifest.activated_at)throw Error('Archive mismatch or stage already activated.');
    const tenant=manifest.tenant;
    if((await db.query(`SELECT current_database()<>$1 OR has_database_privilege('nouniq_app',current_database(),'CONNECT')
        OR has_database_privilege('nouniq_auth',current_database(),'CONNECT') OR
        (SELECT count(*) FROM kernel.workspaces)<>1 OR NOT EXISTS(SELECT FROM kernel.workspaces WHERE tenant=$2) AS unsafe`,[name,tenant])).rows[0].unsafe)
      throw Error('This database is not an isolated single-workspace stage.');
    // Serialize with membership changes while comparing the original identity namespace.
    await source.query('BEGIN');
    await source.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text,87))',[tenant]);
    const roles='SELECT actor,role FROM kernel.memberships WHERE tenant=$1 ORDER BY actor COLLATE "C",role COLLATE "C"';
    const archived=(await db.query(roles,[tenant])).rows,live=(await source.query(roles,[tenant])).rows;
    const ids=[...new Set(archived.filter(r=>r.role!=='worker').map(r=>r.actor))];
    const people=await source.query('SELECT id FROM auth."user" WHERE id=ANY($1::text[])',[ids]);
    const customers=(await db.query(`SELECT DISTINCT r.started_by FROM kernel.support_tickets t JOIN kernel.runs r USING(tenant,run)
      WHERE t.tenant=$1 UNION SELECT actor FROM kernel.support_drafts WHERE tenant=$1 ORDER BY started_by`,[tenant])).rows.map(r=>r.started_by);
    const mapped=await source.query(`SELECT id FROM auth.support_user WHERE 'portal:'||id=ANY($1::text[])
      AND "emailVerified" AND split_part(email,'@',1)=$2`,[customers,tenant]);
    const counts=(await db.query(`SELECT
      (SELECT count(*)::int FROM kernel.tasks t WHERE completed_by IS NULL AND cancelled_at IS NULL AND assignee IS NOT NULL
        AND NOT EXISTS(SELECT FROM kernel.memberships m WHERE (m.tenant,m.actor)=(t.tenant,t.assignee)
          AND (t.approval_group IS NULL OR EXISTS(SELECT FROM kernel.approval_groups g
            WHERE (g.tenant,g.id)=(t.tenant,t.approval_group) AND m.actor=ANY(g.members)))
          AND m.role=CASE WHEN t.kind='approval' THEN 'manager' ELSE 'provider' END)) AS invalid_assignments,
      (SELECT count(*)::int FROM kernel.deliveries WHERE state NOT IN ('confirmed','cancelled')) AS receipts,
      (SELECT count(*)::int FROM kernel.provisioning WHERE state IN ('queued','sending')) AS directory_jobs,
      (SELECT count(*)::int FROM kernel.mail WHERE state NOT IN ('sent','suppressed')) AS notices,
      (SELECT count(*)::int FROM kernel.webhook_deliveries WHERE state<>'sent') AS webhooks,
      (SELECT count(*)::int FROM kernel.schedules WHERE state='active') AS schedules`)).rows[0];
    const [stageState,liveState]=await Promise.all([custodyState(db,tenant),custodyState(source,tenant)]);
    const elapsed=await db.query('SELECT count(*)::int AS expired FROM kernel.support_drafts WHERE tenant=$1 AND expires_at<=clock_timestamp()',[tenant]);
    const blockers={...counts,expired_drafts:elapsed.rows[0].expired,
      changed_files:Number(stageState.files!==liveState.files),changed_drafts:Number(stageState.drafts!==liveState.drafts),
      changed_visibility:Number(stageState.visibility!==liveState.visibility),changed_work:Number(stageState.work!==liveState.work),
      unknown_accounts:ids.length-people.rows.length,unknown_customers:customers.length-mapped.rows.length,
      changed_roles:Number(JSON.stringify(archived)!==JSON.stringify(live)),missing_admin:Number(!archived.some(r=>r.role==='designer'))};
    const ready=Object.values(blockers).every(n=>n===0);
    const token=sha(JSON.stringify([name,tenant,digest,archived,customers,stageState,blockers]));
    if(approval!==undefined){
      if(!ready||approval!==token)throw Error('Activation blocked. Check identities and pending work. If records, files or drafts changed, create a fresh stage and preview again.');
      await db.query('UPDATE recovery.archive SET activated_at=now(),approval=$1 WHERE tenant=$2',[token,tenant]);
      await db.query('GRANT CONNECT ON DATABASE '+identifier(name)+' TO nouniq_app');
    }
    await db.query('COMMIT');
    return {database:name,tenant,blockers,ready,token:ready?token:null,activated:approval!==undefined};
  }finally{
    // Closing either connection rolls back any unfinished transaction and releases its locks.
    await Promise.allSettled([db.end(),source.end()]);
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const url=process.env.FIXTURE_DATABASE_URL;
  if(!url)throw Error('Run with the operator database connection.');
  const [action,first,second,token]=process.argv.slice(2);
  if(action==='export'&&first&&second){
    const db=new pg.Client({connectionString:url});await db.connect();
    try{console.log(JSON.stringify(await exportWorkspace(db,first,second)));}finally{await db.end();}
  }else if(action==='stage'&&first&&second)console.log(JSON.stringify(await stageWorkspace(url,first,second)));
  else if(action==='review'&&first&&second)console.log(JSON.stringify(await reviewActivation(url,first,second)));
  else if(action==='activate'&&first&&second&&token)console.log(JSON.stringify(await reviewActivation(url,first,second,token)));
  else throw Error('Use export WORKSPACE_UUID FILE, stage FILE SHA256, review DATABASE SHA256 or activate DATABASE SHA256 TOKEN.');
}
