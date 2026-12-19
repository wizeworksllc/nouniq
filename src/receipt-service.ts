import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

// Independent test receiver. Its unique delivery key and durable receipt survive worker or receiver restarts.
export function receiptService(file:string) {
  const db=new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS receipts(
    delivery TEXT PRIMARY KEY, receipt TEXT NOT NULL, scenario TEXT NOT NULL, calls INTEGER NOT NULL)`);
  const accept=db.prepare(`INSERT INTO receipts(delivery,receipt,scenario,calls) VALUES(?,?,?,1)
    ON CONFLICT(delivery) DO UPDATE SET calls=calls+1 WHERE scenario=excluded.scenario RETURNING receipt,calls`);
  const server=createServer(async(req,res)=>{
    const reply=(status:number,body:object={})=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body));};
    if (req.method!=='POST' || req.url!=='/receipts') return reply(404);
    const delivery=req.headers['idempotency-key'];
    if (typeof delivery!=='string' || !/^[0-9a-f-]{36}$/i.test(delivery)) return reply(400);
    try {
      let body='';
      for await (const chunk of req) {
        body+=chunk;
        if (body.length>512) return reply(413);
      }
      let scenario:unknown;
      try {scenario=JSON.parse(body).scenario;} catch {return reply(400);}
      if (scenario!=='normal' && scenario!=='recovery-drill') return reply(400);
      const row=accept.get(delivery,randomUUID(),scenario);
      if (!row) return reply(409);
      if (scenario==='recovery-drill' && Number(row.calls)<=3) return reply(503);
      return reply(200,{delivery,receipt:row.receipt});
    } catch {
      return reply(500);
    }
  });
  server.on('close',()=>db.close());
  return server;
}
