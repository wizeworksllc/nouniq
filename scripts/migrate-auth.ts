import { randomBytes } from 'node:crypto';
import {applyKernelMigrations} from './kernel-migrations.ts';
import pg from 'pg';
import { getMigrations } from 'better-auth/db/migration';
import {supportAuth} from '../src/support-auth.ts';
import { localAuth } from '../src/auth.ts';

if (!process.env.FIXTURE_DATABASE_URL) throw new Error('Run the local Compose migration service');
const pool = new pg.Pool({ connectionString: process.env.FIXTURE_DATABASE_URL, options: '-c search_path=auth' });
const client = await pool.connect();
try {
  // A session lock spans the framework migration's separate connections.
  await client.query("SELECT pg_advisory_lock(hashtext('nouniq.auth.migrations'))");
  await client.query(`DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='nouniq_auth') THEN
      CREATE ROLE nouniq_auth LOGIN NOSUPERUSER NOBYPASSRLS;
    END IF;
  END $$;
  CREATE SCHEMA IF NOT EXISTS auth;
  REVOKE ALL ON SCHEMA auth FROM PUBLIC;
  GRANT USAGE ON SCHEMA auth TO nouniq_auth;
  ALTER DEFAULT PRIVILEGES IN SCHEMA auth GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO nouniq_auth;
  ALTER ROLE nouniq_app PASSWORD NULL;
  ALTER ROLE postgres PASSWORD NULL;`);
  const auth = localAuth(pool, 'http://localhost:4310', randomBytes(32).toString('hex'));
  const migration = await getMigrations(auth.options);
  await migration.runMigrations();
  const portal=supportAuth(pool,'http://localhost:4310',randomBytes(32).toString('hex'));
  await (await getMigrations(portal.options)).runMigrations();
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO nouniq_auth');
  await applyKernelMigrations(client);
  console.log('Local authentication schema is ready.');
} finally {
  client.release(true);
  await pool.end();
}
