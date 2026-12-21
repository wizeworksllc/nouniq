import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {getMigrations} from 'better-auth/db/migration';
import pg from 'pg';
import {applyKernelMigrations} from './kernel-migrations.ts';
import {localAuth} from '../src/auth.ts';
import {supportAuth} from '../src/support-auth.ts';

const host=process.env.PGHOST;
if(!host||host!=='psql-nouniq-prod-cus.postgres.database.azure.com'||!process.env.PGPASSWORD)throw Error('Release database configuration required');
const owner='nouniq_owner';
const opts={host,user:owner,password:process.env.PGPASSWORD,database:'nouniq',ssl:{rejectUnauthorized:true},connectionTimeoutMillis:15000};
const client=new pg.Client(opts);
const accounts=new pg.Pool({...opts,options:'-c search_path=auth'});
let stage='connect';
// The managed owner lacks superuser privileges. Keep FORCE RLS and permit the
// migration/definer owner alone to perform the platform's cross-tenant functions.
async function policies(){
  await client.query(`DO $$ DECLARE rel record; BEGIN
    FOR rel IN SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname IN ('kernel','backup_store') AND c.relrowsecurity AND c.relforcerowsecurity
      AND NOT EXISTS (SELECT FROM pg_policy p WHERE p.polrelid=c.oid AND polname='release_definer')
    LOOP
      EXECUTE format('CREATE POLICY release_definer ON %I.%I TO nouniq_owner USING (true) WITH CHECK (true)',rel.nspname,rel.relname);
    END LOOP;
  END $$`);
}
try{
  await client.connect();
  await client.query("SELECT pg_advisory_lock(hashtext('nouniq.auth.migrations'))");
  stage='roles';
  for(const [role,password] of [['nouniq_app',process.env.APP_PASSWORD],['nouniq_auth',process.env.AUTH_PASSWORD]] as const){
    if(!password||!/^[A-Za-z0-9]{48}$/.test(password))throw Error('Invalid release password');
    const existing=(await client.query('SELECT rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname=$1',[role])).rows[0];
    if(existing&&Object.values(existing).some(Boolean))throw Error('Unsafe application role');
    if(!existing)await client.query('CREATE ROLE '+role+' LOGIN');
    await client.query("ALTER ROLE "+role+" PASSWORD '"+password+"'");
    const test=await client.query("SELECT pg_has_role($1::name,'nouniq_owner','MEMBER') AS elevated",[role]);
    if(test.rows[0].elevated)throw Error('Unsafe owner membership');
  }
  stage='bootstrap';
  await client.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC;
    CREATE SCHEMA IF NOT EXISTS auth;
    REVOKE ALL ON SCHEMA auth FROM PUBLIC;
    GRANT USAGE ON SCHEMA auth TO nouniq_auth;
    ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO nouniq_auth;`);
  if(!(await client.query("SELECT to_regclass('kernel.runs') AS installed")).rows[0].installed){
    await client.query(readFileSync(new URL('../db/001-kernel.sql',import.meta.url),'utf8'));
  }
  // The accounts come first. The kernel watches them for a changed address (ADR-036).
  stage='authentication';
  const secret=randomBytes(48).toString('hex'),origin='https://nouniq.com';
  for(const auth of [localAuth(accounts,origin,secret),supportAuth(accounts,origin,secret)]){
    const migration=await getMigrations(auth.options);await migration.runMigrations();
  }
  stage='application migrations';
  await client.query('SET search_path=kernel,public');
  await policies();
  await applyKernelMigrations(client,async file=>{console.log('Applied',file);await policies();});
  await client.query('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA auth TO nouniq_auth');
  stage='check runtime isolation';
  const checks=await client.query(`SELECT
    has_schema_privilege('nouniq_app','auth','USAGE') OR has_schema_privilege('nouniq_auth','kernel','USAGE')
    OR pg_has_role('nouniq_auth','nouniq_app','MEMBER') OR pg_has_role('nouniq_app','nouniq_auth','MEMBER') AS elevated`);
  if(checks.rows[0].elevated)throw Error('Database role separation failed');
  const watched=await client.query("SELECT FROM pg_trigger WHERE tgname='tell_email_changed' AND tgrelid='auth.\"user\"'::regclass");
  if(!watched.rowCount)throw Error('Account changes are not watched');
  console.log('Release database ready. App and auth roles are separated.');
}catch(e){
  const error=e as {code?:string;message?:string};
  console.error('Migration failed',stage,error.code??'unknown',stage==='roles'?'Check role provisioning':error.message?.replace(/[A-Za-z0-9]{32,}/g,'[redacted]').slice(0,190));
  process.exitCode=1;
}finally{
  await client.end();await accounts.end();
}
