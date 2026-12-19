// Operator process only. The API and worker never mount the archive volume.
import pg from 'pg';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {exportWorkspace} from './workspace-archive.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function manage(action:string,tenant:string,root='/var/lib/nouniq-backups'){
  if(!uuid.test(tenant)||!['capture','prune','verify','tick'].includes(action))throw Error('Use capture, verify, tick, serve or prune followed by the workspace UUID.');
  const url=process.env.FIXTURE_DATABASE_URL;
  if(!url)throw Error('Operator connection required.');
  const db=new pg.Client({connectionString:url});
  const file=(id:string)=>join(root,id+'.workspace.gz');
  async function verify(row:{id:string;digest:string}){
    const path=file(row.id);
    const stat=await lstat(path);
    if(!stat.isFile()||stat.nlink!==1||stat.mode&0o077)throw Error('Unsafe archive '+row.id);
    const sha=createHash('sha256');
    for await(const chunk of createReadStream(path))sha.update(chunk);
    if(sha.digest('hex')!==row.digest)throw Error('Archive checksum mismatch '+row.id);
  }
  await db.connect();
  try{
    // Serialize with policy changes, holds, activation and other backup operators.
    await db.query('SELECT pg_advisory_lock(hashtextextended($1::uuid::text,87))',[tenant]);
    if(action==='tick'){
      const status=(await db.query('SELECT * FROM backup_store.schedule($1)',[tenant])).rows[0];
      if(!status)return {tenant,status:'disabled'};
      await db.query(`INSERT INTO backup_store.checks(tenant,checked_at) VALUES($1,now())
        ON CONFLICT(tenant) DO UPDATE SET checked_at=now()`,[tenant]);
      if(!status.overdue)return {tenant,status:'current'};
    }
    if(action==='capture'||action==='tick'){
      const id=randomUUID();
      const {digest}=await exportWorkspace(db,tenant,file(id));
      await verify({id,digest});
      await db.query('INSERT INTO backup_store.archives(tenant,id,digest) VALUES($1,$2,$3)',[tenant,id,digest]);
      await db.query('UPDATE backup_store.checks SET failed_at=NULL WHERE tenant=$1',[tenant]);
      return {tenant,id,digest};
    }
    const {rows}=await db.query(`SELECT i.*,a.digest FROM backup_store.inventory($1) i
      JOIN backup_store.archives a USING(id) WHERE a.tenant=$1 AND i.state<>'removed' ORDER BY i.created_at`,[tenant]);
    if(action==='verify'){
      for(const r of rows)await verify(r);
      return {tenant,verified:rows.length};
    }
    const pending=rows.filter(r=>r.state==='retiring'||r.eligible&&r.approved);
    if(pending.length){
      const protectedCopies=rows.filter(r=>r.protected);
      if(!protectedCopies.length)throw Error('No protected backup.');
      for(const r of protectedCopies)await verify(r);
    }
    const removed:string[]=[];
    for(const r of pending){
      // Retiring is the durable point of no return. Resume a crash after unlink
      // without ever treating an unaccounted missing active file as success.
      try{await verify(r);}catch(e){
        if(r.state!=='retiring'||(e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
      }
      if(r.state==='active'){
        const marked=await db.query(`UPDATE backup_store.archives SET state='retiring',revision=revision+1
          WHERE tenant=$1 AND id=$2 AND state='active' AND revision=$3 AND NOT held`,[tenant,r.id,r.revision]);
        if(!marked.rowCount)throw Error('Backup changed.');
      }
      try{await unlink(file(r.id));}catch(e){
        if(r.state!=='retiring'||(e as NodeJS.ErrnoException).code!=='ENOENT')throw e;
      }
      await db.query(`UPDATE backup_store.archives SET state='removed',removed_at=clock_timestamp()
        WHERE tenant=$1 AND id=$2 AND state='retiring'`,[tenant,r.id]);
      removed.push(r.id);
    }
    return {tenant,removed};
  }catch(error){
    if(action==='tick')await db.query('UPDATE backup_store.checks SET failed_at=now() WHERE tenant=$1',[tenant]);
    throw error;
  }finally{await db.end();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [, ,action,tenant]=process.argv;
  if(action==='serve'){
    if(!tenant||!uuid.test(tenant)||!process.env.FIXTURE_DATABASE_URL)throw Error('Supply a workspace UUID and operator connection.');
    // Deliberately one workspace per operator. No automatic prune.
    for(;;){
      try{
        const result=await manage('tick',tenant);
        if(result.id)console.log('Captured managed backup '+result.id);
      }catch{console.error('Backup check failed. Retrying in five minutes.');}
      await delay(300000);
    }
  }else console.log(JSON.stringify(await manage(action??'',tenant??'')));
}
