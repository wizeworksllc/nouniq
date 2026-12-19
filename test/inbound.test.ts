import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {templates,templateSteps} from '../src/ui/templates.ts';
import {fixture} from '../scripts/fixture.ts';
import {inboundRequest} from '../src/inbound.ts';
test('scoped signed intake, duplicate delivery, request status and immediate source or actor revocation',async t=>{
  const f=await fixture();t.after(f.close);
  const secret=randomBytes(32),cfg={secret:secret.toString('hex'),tenant:f.tenant,actor:'requester',timeline:false,holdEarlySignals:true,relatedEvents:true,diagnosticOrigins:['https://monitor.example.test'],signals:['Resolved'],definition:'Equipment',version:1};
  const k=f.kernel;const nodes=templateSteps(templates.find(v=>v.name==='Monitoring incident')!,'technician');
  await k.saveDraft(f.as('designer'),'Equipment',{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))});await k.publish(f.as('designer'),'Equipment',1);
  let enabled=true;
  const server=createServer(async(req,res)=>{
    try{
      const response=await inboundRequest(req,req.url!,k,async s=>s==='monitor' && enabled?cfg:undefined);
      res.writeHead(response.status);res.end(JSON.stringify(response.value));
    }catch(e){res.writeHead((e as Error).message==='Access denied'?403:400);res.end('{}');}
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
  const addr=server.address();assert.ok(addr && typeof addr==='object');const port=addr.port;
  async function send(action:string,data:Record<string,unknown>,opts:{age?:number;sign?:boolean}={}){
    const path='/api/v1/sources/monitor/'+action,stamp=String(Math.floor(Date.now()/1000)-(opts.age??0)),body=JSON.stringify(data);
    const signature=createHmac('sha256',secret).update(stamp+'\nPOST\n'+path+'\n'+body).digest('hex');
    const res=await fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:{'Content-Type':'application/json',
      'X-NounIQ-Timestamp':stamp,'X-NounIQ-Signature':opts.sign===false?'invalid':signature},body});return {code:res.status,data:await res.json()};
  }
  const event={eventId:'alarm-05'},answers={q1:'Lobby access monitor',q2:'No response'};assert.equal((await send('requests',event,{age:900})).code,401);
  assert.equal((await send('requests',event,{sign:false})).code,401);
  assert.equal((await send('requests',{...event,actor:'designer'})).code,400);
  const discovery=await send('service',{});
  assert.equal(discovery.code,200);assert.equal(discovery.data.definition,'Equipment');
  assert.deepEqual(discovery.data.questions.map((q:{id:string})=>q.id),['q1','q2']);
  assert.equal(Object.hasOwn(discovery.data,'graph'),false);
  assert.equal((await send('service',{definition:'Other service'})).code,400);
  assert.equal((await send('service',{}, {sign:false})).code,401);
  const diagnosticUrl='https://monitor.example.test/incidents/42';
  for(const link of ['https://other.example.test/42',diagnosticUrl+'?key=sensitive','https://user:secret@monitor.example.test/path','file:///path']){
    assert.equal((await send('requests',{...event,answers,diagnosticUrl:link})).code,400);
  }
  const [first,second]=await Promise.all([send('requests',{...event,answers,diagnosticUrl}),send('requests',{...event,answers,diagnosticUrl})]);
  assert.notEqual((await send('requests',{...event,answers,diagnosticUrl:diagnosticUrl+'-different'})).code,200);
  assert.equal(first.code,200);assert.equal(second.data.run,first.data.run);
  while(await k.advance(f.as('local-worker'))){}
  assert.equal((await send('status',event)).data.state,'waiting');
  const related={eventId:'detector-11',relatedTo:event.eventId,summary:'A second detector confirmed the lobby outage.'};
  const linked=await Promise.all([send('events',related),send('events',related)]);
  assert.ok(linked.every(r=>r.code===200&&r.data.run===first.data.run));
  assert.equal((await send('events',{...related,summary:'Conflicting update'})).code,400);
  assert.equal((await send('requests',{eventId:related.eventId,answers})).code,400);
  assert.equal((await send('status',{eventId:related.eventId})).data.run,first.data.run);
  const detail=await k.requestDetail(f.as('requester'),first.data.run);
  const internal=await k.handoff(f.as('technician'),'provider',first.data.run);
  assert.deepEqual(internal.filter(e=>e.event==='source.diagnostics_attached').map(e=>e.body),[diagnosticUrl]);
  assert.equal(JSON.stringify(detail).includes(diagnosticUrl),false);
  assert.deepEqual(detail.progress.filter(p=>p.event==='source.event_linked').map(p=>(p as Record<string,unknown>).message),[related.summary]);
  const signal={eventId:related.eventId,node:'resolution',signal:'Resolved'};
  assert.equal((await send('signals',{...signal,signal:'Unapproved'})).code,401);
  assert.equal((await send('signals',signal)).code,200);assert.equal((await send('signals',signal)).code,200);
  await k.complete(f.as('technician'),first.data.run,'task1');while(await k.advance(f.as('local-worker'))){}
  assert.equal((await send('timeline',event)).code,401);
  cfg.timeline=true;
  assert.equal((await send('timeline',{...event,after:'9223372036854775808'})).code,400);
  const timeline=(await send('timeline',{eventId:related.eventId})).data;assert.equal(timeline.run,first.data.run);
  assert.equal(timeline.events[0].summary,'Request submitted');
  assert.ok(timeline.events.some((e:{event:string})=>e.event==='run.completed'));
  assert.ok(!JSON.stringify(timeline).includes('https://'));assert.ok(!JSON.stringify(timeline).includes('technician'));
  assert.deepEqual((await send('timeline',{...event,after:timeline.next})).data.events,[]);
  assert.equal((await send('status',event)).data.outcome,'Monitor recovery confirmed');
  assert.equal((await k.inspect(f.as('designer'),first.data.run)).history.filter(e=>e.event==='signal.received').length,1);
  const delayed={eventId:'alarm-06'},next=(await send('requests',{...delayed,answers})).data.run;while(await k.advance(f.as('local-worker'))){}
  await k.complete(f.as('technician'),next,'task1');while(await k.advance(f.as('local-worker'))){}
  assert.equal((await k.inspect(f.as('designer'),next)).node,'resolution');
  assert.equal((await send('signals',{...signal,...delayed})).code,200);while(await k.advance(f.as('local-worker'))){}
  assert.equal((await send('status',delayed)).data.state,'completed');
  assert.equal((await send('events',{...related,eventId:'after-close'})).code,400);
  assert.equal((await send('events',related)).data.run,first.data.run);
  const early={eventId:'early-root',node:'resolution',signal:'Resolved'};
  const hold=await send('signals',early);assert.equal(hold.code,202);assert.equal(hold.data.state,'awaiting_request');
  assert.equal((await send('signals',early)).data.expiresAt,hold.data.expiresAt);
  assert.notEqual((await send('signals',{...early,node:'task1'})).code,202);
  const started=(await send('requests',{eventId:early.eventId,answers})).data.run;
  while(await k.advance(f.as('local-worker'))){}
  await k.complete(f.as('technician'),started,'task1');while(await k.advance(f.as('local-worker'))){}
  assert.equal((await send('status',{eventId:early.eventId})).data.state,'completed');
  assert.equal((await send('signals',early)).data.run,started);
  const root='awaiting-alias',alias='early-alias',runAlias=(await send('requests',{eventId:root,answers})).data.run;
  while(await k.advance(f.as('local-worker'))){}
  await k.complete(f.as('technician'),runAlias,'task1');while(await k.advance(f.as('local-worker'))){}
  await Promise.all([send('signals',{...early,eventId:alias}),send('events',{eventId:alias,relatedTo:root,summary:'Related alarm'})]);
  while(await k.advance(f.as('local-worker'))){}
  assert.equal((await send('status',{eventId:alias})).data.state,'completed');
  const expired={...early,eventId:'expired'};await send('signals',expired);
  await f.owner.query("UPDATE kernel.pending_source_signals SET expires_at=now()-interval '1 second' WHERE tenant=$1",[f.tenant]);
  await assert.rejects(k.expireSourceSignals(f.as('requester')),/denied/);
  await k.expireSourceSignals(f.as('local-worker'));
  assert.equal((await f.owner.query('SELECT FROM kernel.pending_source_signals WHERE tenant=$1',[f.tenant])).rowCount,0);
  const capacityEvent={...early,eventId:'at-capacity'};
  assert.equal((await send('signals',capacityEvent)).code,202);
  await f.owner.query(`INSERT INTO kernel.pending_source_signals(tenant,actor,source,event_key,definition,version,node,signal)
    SELECT $1,'requester','monitor','synthetic-'||n,'Equipment',1,'resolution','Resolved' FROM generate_series(1,255) n`,[f.tenant]);
  assert.equal((await send('signals',capacityEvent)).code,202);
  assert.equal((await send('signals',{...early,eventId:'over-limit'})).code,400);
  cfg.holdEarlySignals=false;assert.notEqual((await send('signals',{...early,eventId:'disabled'})).code,202);
  await f.owner.query("UPDATE kernel.service_directory SET retired=true WHERE tenant=$1 AND definition='Equipment'",[f.tenant]);
  assert.notEqual((await send('service',{})).code,200);
  assert.equal((await send('status',event)).code,200);
  enabled=false;assert.equal((await send('status',event)).code,401);enabled=true;
  await f.owner.query("DELETE FROM kernel.memberships WHERE tenant=$1 AND actor='requester'",[f.tenant]);
  assert.equal((await send('status',event)).code,403);
});

