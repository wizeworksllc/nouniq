// Operator work for the promises on the privacy page: copy or delete an account, and delete a workspace.
// Run it with the owner connection. It never prints a password, a token or the content of a request.
import pg from 'pg';
import {pathToFileURL} from 'node:url';
import {catalog,exportWorkspace,identifier} from './workspace-archive.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
async function inside<T>(db:pg.Client,work:()=>Promise<T>){
  await db.query('BEGIN');
  try{const result=await work();await db.query('COMMIT');return result;}
  catch(e){await db.query('ROLLBACK');throw e;}
}
async function account(db:pg.Client,email:string){
  const row=(await db.query('SELECT id,name,email,"emailVerified","createdAt","updatedAt","termsVersion" FROM auth."user" WHERE email=lower($1)',[email.trim()])).rows[0];
  if(!row)throw Error('No account has this address.');
  return row as {id:string;name:string;email:string};
}
// What belongs to the company stays with the company. We only name the workspaces, so that a person knows whom to ask.
const places=async(db:pg.Client,actor:string)=>(await db.query(`SELECT w.tenant,w.title,array_agg(m.role ORDER BY m.role) AS roles
  FROM kernel.memberships m JOIN kernel.workspaces w USING(tenant) WHERE m.actor=$1 GROUP BY w.tenant,w.title ORDER BY w.title,w.tenant`,[actor])).rows;

export async function copyAccount(db:pg.Client,email:string){
  const person=await account(db,email);
  const signIns=(await db.query('SELECT "createdAt","expiresAt","ipAddress","userAgent" FROM auth.session WHERE "userId"=$1 ORDER BY "createdAt"',[person.id])).rows;
  const oldAddresses=(await db.query('SELECT "oldEmail","newEmail","changedAt","expiresAt" FROM auth.email_change WHERE "userId"=$1 AND "changedAt" IS NOT NULL ORDER BY "changedAt"',[person.id])).rows;
  const connections=(await db.query('SELECT name,tenant,"createdAt","usedAt","expiresAt" FROM auth.agent_grant WHERE "userId"=$1 ORDER BY "createdAt"',[person.id])).rows;
  return {account:person,signIns,oldAddresses,connections,workspaces:await places(db,person.id)};
}
export async function eraseAccount(db:pg.Client,email:string,id:string){
  return inside(db,async()=>{
    const person=await account(db,email);
    if(person.id!==id)throw Error('The account number does not match the address. Make a copy first and compare.');
    const alone=(await db.query(`SELECT w.title FROM kernel.memberships m JOIN kernel.workspaces w USING(tenant) WHERE m.actor=$1 AND m.role='designer'
      AND NOT EXISTS(SELECT FROM kernel.memberships o WHERE o.tenant=m.tenant AND o.role='designer' AND o.actor<>m.actor)`,[id])).rows;
    if(alone.length)throw Error('This person is the only administrator of '+alone.length+' workspace(s). Add another administrator or delete the workspace first.');
    const workspaces=await places(db,id);
    await db.query('DELETE FROM auth."user" WHERE id=$1',[id]); // Sign-ins, the password and old addresses go with it.
    return {deleted:id,workspaces};
  });
}
export async function eraseWorkspace(db:pg.Client,tenant:string,title:string){
  if(!uuid.test(tenant))throw Error('Supply the workspace UUID.');
  return inside(db,async()=>{
    const row=(await db.query('SELECT title FROM kernel.workspaces WHERE tenant=$1 FOR UPDATE',[tenant])).rows[0];
    if(!row)throw Error('Workspace unavailable.');
    if(row.title!==title)throw Error('The name does not match this workspace.');
    const kept=(await db.query(`SELECT (SELECT count(*)::int FROM kernel.attachments WHERE tenant=$1 AND hold) AS files,
      (SELECT count(*)::int FROM kernel.runs WHERE tenant=$1 AND message_hold) AS messages,
      (SELECT count(*)::int FROM backup_store.archives WHERE tenant=$1 AND state<>'removed') AS copies`,[tenant])).rows[0];
    if(kept.files||kept.messages)throw Error('Something in this workspace has a hold. Remove the hold first: '+JSON.stringify(kept));
    if(kept.copies)throw Error('Remove the managed copies of this workspace first.');
    const {tables}=await catalog(db),counts:Record<string,number>={};
    // Rows only, no table locks: other companies keep working. Foreign keys stay on, so a forgotten table stops the work.
    for(const t of [...tables].reverse())
      counts[t.name]=(await db.query('DELETE FROM kernel.'+identifier(t.name)+' WHERE tenant=$1',[tenant])).rowCount??0;
    for(const table of ['oauthAccessToken','oauthRefreshToken','oauthConsent'])
      await db.query('DELETE FROM auth."'+table+'" WHERE "referenceId" IN (SELECT id FROM auth.agent_grant WHERE tenant=$1)',[tenant]);
    await db.query('DELETE FROM auth.agent_grant WHERE tenant=$1',[tenant]);
    await db.query('SET CONSTRAINTS ALL IMMEDIATE');
    await db.query('DELETE FROM backup_store.archives WHERE tenant=$1',[tenant]);
    counts.support_accounts=(await db.query("DELETE FROM auth.support_user WHERE email LIKE $1||'@%'",[tenant])).rowCount??0;
    return {deleted:tenant,rows:Object.values(counts).reduce((a,b)=>a+b,0)};
  });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  // In production, deploy/Personal-Data.ps1 sends the words through stdin ("-"). An address on a command line can end in a log.
  let words=process.argv.slice(2);
  if(words[0]==='-'){let input='';for await(const part of process.stdin)input+=part;words=JSON.parse(input);}
  const [action,first,second]=words,url=process.env.FIXTURE_DATABASE_URL,{PGHOST:host,PGPASSWORD:password}=process.env;
  if(!url&&!(host&&password))throw Error('Run with the operator database connection.');
  const db=new pg.Client(url?{connectionString:url}:{host,password,user:'nouniq_owner',database:'nouniq',ssl:{rejectUnauthorized:true},connectionTimeoutMillis:15000});
  await db.connect();
  try{
    if(action==='copy-account'&&first)console.log(JSON.stringify(await copyAccount(db,first),null,2));
    else if(action==='copy-workspace'&&first&&second)console.log(JSON.stringify(await exportWorkspace(db,first,second)));
    else if(action==='delete-account'&&first&&second)console.log(JSON.stringify(await eraseAccount(db,first,second)));
    else if(action==='delete-workspace'&&first&&second)console.log(JSON.stringify(await eraseWorkspace(db,first,second)));
    else throw Error('Use copy-account EMAIL, copy-workspace WORKSPACE_UUID FILE, delete-account EMAIL ACCOUNT_NUMBER or delete-workspace WORKSPACE_UUID "WORKSPACE NAME".');
  }finally{await db.end();}
}
