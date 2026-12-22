import {createHash} from 'node:crypto';
import {InvalidPublication,record,type Command} from './kernel.ts';

export type Policy={capture_hours?:number|null;backup_days?:number|null;backup_keep?:number;message_days?:number|null;revision:number;draft_days:number|null;file_days:number|null};
type Conversation={run:string;revision:number;updates:number;notes:number;questions:number};
export type Preview={messages:Conversation[];revision:number;drafts:number;protectedFiles:number;token:string;files:{run:string;id:string;age:number}[]};
const subject=(revision:number)=>({definition:'Workspace retention',revision});
const stale=()=>new InvalidPublication('The policy or records changed. Reload and preview again.');

export async function policy({db,who}:Command){
  return (await db.query<Policy>('SELECT capture_hours,backup_days,backup_keep,revision,draft_days,file_days,message_days FROM kernel.retention_policies WHERE tenant=$1',[who.tenant])).rows[0]
    ??{capture_hours:null,backup_days:null,backup_keep:1,revision:0,draft_days:null,file_days:null,message_days:null};
}
export async function savePolicy(cmd:Command,p:Policy){
  const before=await policy(cmd);
  if(before.revision!==p.revision)throw stale();
  const messages=p.message_days===undefined?before.message_days??null:p.message_days;
  const backups=p.backup_days===undefined?before.backup_days??null:p.backup_days;
  const cadence=p.capture_hours===undefined?before.capture_hours??null:p.capture_hours;
  if(cadence!==null&&![6,12,24,168].includes(cadence))throw new InvalidPublication('Choose a backup frequency.');
  const keep=p.backup_keep??before.backup_keep??1;
  if(!Number.isInteger(keep)||keep<1||keep>50)throw new InvalidPublication('Keep between 1 and 50 recent copies.');
  if([p.file_days,p.draft_days,messages,backups].some(v=>v!==null&&![30,90,180,365,730].includes(v)))
    throw new InvalidPublication('Choose an available retention period.');
  const revision=p.revision+1;
  await cmd.db.query(`INSERT INTO kernel.retention_policies(tenant,revision,file_days,draft_days,message_days,backup_days,backup_keep,capture_hours)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(tenant) DO UPDATE SET revision=excluded.revision,
    file_days=excluded.file_days,draft_days=excluded.draft_days,message_days=excluded.message_days,
    backup_days=excluded.backup_days,backup_keep=excluded.backup_keep,capture_hours=excluded.capture_hours`,[cmd.who.tenant,revision,p.file_days,p.draft_days,messages,backups,keep,cadence]);
  await record(cmd,subject(revision),'retention.changed',JSON.stringify({fileDays:p.file_days,draftDays:p.draft_days,messageDays:messages,backupDays:backups,backupKeep:keep,captureHours:cadence}));
  return policy(cmd);
}
export async function cleanup(cmd:Command,revision:number,expected?:string):Promise<Preview>{
  const {db,who}=cmd;
  const p=await policy(cmd);
  if(!revision||revision!==p.revision)throw stale();
  if(expected!==undefined){
    const previous=(await db.query(`SELECT cause::jsonb AS batch FROM kernel.events WHERE tenant=$1 AND actor=$2
      AND event='retention.applied' AND revision=$3 AND (CASE WHEN event='retention.applied' THEN cause::jsonb->>'token' END)=$4`,
      [who.tenant,who.actor,revision,expected])).rows[0];
    if(previous)return {revision,token:expected,drafts:previous.batch.drafts,protectedFiles:0,files:[],messages:[]};
  }
  const messages=p.message_days?(await db.query<Conversation>(`SELECT r.run,r.message_revision AS revision,c.* FROM kernel.runs r
    CROSS JOIN LATERAL (SELECT
      (SELECT count(*)::int FROM kernel.request_updates m WHERE (m.tenant,m.run)=(r.tenant,r.run) AND m.removed_at IS NULL) AS updates,
      (SELECT count(*)::int FROM kernel.handoff_notes n WHERE (n.tenant,n.run)=(r.tenant,r.run) AND n.removed_at IS NULL)
        +(SELECT count(*)::int FROM kernel.agent_drafts d WHERE (d.tenant,d.run)=(r.tenant,r.run) AND d.removed_at IS NULL) AS notes,
      (SELECT count(*)::int FROM kernel.clarifications q WHERE (q.tenant,q.run)=(r.tenant,r.run) AND q.removed_at IS NULL) AS questions) c
    WHERE r.tenant=$1 AND r.state IN ('completed','cancelled','rejected') AND r.queued_at<=now()-$2::int*interval '24 hours'
      AND NOT r.message_hold AND c.updates+c.notes+c.questions>0
      AND NOT EXISTS(SELECT FROM kernel.attachments a WHERE (a.tenant,a.run)=(r.tenant,r.run) AND a.hold)
    ORDER BY r.queued_at,r.run LIMIT 50`,[who.tenant,p.message_days])).rows:[];
  const draft=(await db.query('SELECT * FROM kernel.retention_drafts(NULL)')).rows[0];
  const eligible=` FROM kernel.attachments a JOIN kernel.runs r USING(tenant,run)
    WHERE r.tenant=$1 AND r.state IN ('completed','rejected','cancelled')
    AND greatest(r.queued_at,a.added_at)<=now()-$2::int*interval '24 hours'`;
  const args=[who.tenant,p.file_days];
  const protectedFiles=(await db.query('SELECT count(*)::int AS protected'+eligible+' AND (a.hold OR a.quarantined)',args)).rows[0].protected;
  const rows=(await db.query(`SELECT a.run,a.id,a.control_revision,encode(sha256(a.bytes),'hex') AS digest,
    floor(extract(epoch FROM now()-greatest(r.queued_at,a.added_at))/86400)::int AS age,r.definition,r.version`+
    eligible+` AND NOT a.hold AND NOT a.quarantined ORDER BY greatest(r.queued_at,a.added_at),a.run,a.id LIMIT 50 FOR UPDATE OF a`,args)).rows;
  const token=createHash('sha256').update(JSON.stringify([who.tenant,who.actor,p,draft,rows,protectedFiles,messages])).digest('hex');
  const stats={token,conversations:messages.length,drafts:draft.total,files:rows.length,protectedFiles};
  if(expected!==undefined){
    if(token!==expected||(!rows.length&&!draft.total&&!messages.length))throw stale();
    const result=(await db.query('SELECT * FROM kernel.retention_drafts($1)',[draft.fingerprint])).rows[0];
    if(result.fingerprint!==draft.fingerprint)throw stale();
    for(const m of messages){
      const result=(await db.query(`SELECT definition,version,kernel.retire_conversation(run,$3) AS removed
        FROM kernel.runs WHERE tenant=$1 AND run=$2`,[who.tenant,m.run,m.revision])).rows[0];
      if(result?.removed!==m.updates+m.notes+m.questions)throw stale();
      await record(cmd,{definition:result.definition,revision:result.version,run:m.run},'messages.retired',
        JSON.stringify({updates:m.updates,notes:m.notes,questions:m.questions}));
    }
    for(const f of rows){
      const removed=await db.query("SELECT kernel.dispose_attachment($1,$2,$3,$4,'expired') AS ok",[f.run,f.id,f.control_revision,f.digest]);
      if(!removed.rows[0].ok)throw stale();
      await record(cmd,{run:f.run,definition:f.definition,revision:f.version},'attachment.disposed',
        JSON.stringify({id:f.id,revision:f.control_revision,reason:'expired'}));
    }
  }
  await record(cmd,subject(revision),expected===undefined?'retention.previewed':'retention.applied',JSON.stringify(stats));
  return {revision,token,messages,drafts:draft.total,protectedFiles,files:rows.map(({run,id,age})=>({run,id,age}))};
}

