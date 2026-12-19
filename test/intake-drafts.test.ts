import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture,checklist } from '../scripts/fixture.ts';

async function setup(t:{after:(fn:()=>Promise<unknown>)=>void}) {
  const f=await fixture(); t.after(()=>f.close());
  const graph={...checklist,nodes:checklist.nodes.map(n=>n.type==='start'?{...n,questions:[{id:'location',label:'Where?',required:true}]}:n)};
  await f.kernel.saveDraft(f.as('designer'),'Repair',graph);
  await f.kernel.publish(f.as('designer'),'Repair',1);
  const who=f.as('requester'),id=randomUUID();
  await f.kernel.createRequestDraft(who,id,'Repair',1);
  return {...f,who,id,graph};
}
test('partial drafts save answers and files privately, replay acknowledgements and submit once on their pinned publication',async t=>{
  const {kernel:k,as,who,id,owner,tenant,graph}=await setup(t);
  await owner.query("INSERT INTO kernel.memberships VALUES($1,'neighbor','initiator')",[tenant]);
  const file={id:randomUUID(),name:'room.txt',data:Buffer.from('Room 12').toString('base64')};
  const change=randomUUID();
  await k.saveRequestDraft(who,id,1,change,{location:' '},[file]);
  await k.saveRequestDraft(who,id,1,change,{location:' '},[file]);
  await assert.rejects(k.saveRequestDraft(who,id,1,change,{location:'different'},[file]),/changed/);
  await assert.rejects(k.saveRequestDraft(who,id,1,change,{location:' '},[]),/changed/);
  await assert.rejects(k.submitRequestDraft(who,id,2),/required question/);
  await assert.rejects(k.saveRequestDraft(who,id,1,randomUUID(),{}),/changed/);
  await assert.rejects(k.discardRequestDraft(who,id,1),/changed/);
  await assert.rejects(k.saveRequestDraft(who,id,2,randomUUID(),{location:'changed'},[{...file,name:'wrong.exe'}]),/matching extension/);
  const saved=(await k.requestDraft(who,id)).draft!;
  assert.equal(saved.answers.location,' ');assert.equal(saved.files[0].name,file.name);assert.equal(saved.revision,2);
  assert.deepEqual((await k.requests(as('neighbor'))).drafts,[]);
  await assert.rejects(k.requestDraft(as('neighbor'),id),/unavailable/);
  await assert.rejects(k.saveRequestDraft(as('neighbor'),id,2,randomUUID(),{}),/unavailable/);
  await assert.rejects(k.requestDraft(as('technician'),id),/denied/);
  const other=await k.createWorkspace(who.actor,'Requester','Separate');
  await assert.rejects(k.requestDraft({actor:who.actor,tenant:other.tenant},id),/unavailable/);
  assert.deepEqual((await k.requests(who)).runs,[]);
  await k.saveDraft(as('designer'),'Repair',{...graph,nodes:checklist.nodes},1);await k.publish(as('designer'),'Repair',2);
  const newer=(await k.requestDraft(who,id)).draft!;
  assert.equal(newer.current_version,2);assert.equal(newer.questions[0].label,'Where?');
  await k.saveRequestDraft(who,id,2,randomUUID(),{location:' Room 12 '});
  const [a,b]=await Promise.all([k.submitRequestDraft(who,id,3),k.submitRequestDraft(who,id,3)]);
  assert.equal(a.run,b.run);assert.deepEqual(await k.requestDraft(who,id),a);
  const result=await k.requests(who);
  assert.equal(result.drafts.length,0);assert.equal(result.runs.length,1);
  assert.equal((await k.requestDetail(who,a.run)).version,1);
  assert.equal((await k.getFile(who,a.run,'initiator',file.id)).bytes.toString(),'Room 12');
  assert.equal((await k.inspect(as('designer'),a.run)).history.filter(e=>e.event==='run.started').length,1);
});
test('a new self-approval blocks draft submission and discarding removes its files',async t=>{
  const {kernel:k,as,who,id,owner,tenant,graph}=await setup(t);
  await owner.query("INSERT INTO kernel.memberships VALUES($1,'requester','manager')",[tenant]);
  await k.saveRequestDraft(who,id,1,randomUUID(),{location:'Desk'},[{id:randomUUID(),name:'a.txt',data:'YQ=='}]);
  await k.saveDraft(as('designer'),'Repair',{...graph,nodes:graph.nodes.map(n=>n.type==='humanTask'?
    {id:n.id,type:'approval',assignee:who.actor,instructions:'Review',onReject:'Declined'}:n)},1);
  await k.publish(as('designer'),'Repair',2);
  await assert.rejects(k.submitRequestDraft(who,id,2),/no longer available/);
  await k.discardRequestDraft(who,id,2);
  await assert.rejects(k.requestDraft(who,id),/unavailable/);
  assert.equal((await owner.query('SELECT 1 FROM kernel.intake_draft_files WHERE tenant=$1 AND draft=$2',[tenant,id])).rowCount,0);
});

