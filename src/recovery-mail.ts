import {smtpConnection} from './smtp.ts';
import {render,type Letter} from './email.ts';
import {resetLetter} from './letters.ts';

// Emails about an account itself: a new password, or a new address. The id stops a second copy of the same email.
export type AccountMail=(to:string,letter:Letter,origin:string,id?:string)=>Promise<void>;
export function accountMail(file:string|undefined,env:NodeJS.ProcessEnv=process.env):AccountMail|undefined{
  if(!file&&!env.NOUNIQ_RESEND_KEY)return undefined;
  const {smtp,from}=smtpConnection(file,env);
  return async(to,letter,origin,id)=>{
    await smtp.sendMail({from,to:{name:'',address:to},...(id?{messageId:'<'+id+'@nouniq.test>'}:{}),...render(letter,origin)});
  };
}
export function recoveryMailer(file:string|undefined,env:NodeJS.ProcessEnv=process.env){
  const send=accountMail(file,env);
  return send&&(async(email:string,url:string)=>{
    const origin=new URL(url).origin;
    await send(email,resetLetter(url,origin),origin);
  });
}
