import {createConnection} from 'node:net';

type File={name:string;bytes:Buffer};
type Verdict='clean'|'blocked'|'unavailable';

// Only the operator can select the local clamd socket. No client filenames or paths are sent.
export function scanStream(path:string,bytes:Buffer,timeout=10000):Promise<Verdict>{
  return new Promise(resolve=>{
    const socket=createConnection({path});
    const finish=(result:Verdict)=>{clearTimeout(timer);socket.destroy();resolve(result);};
    const timer=setTimeout(()=>finish('unavailable'),timeout);
    let reply='';
    socket.on('error',()=>finish('unavailable'));
    socket.on('close',()=>finish('unavailable'));
    socket.on('data',part=>{
      reply+=part.toString('latin1');
      if(reply.length>2048)return finish('unavailable');
      if(reply.includes('\0'))finish(reply==='stream: OK\0'?'clean':/^stream: [^\0\r\n]+ FOUND\0$/.test(reply)?'blocked':'unavailable');
    });
    socket.once('connect',()=>{
      socket.write('zINSTREAM\0');
      for(let i=0;i<bytes.length;i+=65536){
        const chunk=bytes.subarray(i,i+65536),size=Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);socket.write(size);socket.write(chunk);
      }
      socket.write(Buffer.alloc(4));
    });
  });
}

export async function checkDownload(read:()=>Promise<File>,path=process.env.NOUNIQ_CLAMD_SOCKET){
  const file=await read();
  if(!path)return file;
  const verdict=await scanStream(path,file.bytes).catch(()=>'unavailable' as const);
  if(verdict!=='clean')return verdict;
  // The scan ran outside the database transaction. Recheck authorization, holds on
  // downloads, task ownership and draft revision before returning the scanned bytes.
  const current=await read();
  if(!file.bytes.equals(current.bytes)||file.name!==current.name)return 'unavailable' as const;
  return current;
}
