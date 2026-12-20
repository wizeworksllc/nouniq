// The edge makes and renews the browser lock for a company's own address (ADR-031).
// NounIQ needs three things from it, so another edge can replace Cloudflare later.
// Each call is safe to repeat: the hostname is the key.

export type EdgeHost={id:string;active:boolean;problem?:string};
export interface Edge{
  add(hostname:string):Promise<EdgeHost>;
  check(id:string):Promise<EdgeHost>;
  remove(id:string):Promise<void>;
}
// retry: true when the same call can work later, such as a timeout or a busy edge.
export class EdgeError extends Error{
  readonly retry:boolean;
  constructor(message:string,retry:boolean){super(message);this.retry=retry;}
}

// Every address is live at once. For this computer and for the tests.
export function fakeEdge():Edge{
  return {add:async hostname=>({id:'fake:'+hostname,active:true}),check:async id=>({id,active:true}),remove:async()=>{}};
}

type Answer={ok:boolean;status:number;result:unknown;codes:number[]};
type Hostname={id:string;hostname:string;status:string;ssl?:{status?:string;validation_errors?:{message?:string}[]};verification_errors?:string[]};

// Cloudflare for SaaS: custom hostnames on our support zone. The token needs SSL and Certificates: Edit on it.
export function cloudflareEdge(token:string,zone:string,send:typeof fetch=fetch):Edge{
  const base='https://api.cloudflare.com/client/v4/zones/'+encodeURIComponent(zone)+'/custom_hostnames';
  async function call(path:string,init:RequestInit={}):Promise<Answer>{
    let response:Response;
    try{
      response=await send(base+path,{...init,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},signal:AbortSignal.timeout(15000)});
    }catch{throw new EdgeError('Cloudflare did not answer.',true);}
    const body=await response.json().catch(()=>null) as {success?:boolean;result?:unknown;errors?:{code?:number}[]}|null;
    return {ok:response.ok&&body?.success===true,status:response.status,result:body?.result,codes:(body?.errors??[]).map(e=>Number(e.code)).filter(Number.isFinite)};
  }
  // The words never hold the token or the answer body, so they are safe to show and to keep.
  const refused=(a:Answer)=>new EdgeError('Cloudflare said no ('+(a.codes[0]??a.status)+').',a.status===429||a.status>=500);
  function host(r:Hostname):EdgeHost{
    if(['blocked','moved','deleted'].includes(r.status))throw new EdgeError('Cloudflare stopped this address ('+r.status+').',false);
    const problem=r.verification_errors?.[0]??r.ssl?.validation_errors?.[0]?.message;
    return {id:String(r.id),active:r.status==='active'&&r.ssl?.status==='active',...(problem?{problem:String(problem).slice(0,200)}:{})};
  }
  async function find(hostname:string){
    const a=await call('?hostname='+encodeURIComponent(hostname));
    if(!a.ok)throw refused(a);
    const match=(a.result as Hostname[]|undefined)?.find(r=>r.hostname===hostname);
    return match?host(match):null;
  }
  return {
    async add(hostname){
      const a=await call('',{method:'POST',body:JSON.stringify({hostname,ssl:{method:'http',type:'dv'}})});
      if(a.ok)return host(a.result as Hostname);
      // A second try after a lost answer finds the first one.
      const found=a.status<500?await find(hostname):null;
      if(found)return found;
      throw refused(a);
    },
    async check(id){
      const a=await call('/'+encodeURIComponent(id));
      if(a.status===404)throw new EdgeError('Cloudflare does not know this address any more.',false);
      if(!a.ok)throw refused(a);
      return host(a.result as Hostname);
    },
    async remove(id){
      const a=await call('/'+encodeURIComponent(id),{method:'DELETE'});
      if(!a.ok&&a.status!==404)throw refused(a);
    }
  };
}
