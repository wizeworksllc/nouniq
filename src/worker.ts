import {createServer} from 'node:http';
import {pollWorkspaces,pulse} from './worker-poll.ts';
import {endpointFor,sendWebhook} from './webhook.ts';
import { connectionFor,grantMembership } from './entra.ts';
import pg from 'pg';
import { Kernel, type Identity } from './kernel.ts';
import { sendMail } from './send-mail.ts';
import { mailReady } from './smtp.ts';
import { sendReceipt } from './send-receipt.ts';
import { currentSetup } from './address-config.ts';
import { publicLookup } from './address-dns.ts';
import { workAddress } from './own-address.ts';

const tenant = process.env.WORKER_TENANT;
const actor = process.env.WORKER_ACTOR;
if (!actor || !process.env.DATABASE_URL) throw new Error('Set WORKER_ACTOR and DATABASE_URL');
// The API looks for this name to say if the worker is awake.
const pool = new pg.Pool({ application_name: 'nouniq-worker', max: process.env.NOUNIQ_RELEASE ? 4 : 10, connectionString: process.env.DATABASE_URL });
const kernel = new Kernel(pool);
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });

const heart=pulse();
// The cluster asks here and starts the worker again when a queue hangs.
if(process.env.WORKER_HEALTH_PORT)createServer((_,res)=>{res.writeHead(heart.alive()?200:503).end();}).listen(Number(process.env.WORKER_HEALTH_PORT)).unref();

async function poll(worker:string, queue:Parameters<Kernel['workerWorkspaces']>[1], step:(who:Identity)=>Promise<boolean>,activeRounds=1) {
  await pollWorkspaces({
    activeRounds,list:async()=>{heart.beat(queue);return tenant?[tenant]:kernel.workerWorkspaces(worker,queue);},
    step:id=>{heart.beat(queue);return step({tenant:id,actor:worker});},stopping:()=>stopping,
    report:(id,error)=>console.error('Worker operation failed',step.name,id??'workspace discovery',
      error && typeof error==='object' && 'code' in error && typeof error.code==='string' && /^[A-Z0-9_]{1,32}$/.test(error.code)?error.code:'operation failed')
  });
}


async function advance(who:Identity) {
  const released=await kernel.expireAssignments(who);
  const drafts=await kernel.expireDrafts(who);
  const cleanup=await kernel.expireSourceSignals(who);
  const started=await kernel.dispatchSchedule(who);
  const moved=await kernel.advance(who);
  const covered=await kernel.reconcileCoverage(who);
  const escalated=await kernel.escalate(who);
  return started || moved || escalated || covered || cleanup || released===100 || drafts===256;
}

async function receipt(who:Identity){
  const delivery=await kernel.claimDelivery(who);
  if (delivery) await kernel.settleDelivery(who,delivery,await sendReceipt(delivery));
  return !!delivery;
}

async function notify(who:Identity) {
  if(process.env.NOUNIQ_RELEASE&&!mailReady())return false;
  const mail=await kernel.claimMail(who);
  if (!mail) return false;
  const result=await sendMail(mail,process.env.LOCAL_ORIGIN ?? 'http://localhost:4310');
  await kernel.finishMail(who,mail,result);
  return true;
}

async function webhook(who:Identity){
  const job=await kernel.claimWebhook(who);if(!job)return false;
  await kernel.finishWebhook(who,job,await sendWebhook(job,await endpointFor(who.tenant,job.connection)));return true;
}

async function provision(who:Identity){
  const job=await kernel.claimProvision(who);
  if(!job) return false;
  const result=job.attempts>3?{verified:false,retryable:false,reason:'The worker could not finish within the retry limit.'}:
    await grantMembership(await connectionFor(who.tenant),job.group_id,job.object_id);
  await kernel.settleProvision(who,job,result);
  return true;
}

// A company's own address: look for its CNAME, then ask the edge for the certificate (ADR-031).
async function address(who:Identity){
  const setup=currentSetup();
  if(!setup.on)return false;
  const job=await kernel.claimAddress(who);
  if(!job)return false;
  await kernel.settleAddress(who,job,await workAddress(job,setup.edge,publicLookup,setup.local));
  return true;
}

// SMTP timeouts must not hold up workflow transitions or deadline sweeps.
try {
  const results=await Promise.allSettled([poll(actor,'workflow',advance,8),poll(actor,'receipt',receipt),poll(actor,'mail',notify),poll(actor,'directory',provision),poll(actor,'webhook',webhook),poll(actor,'address',address)]);
  for (const result of results) if (result.status==='rejected') throw result.reason;
} finally { await pool.end(); }
