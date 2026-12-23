import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { InvalidAnswers } from './intake.ts';

export const maxFileBytes=10*1024*1024,maxFiles=10;
export type FileRole='initiator'|'provider'|'manager';
type Upload = {id:string;name:string;type:string;bytes:Buffer};
export function parseFiles(input:unknown):Upload[] {
  if (!Array.isArray(input) || input.length>maxFiles) throw new InvalidAnswers('Choose up to ten files.');
  const seen=new Set<string>();
  return input.map(f=>{
    if (!f || typeof f.id!=='string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(f.id) || seen.has(f.id))
      throw new InvalidAnswers('Invalid file reference.');
    seen.add(f.id);
    if (typeof f.name!=='string' || !f.name.trim() || f.name.length>120 || Buffer.from(f.name).toString()!==f.name || /[\/\\\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(f.name))
      throw new InvalidAnswers('Choose a file with a simple name up to 120 characters.');
    if (typeof f.data!=='string' || !f.data.length || f.data.length>4*Math.ceil(maxFileBytes/3))
      throw new InvalidAnswers('Each file must be between 1 byte and 10 MB.');
    const bytes=Buffer.from(f.data,'base64');
    if (!bytes.length || bytes.length>maxFileBytes || bytes.toString('base64')!==f.data) throw new InvalidAnswers('Invalid file content or size.');
    const ext=f.name.toLowerCase().split('.').pop();
    let type='';
    if (ext==='pdf' && bytes.subarray(0,5).toString()==='%PDF-') type='application/pdf';
    if (ext==='png' && bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) type='image/png';
    if ((ext==='jpg' || ext==='jpeg') && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) type='image/jpeg';
    if (ext==='txt' && !bytes.includes(0)) {
      try {new TextDecoder('utf-8',{fatal:true}).decode(bytes);type='text/plain';} catch {}
    }
    if (!type) throw new InvalidAnswers('Choose a UTF-8 text, PDF, PNG or JPEG file with a matching extension.');
    return {id:f.id,name:f.name,type,bytes};
  });
}
export const pictureType=(b:Buffer)=>b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))?'image/png':b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':null;
export function manifest(files:Upload[]) {
  return files.map(f=>[f.id,f.name,createHash('sha256').update(f.bytes).digest('hex')]).sort((a,b)=>a[0].localeCompare(b[0]));
}
// Conservative PDF screening. This is not a substitute for a malware scanner.
export const riskyFile=(file:{type:string;bytes:Buffer})=>file.type==='application/pdf'&&/\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|RichMedia)\b/i.test(file.bytes.toString('latin1'));
export async function insertFile(db:PoolClient,tenant:string,run:string,actor:string,file:Upload,intake:boolean) {
  await db.query('INSERT INTO kernel.attachments(tenant,run,id,uploader,name,content_type,bytes,at_intake,quarantined) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [tenant,run,file.id,actor,file.name,file.type,file.bytes,intake,riskyFile(file)]);
}
export async function requireFileAccess(db:PoolClient,tenant:string,actor:string,run:string,role:FileRole,write:boolean,lockRead=false) {
  // All file writes serialize on the parent run, including the per-run quota.
  const parent=await db.query('SELECT started_by,requested_for,state,node,definition,version FROM kernel.runs WHERE tenant=$1 AND run=$2'+(write?' FOR UPDATE':lockRead?' FOR SHARE':''),[tenant,run]);
  if (!parent.rowCount) throw Error('Run unavailable');
  const r=parent.rows[0];
  if (role==='initiator') {
    if (r.started_by!==actor&&r.requested_for!==actor) throw Error('Run unavailable');
  } else if (role==='manager'&&r.started_by.startsWith('portal:')) {
    // A team lead sees and adds the files of a customer question, the same as its words. The command already checked the lead role.
  } else {
    const task=await db.query(`SELECT 1 FROM kernel.tasks WHERE tenant=$1 AND run=$2 AND node=$3 AND assignee=$4
      AND kind=$5 AND completed_by IS NULL AND cancelled_at IS NULL AND kernel.coverage_valid(tenant,coverage_id)`+(lockRead?' FOR SHARE':''),[tenant,run,r.node,actor,role==='manager'?'approval':'humanTask']);
    if (!task.rowCount) throw Error('Run unavailable');
  }
  if (write && !['ready','waiting'].includes(r.state)) throw new InvalidAnswers('This request has closed.');
  return r;
}
