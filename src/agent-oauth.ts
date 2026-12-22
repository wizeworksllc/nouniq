import {randomUUID} from 'node:crypto';
import type {Pool,PoolClient} from 'pg';
import {oauthProvider,getOAuthProviderApi,getOAuthProviderState,verifyOAuthQueryParams} from '@better-auth/oauth-provider';
import {cimd} from '@better-auth/cimd';
import {fetchClientMetadataResource} from '@better-auth/cimd/node';
import {APIError,createAuthEndpoint,createAuthMiddleware,getSessionFromCtx,isAPIError,sessionMiddleware} from 'better-auth/api';

// Sign-in for the MCP address of agents (ADR-038): Better Auth's OAuth provider and CIMD, the same setup as WizeLens.
// Each consent belongs to one grant: one agent account in one workspace. The grant is the permission, not the scope.
export const agentScope='nouniq:agent';
export const agentScopes=[agentScope,'offline_access'];
export type Place={tenant:string;title:string};
export type AgentSetup={mcpOrigin?:string;places?:(user:string)=>Promise<Place[]>;clientMetadata?:typeof fetchClientMetadataResource};
const claim='nouniq_grant',accessPrefix='nq_at_',HOUR=3600,DAY=24*HOUR;
// A person has this long to say yes on the consent page.
const pending="interval '10 minutes'";
// An agent that works keeps its connection. It ends after 90 days without a call.
const idle="interval '90 days'";
// Production has an own host for agents. A local copy has one origin, and the address is /mcp there.
export const mcpAddresses=(origin:string,mcpOrigin=origin)=>mcpOrigin===origin?[origin+'/mcp']:[mcpOrigin,mcpOrigin+'/',mcpOrigin+'/mcp'];

const consented='EXISTS(SELECT FROM "oauthConsent" k WHERE k."referenceId"=c.id)';
// A new password ends every earlier connection, also when the cleanup after it fails.
const sinceReset=`NOT EXISTS(SELECT FROM account a WHERE a."userId"=c."userId" AND a."providerId"='credential' AND a."updatedAt">c."createdAt")`;
// The same client connected again in the same workspace, with a new yes.
const replaced=`EXISTS(SELECT FROM agent_grant n JOIN "oauthConsent" k ON k."referenceId"=n.id
  WHERE n."userId"=c."userId" AND n.tenant=c.tenant AND n.client=c.client AND (n."createdAt",n.id)>(c."createdAt",c.id))`;
// Every token ended, such as after a stolen refresh token. A refresh first ends the old one, so five minutes do not count.
const spent=['oauthAccessToken','oauthRefreshToken'].map(table=>`NOT EXISTS(SELECT FROM "${table}" t WHERE t."referenceId"=c.id
  AND t."expiresAt">now() AND (t.revoked IS NULL OR t.revoked>now()-interval '5 minutes'))`).join(' AND ');

async function inside<T>(db:Pool,work:(q:PoolClient)=>Promise<T>){
  const q=await db.connect();
  try{await q.query('BEGIN');const result=await work(q);await q.query('COMMIT');return result;}
  catch(e){await q.query('ROLLBACK').catch(()=>{});throw e;}
  finally{q.release();}
}
// The consent and the tokens go too. Otherwise the next sign-in says yes by itself.
async function drop(q:PoolClient,where:string,args:unknown[]=[]){
  const ids=(await q.query(`SELECT c.id FROM agent_grant c WHERE ${where} FOR UPDATE OF c`,args)).rows.map(r=>r.id as string);
  if(!ids.length)return 0;
  for(const table of ['oauthAccessToken','oauthRefreshToken','oauthConsent'])await q.query(`DELETE FROM "${table}" WHERE "referenceId"=ANY($1)`,[ids]);
  await q.query('DELETE FROM agent_grant WHERE id=ANY($1)',[ids]);
  return ids.length;
}
const bad=(message:string)=>new APIError('BAD_REQUEST',{message});
const oldLink='This link is too old. Connect the agent again.';
const wordsOf=(value:unknown)=>typeof value==='string'?value.split(' ').filter(Boolean):[];
// Where the browser goes after the yes. The name of a client is only what it says about itself.
export function returnPlace(uri:string|null){
  const url=URL.parse(uri??'');
  if(url?.protocol==='https:')return {kind:'web',name:url.host};
  if(url?.protocol==='http:')return {kind:'local',name:url.host};
  return {kind:'app',name:url?url.protocol.slice(0,-1):String(uri)};
}

