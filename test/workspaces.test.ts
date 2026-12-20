import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { fixture } from '../scripts/fixture.ts';
import {validate,type Definition} from '../src/definition.ts';
import {firstGraph,firstWorkflows,isFirst} from '../src/first-workflows.ts';

test('workspace discovery, scoped invitations and one-time redemption are isolated under concurrency', async (t) => {
  const f = await fixture();
  t.after(async () => {
    await f.close();
  });
  const owner = randomUUID(),
    a = randomUUID(),
    b = randomUUID();
  const key = randomUUID();
  const { tenant } = await f.kernel.createWorkspace(owner, 'Owner', 'Service evaluation', key);
  assert.equal(
    (await f.kernel.createWorkspace(owner, 'Owner', 'Service evaluation', key)).tenant,
    tenant
  );
  await assert.rejects(f.kernel.createWorkspace(owner, 'Owner', 'Different', key), /conflicts/);
  const as = (actor: string) => ({ tenant, actor });
  assert.deepEqual(await f.kernel.workspaces(a), []);
  const { code } = await f.kernel.invite(as(owner), 'provider');
  const results = await Promise.allSettled([f.kernel.join(a, 'A', code), f.kernel.join(b, 'B', code)]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const winner = results[0].status === 'fulfilled' ? a : b;
  assert.equal((await f.kernel.join(winner, 'Existing member', code)).tenant, tenant);
  assert.deepEqual((await f.kernel.workspaces(winner))[0].roles, ['provider']);
  await assert.rejects(f.kernel.invite(as(winner), 'manager'), /Access denied/);
  const other = await f.kernel.createWorkspace(b, 'B', 'Independent workspace');
  await assert.rejects(f.kernel.studio({ tenant: other.tenant, actor: owner }), /Access denied/);
  const expired = await f.kernel.invite(as(owner), 'manager');
  await f.owner.query("UPDATE kernel.invites SET expires_at=now()-interval '1 hour' WHERE tenant=$1", [
    tenant,
  ]);
  await assert.rejects(f.kernel.join(winner, 'A', expired.code), /unavailable/);
});

test('an approval pins its decision, checks the current manager, and keeps rejection terminal', async (t) => {
  const f = await fixture();
  t.after(async () => {
    await f.close();
  });
  const k = f.kernel,
    as = f.as;
  await f.owner.query(
    "INSERT INTO kernel.memberships VALUES($1,'reviewer','manager'),($1,'reviewer','initiator')",
    [f.tenant]
  );
  const graph: Definition = {
    nodes: [
      { id: 's', type: 'start' },
      {
        id: 'a',
        type: 'approval',
        assignee: 'reviewer',
        instructions: 'Review',
        onReject: 'Access declined',
      },
      { id: 'e', type: 'end', outcome: 'Granted' },
    ],
    edges: [
      { from: 's', to: 'a' },
      { from: 'a', to: 'e' },
    ],
  };
  await k.saveDraft(as('designer'), 'Access', graph);
  await k.publish(as('designer'), 'Access', 1);
  await assert.rejects(k.start(as('reviewer'), 'Access', 1, 'self'), /different person/);
  const run = await k.start(as('requester'), 'Access', 1, 'new');
  while (await k.advance(as('local-worker'))) {}
  await assert.rejects(k.complete(as('technician'), run, 'a'), /unavailable/);
  await f.owner.query(
    "DELETE FROM kernel.memberships WHERE tenant=$1 AND actor='reviewer' AND role='manager'",
    [f.tenant]
  );
  await assert.rejects(k.complete(as('reviewer'), run, 'a', 'approved'), /Access denied/);
  await f.owner.query("INSERT INTO kernel.memberships VALUES($1,'reviewer','manager')", [f.tenant]);
  assert.equal(await k.complete(as('reviewer'), run, 'a', 'rejected'), true);
  assert.equal(await k.complete(as('reviewer'), run, 'a', 'rejected'), false);
  await assert.rejects(k.complete(as('reviewer'), run, 'a', 'approved'), /already recorded/);
  assert.equal(await k.advance(as('local-worker')), false);
  const done = await k.inspect(as('designer'), run);
  assert.equal(done.state, 'rejected');
  assert.equal(done.outcome, 'Access declined');
  assert.deepEqual(
    done.history.slice(-2).map((e) => e.event),
    ['approval.requested', 'approval.rejected']
  );
});

test('invitations support scoped review, revocation and one serialized redemption outcome',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const a={tenant:(await k.createWorkspace('root','Administrator','Invitations')).tenant,actor:'root'};
  const other={tenant:(await k.createWorkspace('root','Administrator','Other invitations')).tenant,actor:'root'};
  const member={tenant:a.tenant,actor:'employee'};
  const granted=await k.invite(a,'initiator');await k.join(member.actor,'Employee',granted.code);
  const queued=await k.invite(a,'provider');
  assert.equal((await k.invitations(a,0)).rows.find(r=>r.id===queued.id)?.status,'Pending');
  assert.equal((await k.invitations(other,0)).rows.length,0);
  await assert.rejects(k.revokeInvitation(other,queued.id),/unavailable/);
  await assert.rejects(k.revokeInvitation(member,queued.id),/denied/);
  await assert.rejects(k.invitations(member,0),/denied/);
  await assert.rejects(k.revokeInvitation(a,granted.id),/pending/);
  assert.deepEqual(await k.revokeInvitation(a,queued.id),{changed:true});
  assert.deepEqual(await k.revokeInvitation(a,queued.id),{changed:false});
  await assert.rejects(k.join('late','Late entrant',queued.code),/unavailable/);
  const raced=await k.invite(a,'manager');
  const attempts=await Promise.allSettled([k.revokeInvitation(a,raced.id),k.join('racing','Participant',raced.code)]);
  assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1);
  const history=await k.auditPage(a,'invitation.',null);
  assert.ok(history.rows.some(r=>r.event==='invitation.redeemed'));
  assert.ok(!JSON.stringify(history).includes(queued.code));
  assert.ok(!JSON.stringify(await k.invitations(a,0)).includes(queued.code));
});

