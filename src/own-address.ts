import {randomBytes} from 'node:crypto';
import {pointsAt,type Lookup} from './address-dns.ts';
import {EdgeError,type Edge} from './edge.ts';
import {InvalidPublication,record,type Command} from './kernel.ts';

// A company's own address for its support page (ADR-031). The steps:
// waiting  -> the worker looks for the CNAME, then asks the edge for the address
// pending  -> the edge is making the certificate
// active   -> the page answers at the address (support_portals.domain)
// stuck    -> 3 days went by, or the edge refused. An admin can try again.
// removing -> the worker takes the address off the edge, then deletes the row

export type AddressState='waiting'|'pending'|'active'|'stuck'|'removing';
export type Address={hostname:string;target:string;state:AddressState;dnsHost:string;zone:string;seen:string;problem:string|null;
  createdAt:string;liveAt:string|null;legacy?:boolean};
export type AddressJob={tenant:string;hostname:string;target:string;state:'waiting'|'pending'|'removing';edge_id:string|null;lease:string;attempts:number};
export type AddressResult={state:'waiting'|'pending'|'active'|'removed'|'stuck'|'retry';edgeId?:string;seen?:string;problem?:string};

const subject={definition:'Support portal',revision:1};
// The audit cause names the address and nothing else.
const said=(address:string)=>JSON.stringify({address});
const days3=3*24*3600*1000;
const label=/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

// A name under the company's domain, such as help.example.com. The bare domain cannot take a CNAME.
// local: this computer may use <name>.localhost, which needs no DNS.
export function ownHostname(value:unknown,local:boolean){
  const name=typeof value==='string'?value.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/.*$/,'').replace(/\.$/,''):'';
  const parts=name.split('.');
  if(local&&parts.length===2&&parts[1]==='localhost'&&label.test(parts[0]))return name;
  if(name.length>240||parts.length<3||!parts.every(p=>label.test(p))||!/^[a-z]{2,63}$/.test(parts[parts.length-1]))
    throw new InvalidPublication('Type the whole address, such as help.yourcompany.com.');
  // The Origin Rule on our zone sends a name to the company port only when it does not contain nouniq.support.
  if(name.includes('nouniq.support')||name==='nouniq.com'||name.endsWith('.nouniq.com')||name.endsWith('.localhost'))
    throw new InvalidPublication('Use an address of your company.');
  return name;
}

const columns=`hostname,target,state,dns_host AS "dnsHost",zone,seen,problem,created_at AS "createdAt",live_at AS "liveAt"`;

export async function readAddress({db,who:{tenant}}:Command):Promise<Address|null>{
  const row=(await db.query<Address>(`SELECT ${columns} FROM kernel.portal_addresses WHERE tenant=$1`,[tenant])).rows[0];
  if(row)return row;
  // An address that was checked with a TXT record before ADR-031 still works. It can only be stopped.
  const old=(await db.query<{domain:string}>("SELECT domain FROM kernel.support_portals WHERE tenant=$1 AND verified AND domain<>''",[tenant])).rows[0];
  return old?{hostname:old.domain,target:'',state:'active',dnsHost:'',zone:'',seen:'',problem:null,createdAt:'',liveAt:null,legacy:true}:null;
}

// base: the name under which each address gets its own CNAME target, such as custom.nouniq.support.
export async function startAddress(cmd:Command,hostname:string,found:{zone:string;provider:string},base:string){
  const {db,who:{tenant}}=cmd;
  const page=(await db.query<{domain:string;verified:boolean}>('SELECT domain,verified FROM kernel.support_portals WHERE tenant=$1 FOR UPDATE',[tenant])).rows[0];
  if(!page)throw new InvalidPublication('Save the support page first.');
  if(page.verified&&page.domain)throw new InvalidPublication('Stop using the old address first.');
  if((await db.query('SELECT kernel.portal_host($1) AS slug',[hostname])).rows[0]?.slug)
    throw new InvalidPublication('Another workspace uses this address.');
  // A target for this address alone. A CNAME that another workspace left behind points somewhere else.
  const target=randomBytes(6).toString('hex')+'.'+base;
  const added=await db.query(`INSERT INTO kernel.portal_addresses(tenant,hostname,target,dns_host,zone) VALUES($1,$2,$3,$4,$5)
    ON CONFLICT DO NOTHING`,[tenant,hostname,target,found.provider,found.zone]);
  if(!added.rowCount){
    const mine=(await db.query('SELECT FROM kernel.portal_addresses WHERE tenant=$1',[tenant])).rowCount;
    throw new InvalidPublication(mine?'Stop using the old address first.':'Another workspace uses this address.');
  }
  await record(cmd,subject,'portal.address_added',said(hostname));
  return readAddress(cmd);
}