test('source credentials can overlap during rotation and active keys share one persisted request budget',async t=>{
  const f=await fixture();t.after(f.close);
  const current=randomBytes(32),next=randomBytes(32),now=Date.now(),date=(offset:number)=>new Date(now+offset).toISOString();
  const keys=[{id:'current',secret:current.toString('hex'),from:date(-60000),until:date(600000)},
    {id:'next',secret:next.toString('hex'),from:date(-60000),until:date(600000)}];
  const cfg={tenant:f.tenant,actor:'requester',definition:'Check',version:1,keys,requestsPerMinute:2};
  await f.kernel.saveDraft(f.as('designer'),'Check',{nodes:[{id:'start',type:'start'},{id:'end',type:'end',outcome:'Done'}],edges:[{from:'start',to:'end'}]});
  await f.kernel.publish(f.as('designer'),'Check',1);
  const server=createServer(async(req,res)=>{
    try{const v=await inboundRequest(req,req.url!,f.kernel,async()=>cfg);res.writeHead(v.status,v.retryAfter?{'Retry-After':String(v.retryAfter)}:{});res.end(JSON.stringify(v.value));}
    catch{res.writeHead(400);res.end();}
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));t.after(()=>{server.closeAllConnections();server.close();});
  const addr=server.address();assert.ok(addr&&typeof addr==='object');const port=addr.port;
  async function send(keyId:string,key:Buffer,eventId:string){
    const path='/api/v1/sources/rotate/requests',stamp=String(Math.floor(Date.now()/1000)),body=JSON.stringify({eventId});
    return fetch('http://127.0.0.1:'+port+path,{method:'POST',headers:{'Content-Type':'application/json','X-NounIQ-Key-Id':keyId,
      'X-NounIQ-Timestamp':stamp,'X-NounIQ-Signature':createHmac('sha256',key).update(keyId+'\n'+stamp+'\nPOST\n'+path+'\n'+body).digest('hex')},body});
  }
  assert.equal((await send('current',current,'event1')).status,200);
  assert.equal((await send('next',next,'event2')).status,200);
  let blocked=await send('current',current,'event3');
  // A minute boundary may open a second budget during the test.
  for(let i=0;blocked.status===200&&i<2;i++)blocked=await send('next',next,'event'+(4+i));
  assert.equal(blocked.status,429);assert.ok(Number(blocked.headers.get('retry-after'))>=1);
  keys[0].until=date(-1000);assert.equal((await send('current',current,'event6')).status,401);
  await f.owner.query("UPDATE kernel.source_limits SET window_start=window_start-interval '2 minutes' WHERE tenant=$1",[f.tenant]);
  assert.equal((await send('next',next,'event7')).status,200);
  keys[1].from=date(60000);assert.equal((await send('next',next,'event8')).status,401);
});

