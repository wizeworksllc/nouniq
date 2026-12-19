import {createHmac} from 'node:crypto';
import {readFile} from 'node:fs/promises';
export type WebhookJob={id:string;lease:string;connection:string;cycle:number;payload:Record<string,unknown>};
type SigningKey={id:string;secret:string;from:string;until:string};
export type Endpoint={url:string;secret?:string;keys?:SigningKey[]};

function deliveryKey(endpoint:Endpoint,now:number):{id?:string;secret:string}|undefined{
  const validSecret=(secret:unknown):secret is string=>typeof secret==='string'&&/^[a-f0-9]{64}$/i.test(secret);
  if(endpoint.keys===undefined)return validSecret(endpoint.secret)?{secret:endpoint.secret}:undefined;
  if(!Array.isArray(endpoint.keys)||endpoint.keys.length<1||endpoint.keys.length>8)return;
  const ids=new Set<string>();
  let active:SigningKey|undefined;
  for(const key of endpoint.keys){
    if(!key||typeof key.id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(key.id)||ids.has(key.id)||!validSecret(key.secret))return;
    ids.add(key.id);
    if(typeof key.from!=='string'||typeof key.until!=='string'||!key.from.endsWith('Z')||!key.until.endsWith('Z'))return;
    const from=Date.parse(key.from),until=Date.parse(key.until);
    if(!(from<until))return;
    if(from<=now&&now<until){
      const prior=active?Date.parse(active.from):-Infinity;
      if(from>prior||(from===prior&&active&&key.id>active.id))active=key;
    }
  }
  return active;
}
export async function endpointFor(tenant:string,name:string):Promise<Endpoint|undefined>{
  if(!process.env.NOUNIQ_WEBHOOK_CONFIG)return;
  try{return JSON.parse(await readFile(process.env.NOUNIQ_WEBHOOK_CONFIG,'utf8'))[tenant]?.[name];}catch{return;}
}
export async function sendWebhook(job:WebhookJob,endpoint:Endpoint|undefined,transport:typeof fetch=fetch,now=Date.now()){
  if(job.cycle>3)return {ok:false,retryable:false,problem:'Acknowledgement timed out.'};
  const key=endpoint&&deliveryKey(endpoint,now);
  if(!endpoint||!key)
    return {ok:false,retryable:false,problem:'Configure the destination and signing key.'};
  let url:URL;
  try{url=new URL(endpoint.url);}catch{return {ok:false,retryable:false,problem:'Invalid destination.'};}
  if(url.protocol!=='https:'||url.username||url.password||url.hash)return {ok:false,retryable:false,problem:'Configure an HTTPS destination.'};
  const body=JSON.stringify({id:job.id,...job.payload}),timestamp=String(Math.floor(now/1000));
  const prefix=key.id?key.id+'\n':'';
  const signature=createHmac('sha256',Buffer.from(key.secret,'hex')).update(prefix+timestamp+'\n'+job.id+'\n'+body).digest('hex');
  try{
    const response=await transport(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(12000),headers:{
      ...(key.id?{'X-NounIQ-Key-Id':key.id}:{}),'Content-Type':'application/json','Idempotency-Key':job.id,'X-NounIQ-Timestamp':timestamp,'X-NounIQ-Signature':signature},body});
    await response.body?.cancel();
    return {ok:response.ok,retryable:[408,409,429].includes(response.status)||response.status>=500,problem:'Receiver returned HTTP '+response.status+'.'};
  }catch{return {ok:false,retryable:true,problem:'The receiver did not acknowledge delivery.'};}
}
