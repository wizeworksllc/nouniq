import {createHmac,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import type {IncomingMessage} from 'node:http';
import {InputError,uuidPattern} from './workspace-api.ts';
import {InvalidAnswers} from './intake.ts';
import {parseFiles} from './attachments.ts';
import type {Kernel} from './kernel.ts';

const id=new RegExp('^'+uuidPattern+'$','i');
type RequestSource={kind?:'requests';timeline?:boolean;holdEarlySignals?:boolean;diagnosticOrigins?:string[];signals?:string[];relatedEvents?:boolean;actor:string;definition:string;version:number};
type MailSource={kind:'mail';deliveryActor?:string;reviewActor?:string;mailbox:string;senders:Record<string,string>};
type SigningKey={id:string;secret:string;from:string;until:string};
export type InboundSource={tenant:string;secret?:string;keys?:SigningKey[];requestsPerMinute?:number}&(RequestSource|MailSource);
function signingKey(source:InboundSource,keyId:string|string[]|undefined){
  const valid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
  if(keyId===undefined)return valid(source.secret)?source.secret:null;
  if(typeof keyId!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(keyId)||!Array.isArray(source.keys)||source.keys.length>8)return null;
  const matches=source.keys.filter(k=>k&&k.id===keyId);
  if(matches.length!==1)return null;
  const key=matches[0],now=Date.now();
  if(!valid(key.secret)||typeof key.from!=='string'||typeof key.until!=='string'||!key.from.endsWith('Z')||!key.until.endsWith('Z')||
    !(Date.parse(key.from)<=now&&now<Date.parse(key.until)))return null;
  return key.secret;
}
export async function configuredSource(name:string):Promise<InboundSource|undefined>{
  const file=process.env.NOUNIQ_INBOUND_CONFIG;
  if(!file)return;
  try{
    const sources=JSON.parse(await readFile(file,'utf8'));
    if(Object.hasOwn(sources,name))return sources[name];
  }catch{}
}
export async function inboundRequest(req:IncomingMessage,path:string,kernel:Kernel,lookup=configuredSource):Promise<{status:number;value:unknown;retryAfter?:number}>{
  const route=/^\/api\/v1\/sources\/([a-z0-9][a-z0-9-]{0,47})\/(service|requests|status|signals|events|mail|mail-status|mail-delivery|timeline)$/.exec(path);
  if(!route||req.method!=='POST')return {status:404,value:{error:'Unknown endpoint'}};
  const denied={status:401,value:{error:'Invalid source signature'}};
  const stamp=req.headers['x-nouniq-timestamp'],signature=req.headers['x-nouniq-signature'];
  if(typeof stamp!=='string'||!/^\d{10}$/.test(stamp)||Math.abs(Date.now()/1000-Number(stamp))>300 ||
    typeof signature!=='string'|| !/^[a-f0-9]{64}$/.test(signature))return denied;
  if(req.headers['content-type']?.split(';')[0]!=='application/json')throw new InputError('Send a JSON object');
  const source=await lookup(route[1]);
  if(!source || !id.test(source.tenant))return denied;
  const keyId=req.headers['x-nouniq-key-id'],secret=signingKey(source,keyId);
  if(!secret)return denied;
  if(source.requestsPerMinute!==undefined && (!Number.isInteger(source.requestsPerMinute)||source.requestsPerMinute<1||source.requestsPerMinute>100000))return denied;
  if(source.kind==='mail' ? !['mail','mail-status','mail-delivery'].includes(route[2]) || typeof source.mailbox!=='string' || !source.senders || typeof source.senders!=='object':
    ['mail','mail-status','mail-delivery'].includes(route[2])||typeof source.actor!=='string'||!source.actor||typeof source.definition!=='string'||!source.definition||!Number.isSafeInteger(source.version)||source.version<1)return denied;
  let length=0;const parts:Buffer[]=[];
  for await(const bytes of req){length+=bytes.length;if(length>(source.kind==='mail'?14*1024*1024:32768))throw new InputError('Request is too large');parts.push(Buffer.from(bytes));}
  const raw=Buffer.concat(parts);
  const expected=createHmac('sha256',Buffer.from(secret,'hex')).update((keyId===undefined?'':keyId+'\n')+stamp+'\nPOST\n'+path+'\n').update(raw).digest();
  if(!timingSafeEqual(expected,Buffer.from(signature,'hex')))return denied;
  let data;
  try{data=JSON.parse(raw.toString('utf8'));}catch{throw new InputError('Send a JSON object');}
  async function budget(actor:string){
    if(source!.requestsPerMinute===undefined)return;
    const retryAfter=await kernel.consumeSourceBudget({tenant:source!.tenant,actor},route![1],source!.requestsPerMinute);
    if(retryAfter)return {status:429,retryAfter,value:{error:'Source request limit reached. Retry after the current window.'}};
  }
  if(source.kind==='mail'){
    const reviewIdentity=typeof source.reviewActor==='string'&&source.reviewActor?{tenant:source.tenant,actor:source.reviewActor}:null;
    if(route[2]==='mail-delivery'){
      if(typeof source.deliveryActor!=='string'||!source.deliveryActor)return denied;
      const limited=await budget(source.deliveryActor);if(limited)return limited;
      const names=['messageId','eventId','status','code'];
      if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!names.includes(k))||
        names.some(k=>typeof data[k]!=='string')||!data.eventId.trim()||data.eventId.length>180||data.eventId.includes('\0'))
        throw new InputError('Supply a notification message ID, a gateway event ID, status and delivery code.');
      const match=/^<([^<>]+)@nouniq\.test>$/.exec(data.messageId);
      const classes:Record<string,string>={delivered:'2',delayed:'4',bounced:'5'};
      if(!match||!id.test(match[1])||!Object.hasOwn(classes,data.status)||!/^\d\.\d{1,3}\.\d{1,3}$/.test(data.code)||data.code[0]!==classes[data.status])
        throw new InputError('Check the notification message ID, delivery state and enhanced status code.');
      return {status:200,value:await kernel.mailReport({tenant:source.tenant,actor:source.deliveryActor},route[1],data.eventId,match[1],data.status,data.code)};
    }
    if(route[2]==='mail-status'){
      if(!reviewIdentity)return denied;
      if(!data||typeof data!=='object'||Object.keys(data).length!==1||typeof data.messageId!=='string'||!data.messageId.trim()||data.messageId.length>256||data.messageId.includes('\\0'))throw new InputError('Supply a gateway message ID.');
      const limited=await budget(reviewIdentity.actor);if(limited)return limited;
      return {status:200,value:await kernel.mailIssue(reviewIdentity,route[1],data.messageId)};
    }
    const fields=['messageId','from','to','authenticated','automatic','subject','body','inReplyTo','files'];
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(key=>!fields.includes(key)) ||
      typeof data.from!=='string'||typeof data.to!=='string'||typeof data.automatic!=='boolean' || typeof data.messageId!=='string' ||
      !data.messageId.trim()||data.messageId.length>256||data.messageId.includes('\0'))throw new InputError('Invalid mail envelope');
    const sender=data.from.toLowerCase().trim();
    if(data.to.toLowerCase().trim()!==source.mailbox.toLowerCase())return denied;
    if(reviewIdentity){
      const limited=await budget(reviewIdentity.actor);if(limited)return limited;
    }
    const messageId:string=data.messageId;
    async function hold(reason:string){
      const value=await kernel.mailIssue(reviewIdentity!,route![1],messageId,reason);
      return {status:value.state==='held'?202:200,value};
    }
    if(data.authenticated!==true)return reviewIdentity?hold('Gateway could not verify the sender'):denied;
    if(!Object.hasOwn(source.senders,sender)||typeof source.senders[sender]!=='string'||!source.senders[sender])
      return reviewIdentity?hold('Verified sender has no workspace mapping'):denied;
    if(data.automatic || sender===source.mailbox.toLowerCase()||sender==='notifications@nouniq.test')return {status:200,value:{ignored:true}};
    if(typeof data.subject!=='string'||!data.subject.trim()||data.subject.length>120||data.subject.includes('\0') ||
       typeof data.body!=='string'||!data.body.trim()||data.body.length>1000||data.body.includes('\0') ||
       data.files!==undefined&&!Array.isArray(data.files))throw new InputError('Check the email subject, body and attachments');
    let reply:string|null=null;
    if(data.inReplyTo!==undefined && data.inReplyTo!==null){
      const match=typeof data.inReplyTo==='string' && new RegExp('^<('+uuidPattern+')@nouniq\\.test>$','i').exec(data.inReplyTo);
      if(!match){if(reviewIdentity)return hold('Reply thread could not be verified');throw new InputError('Unknown reply thread');}
      reply=match[1];
    }
    if(!reviewIdentity){const limited=await budget(source.senders[sender]);if(limited)return limited;}
    try{
      const value=await kernel.emailIntake({tenant:source.tenant,actor:source.senders[sender]},route[1],
        data.messageId,data.subject.trim(),data.body.trim(),reply,data.files??[]);
      return {status:'state' in value && value.state==='held'?202:200,value};
    }catch(e){
      if(reviewIdentity&&data.files?.length&&e instanceof InvalidAnswers){
        try{parseFiles(data.files);}catch(fileError){if(fileError instanceof InvalidAnswers)return hold('Attachment failed intake checks');throw fileError;}
      }
      if(reviewIdentity&&reply&&e instanceof InvalidAnswers&&e.message==='Choose a resolution outcome in the requester portal.')return hold('Resolution requires a requester decision in the portal');
      if(reviewIdentity&&reply&&e instanceof Error&&/^(The reply does not identify|Question changed|Task unavailable)/.test(e.message))
        return hold('Reply thread could not be verified');
      throw e;
    }
  }
  const limited=await budget(source.actor);if(limited)return limited;
  if(route[2]==='timeline'){
    if(source.timeline!==true)return denied;
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['eventId','after'].includes(k))||
      typeof data.eventId!=='string'||!data.eventId.trim()||data.eventId.includes('\0')||data.eventId.length>180)
      throw new InputError('Supply the original or linked source event ID.');
    const after=data.after===undefined?'0':data.after;
    if(typeof after!=='string'||!(/^(0|[1-9]\d{0,18})$/).test(after)||BigInt(after)>9223372036854775807n)
      throw new InputError('Supply the cursor returned by the previous timeline page.');
    return {status:200,value:await kernel.sourceTimeline({tenant:source.tenant,actor:source.actor},route[1],source.definition,data.eventId,after)};
  }
  if(route[2]==='service'){
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length)throw new InputError('Send an empty object for service discovery.');
    return {status:200,value:await kernel.sourceService({tenant:source.tenant,actor:source.actor},source.definition,source.version)};
  }
  const heldSignals=source.holdEarlySignals===true&&Array.isArray(source.signals)?source.signals:[];
  if(route[2]==='events'){
    if(source.relatedEvents!==true)return denied;
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!['eventId','relatedTo','summary'].includes(k))||
      [data.eventId,data.relatedTo,data.summary].some(v=>typeof v!=='string'||!v.trim()||v.includes('\0'))||
      data.eventId.length>180||data.relatedTo.length>180||data.eventId===data.relatedTo||data.summary.length>240)
      throw new InputError('Supply distinct event IDs and a requester-visible summary up to 240 characters.');
    return {status:200,value:await kernel.linkSourceEvent({tenant:source.tenant,actor:source.actor},route[1],source.definition,data.eventId,data.relatedTo,data.summary.trim(),heldSignals)};
  }
  if(route[2]==='signals'){
    if(!data||typeof data!=='object'||Object.keys(data).some(key=>!['eventId','node','signal'].includes(key)) ||
      [data.eventId,data.node,data.signal].some(s=>typeof s!=='string'||!s.trim()||s.includes('\0')) || data.eventId.length>180 || data.node.length>256 || data.signal.length>256)
      throw new InputError('Supply the source event, step and signal');
    if(!Array.isArray(source.signals) || !source.signals.includes(data.signal))return denied;
    const value=await kernel.inboundSignal({tenant:source.tenant,actor:source.actor},route[1],source.definition,data.eventId,data.node,data.signal,source.holdEarlySignals===true?source.version:undefined);
    return {status:'expiresAt' in value?202:200,value};
  }
  const statusOnly=route[2]==='status';
  let diagnostic:string|null=null;
  if(!statusOnly && data && Object.hasOwn(data,'diagnosticUrl')){
    const value=data.diagnosticUrl;
    if(typeof value!=='string'||!value||value.length>2048||/[?#\\\\\s]/.test(value))throw new InputError('Supply an approved HTTPS diagnostic link without query parameters or fragments.');
    let url:URL;
    try{url=new URL(value);}catch{throw new InputError('Supply a valid diagnostic link.');}
    if(url.href.length>2048||url.protocol!=='https:'||url.username||url.password||!Array.isArray(source.diagnosticOrigins)||!source.diagnosticOrigins.includes(url.origin))
      throw new InputError('Choose a diagnostic link from an approved monitoring origin.');
    diagnostic=url.href;
  }
  if(!data || typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(key=>key!=='eventId'&&(statusOnly||(key!=='answers'&&key!=='diagnosticUrl')))||
     typeof data.eventId!=='string'||!data.eventId.trim()||data.eventId.length>180||data.eventId.includes('\0'))throw new InputError('Supply a source event ID');
  return {status:200,value:await kernel.inbound({tenant:source.tenant,actor:source.actor},route[1],source.definition,source.version,data.eventId,data.answers??{},statusOnly,diagnostic,heldSignals)};
}
