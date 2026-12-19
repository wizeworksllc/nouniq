import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,generateKeyPairSync} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {signWorkflow} from '../src/package-trust.ts';
import {readWorkflowPackage,packageReferences,importedChildName,entryKey,importEntries} from '../src/workflow-package.ts';
import {planPackageUpdate} from '../src/package-update.ts';
import type {Definition,Step} from '../src/definition.ts';
import {fixture,checklist} from '../scripts/fixture.ts';
test('workflow packages preserve a published graph, protect existing drafts and check destination role mappings before publication',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel,a=f.as('designer');
  await k.saveDraft(a,'Equipment',checklist);await k.publish(a,'Equipment',1);
  const pkg=await k.exportWorkflow(a,'Equipment',1);
  await assert.rejects(k.exportWorkflow(f.as('requester'),'Equipment',1),/denied/);
  const assignment=packageReferences(pkg)[0].key;
  await assert.rejects(k.importWorkflow(a,'Equipment',pkg,{[assignment]:'technician'}),/already uses/);
  await assert.rejects(k.importWorkflow(a,'Invalid',{...pkg,format:'unknown'}),/Unsupported/);
  const other=await k.createWorkspace('other','Other','Destination'),d={tenant:other.tenant,actor:'other'};
  await assert.rejects(k.importWorkflow(d,'Imported',pkg),/Map each/);
  await assert.rejects(k.importWorkflow(d,'Imported',pkg,{[assignment]:'technician'}),/eligible/);
  const legacy={format:'nouniq.workflow.v1',name:pkg.name,version:pkg.version,graph:pkg.graph};
  assert.equal(await k.importWorkflow(d,'Legacy',legacy),1);
  await assert.rejects(k.publish(d,'Legacy',1),/eligible provider/);
  const code=(await k.invite(d,'provider')).code;
  await k.join('destination technician','Destination technician',code);
  assert.equal(await k.importWorkflow(d,'Imported',pkg,{[assignment]:'destination technician'}),1);
  assert.equal((await k.requests(d)).services.length,0);
  await k.publish(d,'Imported',1);
  assert.equal((await k.auditPage(d,'workflow.imported',null)).rows[0].definition,'Imported');
});

test('a dependency package maps destination roles and teams, imports atomically and preserves child pins and intake',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  async function workspace(label:string){
    const actor=label+' admin',tenant=(await k.createWorkspace(actor,actor,label)).tenant,admin={tenant,actor};
    const provider=label+' provider',manager=label+' manager',team=await k.createUnit(admin,'team','IT');
    for(const [p,role] of [[provider,'provider'],[manager,'manager']] as const)await k.join(p,p,(await k.invite(admin,role)).code);
    await k.setTeamMember(admin,team.id,provider,true);
    return {admin,provider,manager,team};
  }
  const from=await workspace('Source'),to=await workspace('Destination');
  await k.installOnboarding(from.admin,randomUUID(),{name:'Source onboarding',owners:['provider/'+from.provider,'team/'+from.team.id,'provider/'+from.provider],manager:from.manager});
  const bundle=await k.exportWorkflow(from.admin,'Source onboarding',1);
  assert.ok(bundle.format==='nouniq.workflow.v2');assert.equal(bundle.dependencies.length,3);
  assert.throws(()=>readWorkflowPackage({...bundle,dependencies:bundle.dependencies.slice(1)}),/missing/);
  assert.throws(()=>readWorkflowPackage({...bundle,dependencies:[...bundle.dependencies,bundle.dependencies[0]]}),/duplicate/);
  const values=Object.fromEntries(packageReferences(bundle).map(r=>[r.key,r.kind==='team'?to.team.id:r.kind==='provider'?to.provider:to.manager]));
  const name='Destination onboarding';
  await assert.rejects(k.importWorkflow(to.admin,name,bundle,{}),/Map each/);
  await assert.rejects(k.importWorkflow(to.admin,name,bundle,{...values,[JSON.stringify(['team',from.team.id])]:from.team.id}),/eligible/);
  await k.saveDraft(to.admin,name,checklist);
  await assert.rejects(k.importWorkflow(to.admin,name,bundle,values),/already uses/);
  assert.equal((await k.studio(to.admin)).drafts.length,1);
  const fresh='Transferred hire';
  await k.importWorkflow(to.admin,fresh,bundle,values);
  assert.equal((await k.requests(to.admin)).services.length,0);
  await assert.rejects(k.publish(to.admin,fresh,1),/existing published child/);
  for(const [index,child] of bundle.dependencies.entries())await k.publish(to.admin,importedChildName(fresh,child.name,index),1);
  await k.publish(to.admin,fresh,1);
  assert.deepEqual((await k.requests(to.admin)).services.map(s=>s.definition),[fresh]);
  const run=await k.start(to.admin,fresh,1,randomUUID(),{newHire:'Sam',firstDay:'2027-02-01'});
  const worker={tenant:to.admin.tenant,actor:'local-worker'};while(await k.advance(worker)){}
  assert.equal((await k.requestDetail(to.admin,run)).children.length,3);
  const p={tenant:to.admin.tenant,actor:to.provider};
  assert.equal((await k.teamQueue(p)).length,1);
  assert.equal((await k.assigned(p)).length,2);
  assert.deepEqual((await k.assigned(p))[0].answers.map((a:{value:string})=>a.value),['Sam','2027-02-01']);
});

