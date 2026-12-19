import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,checklist} from '../scripts/fixture.ts';
import {collectAnswers,type Question} from '../src/intake.ts';

test('conditional fields validate visible choices and dates and discard hidden answers',()=>{
  const q:Question[]=[{id:'type',label:'Type',kind:'choice',required:true,options:['Permanent','Temporary']},
    {id:'expires',label:'Expires',kind:'date',required:true,when:{question:'type',equals:'Temporary'}}];
  assert.equal(collectAnswers(q,{type:'Permanent',expires:'invalid'}).length,1);
  assert.throws(()=>collectAnswers(q,{type:'Temporary',expires:'2025-02-30'}),/valid date/);
  assert.throws(()=>collectAnswers(q,{type:'Other'}),/listed answer/);
  assert.equal(collectAnswers(q,{type:'Temporary',expires:'2028-02-29'}).length,2);
});

test('service visibility, draft eligibility, searchable records, immutable snapshots and scoped audit exports',async t=>{
  const f=await fixture(),k=f.kernel;t.after(f.close);
  const {tenant}=await k.createWorkspace('admin','Administrator','Directory');
  const who=(actor:string)=>({tenant,actor}),a=who('admin');
  for(const actor of ['riley','other'])await k.join(actor,actor,(await k.invite(a,'initiator')).code);
  const r=who('riley'),other=who('other'),team=await k.createUnit(a,'team','Studio');
  const id=randomUUID();await k.saveRecord(a,id,0,'asset','KEY-104','Studio keyboard','riley',false);
  assert.equal((await k.searchWork(other,'initiator','KEY-104')).length,0);
  assert.equal((await k.searchWork(r,'initiator','KEY-104'))[0].target,id);
  await assert.rejects(k.generalRequest(other,randomUUID(),'Repair','A key sticks',id,[],'asset'),/available record/);
  const savedId=randomUUID(),partial={subject:'Pickup',details:'',context:id};
  await k.generalDraft(r,savedId,'asset',partial,[]);await k.generalDraft(r,savedId,'asset',partial,[]);
  const saved=await k.requestDraft(r,savedId);assert.equal(saved.draft?.request_type,'asset');
  assert.equal(saved.draft?.questions.find(q=>q.id==='context')?.kind,'asset');
  await assert.rejects(k.requestDraft(other,savedId),/unavailable/);await assert.rejects(k.submitRequestDraft(r,savedId,2),/required/);
  await k.saveRequestDraft(r,savedId,2,randomUUID(),{...partial,details:'Collect keyboard'},[]);
  const submitted=await k.submitRequestDraft(r,savedId,3);assert.equal((await k.requestDetail(r,submitted.run)).request_type,'asset');
  assert.equal((await k.submitRequestDraft(r,savedId,3)).run,submitted.run);
  const key=randomUUID(),run=(await k.generalRequest(r,key,'Repair','A key sticks',id,[],'asset')).run;
  await k.saveRecord(a,id,1,'asset','KEY-104','New title','other',true);
  assert.equal((await k.generalRequest(r,key,'Repair','A key sticks',id,[],'asset')).run,run);
  assert.equal((await k.requestDetail(r,run)).answers.at(-1)?.display,'KEY-104 · Studio keyboard');
  assert.equal((await k.searchWork(other,'initiator','Repair')).length,0);
  assert.equal((await k.searchWork(r,'initiator','Repair'))[0].target,run);
  await assert.rejects(k.generalRequest(r,key,'Repair','A key sticks',id,[],'place'),/request type/);
  const graph={...checklist,nodes:checklist.nodes.map(n=>n.type==='humanTask'?{...n,assignee:'admin'}:n)};
  await k.saveDraft(a,'Studio service',graph);await k.publish(a,'Studio service',1);
  const service=(await k.catalogSettings(a)).find(s=>s.definition==='Studio service');
  await k.setCatalog(a,service.id,1,false,team.id,'Weekdays',null);
  assert.equal((await k.searchWork(r,'initiator','Studio service')).length,0);
  await k.setTeamMember(a,team.id,r.actor,true);
  assert.equal((await k.requests(r)).services[0].hours,'Weekdays');
  const draft=randomUUID();await k.createRequestDraft(r,draft,'Studio service',1);
  await k.setCatalog(a,service.id,2,true,team.id,'Weekdays',null);
  assert.equal((await k.publicationImpact(a,'Studio service',1)).eligible,0);
  await assert.rejects(k.submitRequestDraft(r,draft,1),/available/);
  await assert.rejects(k.start(r,'Studio service',1,'rerun'),/available/);
  await k.setCatalog(a,service.id,3,false,team.id,'Weekdays',null);
  assert.ok((await k.submitRequestDraft(r,draft,1)).run);
  await assert.rejects(k.auditPage(other,run,null,true),/denied/);
  const page=await k.auditPage(a,run,null,true);assert.ok(page.rows.length>0 && page.rows.every(e=>e.run===run));
  assert.equal((await k.auditPage(a,'audit.exported',null)).rows.length,1);
  const before=(await k.requests(r)).runs.find(item=>item.run===run).updated_at;
  const views=await Promise.all([k.inspect(a,run),k.inspect(a,run)]);
  assert.deepEqual(views[0].history,views[1].history);
  assert.equal((await k.auditPage(a,'audit.execution_viewed',null)).rows.length,1);
  assert.ok((await k.auditPage(a,'audit.page_viewed',null)).rows.length);
  assert.deepEqual((await k.requests(r)).runs.find(item=>item.run===run).updated_at,before);
});