test('a new workspace starts with the workflows that its maker picked, and the same key never makes them twice',async t=>{
  const f=await fixture();t.after(()=>f.close());
  const actor=randomUUID(),key=randomUUID(),pick=['laptop','repair'];
  const {tenant}=await f.kernel.createWorkspace(actor,'Maker','First day',key,pick),me={tenant,actor};
  const again=await Promise.all([f.kernel.createWorkspace(actor,'Maker','First day',key,pick),f.kernel.createWorkspace(actor,'Maker','First day',key,pick)]);
  assert.deepEqual(again.map(x=>x.tenant),[tenant,tenant]);
  const live=(await f.owner.query('SELECT definition,version FROM kernel.versions WHERE tenant=$1 ORDER BY definition',[tenant])).rows;
  assert.deepEqual(live,[{definition:'A laptop or phone',version:1},{definition:'A repair in a room',version:1}]);
  assert.equal((await f.owner.query("SELECT count(*)::int AS n FROM kernel.events WHERE tenant=$1 AND event='version.published'",[tenant])).rows[0].n,2);
  const run=await f.kernel.start(me,'A repair in a room',1,randomUUID(),{where:'Room 4B',what:'The light is dark'});
  while(await f.kernel.advance({tenant,actor:'local-worker'})){}
  assert.deepEqual((await f.kernel.assigned(me)).map((x:{run:string})=>x.run),[run]);
  assert.equal(isFirst(['laptop','laptop']),false);assert.equal(isFirst(['rocket']),false);assert.equal(isFirst('laptop'),false);assert.equal(isFirst([]),true);
  for(const x of firstWorkflows)assert.doesNotThrow(()=>validate(firstGraph(x,actor)),x.name);
});
