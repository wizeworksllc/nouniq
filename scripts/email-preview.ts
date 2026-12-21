// Writes every NounIQ email as an HTML file, to look at before a change goes out.
// node scripts/email-preview.ts <folder> [origin]
import {cpSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {renderHtml,renderText,type Letter} from '../src/email.ts';
import {backLetter,changeCodeLetter,changedLetter,codeLetter,contactLetter,customerLetter,haveLetter,noticeLetter,proveLetter,resetLetter,signUpLetter,takenLetter} from '../src/letters.ts';
import type {MailClaim} from '../src/mail-events.ts';

const folder=process.argv[2];
if(!folder)throw Error('Name a folder for the preview files.');
const origin=process.argv[3]??'http://localhost:4310';
const claim=(event:string,role:string,extra:Partial<MailClaim>={}):MailClaim=>({id:'00000000-0000-4000-8000-000000000001',lease:'x',
  recipient_email:'jordan@example.com',required_role:role,event,definition:'New laptop for Maya Chen',run:'4f2a91c0-1111-4000-8000-000000000000',
  tenant:'11111111-1111-4000-8000-000000000000',workspace:'WizeWorks',...extra});
const link=origin+'/workspace?request=4f2a91c0';
const page='https://wizeworks.nouniq.support/';
const letters:Record<string,Letter>={
  'notice-question':noticeLetter(claim('information.requested','initiator',{question:'Which office will Maya work from on her first day?'}),origin,link),
  'notice-job':noticeLetter(claim('task.opened','provider'),origin,link),
  'notice-late':noticeLetter(claim('task.escalated','provider'),origin,link),
  'notice-decide':noticeLetter(claim('approval.requested','manager'),origin,link),
  'notice-done':noticeLetter(claim('run.completed','initiator'),origin,link),
  'notice-confirm':noticeLetter(claim('run.completed','initiator',{confirmation:true}),origin,link),
  'customer-done':customerLetter(claim('run.completed','initiator',{portal:'wizeworks',site:'WizeWorks Support'}),origin,page),
  'support-code':codeLetter('48291736',origin,'WizeWorks Support',page),
  'password-reset':resetLetter(origin+'/api/auth/reset-password/abc?callbackURL=%2Freset',origin),
  'sign-up-code':signUpLetter('63902715',origin),
  'sign-up-have':haveLetter(origin),
  'join-code':proveLetter('21874460',origin),
  'email-code':changeCodeLetter('40718263',origin),
  'email-taken':takenLetter(origin),
  'email-changed':changedLetter('m•••@northwind.example',new Date('2026-12-21T10:42:00Z'),new Date('2026-12-28T10:42:00Z'),'Windows computer, Edge',origin+'/login#undo=abc',origin),
  'email-back':backLetter('m•••@kestrel.example',new Date('2026-12-22T08:15:00Z'),origin),
  'contact':contactLetter({name:'Ana Ruiz',organization:'Kestrel Foods',email:'ana@example.com',topic:'Pricing',message:'We are 11 to 50 people.\nCan we see it live?',reference:'0000-ref'})
};
mkdirSync(folder,{recursive:true});
// The pictures sit next to the files, so the preview works with no server.
cpSync(new URL('../images/mail',import.meta.url),join(folder,'mail'),{recursive:true});
const list:string[]=[];
for(const [name,letter] of Object.entries(letters)){
  writeFileSync(join(folder,name+'.html'),renderHtml(letter,'.'));
  writeFileSync(join(folder,name+'.txt'),renderText(letter));
  list.push('<li><a href="'+name+'.html">'+name+'</a> (<a href="'+name+'.txt">text</a>): '+letter.subject+'</li>');
}
writeFileSync(join(folder,'index.html'),'<!doctype html><meta charset="utf-8"><title>NounIQ emails</title><ul>'+list.join('')+'</ul>');
console.log('Wrote '+Object.keys(letters).length+' emails to '+folder);
