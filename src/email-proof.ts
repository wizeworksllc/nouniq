import {createHash,createHmac,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import type {IncomingMessage} from 'node:http';
import type {Pool} from 'pg';
import {emailPattern,wrongCode} from './email-domains.ts';
import type {Invited} from './kernel.ts';
import {haveLetter,inviteLetter,proveLetter,signUpLetter} from './letters.ts';
import type {AccountMail} from './recovery-mail.ts';
import {limit} from './support-auth.ts';
import {body,InputError} from './workspace-api.ts';

// ADR-037. A new account needs a code from its inbox. An account from before needs one the first time that a workspace checks the address.
type Answer={status:number;value:unknown};
type Person={id:string;email:string;emailVerified:boolean};
export type SignUpCheck=(email:string,ticket:unknown,code:unknown)=>Promise<boolean>;
const tooMany:Answer={status:429,value:{error:'That was a lot of tries. Try again in 10 minutes.'}};
const wrong:Answer={status:400,value:{error:wrongCode,field:'code'}};
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function emailProof(accounts:Pool,secret:string,origin:string,mail:AccountMail|undefined,look:(code:string)=>Promise<Invited|null>=async()=>null){
  const key=createHmac('sha256',secret).update('email-proof').digest();
  const seal=(id:string,email:string,code:string)=>createHmac('sha256',key).update(id+':'+email+':'+code).digest('base64url');

  // The browser keeps the ticket, so a code works only where somebody asked for it. Nobody else can use up its tries.
  async function send(email:string,user:string|null):Promise<Answer>{
    const id=randomUUID(),code=String(randomInt(100000000)).padStart(8,'0');
    // For 7 days, the old address of an account can take that account back. It is not free yet (ADR-036).
    const taken=!user&&!!(await accounts.query(`SELECT FROM "user" WHERE email=$1 UNION ALL SELECT FROM email_change
      WHERE "oldEmail"=$1 AND "changedAt" IS NOT NULL AND "undoneAt" IS NULL AND "expiresAt">now()`,[email])).rowCount;
    await accounts.query(`INSERT INTO email_proof(id,email,"userId","codeHash","expiresAt") VALUES($1,$2,$3,$4,now()+interval '10 minutes')`,
      [id,email,user,taken?null:seal(id,email,code)]);
    // The screen says the same in both cases. Only the owner of the address learns that it has an account.
    try{await mail!(email,taken?haveLetter(origin):user?proveLetter(code,origin):signUpLetter(code,origin),origin,id);}
    catch{
      await accounts.query('DELETE FROM email_proof WHERE id=$1',[id]);
      return {status:503,value:{error:'We could not send the code. Try it again.'}};
    }
    return {status:200,value:{ticket:id,email}};
  }
  // Each try counts, also when two of them come at the same moment. A right code works one time.
  async function use(email:string,user:string|null,ticket:unknown,typed:unknown){
    const code=typeof typed==='string'?typed.replace(/\s/g,''):'';
    if(typeof ticket!=='string'||!uuid.test(ticket)||!/^\d{8}$/.test(code))return false;
    const row=(await accounts.query<{codeHash:string|null}>(`UPDATE email_proof SET tries=tries+1 WHERE id=$1 AND email=$2 AND "userId" IS NOT DISTINCT FROM $3
      AND "expiresAt">now() AND tries<5 RETURNING "codeHash"`,[ticket,email,user])).rows[0],right=seal(ticket,email,code);
    if(!row?.codeHash||row.codeHash.length!==right.length||!timingSafeEqual(Buffer.from(row.codeHash),Buffer.from(right)))return false;
    return (await accounts.query('DELETE FROM email_proof WHERE id=$1',[ticket])).rowCount===1;
  }
  // The code of an emailed invite went only to that inbox, so it proves the address as well (ADR-039). Joining uses it up later.
  const checkSignUp:SignUpCheck=async(email,ticket,code)=>ticket==='invite'?typeof code==='string'&&(await look(code))?.address===email.toLowerCase():
    use(email.toLowerCase(),null,ticket,code);
  // The link has the code after the #, so it does not come to a server log.
  async function invite(invited:Invited,code:string,note=''){
    if(limit('invite-to:'+digest(invited.address),6))throw new InputError('This person got a lot of invites. Try again in 10 minutes.');
    await mail!(invited.address,inviteLetter(invited,origin+'/join#'+code,origin,note),origin,randomUUID());
  }
  const tooManyInvites=(actor:string)=>limit('invite-from:'+actor,60);

  async function serve(req:IncomingMessage,path:string,person:()=>Promise<Person|undefined>):Promise<Answer>{
    if(req.method!=='POST')return {status:404,value:{error:'Unknown endpoint'}};
    if(!mail)return {status:503,value:{error:'NounIQ cannot send email here, so it cannot send a code.'}};
    if(limit('proof-ip:'+(req.headers['x-nouniq-peer']??req.socket.remoteAddress),200))return tooMany;
    const input=await body(req,2000);
    if(path==='/api/account/sign-up/code'){
      const email=typeof input.email==='string'?input.email.toLowerCase().trim():'';
      if(email.length>254||!emailPattern.test(email))throw new InputError('Look at your email again.');
      return limit('email-to:'+digest(email),6)?tooMany:send(email,null);
    }
    if(path==='/api/account/invite'){
      const invited=typeof input.code==='string'&&input.code.length<=100?await look(input.code):null;
      if(!invited)return {status:404,value:{error:'This link does not work anymore.'}};
      const known=!!(await accounts.query('SELECT FROM "user" WHERE email=$1',[invited.address])).rowCount;
      return {status:200,value:{title:invited.title,from:invited.from,email:invited.address,known}};
    }
    const user=await person();
    if(!user)return {status:401,value:{error:'Sign in to continue'}};
    if(path==='/api/account/proof/code'){
      if(user.emailVerified)return {status:200,value:{done:true,email:user.email}};
      return limit('email-to:'+digest(user.email),6)?tooMany:send(user.email,user.id);
    }
    if(path==='/api/account/proof/confirm'){
      if(!await use(user.email,user.id,input.ticket,input.code))return wrong;
      // The address can change in between. Then this code proves nothing about the new one.
      const done=await accounts.query('UPDATE "user" SET "emailVerified"=true,"updatedAt"=now() WHERE id=$1 AND email=$2',[user.id,user.email]);
      return done.rowCount?{status:200,value:{done:true,email:user.email}}:wrong;
    }
    return {status:404,value:{error:'Unknown endpoint'}};
  }
  // The administrators see the part after the @ of the people in their own workspace, never the whole address.
  async function domains(ids:string[]){
    const {rows}=await accounts.query<{id:string;domain:string}>(`SELECT id,split_part(email,'@',2) AS domain FROM "user" WHERE id=ANY($1)`,[ids]);
    return new Map(rows.map(r=>[r.id,r.domain]));
  }
  return {on:!!mail,serve,checkSignUp,domains,invite,tooManyInvites};
}
export type EmailProof=ReturnType<typeof emailProof>;
