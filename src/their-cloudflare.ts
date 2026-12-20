// "Do it for me" for a company whose DNS is at Cloudflare (ADR-031).
// The company makes a key that can edit DNS, and pastes it once. We add one CNAME with it
// and forget it: the key is never stored, logged or sent back. Other DNS providers can
// get the same function later.

export class DnsKeyError extends Error{}

// The Cloudflare page that makes a key with DNS: Edit and Zone: Read already chosen.
export function keyPage(){
  const keys=JSON.stringify([{key:'dns',type:'edit'},{key:'zone',type:'read'}]);
  return 'https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys='+encodeURIComponent(keys)+'&name='+encodeURIComponent('NounIQ support address');
}

type Answer={ok:boolean;status:number;result:unknown};

export async function addCloudflareRecord(key:string,hostname:string,target:string,send:typeof fetch=fetch){
  if(!/^[A-Za-z0-9_-]{20,200}$/.test(key))throw new DnsKeyError('This does not look like a Cloudflare key. Copy the whole key again.');
  async function call(path:string,init:RequestInit={}):Promise<Answer>{
    let response:Response;
    try{
      response=await send('https://api.cloudflare.com/client/v4'+path,{...init,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},signal:AbortSignal.timeout(15000)});
    }catch{throw new DnsKeyError('Cloudflare did not answer. Try it again.');}
    if(response.status===401||response.status===403)throw new DnsKeyError('Cloudflare did not accept this key. It needs DNS: Edit for your domain.');
    const body=await response.json().catch(()=>null) as {success?:boolean;result?:unknown}|null;
    return {ok:response.ok&&body?.success===true,status:response.status,result:body?.result};
  }
  // The zone is the longest name above the address that this key can see.
  const labels=hostname.split('.');
  let zone:{id:string;name:string}|undefined;
  for(let i=1;i<labels.length-1&&!zone;i++){
    const a=await call('/zones?name='+encodeURIComponent(labels.slice(i).join('.')));
    zone=a.ok?(a.result as {id:string;name:string}[])[0]:undefined;
  }
  if(!zone)throw new DnsKeyError('This key cannot see the domain of '+hostname+'. Make the key for that domain.');
  const now=await call('/zones/'+encodeURIComponent(zone.id)+'/dns_records?name='+encodeURIComponent(hostname));
  if(!now.ok)throw new DnsKeyError('Cloudflare did not show the records of '+zone.name+'. Try it again.');
  const records=now.result as {type:string;content:string;proxied?:boolean}[];
  // The same record is there already, from an earlier try. That is a success.
  if(records.some(r=>r.type==='CNAME'&&r.content.toLowerCase()===target&&!r.proxied))return {zone:zone.name,added:false};
  if(records.length)throw new DnsKeyError('Cloudflare has a record for '+hostname+' already. Remove it there, or use another address.');
  // DNS only: our own Cloudflare makes the lock. A proxied record would hide the CNAME from our check.
  const made=await call('/zones/'+encodeURIComponent(zone.id)+'/dns_records',{method:'POST',
    body:JSON.stringify({type:'CNAME',name:hostname,content:target,proxied:false,ttl:1,comment:'NounIQ support page'})});
  if(!made.ok)throw new DnsKeyError('Cloudflare did not add the record. Try it again.');
  return {zone:zone.name,added:true};
}
