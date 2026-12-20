import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import pg from 'pg';
import {fixture,checklist} from '../scripts/fixture.ts';
import {Kernel} from '../src/kernel.ts';
import {localAuth} from '../src/auth.ts';
import {exportWorkspace,stageWorkspace,reviewActivation} from '../scripts/workspace-archive.ts';

test('one workspace stages independently with private files, pinned versions, waiting work and consistent audit and mail IDs',async t=>{
  const url=process.env.FIXTURE_DATABASE_URL!,appUrl=process.env.DATABASE_URL!;
  const folder=await mkdtemp(join(tmpdir(),'nouniq-transfer-')),file=join(folder,'workspace.gz');
  const f=await fixture();t.after(async()=>{await f.close();await rm(folder,{recursive:true,force:true});});
  const owner=new pg.Client({connectionString:url});await owner.connect();t.after(()=>owner.end());
  const actor='archive-'+randomUUID(),{tenant}=await f.kernel.createWorkspace(actor,'Archive owner','Workspace transfer');
  const who={tenant,actor},worker={tenant,actor:'local-worker'},k=f.kernel;
  const committee={name:'Review board',id:randomUUID(),revision:0,members:[actor]};
  await k.saveApprovalGroup(who,committee);
  const forecast={name:'Heavy demand',id:randomUUID(),revision:0,filters:{minutes:'50',productive:'75',growth:'10',extra:'2',include:'true'}};
  await k.views(who,'forecast',forecast);
  const graph={...checklist,nodes:checklist.nodes.map(n=>n.type==='humanTask'?{...n,assignee:actor}:n)};
  await k.saveDraft(who,'Hand over equipment',graph);await k.publish(who,'Hand over equipment',1);
  const notice=await k.publishNotice(who,{id:randomUUID(),revision:0,kind:'guide',state:'published',definition:'Hand over equipment',
    title:'At pickup',body:'Bring identification.',starts_at:null,ends_at:null});
  await k.respondToNotice(who,{...notice,sequence:0,following:true,helpful:true});
  const attachment={id:randomUUID(),name:'handoff.txt',data:Buffer.from('Private handoff notes').toString('base64')};
  const run=await k.start(who,'Hand over equipment',1,'move',{},[attachment]);
  while(await k.advance(worker)){}
  await k.saveDraft(who,'Hand over equipment',graph,1);await k.publish(who,'Hand over equipment',2);
  const update={id:randomUUID(),revision:1,node:'verify',body:'The workstation is ready to collect.'};
  await k.updates(who,'provider',run,0,update);
  const related=(await k.generalRequest(who,randomUUID(),'Same equipment handoff','Please coordinate receipt','',[],'general')).run;
  const review={run:related,primary:run,expected:0,id:randomUUID(),reason:'Both handoffs concern this equipment.'};
  await k.decideDuplicate(who,review);
  const portal={slug:randomUUID(),enabled:true,title:'Portal',intro:'Ask us',revision:0,accent:'plum',
    forms:[{topic:'Help',prompt:'What happened?',provider:''}]};
  await k.portalSettings(who,portal);
  const customer=randomUUID();
  await k.support(tenant,customer,'submit',{revision:1,id:randomUUID(),topic:'Help',subject:'External ticket',details:'Repair a display'});
  const draftOwner=randomUUID();
  await k.support(tenant,draftOwner,'save-draft',{revision:1,draftRevision:0,id:randomUUID(),topic:'Help',subject:'Private in progress'});
  // Capture a settled source so background processing cannot change the comparison.
  while(await k.advance(worker)){}
  const desk=(await k.createUnit(who,'team','Inventory')).id;
  await k.setTeamMember(who,desk,actor,true);
  await k.setProviderLimits(who,{actor,daily:360,concurrent:2,revision:0});
  const borrower={tenant,actor:'borrower-'+randomUUID()};
  await k.join(borrower.actor,'Borrower',(await k.invite(who,'initiator')).code);
  const loan=randomUUID(),asset=randomUUID();
  await k.saveRecord(who,asset,0,'asset','REC-7','Recovery device',null,false);
  const repair=(await k.generalRequest(borrower,randomUUID(),'Device loan','Please arrange delivery','',[],'asset')).run;
  while(await k.advance(worker)){}
  await k.routeTeam(who,repair,'fulfill',1,desk,randomUUID(),'Inventory task');
  await k.takeTeamTask(who,repair,'fulfill',2,true);
  await k.recordEffort(who,{run:repair,node:'fulfill',assignment:3,revision:0,minutes:37});
  const date=(days:number)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
  await k.equipmentWork(who,repair,'fulfill',{asset,loan,action:'issue',due:date(1)});
  await k.changeLoan(borrower,{loan,revision:0,action:'extend',day:date(10)});
  const rated=await k.start(who,'Hand over equipment',2,'rated');
  while(await k.advance(worker)){}
  await k.complete(who,rated,'verify');while(await k.advance(worker)){}
  const feedback=await k.rateRequest(who,rated,{revision:0,satisfaction:5,ease:3});
  const sourceHistory=await k.inspect(who,run),archive=await exportWorkspace(owner,tenant,file);
  await assert.rejects(exportWorkspace(owner,tenant,file),/EEXIST/);
  assert.equal(archive.counts.support_drafts,1);
  assert.equal(archive.counts.request_updates,1);
  assert.equal(archive.counts.workspaces,1);assert.equal(archive.counts.runs,5);assert.equal(archive.counts.request_ratings,1);assert.equal(archive.counts.duplicate_decisions,1);assert.equal(archive.counts.attachments,1);
  await assert.rejects(stageWorkspace(url,file,'0'.repeat(64)),/checksum/);
  const raw=gunzipSync(await readFile(file)).toString();
  assert.ok(!raw.includes(f.tenant));assert.ok(!raw.includes('TABLE account'));
  const wrong=join(folder,'wrong.gz'),bad=gzipSync(raw.replace('TABLE attachments\n{"tenant":"'+tenant,'TABLE attachments\n{"tenant":"'+randomUUID()));
  assert.notEqual(gunzipSync(bad).toString(),raw);
  await writeFile(wrong,bad);await assert.rejects(stageWorkspace(url,wrong,createHash('sha256').update(bad).digest('hex')),/another workspace/);
  const staged=await stageWorkspace(url,file,archive.digest);assert.deepEqual(staged.counts,archive.counts);
  assert.equal(staged.activated,false);assert.ok(staged.review.unfinished>0);assert.equal(staged.review.invalid_assignments,0);
  const connect=(address:string)=>{const target=new URL(address);target.pathname='/'+staged.database;return {connectionString:target.toString()};};
  const destination=new pg.Client(connect(url));await destination.connect();
  const app=new pg.Pool(connect(appUrl));
  try{
    await assert.rejects(app.query('SELECT 1'),/permission denied for database/);
    assert.equal((await destination.query('SELECT count(*)::int AS n FROM kernel.mail')).rows[0].n,archive.counts.mail);
    assert.equal((await destination.query("SELECT to_regclass('auth.account') AS accounts")).rows[0].accounts,null);
    const activation=await reviewActivation(url,staged.database,archive.digest);
    assert.equal(activation.ready,false);assert.equal(activation.token,null);
    assert.ok(activation.blockers.unknown_customers&&activation.blockers.unknown_accounts);
    assert.equal(activation.blockers.changed_files,0);assert.equal(activation.blockers.changed_drafts,0);
    assert.equal(activation.blockers.changed_work,0);assert.equal(activation.blockers.changed_visibility,0);
    await k.saveApprovalGroup(who,{...committee,retired:true,revision:1});
    const changed=await reviewActivation(url,staged.database,archive.digest);
    assert.equal(changed.blockers.changed_work,1);
    assert.equal(changed.blockers.changed_drafts,0);
    await k.views(who,'forecast',{id:forecast.id,revision:1,remove:true});
    assert.equal((await reviewActivation(url,staged.database,archive.digest)).blockers.changed_drafts,1);
    const [draft]=await k.support(tenant,draftOwner,'drafts',{}) as {id:string;revision:number}[];
    await k.support(tenant,draftOwner,'discard-draft',{id:draft.id,draftRevision:draft.revision});
    await k.fileControls(who,run,{id:attachment.id,revision:1,action:'hold',reason:'Preserve source'});
    const stale=await reviewActivation(url,staged.database,archive.digest);
    assert.equal(stale.blockers.changed_files,1);assert.equal(stale.blockers.changed_drafts,1);
    assert.equal(stale.token,null);
    await assert.rejects(reviewActivation(url,staged.database,archive.digest,'stale'),/blocked/);
    await assert.rejects(app.query('SELECT 1'),/permission denied for database/);
    // Only the disposable test enables the application role. No worker is pointed at this database.
    await owner.query('GRANT CONNECT ON DATABASE '+staged.database+' TO nouniq_app');
    const restored=new Kernel(app);
    assert.equal((await restored.advisoryBoard(who)).rows[0].helpful,1);
    assert.equal((await restored.serviceNotices(who))[0].following,true);
    const [board]=(await restored.organization(who)).approvalGroups;
    assert.deepEqual(board.members,[actor]);assert.equal(board.retired,false);
    assert.deepEqual((await restored.views(who,'forecast'))[0].filters,forecast.filters);
    assert.equal((await restored.findPortal(portal.slug)).tenant,tenant);
    assert.equal((await restored.support(tenant,customer,'tickets',{}) as {subject:string}[])[0].subject,'External ticket');
    assert.deepEqual(await restored.support(tenant,customer,'drafts',{}),[]);
    assert.equal((await restored.support(tenant,draftOwner,'drafts',{}) as {subject:string}[])[0].subject,'Private in progress');
    assert.deepEqual((await restored.requestDetail(who,rated)).rating,feedback);
    assert.equal((await restored.draftActivity(who,30)).find(row=>row.channel==='Portal')?.created,1);
    const restoredTasks=await restored.assigned(who);
    assert.ok(restoredTasks.some(task=>task.run===run));
    assert.equal(restoredTasks.find(task=>task.run===repair)?.effort.minutes,37);
    assert.equal((await restored.rosterReport(who,desk))[0].daily,360);
    await restored.changeLoan(who,{loan,action:'approve',revision:1});
    assert.equal((await restored.equipmentHistory(borrower,null))[0].due,date(10));
    assert.equal((await k.equipmentHistory(borrower,null))[0].due,date(1));
    assert.equal((await restored.updates(who,'initiator',run,0)).rows[0].body,update.body);
    assert.equal((await restored.updates(who,'provider',run,0,update)).rows.length,1);
    const link=await restored.duplicateReview(who,related,0);
    assert.equal(link.primary_run,run);assert.equal(link.reason,review.reason);
    assert.deepEqual(await restored.decideDuplicate(who,review),{revision:1});
    const before=await restored.inspect(who,run);
    assert.equal(before.version,1);
    assert.deepEqual(before.history.slice(0,sourceHistory.history.length),sourceHistory.history);
    assert.equal((await restored.getFile(who,run,'provider',attachment.id)).bytes.toString(),'Private handoff notes');
    await restored.complete(who,run,'verify');while(await restored.advance(worker)){}
    assert.equal((await restored.inspect(who,run)).outcome,'Receipt verified');
    assert.equal((await k.inspect(who,run)).state,'waiting');
  }finally{await app.end();await destination.end();await owner.query('DROP DATABASE '+staged.database);}
});

