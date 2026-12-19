import assert from 'node:assert/strict';
import {createServer} from 'node:net';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import test from 'node:test';
import {checkDownload,scanStream} from '../src/scan-download.ts';

test('local scanner receives framed bytes only, denies uncertain replies and checks access again',async t=>{
  const path='/tmp/scan-'+randomUUID(),bytes=Buffer.alloc(131073,7);
  let response='stream: OK\0',reads=0;
  const server=createServer(socket=>{
    let incoming=Buffer.alloc(0);
    socket.on('error',()=>{});
    socket.on('data',part=>{
      incoming=Buffer.concat([incoming,part]);
      if(incoming.length<10)return;
      assert.equal(incoming.subarray(0,10).toString(),'zINSTREAM\0');
      const chunks=[];let offset=10;
      while(offset+4<=incoming.length){
        const n=incoming.readUInt32BE(offset);offset+=4;
        if(n===0){
          assert.deepEqual(Buffer.concat(chunks),bytes);
          if(response)socket.end(response);
          break;
        }
        if(offset+n>incoming.length)return;
        chunks.push(incoming.subarray(offset,offset+n));offset+=n;
      }
    });
  });
  server.listen(path);await once(server,'listening');t.after(()=>server.close());
  const read=async()=>{reads++;return {name:'test.txt',bytes};};
  assert.deepEqual(await checkDownload(read,path),{name:'test.txt',bytes});assert.equal(reads,2);
  reads=0;
  await assert.rejects(checkDownload(async()=>{if(reads)throw Error('access revoked');return read();},path),/access revoked/);
  response='stream: suspicious FOUND\0';assert.equal(await checkDownload(read,path),'blocked');
  response='stream: unknown ERROR\0';assert.equal(await checkDownload(read,path),'unavailable');
  response='';assert.equal(await scanStream(path,bytes,60),'unavailable');
  assert.equal(await checkDownload(read,path+'-absent'),'unavailable');
});
