import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {grantMembership} from '../src/entra.ts';

test('independent directory verifies membership, handles duplicate dispatch and reconciles a lost response',async t=>{
  const member=randomUUID(),group=randomUUID(),cfg={directoryId:randomUUID(),clientId:randomUUID(),clientSecret:'test-only',groups:[group]};
  let writes=0,linked=false,drop=false,status=200,requests=0,unsafePage=false;
  const server=createServer(async(req,res)=>{
    requests++;
    const url=new URL(req.url!,'http://localhost');
    const body=[];for await(const chunk of req)body.push(chunk);
    if(url.pathname.endsWith('/token')){
      const form=new URLSearchParams(Buffer.concat(body).toString());
      assert.equal(form.get('client_id'),cfg.clientId);assert.equal(form.get('grant_type'),'client_credentials');
      res.writeHead(status);res.end(JSON.stringify({access_token:'fake-token'}));return;
    }
    assert.equal(req.headers.authorization,'Bearer fake-token');
    if(req.method==='POST'){
      assert.equal(url.pathname,'/v1.0/groups/'+group+'/members/$ref');
      assert.equal(JSON.parse(Buffer.concat(body).toString())['@odata.id'],'https://graph.microsoft.com/v1.0/directoryObjects/'+member);
      writes++;linked=true;if(drop){req.socket.destroy();return;}res.writeHead(204);res.end();return;
    }
    res.end(JSON.stringify(unsafePage?{value:[],'@odata.nextLink':'https://elsewhere.invalid/'}:{value:linked?[{id:member}]:[]}));
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  t.after(()=>{server.closeAllConnections();server.close();});
  const address=server.address();assert.ok(address && typeof address==='object');
  const transport:typeof fetch=(url,init)=>{const u=new URL(String(url));
    assert.ok(['graph.microsoft.com','login.microsoftonline.com'].includes(u.hostname));
    return fetch('http://127.0.0.1:'+address.port+u.pathname+u.search,init);};
  const grant=()=>grantMembership(cfg,group,member,transport);
  assert.equal((await grantMembership(undefined,group,member,transport)).verified,false);
  assert.equal((await grantMembership(cfg,randomUUID(),member,transport)).retryable,false);assert.equal(requests,0);
  assert.ok((await grant()).verified);assert.ok((await grant()).verified);assert.equal(writes,1);
  linked=false;drop=true;assert.ok((await grant()).retryable);assert.ok((await grant()).verified);assert.equal(writes,2);
  status=403;assert.deepEqual(await grant(),{verified:false,retryable:false,reason:'The directory returned HTTP 403.'});
  status=429;assert.ok((await grant()).retryable);
  status=200;unsafePage=true;assert.equal((await grant()).reason,'The directory returned an invalid continuation.');
});
