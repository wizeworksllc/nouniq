import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import pg from 'pg';
import type {Step} from '../src/definition.ts';
import {Kernel} from '../src/kernel.ts';

if(process.env.NOUNIQ_SYNTHETIC_BENCHMARK!=='1'||!process.env.DATABASE_URL)
  throw Error('Run in an isolated Compose project with its worker running and NOUNIQ_SYNTHETIC_BENCHMARK=1.');
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:12}),k=new Kernel(pool);
const sample=randomUUID(),actor='load-'+sample,latencies:number[]=[];
const percentile=(values:number[],p:number)=>Math.round(values.toSorted((a,b)=>a-b)[Math.ceil(values.length*p)-1]);
const soak=process.argv.includes('--soak');
const minutes=Number(process.env.NOUNIQ_SOAK_MINUTES??5);
if(soak&&(!Number.isInteger(minutes)||minutes<1||minutes>120))throw Error('NOUNIQ_SOAK_MINUTES must be an integer between 1 and 120.');
const durationMs=minutes*60_000;
const mixed=soak||process.argv.includes('--mixed');
const distribution=soak?[32,4,4,4,4,4,4,4]:mixed?[96,16,16,16,16,16,16,16]:[48,8,8];
const middle:Step[]=[{id:'process',type:'setValue',key:'status',value:'checked'}];
if(mixed)middle.push({id:'process',type:'humanTask',assignee:actor,instructions:'Inspect item'},
  {id:'process',type:'approval',assignee:actor,instructions:'Review item',onReject:'Declined'},
  {id:'process',type:'issueReceipt',scenario:'normal'});
try{
  const sets=await Promise.all(distribution.map(async(count,index)=>{
    const {tenant}=await k.createWorkspace(actor,'Benchmark operator','Benchmark '+index+' '+sample);
    const admin={tenant,actor};
    const requester={tenant,actor:'employee-'+sample};
    await k.join(requester.actor,'Benchmark requester',(await k.invite(admin,'initiator')).code);
    for(const step of middle){
      const name='Check '+step.type;
      await k.saveDraft(admin,name,{nodes:[{id:'s',type:'start'},step,{id:'end',type:'end',outcome:'Checked'}],
        edges:[{from:'s',to:'process'},{from:'process',to:'end'}]});
      await k.publish(admin,name,1);
    }
    return {admin,requester,count,ids:new Set<string>(),submitted:0,finished:0};
  }));
  const overall=performance.now(),waveTimes:number[]=[];
  let waves=0;
  do{
    waves++;
    for(const group of sets)group.finished=0;
    const began=performance.now();
    await Promise.all(sets.map(async group=>{
      await Promise.all(Array.from({length:4},async()=>{
        while(group.submitted<group.count*waves){
          const key=String(++group.submitted),start=performance.now();
          const run=await k.start(group.requester,'Check '+middle[(Number(key)-1)%middle.length].type,1,key);
          latencies.push(performance.now()-start);group.ids.add(run);
          if(soak && Number(key)%11===0)assert.equal(await k.start(group.requester,'Check '+middle[(Number(key)-1)%middle.length].type,1,key),run);
        }
      }));
      assert.equal(group.ids.size,group.count*waves);
    }));
    while(sets.some(g=>!g.finished)){
      if(performance.now()-began>120000)throw Error('Worker did not finish the benchmark within two minutes.');
      await Promise.all(sets.filter(g=>!g.finished).map(async group=>{
        const {runs}=await k.requests(group.requester);
        assert.equal(runs.length,group.count*waves);
        assert.ok(runs.every(r=>group.ids.has(r.run)));
        if(mixed){
          for(const r of runs.filter(r=>r.state==='waiting'&&(r.kind==='approval'||r.kind==='humanTask')))
            await k.complete(group.admin,r.run,'process',r.kind==='approval'?'approved':undefined);
        }
        if(runs.every(r=>r.outcome==='Checked'))group.finished=Math.round(performance.now()-began);
      }));
      if(sets.some(g=>!g.finished))await wait(100);
    }
    waveTimes.push(Math.max(...sets.map(g=>g.finished)));
    if(soak && performance.now()-overall<durationMs)await wait(2000);
  }while(soak && performance.now()-overall<durationMs);
  const total=latencies.length,last=performance.now()-overall;
  if(mixed)for(const set of sets){
    const receipts=await k.deliveries(set.admin);
    assert.equal(receipts.length,set.count*waves/4);assert.ok(receipts.every(r=>r.state==='confirmed'));
    assert.equal(new Set(receipts.map(r=>r.receipt)).size,receipts.length);
  }
  console.log(JSON.stringify({waves,elapsedMs:Math.round(last),waveP95Ms:percentile(waveTimes,0.95),slowestWaveMs:Math.max(...waveTimes),workflowTypes:middle.map(s=>s.type),submissions:total,clientsPerTenant:4,submitP50Ms:percentile(latencies,0.5),
    submitP95Ms:percentile(latencies,0.95),observedRunsPerSecond:Number((total/(last/1000)).toFixed(1)),
    workspaces:sets.map(g=>({runs:g.count*waves,allCompletedMs:g.finished}))}));
}finally{await pool.end();}