test('bulk directory imports preview, reject conflicting batches atomically and deduplicate concurrent retries',async t=>{
  const f=await fixture(),k=f.kernel;t.after(f.close);
  const {tenant}=await k.createWorkspace('admin','Administrator','Imported directory');
  const a={tenant,actor:'admin'},visitor={tenant,actor:'reader'};
  await k.join(visitor.actor,'Requester',(await k.invite(a,'initiator')).code);
  const shared={kind:'asset',reference:'A-1',title:'Spare keyboard',archived:false,custodian:null};
  const privatePlace={kind:'place',reference:'P-1',title:'Office',archived:false,custodian:'admin'};
  const file={format:'nouniq.directory.v1',records:[shared,privatePlace]};
  assert.deepEqual(await k.importDirectory(a,file,false),{created:2,existing:0});
  assert.deepEqual(await k.directory(a,'designer'),[]);
  await assert.rejects(k.importDirectory(visitor,file,true),/denied/);
  const pair=await Promise.all([k.importDirectory(a,file,true),k.importDirectory(a,file,true)]);
  assert.deepEqual(pair.map(r=>r.created).sort(),[0,2]);
  assert.deepEqual((await k.directory(visitor,'initiator')).map(r=>r.reference),['A-1']);
  const added={...shared,reference:'A-0'};
  await assert.rejects(k.importDirectory(a,{...file,records:[added,{...privatePlace,title:'Different'}]},true),/Row 2.*different settings/);
  await assert.rejects(k.importDirectory(a,{...file,records:[added,{...privatePlace,custodian:'absent'}]},true),/Row 2.*custodian/);
  await assert.rejects(k.importDirectory(a,{...file,records:[shared,shared]},true),/duplicate reference/);
  assert.equal((await k.directory(a,'designer')).length,2);
  assert.deepEqual(await k.importDirectory(a,file,false),{created:0,existing:2});
});

