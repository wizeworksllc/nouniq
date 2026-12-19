import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {createSourceClient} from '../src/source-client.ts';

test('source client signs exact UTF-8 bytes for named and original keys and preserves gateway responses',async t=>{
  const secret=randomBytes(32);
  const calls:{url:string;body:string;valid:boolean;key:string|undefined}[]=[];
  const server=createServer(async(req,res)=>{
    const chunks:Buffer[]=[];for await(const part of req)chunks.push(Buffer.from(part));
    const body=Buffer.concat(chunks),key=req.headers['x-nouniq-key-id'] as string|undefined;
    const lines=[...(key?[key]:[]),req.headers['x-nouniq-timestamp'],req.method,req.url,''];
    const check=createHmac('sha256',secret).update(lines.join('\n')).update(body).digest('hex');
    calls.push({url:req.url!,body:body.toString(),key,valid:check===req.headers['x-nouniq-signature']});
    if(req.url?.endsWith('/timeline'))res.writeHead(429,{'Retry-After':'7'});
    if(req.url?.endsWith('/service'))res.writeHead(307,{Location:'/redirected'});
    res.end('{}');
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise<void>(resolve=>server.close(()=>resolve())));
  const origin='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  const config={origin,source:'sensor',secret:secret.toString('hex')};
  const legacy=createSourceClient(config),rotated=createSourceClient({...config,keyId:'next'});
  await legacy('requests',{eventId:'entry-1',answers:{room:'Café 西'}});
  const response=await rotated('timeline',{eventId:'entry-1',after:'8'});
  assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'7');
  await assert.rejects(rotated('service',{}));
  assert.equal(calls.length,3);assert.ok(calls.every(c=>c.valid));
  assert.equal(calls[0].url,'/api/v1/sources/sensor/requests');assert.equal(calls[0].key,undefined);
  assert.equal(JSON.parse(calls[0].body).answers.room,'Café 西');assert.equal(calls[1].key,'next');
  for(const values of [{origin:'http://example.test'},{origin:origin+'/subpath'},{source:'../other'},{secret:'unknown'},{keyId:'x/y'}])
    assert.throws(()=>createSourceClient({...config,...values}),TypeError);
});