test('an assigned responder can flag a false alarm for review without claiming recovery',async t=>{
  const f=await fixture();t.after(f.close);
  const {kernel:k,as}=f;
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'manager','manager')",[f.tenant]);
  const nodes=templateSteps(templates.find(v=>v.name==='Monitoring incident')!,'technician');
  await k.saveDraft(as('designer'),'Incident',{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))});
  await k.publish(as('designer'),'Incident',1);
  const requester=as('requester'),manager=as('manager'),provider=as('technician');
  const answers={q1:'Lobby monitor',q2:'Unreachable'};
  const {run}=await k.inbound(requester,'monitor','Incident',1,'false-alarm',answers,false);
  const ordinary=await k.start(requester,'Incident',1,'regular',answers);
  while(await k.advance(as('local-worker'))){}
  const report=(id:string)=>k.reportFalseAlarm(provider,run,id,'task1',1,'Scheduled test');
  await assert.rejects(k.reportFalseAlarm(as('peer'),run,randomUUID(),'task1',1,'test'),/unavailable/);
  await assert.rejects(k.reportFalseAlarm(provider,run,randomUUID(),'task1',2,'test'),/unavailable/);
  await assert.rejects(k.reportFalseAlarm(provider,ordinary,randomUUID(),'task1',1,'test'),/unavailable/);
  const first=randomUUID();
  await Promise.all([report(first),report(first)]);
  await assert.rejects(report(randomUUID()),/already under review/);
  assert.equal((await k.pendingWithdrawals(manager)).length,1);
  await assert.rejects(k.complete(provider,run,'task1'),/false alarm/);
  await k.resolveWithdrawal(manager,first,false,'','Check secondary monitor');
  assert.equal((await k.assigned(provider)).find(task=>task.run===run).alert_review,'declined');
  const id=randomUUID();await report(id);
  const {token}=await k.withdrawalReview(manager,id);
  await k.resolveWithdrawal(manager,id,true,token,'Test confirmed');
  await k.resolveWithdrawal(manager,id,true,token,'Test confirmed');
  await assert.rejects(k.complete(provider,run,'task1'),/unavailable/);
  const result=await k.inbound(requester,'monitor','Incident',1,'false-alarm',{},true);
  assert.equal(result.state,'cancelled');assert.equal(result.outcome,'Closed as a false alarm');
  await assert.rejects(k.inboundSignal(requester,'monitor','Incident','false-alarm','resolution','Resolved'),/closed/);
  assert.equal((await k.inbound(requester,'monitor','Incident',1,'false-alarm',answers,false)).run,run);
  const timeline=await k.sourceTimeline(requester,'monitor','Incident','false-alarm','0');
  assert.equal(timeline.events.filter(e=>e.event==='source.false_alarm_confirmed').length,1);
  assert.ok(!JSON.stringify(timeline).includes('Scheduled test'));
});
