import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';

test('saved views belong to one person, role and workspace, reject stale edits and never cache results',async t=>{
  const f=await fixture(),other=await fixture();
  t.after(async()=>{await f.close();await other.close();});
  const {as,kernel:k}=f,provider=as('technician'),role='provider';
  const input={id:randomUUID(),revision:0,name:'Personal urgent',filters:{filter:'High or urgent',order:'Due soonest',term:'Private phrase',service:''}};
  const [first,repeated]=await Promise.all([k.views(provider,role,input),k.views(provider,role,input)]);
  assert.deepEqual(first,repeated);assert.equal(first.length,1);assert.equal(first[0].revision,1);
  assert.deepEqual(await k.views(as('peer'),role),[]);
  assert.deepEqual(await other.kernel.views(other.as('technician'),role),[]);
  await assert.rejects(k.views(provider,'manager'),/denied/);
  await assert.rejects(k.views(as('peer'),role,{id:input.id,revision:1,remove:true}),/changed/);
  await assert.rejects(k.views(provider,role,{...input,filters:{...input.filters,answers:['hidden']}}),/filters/);
  await assert.rejects(k.views(provider,role,{...input,id:randomUUID(),name:input.name.toUpperCase()}),/different name/);
  const edit={...first[0],filters:{...input.filters,term:'Another term'}};
  await k.views(provider,role,edit);
  await assert.rejects(k.views(provider,role,{...edit,name:'Other'}),/changed/);
  const remove={id:input.id,revision:2,remove:true as const};
  assert.deepEqual(await k.views(provider,role,remove),[]);
  assert.deepEqual(await k.views(provider,role,remove),[]);
  await assert.rejects(k.views(provider,role,input),/changed/);
  const audit=await f.owner.query("SELECT * FROM kernel.events WHERE tenant=$1 AND event LIKE 'view.%'",[f.tenant]);
  assert.equal(audit.rowCount,3);
  for(const value of [input.name,input.filters.term,edit.filters.term])assert.ok(!JSON.stringify(audit.rows).includes(value));
  const cleared=await f.owner.query('SELECT name,filters FROM kernel.saved_views WHERE tenant=$1 AND id=$2',[f.tenant,input.id]);
  assert.deepEqual(cleared.rows,[{name:null,filters:null}]);
});

test('access suspension blocks reloading and editing an existing saved view',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,{tenant}=await k.createWorkspace('owner','Owner','Private queues');
  const admin={tenant,actor:'owner'},p={tenant,actor:'p'};
  await k.join(p.actor,'Person',(await k.invite(admin,'provider')).code);
  const [v]=await k.views(p,'provider',{id:randomUUID(),revision:0,name:'Mine',filters:{filter:'High or urgent',order:'Due soonest',term:'',service:''}});
  await k.changeMemberAccess(admin,p.actor,true,0,'Assignment ended');
  await assert.rejects(k.views(p,'provider'),/denied/);
  await assert.rejects(k.views(p,'provider',{...v,name:'Replacement'}),/denied/);
});
