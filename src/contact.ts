import {randomUUID} from 'node:crypto';
import type {IncomingMessage} from 'node:http';
import {body,InputError} from './workspace-api.ts';
import {limit} from './support-auth.ts';
import {mailReady,smtpConnection} from './smtp.ts';
import {render} from './email.ts';
import {contactLetter} from './letters.ts';

// Deliver only to the operator's configured inbox.
const {smtp,from}=smtpConnection();
export async function contact(req:IncomingMessage,reply:(code:number,data:unknown)=>void){
  if(process.env.NOUNIQ_RELEASE&&(!mailReady()||!process.env.NOUNIQ_CONTACT_TO))
    return reply(503,{error:'We cannot take messages here yet.'});
  if(limit('contact:'+(req.headers['x-nouniq-peer']??req.socket.remoteAddress),12))return reply(429,{error:'That was a lot of messages. Wait ten minutes.'});
  const input=await body(req,12000);
  const value=(key:string,max:number)=>{
    const text=input[key];
    if(typeof text!=='string'||!text.trim()||text.length>max||text.includes('\0')||key!=='message'&&/[\r\n]/.test(text))
      throw new InputError('Check the '+key+' field.');
    return text.trim();
  };
  const name=value('name',100),organization=value('organization',120),email=value('email',254),
    topic=value('topic',32),message=value('message',2000);
  if(!/^[-a-z0-9._+%]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email))throw new InputError('Look at your email address again.');
  if(!['Pricing','Product tour','Privacy','Security','General inquiry'].includes(topic))throw new InputError('Select a contact topic.');
  const reference=randomUUID();
  try{
    await smtp.sendMail({from,to:process.env.NOUNIQ_CONTACT_TO||'inquiries@nouniq.test',messageId:'<'+reference+'@nouniq.test>',
      replyTo:{name:'',address:email},...render(contactLetter({name,organization,email,topic,message,reference}),process.env.LOCAL_ORIGIN??'http://localhost:4310')});
  }catch{return reply(503,{error:'We could not send your message. Try it again.'});}
  return reply(200,{reference});
}
