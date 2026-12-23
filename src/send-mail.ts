import {smtpConnection} from './smtp.ts';
import {notificationView,type MailClaim} from './mail-events.ts';
import {portalAddress,supportZone} from './portal-address.ts';
import {render} from './email.ts';
import {addressLetter,customerLetter,noticeLetter,personLetter} from './letters.ts';

const capture=smtpConnection();
const {smtp,from}=smtpConnection(process.env.NOUNIQ_NOTIFICATION_SMTP);

export async function sendMail(claim:MailClaim,origin:string,zone=supportZone(process.env.NOUNIQ_SUPPORT_DOMAIN)):Promise<'sent'|'suppressed'|'failed'> {
  if (!claim.recipient_email) return 'suppressed';
  // An email about the own address of the support page has no request.
  if(!claim.run){
    try{
      await smtp.sendMail({from,to:{name:'',address:claim.recipient_email},messageId:'<'+claim.id+'@nouniq.test>',...render(addressLetter(claim,origin),origin)});
      return 'sent';
    }catch{return 'failed';}
  }
  const link=new URL('/workspace',origin);
  link.searchParams.set('workspace',claim.tenant);
  link.searchParams.set('role',claim.required_role);
  link.searchParams.set(claim.required_role==='initiator'?'request':'q',claim.run);
  const view=notificationView(claim.event);
  if(view)link.searchParams.set('view',view);
  try {
    if(claim.portal){
      const page=portalAddress(origin,claim.portal,claim.domain,zone);
      await capture.smtp.sendMail({from:capture.from,to:{name:'',address:claim.recipient_email},
        messageId:'<'+claim.id+'@nouniq.test>',...render(customerLetter(claim,origin,page),origin)});
      return 'sent';
    }
    if(claim.person){
      if(!claim.key)return 'suppressed';
      await smtp.sendMail({from,to:{name:'',address:claim.recipient_email},messageId:'<'+claim.id+'@nouniq.test>',
        ...render(personLetter(claim,origin,origin+'/request#'+claim.key),origin)});
      return 'sent';
    }
    const replyTo=process.env.NOUNIQ_REPLY_ADDRESS;
    await smtp.sendMail({replyTo:(claim.event==='information.requested'||claim.event==='information.reminded')&&!claim.confirmation?replyTo:undefined,from,to:{name:'',address:claim.recipient_email},
      messageId:'<'+claim.id+'@nouniq.test>',...render(noticeLetter(claim,origin,link.href),origin)});
    return 'sent';
  } catch { return 'failed'; }
}
