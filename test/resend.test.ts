import assert from 'node:assert/strict';
import test from 'node:test';
import {mailReady,resendSender,smtpConnection} from '../src/smtp.ts';
import {recoveryMailer} from '../src/recovery-mail.ts';

type Call={url:string;init:RequestInit};
const fake=(status=200,calls:Call[]=[]):typeof fetch=>(async(url:string|URL|Request,init?:RequestInit)=>{
  calls.push({url:String(url),init:init!});
  return new Response(JSON.stringify({id:'sent-1'}),{status});
}) as typeof fetch;

test('a letter goes to Resend as one JSON request, keyed by its message id',async()=>{
  const calls:Call[]=[];
  await resendSender('re_test_key_0123456789',fake(200,calls)).sendMail({
    from:{name:'NounIQ',address:'notifications@nouniq.com'},to:{name:'',address:'pat@example.com'},
    replyTo:{name:'',address:'ask@example.com'},messageId:'<claim-7@nouniq.test>',subject:'Hello',text:'Body'});
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://api.resend.com/emails');
  const headers=calls[0].init.headers as Record<string,string>;
  assert.equal(headers.Authorization,'Bearer re_test_key_0123456789');
  assert.equal(headers['Idempotency-Key'],'claim-7@nouniq.test');
  assert.deepEqual(JSON.parse(String(calls[0].init.body)),{from:'"NounIQ" <notifications@nouniq.com>',to:['pat@example.com'],
    subject:'Hello',text:'Body',reply_to:'ask@example.com'});
});

test('a refused or lost letter fails without the key in the message',async()=>{
  const key='re_secret_value_0123456789';
  await assert.rejects(resendSender(key,fake(422)).sendMail({from:'a@nouniq.com',to:'b@example.com',subject:'s',text:'t'}),
    (e:Error)=>/Resend refused the mail \(422\)/.test(e.message)&&!e.message.includes(key));
  const lost=(async()=>{throw Error('network down '+key);}) as unknown as typeof fetch;
  await assert.rejects(resendSender(key,lost).sendMail({from:'a@nouniq.com',to:'b@example.com',subject:'s',text:'t'}),
    (e:Error)=>e.message==='Resend did not answer.');
});

test('the Resend key turns mail on, and it needs a sender',()=>{
  assert.equal(mailReady({}),false);
  assert.equal(mailReady({NOUNIQ_SMTP:'/run/smtp.json'}),true);
  assert.equal(mailReady({NOUNIQ_RESEND_KEY:'re_x'}),true);
  const env={NOUNIQ_RESEND_KEY:'re_test_key_0123456789',NOUNIQ_MAIL_FROM:'notifications@nouniq.com'};
  assert.deepEqual(smtpConnection(undefined,env).from,{name:'NounIQ',address:'notifications@nouniq.com'});
  assert.throws(()=>smtpConnection(undefined,{NOUNIQ_RESEND_KEY:'re_x'}),/NOUNIQ_MAIL_FROM/);
  assert.equal(recoveryMailer(undefined,{}),undefined);
  assert.equal(typeof recoveryMailer(undefined,env),'function');
});