test('a verified idle workspace can activate in isolation once without copying login sessions',async t=>{
  const url=process.env.FIXTURE_DATABASE_URL!,folder=await mkdtemp(join(tmpdir(),'nouniq-idle-'));
  const f=await fixture(),owner=new pg.Client({connectionString:url}),accounts=new pg.Pool({connectionString:process.env.AUTH_DATABASE_URL,options:'-c search_path=auth'});
  await owner.connect();t.after(async()=>{await accounts.end();await owner.end();await f.close();await rm(folder,{recursive:true,force:true});});
  const auth=localAuth(accounts,'http://localhost:4311',randomUUID()+randomUUID());
  const consent={terms:true};
  const signed=await auth.api.signUpEmail({body:{...consent,name:'Recovery operator',email:randomUUID()+'@example.test',password:randomUUID()}});
  const {tenant}=await f.kernel.createWorkspace(signed.user.id,'Operator','Recovery trial');
  const file=join(folder,'idle.gz'),archive=await exportWorkspace(owner,tenant,file);
  const stage=await stageWorkspace(url,file,archive.digest);
  const target=new URL(process.env.DATABASE_URL!);target.pathname='/'+stage.database;
  const app=new pg.Pool({connectionString:target.toString()});
  try{
    const review=await reviewActivation(url,stage.database,archive.digest);
    assert.ok(review.ready&&review.token);
    await assert.rejects(reviewActivation(url,stage.database,archive.digest,'wrong'),/blocked/);
    await assert.rejects(app.query('SELECT 1'),/permission denied/);
    assert.ok((await reviewActivation(url,stage.database,archive.digest,review.token)).activated);
    const restored=new Kernel(app);
    assert.equal((await restored.workspaces(signed.user.id))[0].tenant,tenant);
    await assert.rejects(reviewActivation(url,stage.database,archive.digest,review.token),/already activated/);
  }finally{await app.end();await owner.query('DROP DATABASE '+stage.database);}
});
