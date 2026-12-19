import assert from 'node:assert/strict';
import test from 'node:test';
import {fixture,startChecklist} from '../scripts/fixture.ts';

test('requester pages, links and intake suggestions cover the whole permission-scoped history',async t=>{
  const f=await fixture();t.after(f.close);
  await startChecklist(f);
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'neighbor','initiator')",[f.tenant]);
  await f.owner.query(`INSERT INTO kernel.runs(tenant,run,definition,version,started_by,command,node,state,outcome,subject,queued_at)
    SELECT $1,gen_random_uuid(),'handoff',1,'requester','request-page-'||i,'verify',
      CASE WHEN i%2=0 THEN 'completed' ELSE 'waiting' END,CASE WHEN i%2=0 THEN 'Work delivered' END,
      'Request number '||i,now()-i*interval '1 second' FROM generate_series(1,1000) i`,[f.tenant]);
  const who=f.as('requester'),q={page:0,status:'all',term:'',anchor:''};
  const read=(options:Partial<typeof q>={})=>f.kernel.requestPage(who,{...q,...options});
  const first=await read(),last=await read({page:999});
  assert.deepEqual([first.total,first.matched,first.open,first.runs.length],[1001,1001,501,10]);
  assert.equal(last.page,100);assert.equal(last.runs.length,1);
  const target=last.runs[0].run;
  assert.equal((await read({anchor:target})).page,100);
  assert.equal((await read({term:target.toUpperCase()})).matched,1);
  const closed=await read({status:'closed',term:'WORK DELIVERED'});
  assert.equal(closed.matched,500);assert.ok(closed.runs.every((r:{state:string})=>r.state==='completed'));
  const other=f.as('neighbor');
  assert.equal((await f.kernel.requestPage(other,{...q,anchor:target})).total,0);
  assert.deepEqual(await f.kernel.similarRequests(other,'Request number 999','','handoff'),[]);
  const matches=await f.kernel.similarRequests(who,'  REQUEST   NUMBER 999 ','','');
  assert.equal(matches.length,1);assert.equal(matches[0].subject,'Request number 999');
  assert.equal((await f.kernel.similarRequests(who,'','','handoff')).length,5);
  assert.deepEqual(await f.kernel.similarRequests(who,'Request number 1000','',''),[]);
  assert.equal((await read({term:'No such request'})).matched,0);
  await assert.rejects(f.kernel.requestPage(f.as('technician'),q),/denied/);
  t.diagnostic('1,001 submitted requests. First requester history response '+Buffer.byteLength(JSON.stringify(first))+' bytes.');
});
