import pg from 'pg';
import {Kernel} from '../src/kernel.ts';

// Operator path uses the worker identity. Only an exact preview can be applied.
const {WORKER_ACTOR:actor,WORKER_TENANT:scope,DATABASE_URL:connectionString}=process.env;
const [, ,tenant,action,token]=process.argv;
if(!actor||!connectionString||!tenant||scope&&scope!==tenant||
   !(action==='preview'&&!token||action==='apply'&&/^[a-f0-9]{64}$/.test(token??'')))
  throw Error('Use the worker service with WORKSPACE_UUID preview or WORKSPACE_UUID apply PREVIEW_TOKEN.');
const pool=new pg.Pool({connectionString});
try{console.log(JSON.stringify(await new Kernel(pool).fillCatalogDefaults({tenant,actor},'worker',token)));}
finally{await pool.end();}
