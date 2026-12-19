import pg from 'pg';
import {pathToFileURL} from 'node:url';

import {queueSnapshot} from '../src/queue-snapshot.ts';

// Operator-only snapshot. Reuse the worker connection, never the owner connection.
// Delay is measured from eligibility or lease expiry, not from submission.
export async function queueHealth(db:pg.Client|pg.PoolClient,tenant:string,actor:string){
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(tenant)||!actor)throw Error('Specify one workspace and worker.');
  await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try{
    await db.query("SET LOCAL statement_timeout='10s'");
    await db.query("SELECT set_config('nouniq.tenant',$1,true),set_config('nouniq.actor',$2,true)",[tenant,actor]);
    const trusted=await db.query(`SELECT 1 FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='worker'
      AND current_user='nouniq_app'`,[tenant,actor]);
    if(!trusted.rowCount)throw Error('Access denied');
    return await queueSnapshot(db,tenant);
  }finally{await db.query('ROLLBACK');}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {DATABASE_URL,WORKER_ACTOR,WORKER_TENANT}=process.env;
  const tenant=process.argv[2];
  if(!DATABASE_URL||!WORKER_ACTOR||!tenant||WORKER_TENANT&&tenant!==WORKER_TENANT)
    throw Error('Run in the worker service with one authorized workspace UUID.');
  const db=new pg.Client({connectionString:DATABASE_URL});
  try{
    await db.connect();
    console.log(JSON.stringify(await queueHealth(db,tenant,WORKER_ACTOR),null,2));
  }catch{
    console.error('Queue snapshot unavailable. Check worker access, database reachability and migrations.');
    process.exitCode=1;
  }finally{await db.end();}
}