test('draft file downloads belong to the requester, workspace and reviewed revision',async t=>{
  const {kernel:k,as,who,id,owner,tenant}=await setup(t);
  const file={id:randomUUID(),name:'room.txt',data:Buffer.from('Room 12').toString('base64')};
  await k.saveRequestDraft(who,id,1,randomUUID(),{location:'Office'},[file]);
  assert.equal((await k.requestDraftFile(who,id,2,file.id)).bytes.toString(),'Room 12');
  await owner.query("INSERT INTO kernel.memberships VALUES($1,'neighbor','initiator')",[tenant]);
  await assert.rejects(k.requestDraftFile(as('neighbor'),id,2,file.id),/unavailable/);
  await assert.rejects(k.requestDraftFile(as('technician'),id,2,file.id),/denied/);
  const other=await k.createWorkspace(who.actor,'Requester','Separate');
  await assert.rejects(k.requestDraftFile({tenant:other.tenant,actor:who.actor},id,2,file.id),/unavailable/);
  await k.saveRequestDraft(who,id,2,randomUUID(),{location:'Lab'});
  await assert.rejects(k.requestDraftFile(who,id,2,file.id),/unavailable/);
  await assert.rejects(k.submitRequestDraft(who,id,2),/draft changed/);
  assert.deepEqual((await k.requests(who)).runs,[]);
  await k.submitRequestDraft(who,id,3);
  await assert.rejects(k.requestDraftFile(who,id,3,file.id),/unavailable/);
});

test('portal defaults resolve only visible personal records at draft creation and preserve edits across retries',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('owner','Owner','Prefill');
  const who=(actor:string)=>({tenant,actor}),a=who('owner'),r=who('starter');
  for(const [actor,name,role] of [['starter','Riley','initiator'],['supervisor','Robin','manager'],['other','Peer','initiator']] as const)
    await k.join(actor,name,(await k.invite(a,role)).code);
  await k.setManager(a,r.actor,'supervisor');
  const record=randomUUID();
  await k.saveRecord(a,record,0,'asset','KEY-1','Personal laptop',r.actor,false);
  await k.saveRecord(a,randomUUID(),0,'asset','KEY-2','Shared laptop',null,false);
  const questions=[{id:'name',label:'Employee',required:false,prefill:'requester'},{id:'supervisor',label:'Manager',required:false,prefill:'manager'},
    {id:'device',label:'Device',required:false,kind:'asset',prefill:'assigned'},
    {id:'hidden',label:'Private context',required:false,prefill:'manager',when:{question:'name',equals:'Different person'}}];
  await k.saveDraft(a,'Lookup',{nodes:[{id:'s',type:'start',questions},{id:'e',type:'end',outcome:'Done'}],edges:[{from:'s',to:'e'}]});await k.publish(a,'Lookup',1);
  async function draft(actor:string){
    const id=randomUUID(),user=who(actor);await k.createRequestDraft(user,id,'Lookup',1);
    const result=await k.requestDraft(user,id);assert.ok(result.draft);return result.draft;
  }
  const first=await draft(r.actor);assert.deepEqual(first.answers,{name:'Riley',supervisor:'Robin',device:record});
  assert.deepEqual((await draft('other')).answers,{name:'Peer'});
  await k.saveRequestDraft(r,first.id,first.revision,randomUUID(),{name:'Alternate contact'},undefined);
  await k.createRequestDraft(r,first.id,'Lookup',1);
  const reopened=await k.requestDraft(r,first.id);assert.deepEqual(reopened.draft?.answers,{name:'Alternate contact'});
  await k.saveRecord(a,randomUUID(),0,'asset','KEY-3','Second laptop',r.actor,false);
  assert.deepEqual((await draft(r.actor)).answers,{name:'Riley',supervisor:'Robin'});
});
