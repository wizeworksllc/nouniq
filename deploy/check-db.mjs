import pg from 'pg';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

for (const [name,url] of [['app',process.env.DATABASE_URL],['auth',process.env.AUTH_DATABASE_URL]]) {
  const client=new pg.Client({connectionString:url});
  try {
    await client.connect();
    await client.query('BEGIN');
    const q=async (sql,params=[]) => (await client.query(sql,params)).rows;
    assert.equal((await q("SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()"))[0].ssl,true);
    if(name==='app'){
      const actor=randomUUID(), other=randomUUID();
      const create=async id=>(await q("SELECT kernel.create_workspace($1,'Release check','Temporary workspace',gen_random_uuid()) AS id",[id]))[0].id;
      const id=await create(actor);
      await create(other);
      const rows=await q('SELECT * FROM kernel.list_workspaces($1)',[actor]);
      assert.equal(rows.length,1);
      assert.equal(rows[0].tenant,id);
      assert.equal(rows[0].roles.length,4);
      assert.equal((await q('SELECT 1 FROM kernel.workspaces LIMIT 1')).length,0);
      await q("SELECT set_config('nouniq.tenant',$1,true)",[id]);
      assert.deepEqual(await q('SELECT tenant FROM kernel.workspaces LIMIT 2'),[{tenant:id}]);
      assert.equal((await q("SELECT 1 FROM kernel.memberships WHERE actor='local-worker' AND role='worker'")).length,1);
      assert.equal((await q("SELECT has_schema_privilege('auth','USAGE') AS allowed"))[0].allowed,false);
    }else{
      await q('SELECT 1 FROM auth."user" LIMIT 0');
      assert.equal((await q("SELECT has_schema_privilege('kernel','USAGE') AS allowed"))[0].allowed,false);
    }
    console.log(name,'release checks passed');
  } catch(err) {
    console.error('Check failed',name,err.code??err.name,err.message.slice(0,120));process.exitCode=1;
  } finally {
    await client.query('ROLLBACK').catch(()=>{}); await client.end();
  }
}
