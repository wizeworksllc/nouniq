import {createHash,createHmac,randomBytes,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import {fromNodeHeaders} from 'better-auth/node';
import type {IncomingMessage} from 'node:http';
import type {Pool,PoolClient} from 'pg';
import type {localAuth} from './auth.ts';
import {device} from './device.ts';
import {emailPattern,wrongCode} from './email-domains.ts';
import {doesNotFit} from './email-rules.ts';
import {backLetter,changeCodeLetter,changedLetter,takenLetter} from './letters.ts';
import type {AccountMail} from './recovery-mail.ts';
import {limit} from './support-auth.ts';
import {body,InputError} from './workspace-api.ts';

// ADR-036. The new address proves itself with a code. The old address can take the account back for 7 days.
// Better Auth has a changeEmail, but it asks for no password, gives no way back and keeps other devices signed in.
type Auth=ReturnType<typeof localAuth>;
type Answer={status:number;value:unknown};
type Row={id:string;userId:string;oldEmail:string;newEmail:string;codeHash:string|null;device:string|null;createdAt:Date;expiresAt:Date;changedAt:Date;undoneAt:Date|null};
const tooMany:Answer={status:429,value:{error:'That was a lot of tries. Try again in 10 minutes.'}};
const gone:Answer={status:410,value:{error:'This link is too old.'}};
const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
// The old address may see where the account went, but not the whole address.
export const masked=(email:string)=>email[0]+'•••@'+email.split('@')[1];

export function emailChange(accounts:Pool,auth:Auth,secret:string,origin:string,mail:AccountMail|undefined,
  limits:(user:string)=>Promise<{title:string;domains:string[]}[]>=async()=>[]){
  const key=createHmac('sha256',secret).update('email-change').digest();
  const seal=(words:string)=>createHmac('sha256',key).update(words).digest('base64url');
  const same=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
  // The link holds the row number and a seal. The database has neither the link nor the code, so a copy of it opens nothing.
  const undoToken=(id:string)=>id+'.'+seal('undo:'+id);
  const rowOf=(token:unknown)=>{
    const [id,mark]=typeof token==='string'?token.split('.'):[];
    return id&&mark&&/^[0-9a-f-]{36}$/.test(id)&&same(mark,seal('undo:'+id))?id:null;
  };
  async function together<T>(work:(db:PoolClient)=>Promise<T>):Promise<T>{
    const db=await accounts.connect();let broken=false;
    try{
      await db.query('BEGIN');
      try{const result=await work(db);await db.query('COMMIT');return result;}
      catch(e){await db.query('ROLLBACK').catch(()=>{broken=true;});throw e;}
    }finally{db.release(broken);}
  }
  const live='"changedAt" IS NOT NULL AND "undoneAt" IS NULL AND "expiresAt">now()';

  // The row waits for its email, so a stop between the change and the email loses nothing. A claim lasts two minutes.
  async function deliver(){
    if(!mail)return;
    for(;;){
      const row=(await accounts.query<Row>(`UPDATE email_change SET "noticeAt"=now() WHERE id=(SELECT id FROM email_change
        WHERE "changedAt" IS NOT NULL AND "noticeSentAt" IS NULL AND "expiresAt">now() AND ("noticeAt" IS NULL OR "noticeAt"<now()-interval '2 minutes')
        ORDER BY "changedAt" LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING *`)).rows[0];
      if(!row)return;
      try{
        if(row.undoneAt)await mail(row.newEmail,backLetter(masked(row.oldEmail),row.undoneAt,origin),origin,row.id+'-back');
        else await mail(row.oldEmail,changedLetter(masked(row.newEmail),row.changedAt,row.expiresAt,row.device??'A browser',origin+'/login#undo='+undoToken(row.id),origin),origin,row.id+'-changed');
      }catch{console.error('Account email delivery failed');continue;}
      // An undo can come while this email goes out. Then its own email still has to go.
      await accounts.query('UPDATE email_change SET "noticeSentAt"=now() WHERE id=$1 AND ("undoneAt" IS NOT NULL)=$2',[row.id,!!row.undoneAt]);
    }
  }
  const tell=()=>void deliver().catch(()=>console.error('Account email delivery failed'));

  // Each workspace of this person can have a list (ADR-037). The way back to an old address does not look at it.
  async function outside(user:string,email:string):Promise<Answer|null>{
    const error=doesNotFit(await limits(user),email.split('@')[1]);
    return error?{status:400,value:{error,field:'newEmail'}}:null;
  }

  async function begin(session:{id:string},user:{id:string;email:string},headers:Headers,input:Record<string,unknown>):Promise<Answer>{
    const fresh=typeof input.newEmail==='string'?input.newEmail.toLowerCase().trim():'';
    if(fresh.length>254||!emailPattern.test(fresh))throw new InputError('Look at the new email again.');
    if(fresh===user.email)throw new InputError('This is your email now. Type a different one.');
    const no=await outside(user.id,fresh);
    if(no)return no;
    if(typeof input.password!=='string'||!input.password)throw new InputError('Type your password.');
    if(limit('email-password:'+user.id,10))return tooMany;
    try{await auth.api.verifyPassword({headers,body:{password:input.password}});}
    catch{return {status:400,value:{error:'This password is not right. Look at it again.',field:'password'}};}
    if(limit('email-code:'+user.id,6)||limit('email-to:'+digest(fresh),6))return tooMany;
    const id=randomUUID(),code=String(randomInt(100000000)).padStart(8,'0');
    const taken=await together(async db=>{
      await db.query('SELECT FROM "user" WHERE id=$1 FOR UPDATE',[user.id]);
      const used=!!(await db.query(`SELECT FROM "user" WHERE email=$1 UNION ALL
        SELECT FROM email_change WHERE "oldEmail"=$1 AND "userId"<>$2 AND `+live,[fresh,user.id])).rowCount;
      await db.query('DELETE FROM email_change WHERE "userId"=$1 AND "changedAt" IS NULL',[user.id]);
      await db.query(`INSERT INTO email_change(id,"userId","sessionId","oldEmail","newEmail","codeHash","expiresAt") VALUES($1,$2,$3,$4,$5,$6,now()+interval '10 minutes')`,
        [id,user.id,session.id,user.email,fresh,used?null:seal(id+':'+code)]);
      return used;
    });
    // The screen says the same in both cases. Only the owner of the address learns that it has an account.
    try{await mail!(fresh,taken?takenLetter(origin):changeCodeLetter(code,origin),origin,id);}
    catch{
      await accounts.query('DELETE FROM email_change WHERE id=$1',[id]);
      return {status:503,value:{error:'We could not send the code. Try it again.'}};
    }
    return {status:200,value:{newEmail:fresh}};
  }

  async function confirm(session:{id:string;userAgent?:string|null},user:{id:string},input:Record<string,unknown>):Promise<Answer>{
    const code=typeof input.code==='string'?input.code.replace(/\s/g,''):'';
    if(!/^\d{8}$/.test(code))throw new InputError('Type the code with 8 numbers.');
    // Each try counts, also when two of them come at the same moment.
    const row=(await accounts.query<Row>(`UPDATE email_change SET tries=tries+1 WHERE "userId"=$1 AND "sessionId"=$2 AND "changedAt" IS NULL
      AND "expiresAt">now() AND tries<5 RETURNING *`,[user.id,session.id])).rows[0];
    const wrong:Answer={status:400,value:{error:wrongCode,field:'code'}};
    if(!row?.codeHash||!same(row.codeHash,seal(row.id+':'+code)))return wrong;
    const no=await outside(user.id,row.newEmail);
    if(no)return no;
    try{
      const done=await together(async db=>{
        const now=(await db.query('SELECT email FROM "user" WHERE id=$1 FOR UPDATE',[user.id])).rows[0]?.email;
        if(now!==row.oldEmail||(await db.query('SELECT FROM email_change WHERE "oldEmail"=$1 AND "userId"<>$2 AND '+live,[row.newEmail,user.id])).rowCount)return false;
        if(!(await db.query(`UPDATE email_change SET "changedAt"=now(),"expiresAt"=now()+interval '7 days',"codeHash"=NULL,device=$2 WHERE id=$1 AND "changedAt" IS NULL`,
          [row.id,device(session.userAgent).name])).rowCount)return false;
        await db.query('UPDATE "user" SET email=$2,"emailVerified"=true,"updatedAt"=now() WHERE id=$1',[user.id,row.newEmail]);
        await db.query('DELETE FROM session WHERE "userId"=$1 AND id<>$2',[user.id,session.id]);
        // A password link that went to the old address must not work now.
        await db.query(`DELETE FROM verification WHERE value=$1 AND identifier LIKE 'reset-password:%'`,[user.id]);
        return true;
      });
      if(!done)return wrong;
    }catch(e){
      if((e as {code?:string}).code==='23505')return wrong; // Somebody made an account with this address in the last 10 minutes.
      throw e;
    }
    tell();
    return {status:200,value:{email:row.newEmail}};
  }

  async function look(input:Record<string,unknown>):Promise<Answer>{
    const id=rowOf(input.token);
    const row=id&&(await accounts.query<Row&{current:string}>('SELECT c.*,u.email AS current FROM email_change c JOIN "user" u ON u.id=c."userId" WHERE c.id=$1 AND '+live,[id])).rows[0];
    return row?{status:200,value:{old:row.oldEmail,now:row.current===row.oldEmail?row.current:masked(row.current),at:row.changedAt.toISOString()}}:gone;
  }

  async function undo(input:Record<string,unknown>):Promise<Answer>{
    const id=rowOf(input.token);
    if(!id)return gone;
    // The person at the keyboard may know the old password, so that one stops too.
    const closed=await (await auth.$context).password.hash(randomBytes(32).toString('base64url')),reset=randomBytes(24).toString('base64url');
    const done=await together(async db=>{
      const owner=(await db.query('SELECT "userId" FROM email_change WHERE id=$1',[id])).rows[0]?.userId;
      if(!owner)return false;
      // The same order of locks as a change: first the person, then the row.
      const person=(await db.query('SELECT email FROM "user" WHERE id=$1 FOR UPDATE',[owner])).rows[0];
      const row=(await db.query<Row>('SELECT * FROM email_change WHERE id=$1 AND '+live+' FOR UPDATE',[id])).rows[0];
      if(!person||!row)return false;
      // Later changes came from the same hands. Their links must not take the account away again.
      await db.query('DELETE FROM email_change WHERE "userId"=$1 AND id<>$2 AND "createdAt">=$3',[owner,id,row.createdAt]);
      await db.query(`UPDATE email_change SET "undoneAt"=now(),"newEmail"=$2,"expiresAt"=now()+interval '1 day',"noticeAt"=NULL,"noticeSentAt"=CASE WHEN $2="oldEmail" THEN now() END WHERE id=$1`,[id,person.email]);
      await db.query('UPDATE "user" SET email=$2,"emailVerified"=true,"updatedAt"=now() WHERE id=$1',[owner,row.oldEmail]);
      await db.query('DELETE FROM session WHERE "userId"=$1',[owner]);
      await db.query(`UPDATE account SET password=$2,"updatedAt"=now() WHERE "userId"=$1 AND "providerId"='credential'`,[owner,closed]);
      await db.query(`DELETE FROM verification WHERE value=$1 AND identifier LIKE 'reset-password:%'`,[owner]);
      await db.query(`INSERT INTO verification(id,identifier,value,"expiresAt","createdAt","updatedAt") VALUES($1,$2,$3,now()+interval '1 hour',now(),now())`,[randomUUID(),'reset-password:'+reset,owner]);
      return true;
    });
    if(!done)return gone;
    tell();
    return {status:200,value:{reset}};
  }

  async function serve(req:IncomingMessage,path:string):Promise<Answer>{
    const action=path.slice('/api/account/email'.length);
    if(!mail)return {status:503,value:{error:'NounIQ cannot send email here, so you cannot change your address.'}};
    if(limit('email-ip:'+(req.headers['x-nouniq-peer']??req.socket.remoteAddress),100))return tooMany;
    if(req.method==='POST'&&(action==='/look'||action==='/undo')){
      const input=await body(req,2000);
      return action==='/look'?look(input):undo(input);
    }
    const headers=fromNodeHeaders(req.headers),session=await auth.api.getSession({headers});
    if(!session)return {status:401,value:{error:'Sign in to continue'}};
    if(req.method==='GET'&&!action){
      // After a reload the page goes on with the code that waits.
      const row=(await accounts.query('SELECT "newEmail" FROM email_change WHERE "userId"=$1 AND "sessionId"=$2 AND "changedAt" IS NULL AND "expiresAt">now()',[session.user.id,session.session.id])).rows[0];
      return {status:200,value:{email:session.user.email,waiting:row?.newEmail??null}};
    }
    if(req.method==='POST'&&action==='/code')return begin(session.session,session.user,headers,await body(req,2000));
    if(req.method==='POST'&&action==='/confirm')return confirm(session.session,session.user,await body(req,2000));
    return {status:404,value:{error:'Unknown endpoint'}};
  }
  return {on:!!mail,serve,deliver};
}