export async function stopAddress(cmd:Command){
  const {db,who:{tenant}}=cmd;
  const row=(await db.query<{hostname:string;edge_id:string|null}>('SELECT hostname,edge_id FROM kernel.portal_addresses WHERE tenant=$1 FOR UPDATE',[tenant])).rows[0];
  if(row?.edge_id){
    // The edge must forget the address first. The page stays at the address until then.
    await db.query(`UPDATE kernel.portal_addresses SET state='removing',lease=NULL,attempts=0,problem=NULL,due_at=clock_timestamp()
      WHERE tenant=$1`,[tenant]);
    await record(cmd,subject,'portal.address_stopping',said(row.hostname));
    return readAddress(cmd);
  }
  const old=(await db.query<{domain:string}>("SELECT domain FROM kernel.support_portals WHERE tenant=$1 AND domain<>'' FOR UPDATE",[tenant])).rows[0];
  if(!row&&!old)throw new InvalidPublication('There is no address to stop.');
  await disconnect(cmd,row?.hostname??old.domain);
  return null;
}

async function disconnect(cmd:Command,hostname:string){
  const {db,who:{tenant}}=cmd;
  await db.query('DELETE FROM kernel.portal_addresses WHERE tenant=$1',[tenant]);
  await db.query(`UPDATE kernel.support_portals SET domain='',verified=false,challenge=gen_random_uuid(),revision=revision+1
    WHERE tenant=$1 AND domain<>''`,[tenant]);
  await record(cmd,subject,'portal.address_removed',said(hostname));
}

// Check again now. A stuck address gets 3 more days.
export async function retryAddress(cmd:Command,cause='check'){
  const {db,who:{tenant}}=cmd;
  const row=(await db.query<{state:AddressState;hostname:string}>(`UPDATE kernel.portal_addresses a SET
      state=CASE WHEN a.state='stuck' THEN CASE WHEN a.edge_id IS NULL THEN 'waiting' ELSE 'pending' END ELSE a.state END,
      created_at=CASE WHEN a.state='stuck' THEN clock_timestamp() ELSE a.created_at END,
      problem=CASE WHEN a.state='stuck' THEN NULL ELSE a.problem END,attempts=0,due_at=clock_timestamp()
    FROM kernel.portal_addresses old WHERE a.tenant=$1 AND old.tenant=a.tenant AND a.state IN ('waiting','pending','stuck')
    RETURNING old.state,a.hostname`,[tenant])).rows[0];
  if(!row)throw new InvalidPublication('There is no address to check.');
  if(row.state==='stuck'||cause!=='check')await record(cmd,subject,cause==='check'?'portal.address_retried':cause,said(row.hostname));
  return readAddress(cmd);
}

// The lease lasts one minute. A worker that dies leaves the address for the next worker.
export async function claimAddress({db,who:{tenant}}:Command){
  return (await db.query<AddressJob>(`WITH picked AS(SELECT tenant FROM kernel.portal_addresses
      WHERE tenant=$1 AND state IN ('waiting','pending','removing') AND due_at<=clock_timestamp() FOR UPDATE SKIP LOCKED)
    UPDATE kernel.portal_addresses a SET lease=gen_random_uuid(),attempts=attempts+1,due_at=clock_timestamp()+interval '1 minute'
    FROM picked WHERE a.tenant=picked.tenant RETURNING a.tenant,a.hostname,a.target,a.state,a.edge_id,a.lease,a.attempts`,[tenant])).rows[0];
}

// Each admin of the workspace gets one email about the event that was just recorded.
// UNIQUE(tenant,seq,recipient) on kernel.mail keeps it to one, and the mail worker sends and retries it.
async function tellAdmins({db,who:{tenant}}:Command,event:'portal.address_live'|'portal.address_stuck'){
  await db.query(`INSERT INTO kernel.mail(tenant,run,seq,recipient,required_role,event)
    SELECT e.tenant,NULL,e.seq,m.actor,'designer',e.event
    FROM (SELECT tenant,seq,event FROM kernel.events WHERE tenant=$1 AND event=$2 AND run IS NULL ORDER BY seq DESC LIMIT 1) e
    JOIN kernel.memberships m ON m.tenant=e.tenant AND m.role='designer' ON CONFLICT DO NOTHING`,[tenant,event]);
}

