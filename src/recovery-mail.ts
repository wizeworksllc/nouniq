import {smtpConnection} from './smtp.ts';
import {render} from './email.ts';
import {resetLetter} from './letters.ts';
export function recoveryMailer(file:string|undefined,env:NodeJS.ProcessEnv=process.env){
  if(!file&&!env.NOUNIQ_RESEND_KEY)return undefined;
  const {smtp,from}=smtpConnection(file,env);
  return async(email:string,url:string)=>{
    const origin=new URL(url).origin;
    await smtp.sendMail({from,to:{name:'',address:email},...render(resetLetter(url,origin),origin)});
  };
}
