import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';
import type {NounField} from '../src/noun-records.ts';

test('workspace schemas, scoped relationships, indexed discovery and request snapshots survive compatible upgrades',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Admin','Research'),admin={tenant,actor:'admin'};
  const otherTenant=(await k.createWorkspace('admin','Admin','Other')).tenant,other={tenant:otherTenant,actor:'admin'},reader={tenant,actor:'reader'};
  await k.join(reader.actor,'Reader',(await k.invite(admin,'initiator')).code);
  const type=randomUUID(),asset=randomUUID(),id=randomUUID();
  await k.saveRecord(admin,asset,0,'asset','M-001','Private microscope','admin',false);
  const fields:NounField[]=[{key:'f1',label:'Research area',kind:'text',required:true},{key:'f2',label:'Instrument',kind:'relation',target:'asset',required:false}];
  await k.saveNounType(admin,type,0,'Study',fields);
  await assert.rejects(k.saveNounType(reader,type,1,'Changed',fields),/denied/);
  const input={id,type,revision:0,version:1,title:'Field survey',reference:'ST-7',custodian:null,archived:false,values:{f1:'estuary',f2:asset}};
  await assert.rejects(k.saveNounRecord(other,input),/record type/);
  await assert.rejects(k.saveNounRecord(admin,{...input,values:{f1:'estuary',f2:randomUUID()}}),/related record/);
  await k.saveNounRecord(admin,input);
  assert.equal((await k.noun(admin,'designer',id)).links[0].title,'Private microscope');
  const visible=await k.noun(reader,'initiator',id);assert.equal(visible.properties.f1,'estuary');assert.deepEqual(visible.links,[]);
  assert.ok(!JSON.stringify(visible).includes(asset));
  assert.deepEqual((await k.searchWork(reader,'initiator','estuary')).map(r=>r.target),[id]);
  const draft=randomUUID();await k.generalDraft(reader,draft,'custom',{subject:'Review survey',details:'Check completeness',context:id},[]);
  const run=(await k.submitRequestDraft(reader,draft,2)).run;
  assert.equal((await k.requestDetail(reader,run)).answers.find(a=>a.id==='context')?.display,'ST-7 · Field survey');
  await assert.rejects(k.saveNounType(admin,type,1,'Study',[fields[0]]),/Keep existing/);
  await assert.rejects(k.saveNounType(admin,type,1,'Study',[...fields,{key:'f3',label:'Reviewed',kind:'date',required:true}]),/optional/);
  const updated:NounField[]=[...fields,{key:'f3',label:'Reviewed',kind:'date',required:false}];
  const concurrent=await Promise.allSettled([k.saveNounType(admin,type,1,'Study',updated),k.saveNounType(admin,type,1,'Study',updated)]);
  assert.equal(concurrent.filter(r=>r.status==='fulfilled').length,1);
  assert.deepEqual((await k.nounTypeVersions(admin,type)).map(s=>s.version),[2,1]);
  assert.deepEqual(await k.nounTypeVersions(other,type),[]);await assert.rejects(k.nounTypeVersions(reader,type),/denied/);
  assert.equal((await k.noun(reader,'initiator',id)).version,1);
  await assert.rejects(k.saveNounRecord(admin,{...input,revision:1}),/current version/);
  await assert.rejects(k.saveNounRecord(admin,{...input,revision:1,version:2,values:{...input.values,f3:'2027-02-31'}}),/valid date/);
  await k.saveNounRecord(admin,{...input,revision:1,version:2,custodian:'admin',values:{...input.values,f3:'2027-02-28'}});
  assert.equal((await k.noun(admin,'designer',id)).version,2);
  await assert.rejects(k.noun(reader,'initiator',id),/unavailable/);
  assert.deepEqual(await k.searchWork(reader,'initiator','estuary'),[]);
  await assert.rejects(k.generalRequest(reader,randomUUID(),'Another','Review',id,[],'custom'),/available record/);
  assert.deepEqual(await k.searchWork(other,'initiator','estuary'),[]);
  await assert.rejects(k.noun(other,'designer',id),/unavailable/);
  assert.equal((await k.requestDetail(reader,run)).answers.find(a=>a.id==='context')?.display,'ST-7 · Field survey');
});

test('restricting fields retroactively removes their labels, links and matches, and audits administrator reads',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Admin','People operations'),admin={tenant,actor:'admin'},reader={tenant,actor:'reader'};
  await k.join(reader.actor,'Reader',(await k.invite(admin,'initiator')).code);
  const type=randomUUID(),id=randomUUID(),asset=randomUUID();
  await k.saveRecord(admin,asset,0,'asset','LT01','Laptop',null,false);
  const fields:NounField[]=[{key:'f1',kind:'text',required:true,label:'Department'},
    {key:'f2',kind:'text',required:false,label:'Review comment'},
    {key:'f3',kind:'relation',required:false,label:'Reserved device',target:'asset'}];
  await k.saveNounType(admin,type,0,'Placement',fields);
  await k.saveNounRecord(admin,{id,type,revision:0,version:1,title:'Transfer',reference:'P-1',custodian:null,
    archived:false,values:{f1:'Engineering',f2:'PrivateMarker',f3:asset}});
  assert.equal((await k.searchWork(reader,'initiator','PrivateMarker')).length,1);
  await k.saveNounType(admin,type,1,'Placement',fields.map((v,i)=>({...v,restricted:i>0})));
  await assert.rejects(k.saveNounType(admin,type,2,'Placement',fields),/Administrator-only/);
  assert.deepEqual(await k.searchWork(reader,'initiator','PrivateMarker'),[]);
  assert.equal((await k.searchWork(reader,'initiator','Engineering')).length,1);
  const row=await k.noun(reader,'initiator',id);
  assert.deepEqual(row.properties,{f1:'Engineering'});assert.deepEqual(row.links,[]);
  assert.doesNotMatch(JSON.stringify(row),/Review comment|Reserved device|PrivateMarker/);
  await assert.rejects(k.noun(reader,'designer',id),/denied/);
  const privileged=await k.noun(admin,'designer',id);
  assert.equal(privileged.properties.f2,'PrivateMarker');assert.equal(privileged.links.length,1);
  const log=await f.owner.query("SELECT cause FROM kernel.events WHERE tenant=$1 AND event='audit.record_viewed'",[tenant]);
  assert.equal(log.rowCount,1);assert.doesNotMatch(JSON.stringify(log.rows),/PrivateMarker/);
});