test('signed transfers verify issuer, key, exact graph and destination policy before writing drafts',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel,admin=f.as('designer');
  const origin=f.tenant,dest=(await k.createWorkspace('receiver','Receiver','Destination')).tenant,recipient={actor:'receiver',tenant:dest};
  const folder=await mkdtemp(join(tmpdir(),'nouniq-transfer-')),file=join(folder,'policy.json'),previous=process.env.NOUNIQ_PACKAGE_TRUST;
  t.after(async()=>{if(previous===undefined)delete process.env.NOUNIQ_PACKAGE_TRUST;else process.env.NOUNIQ_PACKAGE_TRUST=previous;await rm(folder,{recursive:true,force:true});});
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const signer={id:'release',privateKey:privateKey.export({type:'pkcs8',format:'pem'}).toString()};
  const trusted=[{issuer:origin,id:'release',publicKey:publicKey.export({type:'spki',format:'pem'}).toString()}];
  async function configure(trust=trusted){await writeFile(file,JSON.stringify({[origin]:{signer},[dest]:{requireSigned:true,trusted:trust}}));}
  await configure();process.env.NOUNIQ_PACKAGE_TRUST=file;
  await k.saveDraft(admin,'Equipment',checklist);await k.publish(admin,'Equipment',1);
  const raw=await k.exportWorkflow(admin,'Equipment',1),signed=await signWorkflow(origin,raw);
  assert.ok(signed.format==='nouniq.signed-workflow.v1');assert.ok(!JSON.stringify(signed).includes('PRIVATE KEY'));
  const mappings={[packageReferences(raw)[0].key]:'receiver'};
  await assert.rejects(k.importWorkflow(recipient,'Imported',raw,mappings),/requires a signed/);
  await assert.rejects(k.importWorkflow(recipient,'Imported',{...signed,content:signed.content.replace('Receipt verified','Different outcome')},mappings),/could not be verified/);
  await assert.rejects(k.importWorkflow(recipient,'Imported',{...signed,keyId:'other'},mappings),/does not trust/);
  await assert.rejects(k.importWorkflow(f.as('requester'),'Imported',signed,mappings),/denied/);
  assert.equal(await k.importWorkflow(recipient,'Imported',signed,mappings),1);
  const audit=(await k.auditPage(recipient,'workflow.imported',null)).rows[0];
  assert.ok(JSON.stringify(audit).includes(origin));
  const nextGraph={...checklist,nodes:checklist.nodes.map(n=>n.type==='end'?{...n,outcome:'Updated handoff'}:n)};
  await k.saveDraft(admin,'Equipment',nextGraph,1);await k.publish(admin,'Equipment',2);
  const next=await signWorkflow(origin,await k.exportWorkflow(admin,'Equipment',2));
  await k.publish(recipient,'Imported',1);
  await assert.rejects(k.importWorkflow(recipient,'Imported',signed,mappings,{apply:false,revision:0}),/newer/);
  const staged=await k.importWorkflow(recipient,'Imported',next,mappings,{apply:false,revision:0});
  assert.ok(typeof staged==='object');assert.equal(staged.edited,false);assert.equal(staged.to,2);
  await assert.rejects(k.importWorkflow(recipient,'Imported',next,mappings,{apply:true,revision:10}),/draft changed/);
  assert.equal(await k.importWorkflow(recipient,'Imported',next,mappings,{apply:true,revision:staged.revision}),2);
  assert.equal((await k.exportWorkflow(recipient,'Imported',1)).graph.nodes.at(-1)?.type,'end');
  assert.ok(JSON.stringify((await k.exportWorkflow(recipient,'Imported',1)).graph).includes('Receipt verified'));
  await k.importWorkflow(recipient,'Customized',signed,mappings);
  await k.saveDraft(recipient,'Customized',nextGraph,1);
  const conflict=await k.importWorkflow(recipient,'Customized',next,mappings,{apply:false,revision:0});
  assert.ok(typeof conflict==='object');assert.equal(conflict.edited,true);
  await assert.rejects(k.importWorkflow(recipient,'Customized',next,mappings,{apply:true,revision:2}),/draft changed/);
  await configure([]);await assert.rejects(k.importWorkflow(recipient,'Revoked',signed,mappings),/does not trust/);
  const priorEvents=(await k.auditPage(admin,'workflow.exported',null)).rows.length;
  await writeFile(file,JSON.stringify({[origin]:{signer:{id:'unavailable',privateKey:'missing'}}}));
  await assert.rejects(k.exportWorkflow(admin,'Equipment',2,true),/signing key/);
  assert.equal((await k.auditPage(admin,'workflow.exported',null)).rows.length,priorEvents);
  await writeFile(file,'{}!');await assert.rejects(k.importWorkflow(recipient,'Malformed policy',raw,mappings),/signing policy/);
});

