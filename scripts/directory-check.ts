import pg from 'pg';
import {Kernel} from '../src/kernel.ts';
import {configured,connectionFor,permits} from '../src/entra.ts';

const {WORKER_ACTOR:actor,WORKER_TENANT:scope,DATABASE_URL:connectionString}=process.env;
const tenant=process.argv[2];
if(!actor||!connectionString||!tenant||scope&&scope!==tenant)throw Error('Run on the worker with one authorized workspace UUID.');
const pool=new pg.Pool({connectionString});
try{
  const {coverage,routes}=await new Kernel(pool).directoryPreflight({tenant,actor});
  const config=await connectionFor(tenant);
  const services=routes.map(({group_id,...r})=>({...r,allowed:configured(config)&&permits(config,group_id)}));
  console.log(JSON.stringify({configured:configured(config),...coverage,services,contactedProvider:false}));
}finally{await pool.end();}
