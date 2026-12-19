import { readFile } from 'node:fs/promises';

const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const graph='https://graph.microsoft.com';
export type Connection={directoryId:string;clientId:string;clientSecret:string;groups:string[]};
export type ProvisionResult={verified:boolean;retryable:boolean;reason:string};
const failed=(reason:string,retryable=false):ProvisionResult=>({verified:false,retryable,reason});
const verified=():ProvisionResult=>({verified:true,retryable:false,reason:'Direct membership verified.'});
export async function connectionFor(tenant:string):Promise<Connection|undefined>{
  if(!process.env.NOUNIQ_ENTRA_CONFIG) return;
  try{return JSON.parse(await readFile(process.env.NOUNIQ_ENTRA_CONFIG,'utf8'))[tenant];}
  catch{return;}
}
export function configured(config:Connection|undefined):config is Connection{
  return !!config&&guid.test(config.directoryId)&&guid.test(config.clientId)&&typeof config.clientSecret==='string'&&!!config.clientSecret.trim();
}
export function permits(config:Connection,group:string){
  return guid.test(group)&&Array.isArray(config.groups)&&config.groups.some(id=>typeof id==='string'&&id.toLowerCase()===group.toLowerCase());
}
export async function grantMembership(config:Connection|undefined,group:string,member:string|null,transport:typeof fetch=fetch):Promise<ProvisionResult>{
  if(!configured(config))
    return failed('The workspace Entra connection needs configuration.');
  if(!member || !guid.test(member)) return failed('The requester needs an Entra identity mapping.');
  if(!permits(config,group))
    return failed('This group is outside the workspace connection allowlist.');
  const signal=AbortSignal.timeout(45000);
  const request=(url:string,options:RequestInit)=>transport(url,{...options,redirect:'error',signal});
  const status=(code:number)=>failed('The directory returned HTTP '+code+'.',code===408 || code===409 || code===429 || code>=500);
  try{
    const token=await request('https://login.microsoftonline.com/'+config.directoryId+'/oauth2/v2.0/token',{
      method:'POST',body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,
        grant_type:'client_credentials',scope:graph+'/.default'})});
    if(!token.ok) return status(token.status);
    const access=(await token.json()).access_token;
    if(typeof access!=='string' || !access) return failed('The directory returned an invalid access token.');
    const headers={Authorization:'Bearer '+access},path='/v1.0/groups/'+group+'/members';
    async function check():Promise<ProvisionResult|undefined>{
      let page:string|undefined=graph+path+'?$select=id&$top=999';
      for(let i=0;page && i<50;i++){
        const url=new URL(page);
        if(url.origin!==graph || url.pathname!==path || url.username || url.password) return failed('The directory returned an invalid continuation.');
        const response=await request(url.href,{headers});
        if(!response.ok) return status(response.status);
        const body=await response.json();
        if(!Array.isArray(body.value)) return failed('The directory returned an invalid membership list.');
        if(body.value.some((m:{id?:string})=>typeof m?.id==='string' && m.id.toLowerCase()===member!.toLowerCase())) return verified();
        page=body['@odata.nextLink'];
      }
      if(page) return failed('Membership verification exceeded the configured page limit.');
    }
    const current=await check();
    if(current) return current;
    const added=await request(graph+path+'/$ref',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({'@odata.id':graph+'/v1.0/directoryObjects/'+member})});
    const observed=await check();
    if(observed) return observed;
    return added.ok?failed('The membership change is awaiting verification.',true):status(added.status);
  }catch{return failed('The directory could not be reached or its response could not be read.',true);}
}