// The answer of the outside world, settled in one transaction with its audit event and the email to the admins.
export async function settleAddress(cmd:Command,job:AddressJob,result:AddressResult){
  const {db,who:{tenant}}=cmd;
  const row=(await db.query<{created_at:Date}>(`SELECT created_at FROM kernel.portal_addresses
    WHERE tenant=$1 AND lease=$2 AND state=$3 FOR UPDATE`,[tenant,job.lease,job.state])).rows[0];
  if(!row)return false;
  if(result.state==='removed'){await disconnect(cmd,job.hostname);return true;}
  const set=(state:AddressState,wait:string,problem=result.problem??null)=>db.query(`UPDATE kernel.portal_addresses SET state=$2,lease=NULL,
    edge_id=COALESCE($3,edge_id),seen=COALESCE($4,seen),problem=$5,due_at=clock_timestamp()+$6::interval WHERE tenant=$1`,
    [tenant,state,result.edgeId??null,result.seen??null,problem,wait]);
  if(result.state==='retry'){
    // A removal never stops. Other calls wait longer each time, up to 15 minutes.
    await set(job.state,Math.min(job.attempts,15)+' minutes');
    return true;
  }
  const old=Date.now()-row.created_at.getTime()>days3;
  if(result.state==='stuck'||old&&(result.state==='waiting'||result.state==='pending')){
    const why=result.state==='stuck'?result.problem:result.state==='waiting'?'We did not find the record in 3 days.':'The lock was not ready in 3 days.';
    await set('stuck','0 seconds',why);
    await record(cmd,subject,'portal.address_stuck',said(job.hostname));
    await tellAdmins(cmd,'portal.address_stuck');
    return true;
  }
  if(result.state==='active'){
    // The unique index on verified domains decides if another workspace was faster.
    await db.query('SAVEPOINT connect');
    try{
      await db.query(`UPDATE kernel.support_portals SET domain=$2,verified=true,revision=revision+1 WHERE tenant=$1`,[tenant,job.hostname]);
    }catch(e){
      if((e as {code?:string}).code!=='23505')throw e;
      await db.query('ROLLBACK TO SAVEPOINT connect');
      await set('stuck','0 seconds','Another workspace uses this address.');
      await record(cmd,subject,'portal.address_stuck',said(job.hostname));
      await tellAdmins(cmd,'portal.address_stuck');
      return true;
    }
    await set('active','0 seconds',null);
    await db.query('UPDATE kernel.portal_addresses SET live_at=clock_timestamp() WHERE tenant=$1',[tenant]);
    await record(cmd,subject,'portal.address_live',said(job.hostname));
    await tellAdmins(cmd,'portal.address_live');
    return true;
  }
  // Look often in the first 15 minutes, while a person waits on the page. Then every 5 minutes.
  const young=Date.now()-row.created_at.getTime()<15*60*1000;
  await set(result.state,young?'20 seconds':'5 minutes');
  return true;
}

// The outside part of one step. It never runs inside a transaction.
// local: on this computer an address <name>.localhost needs no CNAME.
export async function workAddress(job:AddressJob,edge:Edge,lookup:Lookup,local:boolean):Promise<AddressResult>{
  try{
    if(job.state==='removing'){
      if(job.edge_id)await edge.remove(job.edge_id);
      return {state:'removed'};
    }
    if(job.state==='waiting'){
      const seen=local&&job.hostname.endsWith('.localhost')?[job.target]:await pointsAt(job.hostname,lookup);
      if(!seen.includes(job.target))return {state:'waiting',seen:seen[0]??''};
      const host=await edge.add(job.hostname);
      return {state:host.active?'active':'pending',edgeId:host.id,seen:job.target,...(host.problem?{problem:host.problem}:{})};
    }
    const host=await edge.check(job.edge_id!);
    return {state:host.active?'active':'pending',edgeId:host.id,...(host.problem?{problem:host.problem}:{})};
  }catch(e){
    if(e instanceof EdgeError)return {state:e.retry?'retry':'stuck',problem:e.message};
    return {state:'retry',problem:'The check did not finish.'};
  }
}