export async function conversationHold(cmd:Command,run:string,edit?:{hold:boolean;revision:number}){
  const {db,who}=cmd;
  const r=(await db.query(`SELECT definition,version,message_hold AS hold,message_revision AS revision FROM kernel.runs
    WHERE tenant=$1 AND run=$2 FOR UPDATE`,[who.tenant,run])).rows[0];
  if(!r)throw new InvalidPublication('Request unavailable.');
  if(edit){
    if(edit.revision!==r.revision||edit.hold===r.hold)throw stale();
    await db.query('UPDATE kernel.runs SET message_hold=$3,message_revision=message_revision+1 WHERE tenant=$1 AND run=$2',
      [who.tenant,run,edit.hold]);
    await record(cmd,{definition:r.definition,revision:r.version,run},edit.hold?'messages.hold_set':'messages.hold_released',String(r.revision+1));
  }
  return {hold:edit?.hold??r.hold,revision:r.revision+(edit?1:0)};
}

// A person may type the short number that the request page shows: the first 8 characters of the id.
export async function fullRun({db,who}:Command,start:string){
  const rows=(await db.query<{run:string}>(`SELECT run FROM kernel.runs WHERE tenant=$1 AND run::text LIKE $2 LIMIT 2`,
    [who.tenant,start+'%'])).rows;
  if(rows.length>1)throw new InvalidPublication('More than one request starts with this number. Type more of it.');
  if(!rows[0])throw new InvalidPublication('Request unavailable.');
  return rows[0].run;
}

export type BackupItem={id:string;revision:number;created_at:string;held:boolean;approved:boolean;eligible:boolean;
  protected:boolean;state:'active'|'retiring'|'removed'};
export type BackupReview={schedule?:{hours:number;latest:string|null;due:string|null;checked:string|null;failed:string|null;overdue:boolean};tenant:string;revision:number;items:BackupItem[];more:boolean};
export type BackupEdit={id:string;revision:number;policyRevision:number;action:string;confirm:boolean};
export async function backups(cmd:Command,page:number,edit?:BackupEdit):Promise<BackupReview>{
  const {who,db}=cmd;
  const p=await policy(cmd);
  if(edit){
    if(p.revision!==edit.policyRevision)throw stale();
    const row=(await db.query('SELECT * FROM backup_store.inventory($1) WHERE id=$2',[who.tenant,edit.id])).rows[0];
    const approve=edit.action==='approve',hold=edit.action==='hold';
    if(!row||row.state!=='active'||row.revision!==edit.revision||
       !(approve&&edit.confirm&&row.eligible&&!row.approved||hold&&!row.held||
         edit.action==='release'&&row.held||edit.action==='cancel'&&row.approved))throw stale();
    await db.query(`UPDATE backup_store.archives SET revision=revision+1,held=$3,approved_policy=$4,approved_by=$5,
      approved_at=CASE WHEN $4::integer IS NOT NULL THEN now() END WHERE tenant=$1 AND id=$2`,
      [who.tenant,edit.id,hold,approve?p.revision:null,approve?who.actor:null]);
    await record(cmd,subject(p.revision),'backup.'+edit.action,JSON.stringify({id:edit.id,revision:edit.revision+1}));
  }
  const rows=(await db.query<BackupItem>(`SELECT * FROM backup_store.inventory($1)
    ORDER BY (state='removed'),created_at DESC,id LIMIT 11 OFFSET $2`,[who.tenant,page*10])).rows;
  const schedule=(await db.query('SELECT * FROM backup_store.schedule($1)',[who.tenant])).rows[0];
  return {tenant:who.tenant,schedule,revision:p.revision,items:rows.slice(0,10),more:rows.length>10};
}
