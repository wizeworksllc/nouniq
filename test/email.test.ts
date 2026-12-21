import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import test from 'node:test';
import {render} from '../src/email.ts';
import {addressLetter,codeLetter,contactLetter,customerLetter,noticeLetter,resetLetter} from '../src/letters.ts';
import {mailSubjects,type MailClaim} from '../src/mail-events.ts';
import {resendSender} from '../src/smtp.ts';

const origin='https://nouniq.com';
const claim=(event:string,role='initiator',extra:Partial<MailClaim>={}):MailClaim=>({id:'00000000-0000-4000-8000-000000000001',lease:'l',
  recipient_email:'pat@example.com',required_role:role,event,definition:'New laptop',run:'4f2a91c0-1111-4000-8000-000000000000',
  tenant:'11111111-1111-4000-8000-000000000000',workspace:'Kestrel Foods',...extra});
const links=(html:string)=>[...html.matchAll(/(?:href|src)="([^"]*)"/g)].map(m=>m[1].replace(/&amp;/g,'&'));

test('every notice has one subject, a button to its request and help from the company first',()=>{
  for(const event of Object.keys(mailSubjects)){
    const mail=render(noticeLetter(claim(event,'provider'),origin,origin+'/workspace?q=4f2a91c0'),origin);
    assert.equal(mail.subject,mailSubjects[event]);
    assert.ok(mail.html.includes('href="https://nouniq.com/workspace?q=4f2a91c0"'),event);
    assert.ok(mail.text.includes('https://nouniq.com/workspace?q=4f2a91c0'),event);
    // The company's own help comes before NounIQ's guides and the status page.
    const help=mail.text.split('More help')[1];
    assert.ok(help.indexOf('Kestrel Foods help')<help.indexOf('NounIQ guides')&&help.includes(origin+'/status'),event);
    assert.ok(mail.text.includes('Choose your emails: https://nouniq.com/workspace?workspace=11111111-1111-4000-8000-000000000000&role=provider&view=You'));
    assert.ok(!/<script|javascript:/i.test(mail.html));
  }
});

test('words that people typed are escaped and never become HTML',()=>{
  const evil='<img src=x onerror=alert(1)> & "quotes"';
  const mail=render(noticeLetter(claim('information.requested','initiator',{question:evil,definition:evil,workspace:evil}),origin,origin+'/workspace'),origin);
  assert.ok(!mail.html.includes('<img src=x'));
  assert.ok(mail.html.includes('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quotes&quot;'));
  assert.ok(mail.text.includes(evil),'The plain part keeps the words as they are');
  const contact=render(contactLetter({name:evil,organization:'Org',email:'a@example.com',topic:'Pricing',message:'line one\n'+evil,reference:'ref-1'}),origin);
  assert.ok(!contact.html.includes('<img src=x')&&contact.html.includes('line one<br>&lt;img'));
});

test('a link that is not http, https or mailto is dropped',()=>{
  const mail=render(resetLetter('javascript:alert(1)',origin),origin);
  assert.ok(!links(mail.html).some(l=>/^javascript:/i.test(l)));
});

test('the support code stays in one piece, and customers get the company page, not NounIQ sales pages',()=>{
  const page='https://help.kestrel.example/';
  const code=render(codeLetter('48291736',origin,'Kestrel Support',page),origin);
  assert.match(code.text,/\b48291736\b/);
  assert.ok(code.html.includes('48291736'));
  assert.ok(code.text.indexOf('Ask the Kestrel Support team')<code.text.indexOf('Your data'));
  const notice=render(customerLetter(claim('run.completed','initiator',{portal:'kestrel',site:'Kestrel Support'}),origin,page),origin);
  for(const mail of [code,notice]){
    assert.ok(mail.html.includes('href="'+page+'"'));
    assert.ok(!links(mail.html).some(l=>/\/(pricing|product|contact)\b/.test(l)),'No sales pages in a customer email');
    assert.ok(mail.text.includes('Kestrel Support answers its customers with NounIQ.'));
  }
});

test('the password reset has its link in both parts, and every picture is a file the server has',()=>{
  const url=origin+'/api/auth/reset-password/abc?callbackURL=%2Freset';
  const mail=render(resetLetter(url,origin),origin);
  assert.ok(mail.text.split(/\s+/).includes(url));
  assert.ok(links(mail.html).includes(url));
  const files=new Set(readdirSync(new URL('../images/mail/',import.meta.url)));
  for(const letter of [resetLetter(url,origin),codeLetter('12345678',origin,'S','https://s.example/'),noticeLetter(claim('task.escalated'),origin,origin)])
    for(const src of links(render(letter,origin).html).filter(l=>l.startsWith(origin+'/mail/')))
      assert.ok(files.has(src.slice((origin+'/mail/').length)),src);
});

test('Resend gets the HTML part next to the plain part',async()=>{
  let body:Record<string,unknown>={};
  const send=(async(_url:string,init:RequestInit)=>{body=JSON.parse(String(init.body));return new Response('{}');}) as unknown as typeof fetch;
  await resendSender('re_test_key_0123456789',send).sendMail({from:'a@nouniq.com',to:'b@example.com',...render(resetLetter(origin+'/r',origin),origin)});
  assert.ok(String(body.html).startsWith('<!doctype html>'));
  assert.ok(String(body.text).includes(origin+'/r'));
});

test('the admins hear when their own address is live, and why it is stuck',()=>{
  const base=claim('portal.address_live','designer',{run:null,definition:null,hostname:'help.kestrel.example'});
  const live=render(addressLetter(base,origin),origin);
  assert.equal(live.subject,'Your own address works');
  // The exact link, in both parts.
  const page='https://help.kestrel.example/';
  assert.ok(links(live.html).some(l=>l===page)&&live.text.split(/\s+/).some(w=>w===page));
  assert.ok(live.text.includes(origin+'/docs#domain'));
  const stuck=render(addressLetter({...base,event:'portal.address_stuck',problem:'Cloudflare said <no> (1411).'},origin),origin);
  assert.equal(stuck.subject,'Your own address needs help');
  assert.ok(stuck.html.includes('Cloudflare said &lt;no&gt; (1411).')&&!stuck.html.includes('<no>'));
  assert.ok(stuck.text.includes('Why')&&stuck.text.includes('view=Administration&q=Portal'));
});
