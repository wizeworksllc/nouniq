import {atList,domainOf,emailPattern,mostDomains} from './email-domains.ts';
import {InvalidPublication,record,type Command} from './kernel.ts';

// The list of a workspace (ADR-037). The kernel knows who is in. Only the web host knows the addresses.
export type StoredRules={on:boolean;revision:number;domains:string[];people:{actor:string;name:string;invited:string|null}[]};
export async function emailRules({db,who}:Command):Promise<StoredRules>{
  const row=(await db.query('SELECT enabled AS on,revision,domains FROM kernel.email_rules WHERE tenant=$1',[who.tenant])).rows[0]??{on:false,revision:0,domains:[]};
  const {rows}=await db.query(`SELECT p.actor,p.name,(SELECT split_part(i.address,'@',2) FROM kernel.invites i
      WHERE i.tenant=p.tenant AND i.redeemed_by=p.actor AND i.address IS NOT NULL ORDER BY i.redeemed_at DESC LIMIT 1) AS invited
    FROM kernel.people p WHERE p.tenant=$1 AND EXISTS(SELECT FROM kernel.memberships m WHERE (m.tenant,m.actor)=(p.tenant,p.actor) AND m.role<>'worker')
    ORDER BY p.name,p.actor`,[who.tenant]);
  return {...row,people:rows};
}
export async function saveEmailRules(cmd:Command,input:{on:boolean;revision:number;domains:unknown[]}){
  const {db,who}=cmd,domains=[...new Set(input.domains.map(value=>{
    const domain=domainOf(value);
    if(!domain)throw new InvalidPublication('Type the part after the @, like company.com.');
    return domain;
  }))];
  if(!domains.length)throw new InvalidPublication('The list needs one address. To let everybody in, pick “Anybody with a code”.');
  if(domains.length>mostDomains)throw new InvalidPublication('The list can have '+mostDomains+' addresses.');
  const before=(await db.query<{enabled:boolean;revision:number;domains:string[]}>('SELECT enabled,revision,domains FROM kernel.email_rules WHERE tenant=$1',[who.tenant])).rows[0]
    ??{enabled:false,revision:0,domains:[]};
  if(before.revision!==input.revision)throw new InvalidPublication('Somebody else changed the list. Look at it again.');
  const added=domains.filter(d=>!before.domains.includes(d)),removed=before.domains.filter(d=>!domains.includes(d)),revision=input.revision+1;
  if(before.enabled===input.on&&!added.length&&!removed.length)return;
  await db.query(`INSERT INTO kernel.email_rules(tenant,revision,enabled,domains) VALUES($1,$2,$3,$4)
    ON CONFLICT(tenant) DO UPDATE SET revision=excluded.revision,enabled=excluded.enabled,domains=excluded.domains`,[who.tenant,revision,input.on,domains]);
  await record(cmd,{definition:'Workspace membership',revision},'membership.email_rules_changed',JSON.stringify({on:input.on,was:before.enabled,added,removed}));
}
// A code can be for one person. Then it works only for the account with this address.
export function inviteAddress(value:unknown){
  if(value===undefined||value===null)return null;
  const address=typeof value==='string'?value.trim().toLowerCase():'';
  if(address.length>254||!emailPattern.test(address))throw new InvalidPublication('Look at the email of the person again.');
  return address;
}
// One sentence for a person whose new address does not fit in a workspace.
export function doesNotFit(limits:{title:string;domains:string[]}[],domain:string){
  const no=limits.find(l=>!l.domains.includes(domain));
  return no?no.title+' lets in only '+atList(no.domains)+'. Type an address like that, or ask your administrator.':null;
}