test('bulk catalog changes preview exact revisions, protect other tenants and apply all or none',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Admin','Bulk policy'),a={tenant,actor:'admin'};
  for(const name of ['Loaner','Monitor']){
    await k.saveDraft(a,name,{nodes:[{id:'s',type:'start'},{id:'end',type:'end',outcome:'Ready'}],edges:[{from:'s',to:'end'}]});
    await k.publish(a,name,1);
  }
  const rows=await k.catalogSettings(a),ids=rows.map(s=>s.id);
  const preview=await k.bulkCatalog(a,ids,'retire',null,false,'','');
  const first=rows[0];
  await k.setCatalog(a,first.id,first.revision,false,null,'New hours',null);
  await assert.rejects(k.bulkCatalog(a,ids,'retire',null,true,preview.token,'Consolidate'),/Preview/);
  assert.ok((await k.catalogSettings(a)).every(s=>!s.retired));
  await assert.rejects(k.bulkCatalog(a,[ids[0],randomUUID()],'retire',null,false,'',''),/unavailable/);
  const fresh=await k.bulkCatalog(a,ids,'retire',null,false,'','');
  await k.bulkCatalog(a,ids,'retire',null,true,fresh.token,'Consolidate');
  assert.deepEqual((await k.requests(a)).services,[]);
  const restore=await k.bulkCatalog(a,ids,'restore',null,false,'','');
  await k.bulkCatalog(a,ids,'restore',null,true,restore.token,'Services available');
  assert.equal((await k.requests(a)).services.length,2);
});

test('due service reviews follow the published owner team and record a single revision-checked decision',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Admin','Catalog review'),admin={tenant,actor:'admin'};
  const owner={tenant,actor:'lee'},other={tenant,actor:'sam'};
  for(const person of [owner,other])await k.join(person.actor,person.actor,(await k.invite(admin,'provider')).code);
  const team=await k.createUnit(admin,'team','Workplace');
  await k.setTeamMember(admin,team.id,owner.actor,true);
  const graph={nodes:[{id:'s',type:'start',ownerTeam:team.id},{id:'e',type:'end',outcome:'Done'}],edges:[{from:'s',to:'e'}]};
  await k.saveDraft(admin,'Repair',graph);await k.publish(admin,'Repair',1);
  const [initial]=await k.catalogSettings(admin);
  await k.setCatalog(admin,initial.id,initial.revision,false,null,'','2020-01-01');
  const [review]=await k.serviceReviews(owner,'provider');
  assert.equal(review.team,'Workplace');assert.equal(review.definition,'Repair');
  const next={id:review.id,revision:review.revision,version:review.version,next:'2099-01-03',note:'Confirmed the published route and available responders.'};
  assert.deepEqual(await k.serviceReviews(other,'provider'),[]);
  await assert.rejects(k.serviceReviews(other,'provider',next),/unavailable/);
  await assert.rejects(k.serviceReviews(owner,'designer',next),/denied/);
  await assert.rejects(k.serviceReviews(owner,'provider',{...next,next:'2020-01-01'}),/future/);
  await k.setTeamMember(admin,team.id,owner.actor,false);
  await assert.rejects(k.serviceReviews(owner,'provider',next),/unavailable/);
  await k.setTeamMember(admin,team.id,owner.actor,true);
  await Promise.all([k.serviceReviews(owner,'provider',next),k.serviceReviews(owner,'provider',next)]);
  assert.deepEqual(await k.serviceReviews(admin,'designer'),[]);
  assert.equal((await k.catalogSettings(admin))[0].review_on,next.next);
  await assert.rejects(k.serviceReviews(owner,'provider',{...next,note:'A different review'}),/changed/);
  assert.equal((await k.auditPage(admin,'service.recertified',null)).rows.length,1);
});

test('a busy requester can still find a service and their latest matching request',async t=>{
  const f=await fixture();t.after(f.close);
  const {kernel:k,as}=f,requester=as('requester'),designer=as('designer');
  await k.saveDraft(designer,'Meeting room support',checklist);
  await k.publish(designer,'Meeting room support',1);
  const requests=[];
  for(let i=0;i<14;i++)requests.push(await k.start(requester,'Meeting room support',1,randomUUID()));
  for(const term of ['Meeting room support','room']){
    const results=await k.searchWork(requester,'initiator',term);
    assert.equal(results.length,12);
    assert.equal(results[0].kind,'Service');
    assert.deepEqual(results.slice(1).map(x=>x.target),requests.slice(-11).reverse());
  }
});
