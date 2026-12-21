import {betterAuth} from 'better-auth';
import {emailOTP} from 'better-auth/plugins/email-otp';
import {createHash,createHmac} from 'node:crypto';
import type {Pool} from 'pg';
import type {IncomingMessage,ServerResponse} from 'node:http';
import {mailReady,smtpConnection} from './smtp.ts';
import {body,InputError,uuidPattern} from './workspace-api.ts';
import type {Kernel} from './kernel.ts';
import {portalAddress} from './portal-address.ts';
import {render} from './email.ts';
import {codeLetter} from './letters.ts';

// This instance has no public authentication routes and cannot mint workspace sessions.
export function supportAuth(database:Pool,baseURL:string,secret:string,zone=''){
  const {smtp:mail,from}=smtpConnection();
  return betterAuth({
    database,baseURL,secret:createHmac('sha256',secret).update('support').digest('hex'),
    advanced:{cookiePrefix:'nouniq-support'},logger:{disabled:true},
    user:{modelName:'support_user'},account:{modelName:'support_account'},
    session:{modelName:'support_session',expiresIn:3600,disableSessionRefresh:true},
    verification:{modelName:'support_verification'},
    plugins:[emailOTP({otpLength:8,expiresIn:600,allowedAttempts:5,storeOTP:'hashed',
      async sendVerificationOTP({otp},ctx){
        const to=ctx?.headers?.get('recipient'),slug=ctx?.headers?.get('support-site');
        if(!to||!slug)throw Error('Missing verification context');
        // The page that asked for the code is where the customer types it.
        const asked=ctx?.headers?.get('portal-origin'),page=asked&&asked!==baseURL?asked+'/':portalAddress(baseURL,slug,null,zone);
        // A header carries only Latin-1, so the page title travels encoded.
        const site=decodeURIComponent(ctx?.headers?.get('support-title')??'')||'The support team';
        await mail.sendMail({from,to:{name:'',address:to},...render(codeLetter(otp,baseURL,site,page),baseURL)});
      }})]
  });
}
type Auth=ReturnType<typeof supportAuth>;
const limits=new Map<string,{until:number;count:number}>();
export function limit(key:string,max:number){
  const now=Date.now();
  for(const [id,value] of limits)if(value.until<=now)limits.delete(id);
  const hit=limits.get(key)??{until:now+600000,count:0};
  limits.set(key,hit);
  return ++hit.count>max;
}
export async function serveSupport(req:IncomingMessage,res:ServerResponse,path:string,kernel:Kernel,auth:Auth,
  reply:(code:number,result:unknown)=>void,download:(res:ServerResponse,read:()=>Promise<{name:string;bytes:Buffer}>,view?:boolean)=>Promise<void>,portalOrigin:string){
  const match=new RegExp('^/api/support/([a-z0-9-]{3,40})/(site|logo|code|verify|logout|drafts|save-draft|discard-draft|tickets|ticket|submit|rate|follow|answer|message|solved|attach|upload|uploads|drop-upload|picture/('+uuidPattern+')|files/('+uuidPattern+')/('+uuidPattern+'))$').exec(path);
  const site=match&&await kernel.findPortal(match[1]);
  if(!match||!site)return reply(404,{error:'This support page is not open now. Ask the company for the right address.'});
  const [,slug,action]=match,{tenant,...settings}=site;
  if(action==='logo'&&req.method==='GET'){
    const logo=await kernel.portalLogo(slug);
    if(!logo)return reply(404,{error:'No logo available.'});
    res.writeHead(200,{'Content-Type':logo.type,'Content-Security-Policy':"default-src 'none'; sandbox"});
    res.end(Buffer.from(logo.data,'base64'));return;
  }
  const headers=new Headers({cookie:req.headers.cookie??''});
  const session=await auth.api.getSession({headers});
  const customer=session?.user.emailVerified&&session.user.email.startsWith(tenant+'@')?session.user.id:null;
  if(action==='site'&&req.method==='GET')return reply(200,{...settings,signedIn:!!customer});
  if(action.startsWith('files/')&&req.method==='GET'){
    if(!customer)return reply(401,{error:'Type your email again to go on.'});
    return download(res,()=>kernel.portalFile(tenant,customer,match[4],match[5]),new URL(req.url??'','http://x').searchParams.has('view'));
  }
  // A picture that waits to go out with a question. Only the customer who added it sees it.
  if(action.startsWith('picture/')&&req.method==='GET'){
    if(!customer)return reply(401,{error:'Type your email again to go on.'});
    return download(res,()=>kernel.portalUpload(tenant,customer,match[3]),true);
  }
  if(req.method!=='POST')return reply(405,{error:'Use POST.'});
  if(!customer&&action!=='code'&&action!=='verify')return reply(401,{error:'Type your email again to go on.'});
  const input=await body(req,action==='upload'||action==='attach'?14*1024*1024:action==='submit'||action==='save-draft'||action==='message'?128000:10000);
  function cookies(response:Response){
    res.setHeader('Set-Cookie',response.headers.getSetCookie().map(c=>c.replace(/Path=\/(?=;|$)/i,'Path=/api/support/'+slug)));
  }
  if(action==='code'||action==='verify'){
    const recipient=typeof input.email==='string'?input.email.toLowerCase().trim():'';
    if(recipient.length>254||!/^[-a-z0-9._+%]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(recipient))
      throw new InputError('Look at your email address again.');
    const digest=createHash('sha256').update(recipient).digest('hex');
    const email=tenant+'@'+digest.slice(0,32)+'.'+digest.slice(32)+'.invalid';
    if(process.env.NOUNIQ_RELEASE&&!mailReady())return reply(503,{error:'Support email is not configured yet.'});
    if(limit('ip:'+(req.headers['x-nouniq-peer']??req.socket.remoteAddress),100)||limit(action+digest,action==='code'?6:20))
      return reply(429,{error:'That was a lot of tries. Try again in 10 minutes.'});
    if(action==='code'){
      const result=await auth.api.sendVerificationOTP({headers:new Headers({recipient,'support-site':slug,'portal-origin':portalOrigin,'support-title':encodeURIComponent(settings.title??'')}),
        body:{email,type:'sign-in'},asResponse:true});
      return result.ok?reply(200,{sent:true}):reply(503,{error:'We could not send the code. Try it again.'});
    }
    if(typeof input.code!=='string'||!/^\d{8}$/.test(input.code))throw new InputError('Type the code with 8 numbers.');
    const result=await auth.api.signInEmailOTP({body:{email,otp:input.code,name:recipient},asResponse:true});
    if(!result.ok)return reply(400,{error:'This code is not right, or it is too old. Look at the newest email, or ask for a new code.'});
    cookies(result);
    return reply(200,{signedIn:true});
  }
  if(!customer)return reply(401,{error:'Type your email again to go on.'});
  if(action==='logout'){
    const result=await auth.api.signOut({headers,asResponse:true});
    cookies(result);
    return reply(200,{signedIn:false});
  }
  if(action==='upload'&&limit('upload:'+customer,120))return reply(429,{error:'That was a lot of files. Wait a moment before you add one more.'});
  if((action==='submit'||action==='follow')&&limit('submit:'+customer,30))return reply(429,{error:'That was a lot of questions. Wait a moment before you send one more.'});
  return reply(200,await kernel.support(tenant,customer,action,input));
}
