import {createHash,timingSafeEqual} from 'node:crypto';
import {createServer,type IncomingMessage} from 'node:http';
import type {Pool} from 'pg';
import {forgetAgentAccess} from './agent-oauth.ts';
import {invitesADay} from './email-domains.ts';
import {body,InputError} from './workspace-api.ts';

// The console of WizeWorks (admin.wize.works) calls this (ADR-044, docs/05-integrations/OPERATOR-API.md).
// It has its own port, so nouniq.com never serves it. The network lets only the console in, and the token is the second lock.
type Row=Record<string,any>;
class Missing extends Error {}
// first_left: how many more people a new workspace can invite before somebody joins, or null (ADR-045).
const found=(args:string)=>`SELECT o.*,CASE WHEN o.invite_limit IS NULL THEN kernel.first_invites_left(o.tenant,o.created_by) END AS first_left FROM kernel.operator_workspaces(${args}) o`;
const digest=(value:string)=>createHash('sha256').update(value).digest();
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,pageSize=50;
const person=(u:Row)=>({id:u.id,name:u.name,email:u.email,verified:u.emailVerified,createdAt:u.createdAt,lockedAt:u.lockedAt});
const workspace=(w:Row,owner?:Row)=>({id:w.tenant,title:w.title,createdAt:w.created_at,owner:owner?person(owner):null,accounts:w.accounts,
  invites:{today:w.sent_today,total:w.sent_total,open:w.open_invites,limit:w.invite_limit??invitesADay((Date.now()-w.created_at.getTime())/86400000),
    ownLimit:w.invite_limit,firstLeft:w.first_left,stoppedAt:w.invites_stopped_at}});

