import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,startChecklist} from '../scripts/fixture.ts';

test('manager pages search and order the whole workspace while bounding task details and independent queues',async t=>{
  const f=await fixture();t.after(f.close);
  await startChecklist(f);
  while(await f.kernel.advance(f.as('local-worker'))){}
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'supervisor','manager')",[f.tenant]);
  await f.owner.query(`WITH seeded AS(
    INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state,subject,priority)
    SELECT $1,gen_random_uuid(),'handoff',1,'requester','mgr-'||i,'verify','waiting','Item '||i,
      CASE WHEN i=900 THEN 3 ELSE 1 END FROM generate_series(1,1000) i RETURNING tenant,run,node,subject)
    INSERT INTO kernel.tasks(tenant,run,node,assignee,instructions)
    SELECT tenant,run,node,'technician','Receive '||subject FROM seeded`,[f.tenant]);
  await f.owner.query(`WITH seeded AS(
    INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state)
    SELECT $1,gen_random_uuid(),'handoff',1,'requester','approval-'||i,'verify','waiting' FROM generate_series(1,12) i RETURNING tenant,run,node)
    INSERT INTO kernel.tasks(tenant,run,node,kind,assignee,instructions)
    SELECT tenant,run,node,'approval','supervisor','Review assignment' FROM seeded`,[f.tenant]);
  await f.owner.query(`INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state)
    SELECT $1,gen_random_uuid(),'handoff',1,'requester','system-'||i,'verify','waiting' FROM generate_series(1,13) i`,[f.tenant]);
  const q={term:'',service:'',owner:'',state:'',assignmentPage:0,approvalPage:0,systemPage:0};
  const read=(patch:Partial<typeof q>={})=>f.kernel.operationsPage(f.as('supervisor'),{...q,...patch});
  const first=await read();
  assert.equal(first.total,1013);assert.equal(first.queues.assignments.rows.length,10);
  assert.equal(first.queues.assignments.rows[0].subject,'Item 900');
  assert.equal(first.owners.find((p:{id:string})=>p.id==='technician').count,1001);
  const durations:number[]=[];let largest=0;
  for(let page=0;page<20;page++){
    const start=performance.now(),sample=await read({assignmentPage:page});
    durations.push(performance.now()-start);largest=Math.max(largest,Buffer.byteLength(JSON.stringify(sample)));
    assert.equal(sample.queues.assignments.rows.length,10);
  }
  durations.sort((a,b)=>a-b);
  assert.ok(largest<100_000);
  t.diagnostic('20 manager pages: p50 '+durations[9].toFixed(1)+' ms, p95 '+durations[18].toFixed(1)+' ms, largest '+largest+' bytes.');
  const row=first.queues.assignments.rows[0];
  assert.equal(row.answers,null);
  const filtered=await read({term:row.run.toUpperCase(),owner:'technician',service:'handoff',assignmentPage:100});
  assert.equal(filtered.queues.assignments.total,1);assert.equal(filtered.queues.assignments.page,0);
  assert.equal(filtered.queues.assignments.rows[0].run,row.run);
  const last=await read({assignmentPage:999,approvalPage:99,systemPage:99});
  assert.equal(last.queues.assignments.rows.length,3);
  assert.equal(last.queues.approvals.total,12);assert.equal(last.queues.approvals.rows.length,2);
  assert.equal(last.queues.systems.total,13);assert.equal(last.queues.systems.rows.length,3);
  for(const [section,field] of [['approvals','approvalTerm'],['systems','systemTerm']] as const){
    const target=last.queues[section].rows.at(-1).run;
    const linked=await f.kernel.operationsPage(f.as('supervisor'),{...q,[field]:target.toUpperCase()});
    assert.deepEqual(linked.queues[section].rows.map((r:{run:string})=>r.run),[target]);
    assert.equal(linked.queues.assignments.total,1013);
  }
  const approvals=await read({state:'approval',owner:'supervisor'});assert.equal(approvals.queues.assignments.total,12);
  assert.equal((await read({term:'no such item'})).queues.assignments.total,0);
  assert.equal((await read({state:'reply'})).queues.assignments.total,0);
  await assert.rejects(f.kernel.operationsPage(f.as('technician'),q),/denied/);
  t.diagnostic('1,013 open assignments. First manager response '+Buffer.byteLength(JSON.stringify(first))+' bytes.');
});