function grantPlugin(db:Pool,places:(user:string)=>Promise<Place[]>){
  type Ctx={context:{secret:string;adapter:{findOne:(q:{model:string;where:{field:string;value:string}[]})=>Promise<unknown>}}};
  // Read nothing from the query before its signature is checked.
  async function clientOf(ctx:Ctx,query:unknown){
    if(typeof query!=='string'||query.length>16384||!await verifyOAuthQueryParams(query,ctx.context.secret))throw bad(oldLink);
    const params=new URLSearchParams(query),id=params.get('client_id');
    const client=id?await ctx.context.adapter.findOne({model:'oauthClient',where:[{field:'clientId',value:id}]}) as {clientId:string;name?:string|null;disabled?:boolean|null}|null:null;
    if(!client||client.disabled)throw bad('We do not know this app anymore. Connect it again.');
    return {client,redirect:params.get('redirect_uri'),issued:Number(params.get('ba_iat'))};
  }
  const review=createAuthEndpoint('/nouniq/agent-review',{method:'POST',use:[sessionMiddleware]},async ctx=>{
    const {user,session}=ctx.context.session,{client,redirect,issued}=await clientOf(ctx as unknown as Ctx,ctx.body?.oauth_query);
    return ctx.json({name:client.name||'An app',returnsTo:returnPlace(redirect),account:user.email,places:await places(user.id),
      fresh:!(new Date(session.createdAt).getTime()<issued)});
  });
  // The choice is saved before the yes. The older connection that it replaces ends only after the yes.
  const grant=createAuthEndpoint('/nouniq/agent-grant',{method:'POST',use:[sessionMiddleware]},async ctx=>{
    const {client}=await clientOf(ctx as unknown as Ctx,ctx.body?.oauth_query),{user,session}=ctx.context.session,tenant=ctx.body?.workspace;
    if(typeof tenant!=='string'||!(await places(user.id)).some(p=>p.tenant===tenant))
      throw new APIError('FORBIDDEN',{message:'This account is not an agent in this workspace.'});
    await inside(db,async q=>{
      await q.query('SELECT pg_advisory_xact_lock(94,hashtext($1))',[user.id]);
      await drop(q,`c."userId"=$1 AND NOT ${consented} AND (c."createdAt"<now()-${pending} OR c.client=$2 AND c."sessionId"=$3)`,[user.id,client.clientId,session.id]);
      if((await q.query('SELECT count(*)::int AS n FROM agent_grant WHERE "userId"=$1 AND client<>$2',[user.id,client.clientId])).rows[0].n>=20)
        throw bad('This agent has too many connections. End an old one first.');
      await q.query('UPDATE "oauthClient" SET "lastGrant"=now() WHERE "clientId"=$1',[client.clientId]);
      await q.query(`INSERT INTO agent_grant(id,"userId",tenant,client,name,"sessionId","expiresAt") VALUES($1,$2,$3,$4,$5,$6,now()+${idle})`,
        [randomUUID(),user.id,tenant,client.clientId,(client.name||'An app').slice(0,80),session.id]);
    });
    return ctx.json({saved:true});
  });
  // Only the server can call this: what an access token says, or null.
  const verify=createAuthEndpoint('/nouniq/agent-verify',{method:'POST',metadata:{SERVER_ONLY:true}},async ctx=>{
    const token=ctx.body?.token,opts=(ctx.context.getPlugin('oauth-provider') as {options?:Parameters<typeof getOAuthProviderApi>[1]}|null)?.options;
    if(typeof token!=='string'||!opts)return ctx.json(null);
    const provider=getOAuthProviderApi(ctx,opts);
    try{return ctx.json(await provider.requireActiveAccessToken(token) as Record<string,unknown>);}
    catch(error){if(!isAPIError(error))throw error;}
    // Better Auth also says "invalid" when it could not read the page of the client. Then the agent must try again, not sign in again.
    const hash=token.startsWith(accessPrefix)?await provider.hashToken(token.slice(accessPrefix.length),'access_token'):null;
    const id=hash&&(await db.query('SELECT "clientId" AS id FROM "oauthAccessToken" WHERE token=$1',[hash])).rows[0]?.id;
    if(id)try{await provider.getClient(id);}catch(cause){throw new AgentLookupDown('The app could not be checked',{cause});}
    return ctx.json(null);
  });
  // Every sign-in asks for both scopes and shows our page. Otherwise a second one within ten minutes repeats the last choice.
  const ask={matcher:(ctx:{path?:string})=>ctx.path==='/oauth2/authorize',handler:createAuthMiddleware(async ctx=>{
    const query:Record<string,unknown>={...ctx.query},prompt=wordsOf(query.prompt);
    query.scope=[...new Set([...wordsOf(query.scope),...agentScopes])].join(' ');
    // Better Auth runs this again inside the yes. Only the GET of the browser asks, or the page never ends.
    if(ctx.request?.method==='GET'&&!prompt.includes('none'))query.prompt=[...new Set([...prompt.filter(p=>p!=='select_account'),'consent'])].join(' ');
    return {context:{query}};
  })};
  const register={matcher:(ctx:{path?:string})=>ctx.path==='/oauth2/register',handler:createAuthMiddleware(async ctx=>{
    if(typeof ctx.body?.scope!=='string')return;
    return {context:{body:{...ctx.body,scope:[...new Set([...wordsOf(ctx.body.scope),...agentScopes])].join(' ')}}};
  })};
  const settle={matcher:(ctx:{path?:string})=>ctx.path==='/oauth2/consent',handler:createAuthMiddleware(async ctx=>{
    try{const user=(await getSessionFromCtx(ctx))?.user;if(user)await inside(db,q=>drop(q,'c."userId"=$1 AND '+replaced,[user.id]));}
    catch{console.error('A replaced agent connection did not end yet');}
  })};
  return {id:'nouniq-agents',endpoints:{agentReview:review,agentGrant:grant,agentVerify:verify},hooks:{before:[ask,register],after:[settle]}};
}
export class AgentLookupDown extends Error{}