export function operatorServer(token:string,accounts:Pool,database:Pool){
  if(!/^[A-Za-z0-9_-]{32,200}$/.test(token))throw Error('NOUNIQ_OPERATOR_TOKEN needs 32 letters or more');
  const right=digest(token);
  const people=async(ids:string[])=>new Map((await accounts.query<Row>('SELECT id,name,email,"emailVerified","createdAt","lockedAt" FROM "user" WHERE id=ANY($1)',[ids])).rows.map(u=>[u.id as string,u]));
  const findAccounts=(term:string,most:number)=>accounts.query<{id:string}>('SELECT id FROM "user" WHERE strpos(lower(email),lower($1))>0 LIMIT $2',[term,most]);
  const history=async(about:string,most:number,skip:number)=>{
    const {rows}=await database.query<Row>('SELECT * FROM kernel.operator_history($1,$2,$3)',[about,most,skip]),who=await people(rows.filter(r=>r.action.startsWith('account.')).map(r=>r.target));
    return {total:rows[0]?.total??0,items:rows.map(r=>({id:r.id,at:r.happened_at,operator:r.operator,action:r.action,target:r.target,
      title:r.action.startsWith('account.')?who.get(r.target)?.email??null:r.title,detail:r.detail,note:r.note}))};
  };
  const readWorkspace=async(id:string)=>{
    const row=(await database.query<Row>(found("$1,'{}','',1,0"),[id])).rows[0];
    if(!row||row.tenant!==id.toLowerCase())throw new Missing('No workspace has this id.');
    return row;
  };
  const readAccount=async(id:string)=>{const u=(await people([id])).get(id);if(!u)throw new Missing('No account has this id.');return u;};

  async function serve(req:IncomingMessage,url:URL,operator:string):Promise<unknown>{
    const [kind='',id='',act='',...rest]=url.pathname.slice('/internal/operator/'.length).split('/').map(decodeURIComponent),post=req.method==='POST';
    if(rest.length||!post&&req.method!=='GET')throw new Missing('Unknown endpoint');
    const term=(url.searchParams.get('q')??'').trim().slice(0,200),show=url.searchParams.get('show')??'',skip=Math.min(Math.max(Number.parseInt(url.searchParams.get('offset')??'',10)||0,0),1e6);
    const input=post?await body(req,4000):{},note=typeof input.note==='string'?input.note.trim():'';
    if(note.length>300)throw new InputError('The note can have 300 letters.');
    if(kind==='workspaces'){
      if(!id&&!post){
        const owners=term?(await findAccounts(term,500)).rows.map(u=>u.id):[];
        const {rows}=await database.query<Row>(found('$1,$2,$3,$4,$5'),[term,owners,show,pageSize,skip]),who=await people(rows.map(r=>r.created_by));
        return {total:rows[0]?.total??0,items:rows.map(r=>workspace(r,who.get(r.created_by)))};
      }
      if(!uuid.test(id))throw new Missing('No workspace has this id.');
      if(act==='invites'&&post){
        const {stopped,limit}=input;
        if(typeof stopped!=='boolean'||limit!==null&&(!Number.isInteger(limit)||(limit as number)<1||(limit as number)>5000))throw new InputError('Choose a limit from 1 to 5000.');
        const canceled=(await database.query<Row>('SELECT kernel.operator_invites($1,$2,$3,$4,$5) AS canceled',[id,stopped,limit,operator,note])).rows[0].canceled;
        if(canceled===null)throw new Missing('No workspace has this id.');
        return {canceled};
      }
      if(act||post)throw new Missing('Unknown endpoint');
      const row=await readWorkspace(id),members=(await database.query<Row>('SELECT * FROM kernel.operator_members($1)',[id])).rows,who=await people([row.created_by,...members.map(m=>m.actor)]);
      return {...workspace(row,who.get(row.created_by)),members:members.flatMap(m=>who.has(m.actor)?[{...person(who.get(m.actor)!),roles:m.roles}]:[]),history:(await history(row.tenant,20,0)).items};
    }
    if(kind==='accounts'){
      if(!id&&!post){
        const {rows}=await accounts.query<Row>(`SELECT id,name,email,"emailVerified","createdAt","lockedAt",count(*) OVER()::integer AS total FROM "user"
          WHERE ($1='' OR strpos(lower(email),lower($1))>0 OR strpos(lower(name),lower($1))>0 OR id=$1) AND ($2<>'locked' OR "lockedAt" IS NOT NULL)
          ORDER BY "createdAt" DESC,id LIMIT $3 OFFSET $4`,[term,show,pageSize,skip]);
        return {total:rows[0]?.total??0,items:rows.map(person)};
      }
      if(act==='lock'&&post){
        if(typeof input.locked!=='boolean')throw new InputError('Choose lock or unlock.');
        await readAccount(id);
        const db=await accounts.connect();let changed=false;
        try{
          await db.query('BEGIN');
          changed=!!(await db.query(`UPDATE "user" SET "lockedAt"=CASE WHEN $2 THEN now() END WHERE id=$1 AND ("lockedAt" IS NOT NULL)<>$2`,[id,input.locked])).rowCount;
          // An operator could lock an account by hand before this version. Unlocking gives the old password back.
          if(input.locked)await db.query('DELETE FROM session WHERE "userId"=$1',[id]);
          else await db.query(`UPDATE account SET password=substr(password,8) WHERE "userId"=$1 AND password LIKE 'locked:%'`,[id]);
          await db.query('COMMIT');
        }catch(error){await db.query('ROLLBACK');throw error;}finally{db.release();}
        if(input.locked)await forgetAgentAccess(accounts,id);
        if(changed)await database.query('SELECT kernel.operator_note($1,$2,$3,$4)',[operator,input.locked?'account.locked':'account.unlocked',id,note]);
        return {changed};
      }
      if(act||post)throw new Missing('Unknown endpoint');
      const u=await readAccount(id),places=(await database.query<Row>('SELECT * FROM kernel.list_workspaces($1)',[id])).rows;
      return {...person(u),workspaces:places.map(w=>({id:w.tenant,title:w.title,roles:w.roles})),history:(await history(id,20,0)).items};
    }
    if(kind==='log'&&!id&&!post)return history('',pageSize,skip);
    throw new Missing('Unknown endpoint');
  }

  return createServer(async(req,res)=>{
    const reply=(status:number,value:unknown)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
    try{
      const given=req.headers['x-nouniq-operator-token'],operator=req.headers['x-nouniq-operator-email'];
      if(typeof given!=='string'||!timingSafeEqual(digest(given),right))return reply(401,{error:'The operator token is wrong.'});
      if(typeof operator!=='string'||!/^[^\s@]+@[^\s@]+$/.test(operator)||operator.length>254)return reply(400,{error:'Say which operator this is.'});
      const url=new URL(req.url??'/','http://operator');
      if(!url.pathname.startsWith('/internal/operator/'))return reply(404,{error:'Unknown endpoint'});
      return reply(200,await serve(req,url,operator));
    }catch(error){
      if(error instanceof Missing)return reply(404,{error:error.message});
      if(error instanceof InputError)return reply(400,{error:error.message});
      if(error instanceof URIError)return reply(400,{error:'This address is not right.'});
      console.error('Operator request failed',(error as {code?:string}).code??'unknown');
      return reply(500,{error:'NounIQ could not do this. Try it again.'});
    }
  });
}
