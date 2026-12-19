import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/fixture.ts';

function access(assignee:string) {
  return {nodes:[{id:'start',type:'start'},
    {id:'approval',type:'approval',assignee,instructions:'Review access',onReject:'Declined'},
    {id:'end',type:'end',outcome:'Approved'}],
    edges:[{from:'start',to:'approval'},{from:'approval',to:'end'}]};
}
test('publication impact compares requester eligibility and counts pinned runs across versions',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const k=f.kernel, designer=f.as('designer'), requester=f.as('requester');
  await f.owner.query(`INSERT INTO kernel.memberships(tenant,actor,role) VALUES
    ($1,'Alice','manager'),($1,'Alice','initiator'),($1,'Sam','manager'),($1,'Sam','initiator')`,[f.tenant]);
  await k.saveDraft(designer,'Access',access('Alice'));
  assert.deepEqual(await k.publicationImpact(designer,'Access',1),
    {revision:1,published:null,eligible:2,gaining:2,losing:0,openVersions:[]});
  assert.deepEqual(await k.versions(designer,'Access'),[]);
  await k.publish(designer,'Access',1);
  const first=await k.start(requester,'Access',1,'first');
  while(await k.advance(f.as('local-worker'))) {}
  await k.saveDraft(designer,'Access',access('Sam'),1);
  assert.deepEqual(await k.publicationImpact(designer,'Access',2),
    {revision:2,published:1,eligible:2,gaining:1,losing:1,openVersions:[{version:1,runs:1}]});
  await k.publish(designer,'Access',2);
  assert.equal((await k.inspect(designer,first)).version,1);
  await k.start(requester,'Access',2,'second');
  await k.saveDraft(designer,'Access',access('Sam'),2);
  assert.deepEqual((await k.publicationImpact(designer,'Access',3)).openVersions,
    [{version:1,runs:1},{version:2,runs:1}]);
  assert.equal((await k.requests(f.as('Sam'))).services.length,0);
  assert.equal((await k.requests(f.as('Alice'))).services.length,1);
  await assert.rejects(k.publicationImpact(designer,'Access',2),/Stale draft revision/);
  await assert.rejects(k.publicationImpact(requester,'Access',3),/denied/);
  const other=await k.createWorkspace('designer','Designer','Separate workspace');
  await assert.rejects(k.publicationImpact({actor:'designer',tenant:other.tenant},'Access',3),/Stale draft revision/);
  await k.saveDraft(designer,'Access',access('technician'),3);
  await assert.rejects(k.publicationImpact(designer,'Access',4),/eligible manager/);
  await assert.rejects(k.publish(designer,'Access',4),/eligible manager/);
});
