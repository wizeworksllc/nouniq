import {readFileSync} from 'node:fs';
import nodemailer from 'nodemailer';

type Address=string|{name:string;address:string};
export type Letter={from:Address;to:Address;subject:string;text:string;html?:string;replyTo?:Address;messageId?:string};
export type Sender={sendMail(letter:Letter):Promise<unknown>};

// Mail can go out: by SMTP (a settings file) or by Resend (an API key). See ADR-032.
export const mailReady=(env:NodeJS.ProcessEnv=process.env)=>!!(env.NOUNIQ_SMTP||env.NOUNIQ_RESEND_KEY);

const shown=(a:Address)=>typeof a==='string'?a:a.name?JSON.stringify(a.name)+' <'+a.address+'>':a.address;

// Resend over HTTPS. The production network lets the API and the worker reach Cloudflare,
// and api.resend.com is behind Cloudflare. SMTP would need a way out to AWS.
// The message id doubles as the idempotency key, so a retried claim does not send twice.
export function resendSender(key:string,send:typeof fetch=fetch):Sender{
  return {async sendMail(letter){
    const id=letter.messageId?.replace(/^<|>$/g,'');
    let response:Response;
    try{
      response=await send('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(15000),
        headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',...(id?{'Idempotency-Key':id.slice(0,256)}:{})},
        body:JSON.stringify({from:shown(letter.from),to:[shown(letter.to)],subject:letter.subject,text:letter.text,...(letter.html?{html:letter.html}:{}),
          ...(letter.replyTo?{reply_to:shown(letter.replyTo)}:{})})});
    }catch{throw Error('Resend did not answer.');}
    if(!response.ok)throw Error('Resend refused the mail ('+response.status+').');
    return response.json().catch(()=>({}));
  }};
}

export function smtpConnection(file:string|undefined=process.env.NOUNIQ_SMTP,env:NodeJS.ProcessEnv=process.env):{smtp:Sender;from:{name:string;address:string}}{
  if(env.NOUNIQ_RESEND_KEY){
    const address=env.NOUNIQ_MAIL_FROM??'';
    if(!/^[^\s<>@]+@[^\s<>@]+$/.test(address))throw Error('Set NOUNIQ_MAIL_FROM to the sender address.');
    return {smtp:resendSender(env.NOUNIQ_RESEND_KEY),from:{name:'NounIQ',address}};
  }
  let config;
  try{config=file?JSON.parse(readFileSync(file,'utf8')):{from:'notifications@nouniq.test',host:'mailpit',port:1025,secure:false};}catch{throw Error('Check the SMTP settings file.');}
  if(!config || typeof config.from!=='string' || !/^[^\s<>@]+@[^\s<>@]+$/.test(config.from) ||
    typeof config.host!=='string'||!config.host || !Number.isInteger(config.port)||config.port<1||config.port>65535 ||
    typeof config.secure!=='boolean'||(config.user!==undefined||config.password!==undefined) &&
    (typeof config.user!=='string'||typeof config.password!=='string'||!config.user||!config.password))
    throw Error('Check the SMTP host, port, TLS mode, sender and credentials.');
  const capture=config.host==='mailpit' && config.port===1025 && !config.user && !config.password;
  const smtp=nodemailer.createTransport({host:config.host,port:config.port,secure:config.secure,requireTLS:!config.secure&&!capture,
    ...(config.user?{auth:{user:config.user,pass:config.password}}:{}),disableFileAccess:true,disableUrlAccess:true,
    connectionTimeout:5000,greetingTimeout:5000,socketTimeout:10000});
  return {smtp,from:{name:'NounIQ',address:config.from as string}};
}
