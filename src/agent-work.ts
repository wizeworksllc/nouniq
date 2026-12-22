import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {insertFile,maxFiles,parseFiles,requireFileAccess,riskyFile} from './attachments.ts';
import {InvalidPublication,record,type Command} from './kernel.ts';
import {fileRefs,writeRich} from './rich-text.ts';
import {assignedTicket} from './task-page.ts';

// What an AI agent can do (ADR-038). It reads its own tickets and writes drafts. Only a manager can send or finish.
export const draftKinds=['question','confirmation','message','finish'] as const;
export type DraftKind=typeof draftKinds[number];
export const reviewActions=['send','answer','reject'] as const;
export type ReviewAction=typeof reviewActions[number];
export type AgentDraft={id:string;run:string;node:string;kind:DraftKind;body:string;created_at:string;agent:string;agent_name:string;title:string;
  requester:string|null;manager:string|null;mine:boolean;files:{id:string;name:string;picture:boolean}[]};
const longest=(kind:DraftKind)=>kind==='message'||kind==='finish'?4000:500;
function wordsFor(kind:DraftKind,text:string){
  const body=text.trim();
  if(!body||body.length>longest(kind)||body.includes('\0'))throw new InvalidPublication('Use 1 to '+longest(kind)+' characters.');
  if(fileRefs(body).length)throw new InvalidPublication('The words cannot hold pictures. Add them as files.');
  return body;
}
// The step says which job the agent read. After a new owner or a next step, an old answer does not fit anymore.
export const stepOf=(t:{node:string;assignment_revision:number})=>t.assignment_revision+':'+t.node;
export function readStep(step:string){
  const m=/^([1-9][0-9]{0,8}):(.{1,256})$/s.exec(step);
  if(!m)throw new InvalidPublication('Read the ticket again and use its step.');
  return {revision:Number(m[1]),node:m[2]};
}
// The same note twice is one note, so a repeated call does no harm.
export function noteId(run:string,step:string,body:string){
  const h=createHash('sha256').update(JSON.stringify([run,step,body.trim()])).digest('hex');
  return [h.slice(0,8),h.slice(8,12),'5'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-');
}
const mine=`t.tenant=$1 AND t.assignee=$2 AND t.kind='humanTask' AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND r.state='waiting' AND r.node=t.node`;

export async function agentTickets({db,who}:Command){
  return (await db.query(`SELECT r.run AS ticket,coalesce(r.subject,r.definition) AS title,r.definition AS service,r.priority,t.due_at,t.instructions,
      EXISTS(SELECT FROM kernel.agent_drafts d WHERE (d.tenant,d.run,d.node,d.agent,d.assignment_revision)=(t.tenant,t.run,t.node,t.assignee,t.assignment_revision) AND d.state='pending') AS waits_for_manager,
      EXISTS(SELECT FROM kernel.clarifications c WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node) AND c.answer IS NULL AND c.withdrawn_at IS NULL) AS waits_for_reply
    FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run) WHERE ${mine} ORDER BY t.due_at NULLS LAST,r.priority DESC,r.run LIMIT 100`,[who.tenant,who.actor])).rows;
}
export async function agentTicket(cmd:Command,run:string){
  const {db,who}=cmd,args=[who.tenant,run],t=await assignedTicket(db,who,run);
  if(!t)throw Error('Task unavailable');
  const messages=(await db.query(`SELECT * FROM (SELECT CASE WHEN u.role='initiator' THEN 'customer' ELSE 'team' END AS "from",u.sent_at,u.body,u.id
    FROM kernel.request_updates u WHERE u.tenant=$1 AND u.run=$2 ORDER BY u.sent_at DESC,u.id DESC LIMIT 50) x ORDER BY sent_at,id`,args)).rows;
  const drafts=(await db.query(`SELECT kind,state,body,reply,created_at,reviewed_at FROM kernel.agent_drafts WHERE tenant=$1 AND run=$2 AND node=$3 AND agent=$4
    ORDER BY created_at DESC,id LIMIT 50`,[...args,t.node,who.actor])).rows.reverse();
  const files=(await db.query('SELECT id AS file,name,octet_length(bytes) AS bytes FROM kernel.attachments WHERE tenant=$1 AND run=$2 AND NOT quarantined ORDER BY added_at,id LIMIT 50',args)).rows;
  return {ticket:run,step:stepOf(t),title:t.subject??t.definition,service:t.definition,instructions:t.instructions,requester:t.requester,due_at:t.due_at,
    needs_confirmation:t.confirmation_required,description:t.description,
    answers:(t.answers??[]).map((a:{label:string;value:string;display?:string})=>({question:a.label,answer:a.display??a.value})),
    questions:t.clarifications.map((c:Record<string,unknown>)=>({question:c.question,answer:c.answer,confirmation:c.confirmation,verdict:c.verdict,withdrawn:c.withdrawn_at!==null})),
    messages:messages.map(({id:_,...m})=>m),drafts,files};
}

// The apps of agents refuse a bigger picture, so say it before the file is read.
export const agentFileLimit=3_500_000;
// The same rule as for a person who does the work: only the open ticket that is theirs, and no blocked file.
export async function mayOpenFile({db,who}:Command,run:string,id:string){
  await requireFileAccess(db,who.tenant,who.actor,run,'provider',false,true);
  const file=(await db.query('SELECT octet_length(bytes) AS bytes FROM kernel.attachments WHERE tenant=$1 AND run=$2 AND id=$3 AND NOT quarantined',[who.tenant,run,id])).rows[0];
  if(!file)throw new InvalidPublication('This ticket has no such file. Use a "file" id from read_ticket.');
  if(file.bytes>agentFileLimit)throw new InvalidPublication('This file is too big for an agent. Draft a question and ask for a smaller one.');
}

async function myJob({db,who}:Command,run:string,step:string){
  const {revision,node}=readStep(step);
  const task=(await db.query(`SELECT r.definition,r.version,t.assignment_revision FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
    WHERE ${mine} AND t.run=$3 AND t.node=$4 FOR UPDATE OF t`,[who.tenant,who.actor,run,node])).rows[0];
  if(!task)throw Error('Task unavailable');
  if(task.assignment_revision!==revision)throw new InvalidPublication('The ticket changed. Read it again.');
  return {task,revision,node};
}

// A file of an agent comes in two steps: this gives a place with a secret, and putFile takes the bytes.
// An agent cannot write a whole picture as words, but its computer can send one.
const uploadMinutes=15,digestOf=(secret:string)=>createHash('sha256').update(secret).digest('hex');
export async function startFile(cmd:Command,run:string,step:string,name:string){
  const {db,who}=cmd,{revision,node}=await myJob(cmd,run,step),args=[who.tenant,run];
  if(!name.trim()||name.length>120||/[\/\\\x00-\x1f\x7f]/.test(name)||!/\.(png|jpe?g|pdf|txt)$/i.test(name))throw new InvalidPublication('Use a simple name that ends with .png, .jpg, .pdf or .txt.');
  await db.query('DELETE FROM kernel.agent_files WHERE tenant=$1 AND run=$2 AND bytes IS NULL AND expires_at<=statement_timestamp()',args);
  if((await db.query('SELECT count(*)::int AS n FROM kernel.agent_files WHERE tenant=$1 AND run=$2',args)).rows[0].n>=maxFiles)
    throw new InvalidPublication('Ten files wait on this ticket already. Use them in a draft first.');
  const id=randomUUID(),secret=randomBytes(32).toString('base64url');
  const until=(await db.query(`INSERT INTO kernel.agent_files(tenant,run,node,id,agent,assignment_revision,name,digest,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,statement_timestamp()+$9::int*interval '1 minute') RETURNING expires_at`,[...args,node,id,who.actor,revision,name,digestOf(secret),uploadMinutes])).rows[0].expires_at as Date;
  return {file:id,secret,until};
}
export type AgentUpload={tenant:string;agent:string;run:string;id:string};
export async function findUpload(db:Pick<Command['db'],'query'>,secret:string){
  return (await db.query<AgentUpload>('SELECT * FROM kernel.agent_upload($1)',[digestOf(secret)])).rows[0]??null;
}
export async function putFile({db,who}:Command,run:string,id:string,bytes:Buffer){
  const args=[who.tenant,run,id];
  const f=(await db.query(`SELECT f.name,f.bytes IS NULL AS empty,f.bytes=$5 AS same FROM kernel.agent_files f JOIN kernel.tasks t USING(tenant,run,node) JOIN kernel.runs r USING(tenant,run)
    WHERE ${mine.replace('$2','$4')} AND f.run=$2 AND f.id=$3 AND f.agent=$4 AND f.assignment_revision=t.assignment_revision FOR UPDATE OF f`,[...args,who.actor,bytes])).rows[0];
  if(!f)throw Error('Task unavailable');
  if(!f.empty){if(f.same)return;throw new InvalidPublication('This address was used already. Ask for a new one with attach_file.');}
  const [file]=parseFiles([{id,name:f.name,data:bytes.toString('base64')}]);
  if(riskyFile(file))throw new InvalidPublication('This PDF has scripts or files in it. Save it as a simple PDF.');
  await db.query('UPDATE kernel.agent_files SET content_type=$4,bytes=$5 WHERE tenant=$1 AND run=$2 AND id=$3',[...args,file.type,bytes]);
}
// Only a manager opens it, and only while the draft waits.
export async function draftFile(cmd:Command,run:string,id:string){
  const f=(await cmd.db.query<{name:string;bytes:Buffer;definition:string;version:number;node:string}>(`SELECT f.name,f.bytes,f.node,r.definition,r.version FROM kernel.agent_files f
    JOIN kernel.agent_drafts d ON (d.tenant,d.run,d.id)=(f.tenant,f.run,f.draft) JOIN kernel.runs r ON (r.tenant,r.run)=(f.tenant,f.run)
    WHERE f.tenant=$1 AND f.run=$2 AND f.id=$3 AND d.state='pending'`,[cmd.who.tenant,run,id])).rows[0];
  if(!f)throw Error('Run unavailable');
  await record(cmd,{definition:f.definition,revision:f.version,run,node:f.node},'attachment.download_authorized',id);
  return {name:f.name,bytes:f.bytes};
}

export async function submitDraft(cmd:Command,run:string,step:string,kind:DraftKind,text:string,files:string[]=[]){
  const {db,who}=cmd,body=wordsFor(kind,text),{task,revision,node}=await myJob(cmd,run,step),args=[who.tenant,run,node],chosen=[...new Set(files)].sort();
  const waiting=(await db.query("SELECT id,agent,assignment_revision,kind,body FROM kernel.agent_drafts WHERE tenant=$1 AND run=$2 AND node=$3 AND state='pending' FOR UPDATE",args)).rows[0];
  if(waiting&&waiting.agent===who.actor&&waiting.assignment_revision===revision){
    const held=(await db.query('SELECT id FROM kernel.agent_files WHERE tenant=$1 AND run=$2 AND draft=$3',[who.tenant,run,waiting.id])).rows.map(f=>f.id as string).sort();
    if(waiting.kind===kind&&waiting.body===body&&held.join()===chosen.join())return {waiting:true,repeated:true};
    throw new InvalidPublication('Your last draft still waits for a manager. Wait for the answer first.');
  }
  // A draft from an earlier owner of this ticket does not count anymore.
  if(waiting){
    await db.query("UPDATE kernel.agent_drafts SET state='superseded' WHERE tenant=$1 AND run=$2 AND id=$3",[who.tenant,run,waiting.id]);
    await db.query('DELETE FROM kernel.agent_files WHERE tenant=$1 AND run=$2 AND draft=$3',[who.tenant,run,waiting.id]);
  }
  if(kind!=='message'&&(await db.query('SELECT FROM kernel.clarifications WHERE tenant=$1 AND run=$2 AND node=$3 AND answer IS NULL AND withdrawn_at IS NULL',args)).rowCount)
    throw new InvalidPublication('The person did not answer the last question yet. Wait for the answer first.');
  // The same rule as for a person who does the work. The agent hears it now, not from the manager later.
  if(kind==='finish'){
    const {needed,verdict}=(await db.query(`SELECT t.confirmation_required AS needed,(SELECT c.verdict FROM kernel.clarifications c
      WHERE (c.tenant,c.run,c.node)=(t.tenant,t.run,t.node) AND c.confirmation ORDER BY c.asked_at DESC,c.id DESC LIMIT 1) AS verdict
      FROM kernel.tasks t WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3`,args)).rows[0];
    if((needed||verdict==='needs_work')&&verdict!=='confirmed')throw new InvalidPublication('The person must say first that it works. Draft a confirmation.');
  }
  const id=randomUUID();
  await db.query('INSERT INTO kernel.agent_drafts(tenant,run,node,id,agent,assignment_revision,kind,body) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[...args,id,who.actor,revision,kind,body]);
  if(chosen.length){
    if((await db.query('SELECT count(*)::int AS n FROM kernel.attachments WHERE tenant=$1 AND run=$2',[who.tenant,run])).rows[0].n+chosen.length>maxFiles)
      throw new InvalidPublication('A ticket can hold ten files. Use fewer files.');
    const kept=await db.query(`UPDATE kernel.agent_files SET draft=$4 WHERE tenant=$1 AND run=$2 AND node=$3 AND agent=$5 AND assignment_revision=$6
      AND id=ANY($7::uuid[]) AND draft IS NULL AND bytes IS NOT NULL`,[...args,id,who.actor,revision,chosen]);
    if(kept.rowCount!==chosen.length)throw new InvalidPublication('A file is not here yet. Send it with attach_file first, and use its "file" id.');
  }
  await record(cmd,{definition:task.definition,revision:task.version,run,node},'agent.draft_submitted',JSON.stringify({id,kind}));
  return {waiting:true,repeated:false};
}

const waits=`FROM kernel.agent_drafts d JOIN kernel.tasks t USING(tenant,run,node) JOIN kernel.runs r USING(tenant,run)
  WHERE d.tenant=$1 AND d.state='pending' AND t.assignee=d.agent AND t.assignment_revision=d.assignment_revision
  AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND r.state='waiting'`;
export const waitingDrafts=`SELECT d.run ${waits}`;
export async function agentDrafts({db,who}:Command):Promise<{rows:AgentDraft[];total:number}>{
  const total=(await db.query(`SELECT count(*)::int AS n ${waits}`,[who.tenant])).rows[0].n;
  const rows=(await db.query<AgentDraft>(`SELECT x.*,p.name AS agent_name,b.name AS manager,l.manager IS NOT DISTINCT FROM $2 AS mine,
      CASE WHEN x.started_by LIKE 'portal:%' THEN 'a customer' ELSE asker.name END AS requester
    FROM (SELECT d.tenant,d.id,d.run,d.node,d.kind,d.body,d.created_at,d.agent,coalesce(r.subject,r.definition) AS title,r.started_by,
      (SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'picture',f.content_type LIKE 'image/%') ORDER BY f.added_at,f.id),'[]') FROM kernel.agent_files f
        WHERE (f.tenant,f.run,f.draft)=(d.tenant,d.run,d.id)) AS files ${waits}) x
    LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(x.tenant,x.agent) LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(x.tenant,x.started_by)
    LEFT JOIN kernel.reporting_lines l ON (l.tenant,l.actor)=(x.tenant,x.agent) LEFT JOIN kernel.people b ON (b.tenant,b.actor)=(l.tenant,l.manager)
    ORDER BY (l.manager IS NOT DISTINCT FROM $2) DESC,x.created_at,x.id LIMIT 50`,[who.tenant,who.actor])).rows;
  return {rows:rows.map(({id,run,node,kind,body,created_at,agent,agent_name,title,requester,manager,mine,files})=>({id,run,node,kind,body,created_at,agent,agent_name,title,requester,manager,mine,files})),total};
}

// The files of a draft become files of the request. A message shows its pictures, and names its documents.
async function releaseFiles(cmd:Command,run:string,draft:string,agent:string,where:{definition:string;revision:number;run:string;node:string}){
  const {db,who}=cmd,files=(await db.query<{id:string;name:string;type:string;bytes:Buffer}>(`SELECT id,name,content_type AS type,bytes FROM kernel.agent_files
    WHERE tenant=$1 AND run=$2 AND draft=$3 ORDER BY added_at,id`,[who.tenant,run,draft])).rows;
  if(!files.length)return '';
  // All file writes wait for each other on the request, so the limit of ten holds.
  await db.query('SELECT FROM kernel.runs WHERE tenant=$1 AND run=$2 FOR NO KEY UPDATE',[who.tenant,run]);
  if((await db.query('SELECT count(*)::int AS n FROM kernel.attachments WHERE tenant=$1 AND run=$2',[who.tenant,run])).rows[0].n+files.length>maxFiles)
    throw new InvalidPublication('This request can hold ten files, and these are too many. Press No and say it to the agent.');
  for(const file of files){await insertFile(db,who.tenant,run,agent,file,false);await record(cmd,where,'attachment.added',file.id);}
  return writeRich(files.map(f=>f.type.startsWith('image/')?{t:'img',id:f.id,name:f.name}:{t:'p',c:[{t:'text',v:'File: '+f.name}]}));
}

type Reviewed={agent:string;run:string;node:string;revision:number;kind:DraftKind;id:string;words:string};
// send runs the same steps as a person who does the work. If it refuses, nothing here happened.
export async function reviewDraft(cmd:Command,run:string,id:string,action:ReviewAction,text:string,send:(draft:Reviewed)=>Promise<unknown>){
  const {db,who}=cmd,key=[who.tenant,run,id];
  // Every path locks the ticket before the draft.
  const task=(await db.query(`SELECT t.assignee,t.assignment_revision,t.completed_by,t.cancelled_at,r.state AS run_state,r.definition,r.version FROM kernel.agent_drafts d
    JOIN kernel.tasks t USING(tenant,run,node) JOIN kernel.runs r USING(tenant,run) WHERE d.tenant=$1 AND d.run=$2 AND d.id=$3 FOR UPDATE OF t`,key)).rows[0];
  if(!task)throw Error('Task unavailable');
  const d=(await db.query('SELECT * FROM kernel.agent_drafts WHERE tenant=$1 AND run=$2 AND id=$3 FOR UPDATE',key)).rows[0];
  const state=({send:'sent',answer:'answered',reject:'rejected'} as const)[action];
  if(action==='answer'&&d.kind!=='question')throw new InvalidPublication('Only a question can have an answer.');
  // The report of the agent stays as it is. A manager says yes or no to it.
  const words=action==='send'?wordsFor(d.kind,d.kind==='finish'?d.body:text||d.body):text.trim();
  if(action!=='send'&&(!words||words.length>1000||words.includes('\0')))
    throw new InvalidPublication(action==='answer'?'Write the answer for the agent.':'Say why, so that the agent can do it better.');
  const reply=action==='send'?words===d.body?null:words:words;
  if(d.state!=='pending'){
    if(d.state===state&&d.reviewed_by===who.actor&&d.reply===reply)return {changed:false};
    throw new InvalidPublication('Somebody took care of this draft already. Reload the page.');
  }
  if(task.assignee!==d.agent||task.assignment_revision!==d.assignment_revision||task.completed_by||task.cancelled_at||task.run_state!=='waiting')
    throw new InvalidPublication('The ticket changed, so this draft does not count anymore. Reload the page.');
  if(action==='send'){
    const names=await releaseFiles(cmd,run,id,d.agent,{definition:task.definition,revision:task.version,run,node:d.node});
    await send({agent:d.agent,run,node:d.node,revision:d.assignment_revision,kind:d.kind,id,words:d.kind==='message'&&names?words+'\n\n'+names:words});
  }
  await db.query('DELETE FROM kernel.agent_files WHERE tenant=$1 AND run=$2 AND draft=$3',key);
  await db.query('UPDATE kernel.agent_drafts SET state=$4,reply=$5,reviewed_by=$6,reviewed_at=now() WHERE tenant=$1 AND run=$2 AND id=$3',[...key,state,reply,who.actor]);
  await record(cmd,{definition:task.definition,revision:task.version,run,node:d.node},'agent.draft_'+state,JSON.stringify({id,kind:d.kind,agent:d.agent,edited:action==='send'&&reply!==null}));
  return {changed:true};
}