// Two sign-ins can wait in two tabs, so the choice belongs to the session and the client.
async function pendingGrant(db:Pool,session:string){
  const query=new URLSearchParams((await getOAuthProviderState())?.query),client=query.get('client_id');
  if(!client||wordsOf(query.get('prompt')).includes('none'))return undefined;
  return (await db.query(`SELECT id FROM agent_grant WHERE "sessionId"=$1 AND client=$2 AND "createdAt">now()-${pending} ORDER BY "createdAt" DESC LIMIT 1`,[session,client])).rows[0]?.id as string|undefined;
}
// Each check of a token reads the page of the client. Some pages say no-store, so we keep the answer for an hour.
const keepAnHour=(read:typeof fetchClientMetadataResource):typeof fetchClientMetadataResource=>async(...args)=>{
  const answer=await read(...args);
  if(answer.status!==200&&answer.status!==304)return answer;
  const headers=new Headers(answer.headers);
  for(const name of ['age','date','expires','vary'])headers.delete(name);
  headers.set('cache-control','max-age='+HOUR);
  return new Response(answer.status===304?null:answer.body,{status:answer.status,headers});
};
export function agentPlugins(db:Pool,origin:string,setup:AgentSetup){
  const resources=mcpAddresses(origin,setup.mcpOrigin);
  return [
    oauthProvider({
      // The signed query comes after the #, so it is in no server log.
      scopes:agentScopes,loginPage:'/login#agent',consentPage:'/login#agent-consent',disableJwtPlugin:true,
      grantTypes:['authorization_code','refresh_token'],
      allowDynamicClientRegistration:true,allowUnauthenticatedClientRegistration:true,
      clientRegistrationDefaultApplicationType:'infer',clientRegistrationDefaultResources:resources,
      resources:resources.map(identifier=>({identifier,name:'NounIQ for agents',allowedScopes:agentScopes})),
      resourceSeedMode:'merge',enforcePerClientResources:false,
      accessTokenExpiresIn:HOUR,refreshTokenExpiresIn:90*DAY,refreshTokenReuseInterval:30,
      clientPrivileges:()=>false,
      postLogin:{page:'/login#agent-consent',shouldRedirect:()=>false,consentReferenceId:({session}:{session:{id:string}})=>pendingGrant(db,session.id)},
      customAccessTokenClaims:({referenceId}:{referenceId?:string}):Record<string,unknown>=>referenceId?{[claim]:referenceId}:{},
      prefix:{opaqueAccessToken:accessPrefix,refreshToken:'nq_rt_'},
      // Hosted agents share a few addresses.
      rateLimit:{token:{window:60,max:600},register:{window:60,max:60},authorize:{window:60,max:60}}
    }),
    cimd({fetchClientMetadataResource:keepAnHour(setup.clientMetadata??fetchClientMetadataResource),metadataRevalidationInterval:'60m',metadataStaleIfError:'24h'}),
    grantPlugin(db,setup.places??(async()=>[]))
  ] as const;
}

