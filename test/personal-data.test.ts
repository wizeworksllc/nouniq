import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import pg from 'pg';
import {forgetOldSignIns,localAuth} from '../src/auth.ts';
import {rulesDate} from '../src/company.ts';
import {catalog} from '../scripts/workspace-archive.ts';
import {copyAccount,eraseAccount,eraseWorkspace} from '../scripts/personal-data.ts';
import {fixture,startChecklist} from '../scripts/fixture.ts';

async function people(){
  const accounts=new pg.Pool({connectionString:process.env.AUTH_DATABASE_URL,options:'-c search_path=auth'});
  const auth=localAuth(accounts,'http://localhost:4311',randomUUID()+randomUUID());
  const join=async(extra:object={terms:true})=>{
    const email=randomUUID()+'@example.test';
    const body={...extra,name:'Rights test',email,password:randomUUID()};
    return {email,id:(await auth.api.signUpEmail({body})).user.id};
  };
  return {accounts,join};
}

test('an account needs a yes to the terms, and we keep which version it was',async t=>{
  const {accounts,join}=await people();t.after(()=>accounts.end());
  for(const extra of [{},{terms:false},{terms:'true'},{termsVersion:'2099-01-01'}])await assert.rejects(join(extra),/terms/i);
  const {id}=await join();
  assert.equal((await accounts.query('SELECT "termsVersion" FROM "user" WHERE id=$1',[id])).rows[0].termsVersion,rulesDate);
});

test('a sign-in that ended goes away with its internet address, and others stay',async t=>{
  const {accounts,join}=await people();t.after(()=>accounts.end());
  const old=await join(),now=await join();
  await accounts.query(`UPDATE session SET "expiresAt"=now()-interval '1 minute' WHERE "userId"=$1`,[old.id]);
  await forgetOldSignIns(accounts);
  const left=(await accounts.query('SELECT "userId" FROM session WHERE "userId"=ANY($1)',[[old.id,now.id]])).rows;
  assert.deepEqual(left.map(r=>r.userId),[now.id]);
});

test('an operator can copy and delete one account, and the workspace keeps its own records',async t=>{
  const f=await fixture(),{accounts,join}=await people(),db=new pg.Client({connectionString:process.env.FIXTURE_DATABASE_URL});
  await db.connect();t.after(async()=>{await db.end();await accounts.end();await f.close();});
  const person=await join(),boss=await join();
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,$2,'initiator')",[f.tenant,person.id]);
  const copy=await copyAccount(db,person.email.toUpperCase());
  assert.equal(copy.account.id,person.id);assert.equal(copy.signIns.length,1);assert.equal(copy.workspaces[0].tenant,f.tenant);
  assert.doesNotMatch(JSON.stringify(copy),/password|token/i);
  await assert.rejects(eraseAccount(db,person.email,boss.id),/does not match/);
  await eraseAccount(db,person.email,person.id);
  await assert.rejects(copyAccount(db,person.email),/No account/);
  for(const table of ['account','session'])assert.equal((await accounts.query('SELECT FROM '+table+' WHERE "userId"=$1',[person.id])).rowCount,0);
  assert.ok((await f.owner.query('SELECT FROM kernel.workspaces WHERE tenant=$1',[f.tenant])).rowCount);
  const own=await f.kernel.createWorkspace(boss.id,'Boss','Rights trial');
  await assert.rejects(eraseAccount(db,boss.email,boss.id),/only administrator/);
  await eraseWorkspace(db,own.tenant,'Rights trial');
  await eraseAccount(db,boss.email,boss.id);
});

test('an operator can delete one workspace fully, and the next one stays the same',async t=>{
  const f=await fixture(),other=await fixture(),db=new pg.Client({connectionString:process.env.FIXTURE_DATABASE_URL});
  await db.connect();t.after(async()=>{await db.end();await f.close();await other.close();});
  for(const x of [f,other]){await startChecklist(x);while(await x.kernel.advance(x.as('local-worker'))){}}
  const {tables}=await catalog(db);
  const count=async(tenant:string)=>{let n=0;for(const x of tables)n+=(await db.query('SELECT FROM kernel."'+x.name+'" WHERE tenant=$1',[tenant])).rowCount??0;return n;};
  const before=await count(other.tenant);
  await assert.rejects(eraseWorkspace(db,f.tenant,'Wrong name'),/name does not match/);
  assert.ok(await count(f.tenant)>5);
  // Another company is in the middle of its work. The deletion does not wait for it.
  const busy=await other.owner.connect();
  try{
    await busy.query('BEGIN');await busy.query('UPDATE kernel.runs SET queued_at=queued_at WHERE tenant=$1',[other.tenant]);
    await db.query("SET lock_timeout='5s'");
    await eraseWorkspace(db,f.tenant,'Integration');
  }finally{await busy.query('ROLLBACK');busy.release();}
  assert.equal(await count(f.tenant),0);assert.equal(await count(other.tenant),before);
  // The app itself can never do this.
  await assert.rejects(f.app.query('DELETE FROM kernel.events'),/permission denied/);
});