test('signed bundle updates reconcile local edits, publish atomically and preserve running child pins',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,admin=f.as('designer'),recipient={actor:'operator',tenant:(await k.createWorkspace('operator','Operator','Receiving team')).tenant};
  const folder=await mkdtemp(join(tmpdir(),'nouniq-bundle-')),file=join(folder,'policy.json'),prior=process.env.NOUNIQ_PACKAGE_TRUST;
  t.after(async()=>{if(prior===undefined)delete process.env.NOUNIQ_PACKAGE_TRUST;else process.env.NOUNIQ_PACKAGE_TRUST=prior;await rm(folder,{recursive:true,force:true});});
  const keys=generateKeyPairSync('ed25519'),id='publisher';
  await writeFile(file,JSON.stringify({[f.tenant]:{signer:{id,privateKey:keys.privateKey.export({format:'pem',type:'pkcs8'}).toString()}},
    [recipient.tenant]:{trusted:[{issuer:f.tenant,id,publicKey:keys.publicKey.export({format:'pem',type:'spki'}).toString()}]}}));
  process.env.NOUNIQ_PACKAGE_TRUST=file;
  function graph(nodes:Step[]):Definition{return {nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};}
  const auto=graph([{id:'s',type:'start'},{id:'e',type:'end',outcome:'Done'}]);
  const parent=(first:string,pin:number)=>graph([{id:'s',type:'start'},{id:'branches',type:'children',workflows:[
    {definition:first,version:1},{definition:'Parts',version:pin}]},{id:'e',type:'end',outcome:'Ready'}]);
  for(const [name,body] of [['Parts',checklist],['Retired',auto],['Added',auto],['Equipment kit',parent('Retired',1)]] as const){
    await k.saveDraft(admin,name,body);await k.publish(admin,name,1);
  }
  const root='Kit transfer',original=await k.exportWorkflow(admin,'Equipment kit',1),signed=await signWorkflow(f.tenant,original);
  assert.ok(original.format==='nouniq.workflow.v2');
  const mappings={[packageReferences(original)[0].key]:recipient.actor};
  await k.importWorkflow(recipient,root,signed,mappings);
  const child=importedChildName(root,'Parts',1);
  for(const [index,entry] of original.dependencies.entries())await k.publish(recipient,importedChildName(root,entry.name,index),1);
  await k.publish(recipient,root,1);
  const waiting=await k.start(recipient,root,1,randomUUID()),worker={tenant:recipient.tenant,actor:'local-worker'};
  while(await k.advance(worker)){}
  const originalRun=(await k.requestDetail(recipient,waiting)).children.find(x=>x.definition===child);
  assert.ok(originalRun);
  const next=graph(checklist.nodes.map(n=>n.type==='humanTask'?{...n,instructions:'Check the dock.'}:n.type==='setValue'?{...n,value:'upstream'}:n));
  await k.saveDraft(admin,'Parts',next,1);await k.publish(admin,'Parts',2);
  await k.saveDraft(admin,'Equipment kit',parent('Added',2),1);await k.publish(admin,'Equipment kit',2);
  const release=await k.exportWorkflow(admin,'Equipment kit',2,true);
  const local=(assignee:string)=>graph(checklist.nodes.map(n=>n.type==='humanTask'?{...n,assignee,instructions:'Check the adapter.'}:n.type==='end'?{...n,outcome:'Locally confirmed'}:n));
  await k.saveDraft(recipient,child,local('unavailable'),1);
  const compare=async(choices:Record<string,'local'|'incoming'>={})=>{
    const view=await k.importWorkflow(recipient,root,release,mappings,{apply:false,revision:0,choices});
    assert.ok(typeof view==='object');return view;
  };
  const initial=await compare(),item=initial.items.find(row=>row.name===child)!;
  assert.equal(initial.ready,false);assert.equal(item.conflicts.length,1);
  assert.equal(item.conflicts[0].field,'Steps / verify / instructions');
  assert.deepEqual(initial.retained,[importedChildName(root,'Retired',0)]);
  const choices={[item.conflicts[0].id]:'incoming' as const},review=await compare(choices);
  const apply=(view:typeof review)=>k.importWorkflow(recipient,root,release,mappings,{apply:true,publish:true,revision:view.revision,choices,token:view.token});
  assert.ok(review.ready);await assert.rejects(apply(review),/eligible provider/);
  const created=review.items.find(row=>row.revision===0)!;
  assert.ok(!(await k.studio(recipient)).drafts.some(d=>d.definition===created.name));
  await k.saveDraft(recipient,child,local(recipient.actor),2);
  await assert.rejects(apply(review),/draft changed/);
  const latest=await compare(choices);
  const raced=await Promise.allSettled([apply(latest),apply(latest)]);
  assert.equal(raced.filter(r=>r.status==='fulfilled').length,1);
  const update=await k.exportWorkflow(recipient,root,2);assert.ok(update.format==='nouniq.workflow.v2');
  const upgraded=update.dependencies.find(d=>d.name===child)!;assert.equal(upgraded.version,4);
  assert.ok(JSON.stringify(upgraded.graph).includes('Check the dock.'));
  assert.ok(JSON.stringify(upgraded.graph).includes('Locally confirmed'));
  assert.ok(JSON.stringify(upgraded.graph).includes('upstream'));
  assert.ok(!update.dependencies.some(d=>d.name.includes('Retired')));
  assert.equal((await k.exportWorkflow(recipient,root,1)).version,1);
  await k.complete(recipient,originalRun.run,'verify');while(await k.advance(worker)){}
  assert.equal((await k.inspect(recipient,waiting)).outcome,'Ready');
  assert.equal((await k.inspect(recipient,originalRun.run)).outcome,'Receipt verified');
  const fresh=await k.start(recipient,root,2,randomUUID());while(await k.advance(worker)){}
  const current=(await k.requestDetail(recipient,fresh)).children.find(c=>c.definition===child)!;
  await k.complete(recipient,current.run,'verify');while(await k.advance(worker)){}
  assert.equal((await k.inspect(recipient,current.run)).outcome,'Locally confirmed');
});

