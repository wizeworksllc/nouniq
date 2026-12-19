import {smtpConnection} from './smtp.ts';
export function recoveryMailer(file:string|undefined){
  if(!file)return undefined;
  const {smtp,from}=smtpConnection(file);
  return async(email:string,url:string)=>{
    await smtp.sendMail({from,to:{name:'',address:email},subject:'Reset your NounIQ password',
      text:['Someone requested a password reset for your NounIQ account.','Open this link to choose a new password:',url,
        'If you did not request this, you can ignore this email.'].join('\n\n')});
  };
}
