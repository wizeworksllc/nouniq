import {smtpConnection} from './smtp.ts';
import { notificationView,mailSubjects,type MailClaim } from './mail-events.ts';
import {portalAddress,supportZone} from './portal-address.ts';

const capture=smtpConnection();
const {smtp,from}=smtpConnection(process.env.NOUNIQ_NOTIFICATION_SMTP);

export async function sendMail(claim:MailClaim,origin:string,zone=supportZone(process.env.NOUNIQ_SUPPORT_DOMAIN)):Promise<'sent'|'suppressed'|'failed'> {
  if (!claim.recipient_email) return 'suppressed';
  const link=new URL('/workspace',origin);
  link.searchParams.set('workspace',claim.tenant);
  link.searchParams.set('role',claim.required_role);
  link.searchParams.set(claim.required_role==='initiator'?'request':'q',claim.run);
  const view=notificationView(claim.event);
  if(view)link.searchParams.set('view',view);
  const title=claim.confirmation?'Does it work now? Please tell us':mailSubjects[claim.event];
  try {
    if(claim.portal){
      const portal=new URL(portalAddress(origin,claim.portal,claim.domain,zone));
      await capture.smtp.sendMail({from:capture.from,to:{name:'',address:claim.recipient_email},
        messageId:'<'+claim.id+'@nouniq.test>',subject:title,
        text:[title,'Number '+claim.run.slice(0,8),'','Open your question here. We send you a code by email, so nobody else can read it.',portal.href].join('\n')});
      return 'sent';
    }
    const replyTo=process.env.NOUNIQ_REPLY_ADDRESS;
    await smtp.sendMail({replyTo:(claim.event==='information.requested'||claim.event==='information.reminded')&&!claim.confirmation?replyTo:undefined,from,to:{name:'',address:claim.recipient_email},
      messageId:'<'+claim.id+'@nouniq.test>',subject:title,
      text:[title,claim.definition,...(claim.question?[claim.question]:[]),...(claim.confirmation?['Open your request and tap “Yes, it works” or “No, something is wrong”.']:[]),'','Open NounIQ:',link.href].join('\n') });
    return 'sent';
  } catch { return 'failed'; }
}