test('multiple incoming pins require explicit distinct destinations and independently edited form questions merge',()=>{
  function parent(workflows:{definition:string;version:number}[]):Definition{
    return {nodes:[{id:'s',type:'start'},{id:'c',type:'children',workflows},{id:'e',type:'end',outcome:'Done'}],edges:[{from:'s',to:'c'},{from:'c',to:'e'}]};
  }
  const questions=[{id:'desk',label:'Desk',required:true},{id:'floor',label:'Floor',required:true}];
  const leaf=(version:number,label:string)=>({name:'Part',version,graph:{nodes:[{id:'s',type:'start' as const,questions:[{...questions[0]}, {...questions[1],label}]},
    {id:'e',type:'end' as const,outcome:'Done'}],edges:[{from:'s',to:'e'}]}});
  function bundle(v:number){
    const left=leaf(2*v-1,v===1?'Floor':'Building floor'),right=leaf(2*v,'Floor');
    const branches=['A','B'].map((name,i)=>({name,version:v,graph:parent([{definition:'Part',version:i===0?left.version:right.version}])}));
    return {format:'nouniq.workflow.v2' as const,name:'Root',version:v,dependencies:[left,branches[0],right,branches[1]],
      graph:parent(branches.map(b=>({definition:b.name,version:b.version})))};
  }
  const root='Imported root',old=importEntries(bundle(1),root,{}),newer=bundle(2);
  const members=old.map(e=>({definition:e.name,source_name:e.source.name,source_version:e.source.version,imported_revision:1,
    graph:e.graph,current:structuredClone(e.graph),revision:1,published:true,issuer:'issuer'}));
  const first=members[0],start=first.current.nodes[0];assert.ok(start.type==='start'&&start.questions);
  start.questions[0].label='Local workstation';first.revision=2;
  const preview={apply:false,revision:0};
  const undecided=planPackageUpdate(root,newer,members,{},preview);
  assert.equal(undecided.bindings.length,2);assert.equal(undecided.ready,false);
  const bindings={[entryKey('Part',3)]:first.definition,[entryKey('Part',4)]:members[2].definition};
  assert.throws(()=>planPackageUpdate(root,newer,members,{},{...preview,bindings:{...bindings,[entryKey('Part',4)]:first.definition}}),/distinct/);
  const resolved=planPackageUpdate(root,newer,members,{},{...preview,bindings});
  assert.ok(resolved.ready);assert.equal(resolved.retained.length,0);
  const merged=resolved.items[0].after.nodes[0];assert.ok(merged.type==='start');
  assert.deepEqual(merged.questions?.map(q=>q.label),['Local workstation','Building floor']);
});
