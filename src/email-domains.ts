// Whose email fits in a workspace (ADR-037). The screens and the server use the same rules.
export const mostDomains=50;
export const emailPattern=/^[-a-z0-9._+%']+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
export const wrongCode='This code is not right, or it is too old. Look at the newest email, or ask for a new code.';
// "@Company.com", "company.com" and "me@company.com" all mean company.com.
export function domainOf(value:unknown){
  const text=typeof value==='string'?value.trim().toLowerCase():'',domain=text.slice(text.lastIndexOf('@')+1);
  return domain.length<=190&&/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain)&&!/(?:^|\.)-|-(?:\.|$)/.test(domain)?domain:null;
}
// Everybody can get an address here, so a list with one of these stops nobody.
const open=new Set(`gmail.com googlemail.com outlook.com hotmail.com live.com msn.com hotmail.co.uk hotmail.fr hotmail.de yahoo.com yahoo.co.uk yahoo.fr yahoo.de ymail.com
  icloud.com me.com mac.com aol.com proton.me protonmail.com pm.me gmx.com gmx.net gmx.de web.de mail.com zoho.com fastmail.com hey.com tutanota.com tuta.com
  yandex.com yandex.ru mail.ru qq.com 163.com 126.com comcast.net att.net verizon.net orange.fr free.fr libero.it`.split(/\s+/));
export const forEverybody=(domain:string)=>open.has(domain);
export function atList(domains:string[]){
  const names=domains.map(d=>'@'+d);
  return names.length>1?names.slice(0,-1).join(', ')+' and '+names.at(-1):names[0]??'';
}
// The line in "Audit log", after the name of the administrator.
export function listWords({on,was,added,removed}:Record<string,unknown>){
  const ends=(v:unknown)=>atList(Array.isArray(v)?v.map(String):[]);
  if(on===was)return [ends(added)&&'put '+ends(added)+' in the email list',ends(removed)&&'took '+ends(removed)+' out of the email list'].filter(Boolean).join(' and ')+'.';
  return on?'turned the email list on'+(ends(added)?', with '+ends(added):'')+'. Only addresses from the list can join.':'turned the email list off. Anybody with a code can join.';
}
export type EmailRules={on:boolean;revision:number;domains:{domain:string;people:number|null}[];mine:string|null;mail:boolean;
  outside:{total:number;rows:{actor:string;name:string;domain:string;invited:boolean}[]}};
// The names in an invite are in the subject and the first line of the mail. A name with money or a web address is spam (ADR-043).
const money=/\p{Sc}\s*\p{N}|\p{N}\s*\p{Sc}|\p{N}\s*(?:usd|eur|gbp|cad|aud|dollars?|euros?|bucks)(?![\p{L}\p{N}])/iu;
export function nameProblem(name:string){
  const text=name.normalize('NFKC').replace(/\p{Cf}/gu,'');
  return money.test(text)?'Take the money out of the name.':/:\/\/|www\./iu.test(text)?'Take the web address out of the name.':'';
}
// How many invites one person, or one workspace, can send in 24 hours. A new workspace gets fewer.
export const invitesADay=(days:number)=>days<7?25:250;
// The message in an invite. The mail comes from NounIQ, so nobody can use it to send a link of their own. Our own name, alone, is fine.
const ourName=/(?<![\p{L}\p{N}_.@/:-])nouniq\.com(?![\p{L}\p{N}_/:@-]|\.[\p{L}\p{N}])/giu;
export function messageProblem(message:string){
  if(message.length>300||message.includes('\0'))return 'The message can have 300 letters.';
  return /:\/\/|www\.|@|[\p{L}\p{N}-]+\.\p{L}{2,}/iu.test(message.replace(ourName,'NounIQ'))?'Take the web address or the email out of the message.':'';
}