export type Connection={id:string;actor:string;name:string;createdAt:string;usedAt:string|null};
export type AgentAccess=ReturnType<typeof agentAccess>;
// The account side of the connections. It knows tokens and grants, and never what is in a workspace.
export function agentAccess(db:Pool,origin:string,verify:(token:string)=>Promise<Record<string,unknown>|null>,mcpOrigin=origin){
  const resources=mcpAddresses(origin,mcpOrigin);
  return {
    origin,mcpOrigin,
    // The agent account and its workspace behind a token, or null.
    async open(token:string):Promise<{tenant:string;actor:string}|null>{
      const c=await verify(token);
      if(!c)return null;
      const aud=c.aud===undefined?[]:[c.aud].flat();
      if(!wordsOf(c.scope).includes(agentScope)||!aud.every(a=>resources.includes(a as string))||typeof c[claim]!=='string')return null;
      const grant=(await db.query(`SELECT c.id,c.tenant,c."userId",c."usedAt" IS NULL OR c."usedAt"<now()-interval '1 minute' AS note FROM agent_grant c
        WHERE c.id=$1 AND c."userId"=$2 AND c.client=$3 AND c."expiresAt">now() AND ${consented} AND ${sinceReset}`,[c[claim],c.sub,c.client_id])).rows[0];
      if(!grant)return null;
      if(grant.note)await db.query(`UPDATE agent_grant SET "usedAt"=now(),"expiresAt"=now()+${idle} WHERE id=$1`,[grant.id]);
      return {tenant:grant.tenant,actor:grant.userId};
    },
    async list(tenant:string,actors:string[]):Promise<Connection[]>{
      return (await db.query(`SELECT c.id,c."userId" AS actor,c.name,c."createdAt",c."usedAt" FROM agent_grant c WHERE c.tenant=$1 AND c."userId"=ANY($2)
        AND c."expiresAt">now() AND ${consented} AND ${sinceReset} AND NOT (${replaced}) ORDER BY c."createdAt" DESC,c.id LIMIT 200`,[tenant,actors])).rows;
    },
    async end(tenant:string,id:string){
      return inside(db,async q=>{
        const actor=(await q.query('SELECT "userId" AS actor FROM agent_grant WHERE id=$1 AND tenant=$2',[id,tenant])).rows[0]?.actor as string|undefined;
        return actor&&await drop(q,'c.id=$1',[id])?actor:null;
      });
    },
    // RFC 9728: where a client finds the sign-in.
    resource:(path:string)=>({resource:path.endsWith('/mcp')?resources.at(-1):resources[0],authorization_servers:[origin+'/api/auth'],
      scopes_supported:agentScopes,bearer_methods_supported:['header'],resource_name:'NounIQ for agents'})
  };
}
export async function forgetAgentAccess(db:Pool,user:string){
  await inside(db,async q=>{
    await drop(q,'c."userId"=$1',[user]);
    for(const table of ['oauthAccessToken','oauthRefreshToken','oauthConsent'])await q.query(`DELETE FROM "${table}" WHERE "userId"=$1`,[user]);
  });
}
export async function cleanAgentAccess(db:Pool){
  await inside(db,q=>drop(q,`c."expiresAt"<now() OR ${replaced} OR NOT ${sinceReset} OR c."createdAt"<now()-${pending} AND (NOT ${consented} OR ${spent})`));
  await db.query('UPDATE "oauthRefreshToken" SET "rotationReplayResponse"=NULL WHERE "rotationReplayResponse" IS NOT NULL AND "rotationReplayExpiresAt"<now()');
  for(const table of ['oauthAccessToken','oauthRefreshToken','oauthClientAssertion'])await db.query(`DELETE FROM "${table}" WHERE "expiresAt"<now()`);
  await db.query(`DELETE FROM "oauthClient" c WHERE c."createdAt"<now()-interval '1 day' AND (c."lastGrant" IS NULL OR c."lastGrant"<now()-interval '180 days')
    AND NOT EXISTS(SELECT FROM agent_grant g WHERE g.client=c."clientId")`);
}
