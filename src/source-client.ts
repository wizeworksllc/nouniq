import {createHmac} from 'node:crypto';

type EventReference={eventId:string};
type MailMessage={messageId:string;from:string;to:string;authenticated:boolean;inReplyTo?:string|null;
  files?:{id:string;name:string;data:string}[]}&({automatic:false;subject:string;body:string}|{automatic:true;subject?:string;body?:string});

export type SourceCommands={
  service:Record<string,never>;
  requests:EventReference&{answers?:Record<string,string>;diagnosticUrl?:string};
  events:EventReference&{relatedTo:string;summary:string};
  signals:EventReference&{node:string;signal:string};
  status:EventReference;
  timeline:EventReference&{after?:string};
  mail:MailMessage;
  'mail-status':{messageId:string};
  'mail-delivery':EventReference&{messageId:string;status:'delivered'|'delayed'|'bounced';code:string};
};
type SourceConfig={origin:string;source:string;secret:string;keyId?:string};
const operations=new Set<keyof SourceCommands>(['service','requests','events','signals','status','timeline','mail','mail-status','mail-delivery']);

// The caller owns stable event/message identifiers, retry timing and response handling.
export function createSourceClient({origin,source,secret,keyId}:SourceConfig){
  const url=new URL(origin);
  const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
  if((url.protocol!=='https:'&&!(url.protocol==='http:'&&loopback))||url.username||url.password||url.pathname!=='/'||url.search||url.hash)
    throw new TypeError('Use an HTTPS origin or a loopback HTTP origin.');
  if(!/^[a-z0-9][a-z0-9-]{0,47}$/.test(source)||keyId!==undefined&&!/^[A-Za-z0-9_-]{1,48}$/.test(keyId))
    throw new TypeError('Invalid source name or key ID.');
  if(!/^[a-f0-9]{64}$/i.test(secret))throw new TypeError('Supply a 32-byte source signing key encoded in hexadecimal.');
  const key=Buffer.from(secret,'hex');
  return async function send<K extends keyof SourceCommands>(operation:K,payload:SourceCommands[K],signal?:AbortSignal):Promise<Response>{
    if(!operations.has(operation))throw new TypeError('Unknown source operation.');
    const path='/api/v1/sources/'+source+'/'+operation,body=JSON.stringify(payload);
    const timestamp=String(Math.floor(Date.now()/1000));
    const prefix=(keyId===undefined?'':keyId+'\n')+timestamp+'\nPOST\n'+path+'\n';
    const signature=createHmac('sha256',key).update(prefix).update(body).digest('hex');
    const headers:Record<string,string>={'Content-Type':'application/json','X-NounIQ-Timestamp':timestamp,'X-NounIQ-Signature':signature};
    if(keyId!==undefined)headers['X-NounIQ-Key-Id']=keyId;
    return fetch(new URL(path,url.origin),{method:'POST',headers,body,redirect:'error',signal});
  };
}
