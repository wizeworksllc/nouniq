import {experienceCSV} from '../src/experience-export.ts';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {packageReferences} from '../src/workflow-package.ts';
import test from 'node:test';
import {fixture,checklist} from '../scripts/fixture.ts';
import {scheduledHours} from '../src/workforce.ts';
import {baseline,project} from '../src/forecast.ts';
import {parseTargets} from '../src/service-targets.ts';

async function setup(t:{after:(close:()=>Promise<unknown>)=>void}){
  const f=await fixture();t.after(f.close);
  const k=f.kernel,actor=randomUUID(),{tenant}=await k.createWorkspace(actor,'Lead','Service operations');
  const a={tenant,actor},w={tenant,actor:'local-worker'},peer={tenant,actor:randomUUID()};
  await k.join(peer.actor,'Peer',(await k.invite(a,'provider')).code);
  const draft=async(name:string,step:object)=>{
    await k.saveDraft(a,name,{nodes:[{id:'s',type:'start'},{id:'x',...step},{id:'e',type:'end',outcome:'Done'}],
      edges:[{from:'s',to:'x'},{from:'x',to:'e'}]});
  };
  const publish=async(name:string,step:object)=>{await draft(name,step);await k.publish(a,name,1);};
  const drain=async()=>{while(await k.advance(w)){}};
  return {k,tenant,a,w,peer,owner:f.owner,draft,publish,drain};
}

test('all required skills apply to publication, manual routing, claim, notification and capacity previews',async t=>{
  const {k,a,peer,tenant,owner,draft,publish,drain}=await setup(t);
  const {id:team}=await k.createUnit(a,'team','Service');
  for(const user of [a,peer])await k.setTeamMember(a,team,user.actor,true);
  async function skills(actor:string,tags:string[]){
    const row=(await k.organization(a)).staffing.find(s=>s.actor===actor);
    await k.setTeamCapacity(a,team,actor,2,row.allocation_revision,tags);
  }
  await skills(a.actor,['cabling']);await skills(peer.actor,['routing']);
  const step={type:'humanTask',instructions:'Repair',assignee:team,assignment:'team'};
  await draft('Skilled',{...step,requiredSkills:['Cabling',' ROUTING ']});
  await assert.rejects(k.publish(a,'Skilled',1),/skills/);
  await skills(peer.actor,['Routing','cabling','cabling']);await k.publish(a,'Skilled',1);
  const run=await k.start(a,'Skilled',1,randomUUID());await drain();
  assert.equal((await k.teamQueue(a)).length,0);
  assert.equal((await k.teamQueue(peer)).length,1);
  assert.equal((await owner.query("SELECT FROM kernel.mail WHERE tenant=$1 AND run=$2 AND recipient=$3 AND event='task.queued'",[tenant,run,a.actor])).rowCount,0);
  await assert.rejects(k.takeTeamTask(a,run,'x',1,true),/skills/);
  await assert.rejects(k.reassignTask(a,run,'x',1,a.actor,'Transfer'),/skills/);
  const first=await k.dispatchTeam(a,team);
  assert.equal(first.changes[0].provider,peer.actor);
  await skills(peer.actor,['routing']);
  await assert.rejects(k.dispatchTeam(a,team,first.token),/changed/);
  assert.ok((await k.catalogSettings(a)).find(row=>row.definition==='Skilled').issues.includes('Staff the work queue'));
  await publish('Standard',step);
  await k.start(a,'Standard',1,randomUUID());await drain();
  const next=await k.dispatchTeam(a,team);
  assert.deepEqual(next.unmatched,['cabling, routing']);
  assert.deepEqual(next.changes.map(c=>c.definition),['Standard']);
  await k.dispatchTeam(a,team,next.token);
  await skills(peer.actor,['routing','cabling']);
  await k.takeTeamTask(peer,run,'x',1,true);
  assert.equal((await k.assigned(peer)).some(row=>row.run===run),true);
});

test('response and resolution keep distinct pinned calendars after the service changes',async t=>{
  const {k,a,tenant,owner,publish,drain}=await setup(t);
  await publish('Help',{type:'humanTask',assignee:a.actor,instructions:'Help'});
  const clock={minutes:120,calendar:'elapsed',zone:'UTC'},responseClock={calendar:'weekdays',zone:'America/New_York',opens:'09:00',closes:'17:00'};
  assert.throws(()=>parseTargets({clock,response:15,responseClock:{...responseClock,pauseOnReply:true}}),/calendars/);
  const [p]=await k.catalogSettings(a);
  await k.setCatalog(a,p.id,p.revision,false,null,'Open','2030-01-01',false,{clock,response:15,responseClock,byPriority:{3:{response:5,resolution:30,alwaysOn:true}}});
  const run=await k.start(a,'Help',1,randomUUID());await drain();
  const [now]=await k.catalogSettings(a);
  await k.setCatalog(a,p.id,now.revision,false,null,'Open','2030-01-01',false,{clock,response:30});
  const actual=await owner.query(`WITH opening AS (SELECT date_trunc('week',now())-interval '2 days' AS stamp)
    UPDATE kernel.events SET occurred_at=stamp FROM opening WHERE tenant=$1 AND run=$2 AND event='run.started'
    RETURNING kernel.working_deadline(stamp,interval '15 minutes',$3) AS response,stamp+interval '120 minutes' AS resolution`,[tenant,run,responseClock]);
  const [target]=await k.serviceTargets(a,30);
  assert.equal(target.targets.responseClock.zone,responseClock.zone);
  assert.equal(Date.parse(target.misses[0].respond_by),+actual.rows[0].response);
  assert.equal(Date.parse(target.misses[0].resolve_by),+actual.rows[0].resolution);
  assert.equal(target.upcoming[0].resolution_first,true);
  assert.equal(Date.parse(target.upcoming[0].due),+actual.rows[0].resolution);
  await k.setPriority(a,run,3,1);
  const [urgent]=await k.serviceTargets(a,30);
  assert.equal(urgent.upcoming[0].resolution_first,false);
  assert.equal(Date.parse(urgent.upcoming[0].due),+actual.rows[0].resolution-115*60000);
  assert.equal(Date.parse(urgent.misses[0].resolve_by),+actual.rows[0].resolution-90*60000);
});

test('reviewed recovery retries two blocked branches atomically with original receipt IDs and one decision',async t=>{
  const {k,a,w,peer,tenant,owner,publish,drain}=await setup(t);
  for(const name of ['First','Second'])await publish(name,{type:'issueReceipt',scenario:'normal'});
  await publish('Both',{type:'children',workflows:['First','Second'].map(definition=>({definition,version:1}))});
  const run=await k.start(a,'Both',1,randomUUID());await drain();
  const claims=[(await k.claimDelivery(w))!,(await k.claimDelivery(w))!];
  for(const claim of claims)await k.settleDelivery(w,claim,{problem:'Unavailable',retryable:false});
  const id=randomUUID(),child=(await owner.query('SELECT run FROM kernel.deliveries WHERE tenant=$1 AND id=$2',[tenant,claims[0].id])).rows[0].run;
  await k.requestRecovery(a,child,id,'x','Recover both receipts');
  const snapshot=await k.withdrawalReview(a,id);assert.equal(snapshot.retries.length,2);
  const retry=(who=a,token=snapshot.token)=>k.resolveWithdrawal(who,id,false,token,'Rechecking delivery',[],'all');
  await assert.rejects(retry(peer),/denied/);await assert.rejects(retry(a,'stale'),/changed/);
  assert.equal(await k.claimDelivery(w),null);
  await retry();await retry();
  await assert.rejects(k.resolveWithdrawal(a,id,false,snapshot.token,'Rechecking delivery',[],true),/different recovery/);
  const resumed=[(await k.claimDelivery(w))!,(await k.claimDelivery(w))!];
  assert.deepEqual(resumed.map(c=>c.id).sort(),claims.map(c=>c.id).sort());
  for(const claim of resumed)await k.settleDelivery(w,claim,{receipt:randomUUID()});
  await drain();assert.equal((await k.inspect(a,run)).state,'completed');
});

test('retention respects policy revisions, draft changes, holds, quarantine, tenant scope and replay',async t=>{
  const f=await fixture();t.after(f.close);
  const {kernel:k,owner,tenant,as}=f,a=as('designer'),r=as('requester'),worker=as('local-worker');
  await k.saveDraft(a,'Service',checklist);await k.publish(a,'Service',1);
  const draft=randomUUID(),fresh=randomUUID();
  for(const id of [draft,fresh])await k.createRequestDraft(r,id,'Service',1);
  const files=['first','second','third'].map(name=>({id:randomUUID(),name:name+'.txt',data:Buffer.from(name).toString('base64')}));
  await k.saveRequestDraft(r,draft,1,randomUUID(),{},[files[0]]);
  const run=await k.start(r,'Service',1,'request',{},files);while(await k.advance(worker)){}
  await k.complete(as('technician'),run,'verify');while(await k.advance(worker)){}
  await owner.query("UPDATE kernel.runs SET queued_at=now()-interval '120 days' WHERE tenant=$1 AND run=$2",[tenant,run]);
  await owner.query("UPDATE kernel.attachments SET added_at=now()-interval '125 days' WHERE tenant=$1 AND run=$2",[tenant,run]);
  await owner.query("UPDATE kernel.intake_drafts SET updated_at=now()-interval '120 days' WHERE tenant=$1 AND id=$2",[tenant,draft]);
  const policy={draft_days:90,file_days:90,revision:0};
  await assert.rejects(k.retention(r,policy),/denied/);
  await assert.rejects(k.retention(a,{...policy,draft_days:1}),/period/);
  await k.retention(a,policy);await assert.rejects(k.retention(a,policy),/changed/);
  await assert.rejects(k.retentionBatch(r,1),/denied/);
  const original=await k.retentionBatch(a,1);
  assert.equal(original.drafts,1);assert.equal(original.files.length,3);
  assert.ok(!JSON.stringify(original).includes(draft));
  await k.fileControls(a,run,{id:files[0].id,revision:1,action:'hold',reason:'Review'});
  await k.fileControls(a,run,{id:files[1].id,revision:1,action:'quarantine',reason:'Review'});
  await assert.rejects(k.retentionBatch(a,1,original.token),/changed/);
  const current=await k.retentionBatch(a,1);
  assert.equal(current.files.length,1);assert.equal(current.protectedFiles,2);
  await k.retentionBatch(a,1,current.token);await k.retentionBatch(a,1,current.token);
  assert.equal((await k.fileControls(a,run)).length,2);
  await assert.rejects(k.requestDraft(r,draft),/unavailable/);assert.ok(await k.requestDraft(r,fresh));
  assert.equal((await owner.query('SELECT FROM kernel.intake_draft_files WHERE tenant=$1 AND draft=$2',[tenant,draft])).rowCount,0);
  assert.equal((await owner.query("SELECT FROM kernel.events WHERE tenant=$1 AND event='retention.applied'",[tenant])).rowCount,1);
});

test('reviewed child launch checks the original failure generation and relaunches once after service repair',async t=>{
  const {k,a,owner,tenant,publish,drain}=await setup(t);
  await publish('Shipping',{type:'humanTask',assignee:a.actor,instructions:'Ship goods'});
  await publish('Purchase',{type:'children',workflows:[{definition:'Shipping',version:1}]});
  const run=await k.start(a,'Purchase',1,randomUUID());
  const retire=async(value:boolean)=>{
    const service=(await k.catalogSettings(a)).find(s=>s.definition==='Shipping');
    await k.setCatalog(a,service.id,service.revision,value,null,'Open','2030-01-01');
  };
  await retire(true);await drain();
  const id=randomUUID();
  await k.requestRecovery(a,run,id,'x','Review the launch');
  const first=await k.withdrawalReview(a,id);
  assert.equal(first.retries[0].kind,'children');
  await k.resumeWorkflow(a,run,'x',null);await drain();
  await assert.rejects(k.resolveWithdrawal(a,id,false,first.token,'Try again',[],'children'),/changed/);
  await retire(false);
  const current=await k.withdrawalReview(a,id);
  const retry=()=>k.resolveWithdrawal(a,id,false,current.token,'Service repaired',[],'children');
  await retry();await retry();await drain();
  const [task]=await k.assigned(a);
  assert.equal(task.definition,'Shipping');
  await k.complete(a,task.run,'x');await drain();
  assert.equal((await k.inspect(a,run)).state,'completed');
  assert.equal((await owner.query('SELECT FROM kernel.runs WHERE tenant=$1 AND parent=$2',[tenant,run])).rowCount,1);
});

test('another workspace cannot review a draft batch and a newer save invalidates an approved selection',async t=>{
  const f=await fixture();t.after(f.close);
  const k=f.kernel,a=f.as('designer'),r=f.as('requester');
  const {tenant}=await k.createWorkspace(a.actor,'Same account','Separate workspace');
  const other={tenant,actor:a.actor},draft=randomUUID();
  await k.saveDraft(a,'Review',checklist);await k.publish(a,'Review',1);
  await k.createRequestDraft(r,draft,'Review',1);
  await f.owner.query("UPDATE kernel.intake_drafts SET updated_at=now()-interval '45 days' WHERE tenant=$1 AND id=$2",[a.tenant,draft]);
  for(const admin of [a,other])await k.retention(admin,{draft_days:30,file_days:null,revision:0});
  const plan=await k.retentionBatch(a,1);
  assert.equal(plan.drafts,1);
  assert.equal((await k.retentionBatch(other,1)).drafts,0);
  await assert.rejects(k.retentionBatch(other,1,plan.token),/changed/);
  await k.saveRequestDraft(r,draft,1,randomUUID(),{});
  await assert.rejects(k.retentionBatch(a,1,plan.token),/changed/);
  assert.equal((await k.retentionBatch(a,1)).drafts,0);
  assert.ok(await k.requestDraft(r,draft));
});

test('shift windows, overnight spill, time off, local credential dates and assignment recovery',async t=>{
  const {k,a,peer,tenant,owner,w,draft,drain}=await setup(t);
  const plan={zone:'America/Los_Angeles',shifts:[{days:[1],opens:'22:00',closes:'05:00'}],off:[] as string[],expires:{wiring:'2027-01-04'}};
  for(const [timestamp,on,valid] of [
    ['2027-01-05T05:59Z',false,true],['2027-01-05T06:00Z',true,true],
    ['2027-01-05T08:00Z',true,false],['2027-01-05T13:00Z',false,false]
  ] as const){
    const row=(await owner.query("SELECT kernel.on_shift($1,$2) AS active,kernel.current_skills(ARRAY['wiring'],$1,$2) AS skills",[plan,timestamp])).rows[0];
    assert.equal(row.active,on);assert.equal(row.skills.includes('wiring'),valid);
  }
  for(const off of ['2027-01-04','2027-01-05']){
    assert.equal((await owner.query("SELECT kernel.on_shift($1,'2027-01-05T09:00Z') AS active",[{...plan,off:[off]}])).rows[0].active,false);
  }
  const {id:team}=await k.createUnit(a,'team','Staffing');
  await k.setTeamMember(a,team,peer.actor,true);
  const staffing=async(input:unknown)=>{
    const row=(await k.organization(a)).staffing[0];
    await k.setTeamCapacity(a,team,peer.actor,2,row.allocation_revision,['wiring'],input);
  };
  const active={zone:'UTC',shifts:[],off:[],expires:{wiring:'2099-12-31'}};
  const expired={...active,expires:{wiring:'2001-01-01'}};
  await assert.rejects(staffing({...plan,expires:{extra:'2028-02-31'}}),/dates/);
  await assert.rejects(staffing({...plan,shifts:[{days:[8],opens:'08:00',closes:'10:00'}]}),/shift/);
  await staffing(expired);
  await draft('Wiring',{type:'humanTask',instructions:'Install',assignee:team,assignment:'team',requiredSkills:['wiring']});
  await assert.rejects(k.publish(a,'Wiring',1),/active provider/);
  await staffing(active);await k.publish(a,'Wiring',1);
  const run=await k.start(a,'Wiring',1,randomUUID());await drain();
  const preview=await k.dispatchTeam(a,team);
  const off={...active,off:[new Date().toISOString().slice(0,10)]};
  await staffing(off);
  assert.equal((await k.rosterReport(a,team))[0].on_shift,false);
  await assert.rejects(k.rosterReport(peer,team),/denied/);
  await assert.rejects(k.dispatchTeam(a,team,preview.token),/changed/);
  assert.equal((await k.teamQueue(peer)).length,0);assert.equal((await k.providers(a,team)).length,0);
  await assert.rejects(k.takeTeamTask(peer,run,'x',1,true),/on-shift/);
  await assert.rejects(k.reassignTask(a,run,'x',1,peer.actor,'Assign'),/on shift/);
  await staffing(active);await k.takeTeamTask(peer,run,'x',1,true);
  await staffing(off);assert.equal(await k.expireAssignments(w),0);
  await staffing(expired);
  assert.ok((await k.workerWorkspaces(w.actor,'workflow')).includes(tenant));
  await assert.rejects(k.complete(peer,run,'x'),/unavailable/);
  await assert.rejects(k.expireAssignments(a),/denied/);
  assert.equal(await k.expireAssignments(w),1);assert.equal(await k.expireAssignments(w),0);
  assert.equal((await k.assigned(peer)).length,0);
  await staffing(active);const [requeued]=await k.teamQueue(peer);
  assert.equal(requeued.assignment_revision,3);
  await k.takeTeamTask(peer,run,'x',3,true);await k.complete(peer,run,'x');await drain();
  assert.equal((await k.inspect(a,run)).state,'completed');
});

test('conversation holds protect closed messages and review removes only bodies once',async t=>{
  const {k,tenant,a,peer,owner,publish,drain}=await setup(t);
  await publish('Desk',{type:'humanTask',assignee:a.actor,instructions:'Check the details'});
  const run=await k.start(a,'Desk',1,randomUUID());await drain();
  await k.updates(a,'provider',run,0,{id:randomUUID(),node:'x',revision:1,body:'Shared details'});
  await k.addHandoffNote(a,'provider',run,'x',1,randomUUID(),'Private details');
  const id=randomUUID();
  await k.ask(a,run,'x',id,'What happened?');await k.reply(a,run,'x',id,'A test');
  await k.retention(a,{revision:0,draft_days:null,file_days:null,message_days:30});
  const age=()=>owner.query("UPDATE kernel.runs SET queued_at=now()-interval '60 days' WHERE tenant=$1 AND run=$2",[tenant,run]);
  await age();assert.equal((await k.retentionBatch(a,1)).messages.length,0);
  await k.complete(a,run,'x');await drain();
  assert.equal((await k.retentionBatch(a,1)).messages.length,0);
  await age();
  const first=await k.retentionBatch(a,1);
  assert.deepEqual(first.messages,[{run,revision:1,updates:1,notes:1,questions:1}]);
  await assert.rejects(k.messageHold(peer,run),/denied/);
  assert.equal(await k.findRun(a,run.slice(0,8)),run);
  await assert.rejects(k.findRun(peer,run.slice(0,8)),/denied/);
  await assert.rejects(k.findRun(a,'00000000'),/unavailable/);
  await k.messageHold(a,run,{hold:true,revision:1});
  assert.equal((await k.retentionBatch(a,1)).messages.length,0);
  await k.messageHold(a,run,{hold:false,revision:2});
  await assert.rejects(k.retentionBatch(a,1,first.token),/changed/);
  const {token}=await k.retentionBatch(a,1);
  await k.retentionBatch(a,1,token);await k.retentionBatch(a,1,token);
  assert.equal((await k.retentionBatch(a,1)).messages.length,0);
  const row=(await owner.query(`SELECT m.body,n.body AS note,q.question,q.answer FROM kernel.request_updates m
    JOIN kernel.handoff_notes n USING(tenant,run) JOIN kernel.clarifications q USING(tenant,run)
    WHERE m.tenant=$1 AND m.run=$2`,[tenant,run])).rows[0];
  assert.deepEqual(Object.values(row),Array(4).fill('[Removed by retention policy]'));
});

test('regional calendars union overlaps and preserve local holidays, offsets, DST and elapsed overrides',async t=>{
  const {owner}=await setup(t);
  const desk={calendar:'weekdays',zone:'America/New_York',minutes:600};
  const clock={...desk,zone:'UTC',regions:[desk]};
  const targets=parseTargets({clock,response:45,responseClock:{...clock,zone:'Asia/Tokyo'}})!;
  assert.equal(targets.responseClock?.regions?.[0].minutes,45);
  for(const regions of [[desk,desk],[{...desk,calendar:'elapsed'}],[{...desk,zone:'UTC'}],[{...desk,regions:[desk]}]])
    assert.throws(()=>parseTargets({clock:{...clock,regions},response:30}),/calendars/);
  async function due(p:object,stamp:string,hours:number,expected:string){
    const r=(await owner.query(`WITH d AS (SELECT kernel.working_deadline($1,$2*interval '1 hour',$3) AS due)
      SELECT due,extract(epoch FROM kernel.working_time($1,due,$3))::int AS seconds FROM d`,[stamp,hours,p])).rows[0];
    assert.equal(r.due.toISOString(),new Date(expected).toISOString());
    assert.equal(r.seconds,hours*3600);
  }
  await due(clock,'2027-01-04T09:00Z',13,'2027-01-04T22:00Z');
  await due(clock,'2027-07-05T09:00Z',13,'2027-07-06T10:00Z');
  await due({...clock,regions:[{...desk,holidays:['2027-01-04']}]},'2027-01-04T09:00Z',10,'2027-01-05T11:00Z');
  await due({...clock,regions:[{...desk,zone:'Asia/Tokyo',opens:'07:00'}]},'2027-01-03T21:30Z',4,'2027-01-04T02:00Z');
  await due({...clock,calendar:'elapsed'},'2027-01-03T12:00Z',1,'2027-01-03T13:00Z');
});

test('coverage planning follows anchored rotations, skill expiry, leave and skipped local time',async t=>{
  const {k,a,peer}=await setup(t);
  const {id:team}=await k.createUnit(a,'team','Rotating');
  await k.setTeamMember(a,team,peer.actor,true);
  const shift={days:[1,7],opens:'22:00',closes:'06:00',weeks:2,anchor:'2027-01-04'};
  const set=async(anchor:string)=>k.setTeamCapacity(a,team,peer.actor,3,(await k.organization(a)).staffing[0].allocation_revision,
    ['repair'],{shifts:[{...shift,anchor}],zone:'UTC',off:['2027-01-18'],expires:{repair:'2027-01-20'}});
  await assert.rejects(set('2027-01-05'),/Monday/);
  await set(shift.anchor);
  const rows=await k.staffingPlan(a,team,'2027-01-01','04:00','UTC',28,['repair']);
  assert.deepEqual(rows.filter(r=>r.slots).map(r=>r.day),['2027-01-05','2027-01-11']);
  assert.equal(rows[4].slots,3);
  const unskilled=await k.staffingPlan(a,team,'2027-01-01','04:00','UTC',28,[]);
  assert.equal(unskilled[24].slots,3);
  assert.equal((await k.staffingPlan(a,team,'2027-03-14','02:15','America/New_York',7,[]))[0].skipped,true);
  await assert.rejects(k.staffingPlan(peer,team,'2027-01-01','09:00','UTC',7,[]),/denied/);
  await assert.rejects(k.staffingPlan(a,team,'2027-01-01','25:00','UTC',7,[]),/coverage/);
});

test('majority decisions count distinct managers, survive replay and prevent delegation back to a voter',async t=>{
  const {k,a,tenant,owner,draft,drain}=await setup(t);
  const member=async(role:'initiator'|'manager')=>{
    const actor=randomUUID();
    await k.join(actor,role,(await k.invite(a,role)).code);
    return {tenant,actor};
  };
  const user=await member('initiator');
  const vote={type:'approval',assignee:a.actor,instructions:'Review',onReject:'Declined',voting:'majority'};
  await draft('Board',vote);
  await assert.rejects(k.publish(a,'Board',1),/three|3 workspace managers/);
  const people=[a,await member('manager'),await member('manager')];
  await k.publish(a,'Board',1);
  const run=await k.start(user,'Board',1,randomUUID());await drain();
  const current=async()=> (await owner.query('SELECT assignee,assignment_revision FROM kernel.tasks WHERE tenant=$1 AND run=$2',[tenant,run])).rows[0];
  const cast=(actor:string,revision:number,decision:'approved'|'rejected')=>k.complete({tenant,actor},run,'x',decision,undefined,{revision,message:''});
  assert.deepEqual((await Promise.all([cast(a.actor,1,'approved'),cast(a.actor,1,'approved')])).sort(),[false,true]);
  await assert.rejects(cast(a.actor,1,'rejected'),/different vote/);
  const next=await current();
  assert.equal(next.assignment_revision,2);assert.notEqual(next.assignee,a.actor);
  await assert.rejects(k.delegateApproval({tenant,actor:next.assignee},run,'x',2,a.actor,'Retry'),/ineligible/);
  await assert.rejects(cast(next.assignee,1,'approved'),/reload/);
  await cast(next.assignee,2,'rejected');
  const last=await current();
  assert.equal(last.assignee,people.find(p=>![a.actor,next.assignee].includes(p.actor))?.actor);
  assert.equal((await k.inspect(a,run)).state,'waiting');
  await cast(last.assignee,3,'approved');await drain();
  assert.equal((await k.inspect(a,run)).state,'completed');
  assert.equal((await owner.query("SELECT FROM kernel.events WHERE tenant=$1 AND run=$2 AND event='approval.voted'",[tenant,run])).rowCount,3);
  await draft('Two',{...vote,voting:'both'});await k.publish(a,'Two',1);
  const second=await k.start(user,'Two',1,randomUUID());await drain();
  await k.complete(a,second,'x','rejected',undefined,{revision:1,message:''});
  assert.equal((await k.inspect(a,second)).state,'rejected');
});

test('voting respects temporary coverage, suspension, and administrative recovery without losing the first vote',async t=>{
  const {k,a,tenant,owner,publish,drain}=await setup(t);
  async function join(role:'manager'|'initiator'){
    const actor=randomUUID();
    await k.join(actor,'Member',(await k.invite(a,role)).code);
    return {tenant,actor};
  }
  const other=await join('manager'),user=await join('initiator');
  await publish('Dual control',{type:'approval',assignee:a.actor,instructions:'Review',onReject:'Declined',voting:'both'});
  const run=await k.start(user,'Dual control',1,randomUUID());await drain();
  const current=async()=> (await owner.query('SELECT assignee,assignment_revision FROM kernel.tasks WHERE tenant=$1 AND run=$2',[tenant,run])).rows[0];
  await k.scheduleCoverage(other,{id:randomUUID(),delegate:a.actor,startsAt:new Date(Date.now()-1000).toISOString(),
    endsAt:new Date(Date.now()+3600000).toISOString(),reason:'Cover'});
  await k.complete(a,run,'x','approved',undefined,{message:'',revision:1});
  assert.equal((await current()).assignee,other.actor);
  await k.changeMemberAccess(a,other.actor,true,0,'Leave');
  const item=await current();assert.equal(item.assignee,null);
  await assert.rejects(k.routeMissingApproval(a,run,'x',item.assignment_revision,a.actor,'Retry'),/eligible/);
  const replacement=await join('manager');
  await k.routeMissingApproval(a,run,'x',item.assignment_revision,replacement.actor,'Cover');
  await k.complete(replacement,run,'x','approved',undefined,{message:'',revision:(await current()).assignment_revision});
  await drain();assert.equal((await k.inspect(a,run)).state,'completed');
});

test('designated manager groups gate publication, delegation, coverage, suspension and live voting',async t=>{
  const {k,owner,tenant,a,peer,draft,drain}=await setup(t);
  async function join(role:'manager'|'initiator'){
    const actor=randomUUID();
    await k.join(actor,'Member',(await k.invite(a,role)).code);
    return {tenant,actor};
  }
  const managers=[await join('manager'),await join('manager'),await join('manager')],user=await join('initiator');
  const group={id:randomUUID(),revision:0,name:'Finance',members:managers.slice(0,2).map(p=>p.actor)};
  const step={type:'approval',assignee:group.id,assignment:'approvalGroup',instructions:'Approve',onReject:'Declined',voting:'both'};
  await draft('Equipment',step);
  await assert.rejects(k.publish(a,'Equipment',1),/approval group/);
  await assert.rejects(k.saveApprovalGroup(peer,group),/denied/);
  await assert.rejects(k.saveApprovalGroup(a,{...group,members:[peer.actor]}),/active managers/);
  const other={actor:a.actor,tenant:(await k.createWorkspace(a.actor,'Lead','Elsewhere')).tenant};
  await assert.rejects(k.saveApprovalGroup(other,group),/active managers/);
  await k.saveApprovalGroup(a,group);
  assert.equal((await k.organization(other)).approvalGroups.length,0);
  await assert.rejects(k.saveApprovalGroup(a,group),/changed/);
  await k.publish(a,'Equipment',1);
  const run=await k.start(user,'Equipment',1,randomUUID());await drain();
  const task=async()=> (await owner.query('SELECT assignee,assignment_revision FROM kernel.tasks WHERE tenant=$1 AND run=$2',[tenant,run])).rows[0];
  const first=managers.find(p=>p.actor===group.members.slice().sort()[0])!;
  assert.equal((await task()).assignee,first.actor);
  assert.equal((await k.delegates(first,run,'x')).length,1);
  await assert.rejects(k.delegateApproval(first,run,'x',1,a.actor,'Try outside group'),/ineligible/);
  await k.scheduleCoverage(first,{id:randomUUID(),delegate:a.actor,startsAt:new Date(Date.now()-5000).toISOString(),
    endsAt:new Date(Date.now()+3600000).toISOString(),reason:'Outside'});
  assert.equal((await task()).assignee,first.actor);
  await k.complete(first,run,'x','approved',undefined,{message:'',revision:1});
  const second=await task();assert.ok(group.members.includes(second.assignee));assert.notEqual(second.assignee,first.actor);
  await k.changeMemberAccess(a,second.assignee,true,0,'Leave');
  const missing=await task();assert.equal(missing.assignee,null);
  await assert.rejects(k.routeMissingApproval(a,run,'x',missing.assignment_revision,a.actor,'Try outside group'),/eligible/);
  const updated=await k.saveApprovalGroup(a,{...group,revision:2,members:[first.actor,managers[2].actor]});
  assert.equal(updated.rerouted,1);
  const repaired=await task();assert.equal(repaired.assignee,managers[2].actor);
  await k.complete(managers[2],run,'x','approved',undefined,{revision:repaired.assignment_revision,message:''});
  await drain();assert.equal((await k.inspect(a,run)).state,'completed');
});

test('team forecast counts arrivals once, follows actual transfers, respects skills, absences and tenant boundaries',async t=>{
  const {k,owner,tenant,a,peer,publish,drain}=await setup(t);
  const team=(await k.createUnit(a,'team','Workshop')).id;
  const other=(await k.createUnit(a,'team','Repairs')).id;
  for(const id of [team,other])await k.setTeamMember(a,id,peer.actor,true);
  const local=(d:number)=>new Date(Date.now()+d*86400000).toISOString().slice(0,10);
  const staff=(await k.organization(a)).staffing.find(s=>s.team===team);
  await k.setTeamCapacity(a,team,peer.actor,4,staff.allocation_revision,['wiring']);
  const hours={
    shifts:[{days:[1,2,3,4,5,6,7],opens:'09:00',closes:'15:00'}],zone:'UTC',off:[local(2)],expires:{wiring:local(3)}};
  await publish('Work',{type:'humanTask',assignee:team,assignment:'team',instructions:'Install',requiredSkills:['wiring']});
  const run=await k.start(a,'Work',1,randomUUID());await drain();
  await k.takeTeamTask(peer,run,'x',1,true);await k.takeTeamTask(peer,run,'x',2,false);
  const after=(await k.organization(a)).staffing.find(s=>s.team===team);
  await k.setTeamCapacity(a,team,peer.actor,4,after.allocation_revision,['wiring'],hours);
  await publish('Triage',{type:'humanTask',assignee:'',assignment:'triage',instructions:'Route'});
  const id=await k.start(a,'Triage',1,randomUUID());await drain();
  await k.routeTeam(a,id,'x',1,team,randomUUID(),'First team');
  await k.routeTeam(a,id,'x',2,other,randomUUID(),'Transfer');
  await owner.query(`UPDATE kernel.events SET occurred_at=now()-interval '6 days'
    WHERE tenant=$1 AND event IN ('task.queued','task.team_changed')`,[tenant]);
  await owner.query("UPDATE kernel.events SET occurred_at=now()-interval '50 days' WHERE tenant=$1 AND event='team.created'",[tenant]);
  const series=await k.forecast(a,team,'UTC',4,7,['wiring']);
  assert.equal(series.history.length,28);assert.equal(series.backlog,1);assert.equal(series.unassigned,1);
  assert.deepEqual(series.future.map(d=>d.hours),[6,0,6,0,0,0,0]);
  const forecast=project(series,baseline);
  assert.equal(forecast.historical,1);assert.equal(forecast.rows[0].expected,0.25);
  assert.equal(forecast.rows[0].backlog,0);assert.equal(forecast.error,1/7);
  assert.equal(project(await k.forecast(a,team,'UTC',4,7,[]),baseline).historical,2);
  assert.equal(project(await k.forecast(a,other,'UTC',4,7,[]),baseline).historical,1);
  await assert.rejects(k.forecast(peer,team,'UTC',4,7,[]),/denied/);
  const outsider={actor:a.actor,tenant:(await k.createWorkspace(a.actor,'Owner','Elsewhere')).tenant};
  await assert.rejects(k.forecast(outsider,team,'UTC',4,7,[]),/workspace/);
  await assert.rejects(k.forecast(a,team,'Invalid',4,7,[]),/period/);
  await k.setTeamMember(a,team,peer.actor,false);
  assert.deepEqual(await k.forecastSkills(a,team),['wiring']);
  assert.deepEqual(await k.forecastSkills(outsider,team),[]);
  await assert.rejects(k.forecastSkills(peer,team),/denied/);
  const vacant=project(await k.forecast(a,team,'UTC',4,7,['wiring']),baseline);
  assert.equal(vacant.capacity,0);assert.ok(vacant.rows[0].backlog>=1);

});

test('demand scenarios carry unmet tasks forward, never bank idle time and disclose insufficient history',()=>{
  const input={asOf:'2027-01-01',history:[],backlog:3,unassigned:2,
    future:[0,8,0].map((hours,i)=>({day:'2027-01-0'+(i+2),providers:hours?1:0,hours}))};
  const p=project(input,{...baseline,extra:1,productive:100});
  assert.equal(p.error,null);assert.deepEqual(p.rows.map(r=>r.backlog),[4,0,1]);
  assert.equal(p.rows[0].additionalHours,4);
  assert.equal(project(input,{...baseline,includeBacklog:false}).ending,0);
  assert.throws(()=>project(input,{...baseline,minutes:0}),/assumptions/);
});

test('group retirement blocks new publications, preserves pinned service routing and exposes staffing impact',async t=>{
  const {k,a,tenant,draft,drain}=await setup(t);
  const user={tenant,actor:randomUUID()};
  await k.join(user.actor,'Purchaser',(await k.invite(a,'initiator')).code);
  const input={name:'Purchasing',revision:0,id:randomUUID(),members:[a.actor]};
  await k.saveApprovalGroup(a,input);
  const step={type:'approval',assignment:'approvalGroup',assignee:input.id,instructions:'Review',onReject:'Declined'};
  await draft('Purchase',step);await k.publish(a,'Purchase',1);
  const [stored]=(await k.organization(a)).approvalGroups;
  assert.deepEqual(stored.workflows,[{definition:'Purchase',required:1}]);
  await k.saveApprovalGroup(a,{...input,revision:1,retired:true});
  await draft('Another',step);
  await assert.rejects(k.publish(a,'Another',1),/approval group/);
  const run=await k.start(user,'Purchase',1,randomUUID());await drain();
  await k.complete(a,run,'x','approved');await drain();
  assert.equal((await k.inspect(a,run)).state,'completed');
  await k.saveApprovalGroup(a,{...input,revision:2,retired:false});
  await k.publish(a,'Another',1);
});

test('saved forecast assumptions are private to each manager, validated, versioned and independent of queue filters',async t=>{
  const {k,a,peer,tenant}=await setup(t);
  const manager={actor:randomUUID(),tenant};
  await k.join(manager.actor,'Planner',(await k.invite(a,'manager')).code);
  const filters={minutes:'50',productive:'75',growth:'-10',extra:'2',include:'true'};
  const input={name:'Holiday',id:randomUUID(),revision:0,filters};
  await assert.rejects(k.views(peer,'forecast'),/denied/);
  await assert.rejects(k.views(a,'forecast',{...input,filters:{...filters,minutes:'0'}}),/assumptions/);
  await k.views(a,'forecast',input);
  assert.deepEqual((await k.views(a,'forecast'))[0].filters,filters);
  assert.equal((await k.views(manager,'forecast')).length,0);
  assert.equal((await k.views(a,'manager')).length,0);
  await assert.rejects(k.views(a,'forecast',{...input,name:'Different'}),/changed/);
  await k.views(a,'forecast',{id:input.id,revision:1,remove:true});
  assert.equal((await k.views(a,'forecast')).length,0);
});

test('workflow imports require an explicit destination approval group and skip a requesting member',async t=>{
  const {k,a,tenant,publish,drain}=await setup(t);
  const reviewer={tenant,actor:randomUUID()};
  await k.join(reviewer.actor,'Reviewer',(await k.invite(a,'manager')).code);
  const source={id:randomUUID(),revision:0,name:'Board',members:[a.actor,reviewer.actor]};
  await k.saveApprovalGroup(a,source);
  await publish('Board review',{type:'approval',assignment:'approvalGroup',assignee:source.id,instructions:'Review',onReject:'Denied'});
  const run=await k.start(a,'Board review',1,randomUUID());await drain();
  await k.complete(reviewer,run,'x','approved');await drain();
  assert.equal((await k.inspect(a,run)).state,'completed');
  const file=await k.exportWorkflow(a,'Board review',1);
  const [ref]=packageReferences(file);assert.equal(ref.kind,'approvalGroup');
  const other={actor:a.actor,tenant:(await k.createWorkspace(a.actor,'Owner','Target')).tenant};
  await assert.rejects(k.importWorkflow(other,'Imported',file,{[ref.key]:source.id}),/eligible/);
  const target={...source,id:randomUUID(),members:[a.actor]};
  await k.saveApprovalGroup(other,target);
  await k.importWorkflow(other,'Imported',file,{[ref.key]:target.id});
  await k.publish(other,'Imported',1);
  assert.deepEqual((await k.organization(other)).approvalGroups[0].workflows,[{definition:'Imported',required:1}]);
});

test('exact shared forecasts split overlaps, cap split shifts and reflect clock changes and skill dates',async t=>{
  const {k,peer,owner,tenant,a}=await setup(t);
  const team=(await k.createUnit(a,'team','Support')).id,other=(await k.createUnit(a,'team','Facilities')).id;
  for(const id of [team,other])await k.setTeamMember(a,id,peer.actor,true);
  const set=async(id:string,opens:string,closes:string,zone='UTC')=>{
    const row=(await k.organization(a)).staffing.find(r=>r.team===id);
    await k.setTeamCapacity(a,id,peer.actor,1,row.allocation_revision,['av'],
      {zone,expires:{},off:[],shifts:[{days:[1,2,3,4,5,6,7],opens,closes}]});
  };
  const stats=async(day:string,id=team,zone='UTC')=>(await owner.query(scheduledHours,[tenant,id,zone,['av'],day,1])).rows[0];
  await set(team,'00:00','23:59');
  const solo=await stats('2027-01-01');
  assert.equal(solo.hours,8);assert.equal(solo.reserved,0);assert.equal(solo.shared,0);
  await set(team,'09:01','09:12');
  assert.equal((await stats('2027-03-01')).hours,11/60);
  await set(team,'00:00','04:00','America/New_York');
  assert.equal((await stats('2027-03-13',team,'America/New_York')).hours,3);
  assert.equal((await stats('2027-11-06',team,'America/New_York')).hours,5);
  await set(team,'01:12','01:38','America/New_York');
  assert.equal((await stats('2027-11-06',team,'America/New_York')).hours,52/60);
  await set(team,'09:00','15:00');await set(other,'13:00','17:00');
  const row=await stats('2027-01-01');
  assert.equal(row.hours,5);assert.equal(row.shared,1);assert.equal(row.reserved,1);
  assert.equal((await stats('2027-01-01',other)).hours,3);
  await k.setProviderLimits(a,{actor:peer.actor,daily:240,concurrent:null,revision:0});
  assert.equal((await stats('2027-01-01')).hours,2.5);
  assert.equal((await stats('2027-01-01',other)).hours,1.5);
});

test('shared limits serialize concurrent claims and restrict reassignment, dispatch and roster totals',async t=>{
  const {k,a,peer,publish,drain}=await setup(t);
  const ids:string[]=[],runs:string[]=[];
  for(const name of ['Production','Service']){
    const id=(await k.createUnit(a,'team',name)).id;ids.push(id);
    await k.setTeamMember(a,id,peer.actor,true);
    const row=(await k.organization(a)).staffing.find(s=>s.team===id);
    await k.setTeamCapacity(a,id,peer.actor,3,row.allocation_revision,[]);
    await publish(name,{type:'humanTask',assignment:'team',assignee:id,instructions:'Help'});
    runs.push(await k.start(a,name,1,randomUUID()));await drain();
  }
  const limits={actor:peer.actor,daily:300,concurrent:1,revision:0};
  await assert.rejects(k.setProviderLimits(peer,limits),/denied/);
  await assert.rejects(k.setProviderLimits(a,{...limits,daily:0}),/scheduled minutes/);
  assert.deepEqual(await k.setProviderLimits(a,limits),await k.setProviderLimits(a,limits));
  await assert.rejects(k.setProviderLimits(a,{...limits,daily:10}),/changed/);
  const previews=await Promise.all(ids.map(id=>k.dispatchTeam(a,id)));
  const claims=await Promise.allSettled(runs.map(run=>k.takeTeamTask(peer,run,'x',1,true)));
  assert.equal(claims.filter(r=>r.status==='fulfilled').length,1);
  const left=claims.findIndex(r=>r.status==='rejected');
  await assert.rejects(k.reassignTask(a,runs[left],'x',1,peer.actor,'Check cap'),/shared limit/);
  assert.equal((await k.dispatchTeam(a,ids[left])).changes.length,0);
  await assert.rejects(k.dispatchTeam(a,ids[left],previews[left].token),/changed/);
  assert.equal((await k.rosterReport(a,ids[left]))[0].occupied,1);
  await k.takeTeamTask(peer,runs[1-left],'x',2,false);
  assert.equal((await k.dispatchTeam(a,ids[left])).changes.length,1);
  await k.setProviderLimits(a,{...limits,revision:1,concurrent:0});
  assert.equal((await k.forecast(a,ids[left],'UTC',4,7,[])).future[0].hours,0);
});

test('handling minutes are assignment-specific, replay-safe, private and aggregated on completion',async t=>{
  const {k,a,peer,tenant,publish,drain,owner}=await setup(t);
  const team=(await k.createUnit(a,'team','Work')).id;
  await k.setTeamMember(a,team,peer.actor,true);
  await publish('Repair',{type:'humanTask',assignment:'team',assignee:team,instructions:'Help'});
  const run=await k.start(a,'Repair',1,randomUUID());await drain();
  await k.takeTeamTask(peer,run,'x',1,true);
  const data={run,node:'x',assignment:2,minutes:20,revision:0};
  await assert.rejects(k.recordEffort(a,data),/assigned/);
  await assert.rejects(k.recordEffort(peer,{...data,minutes:-1}),/minutes/);
  assert.deepEqual(await k.recordEffort(peer,data),await k.recordEffort(peer,data));
  await assert.rejects(k.recordEffort(peer,{...data,minutes:1}),/changed/);
  await k.recordEffort(peer,{...data,revision:1,minutes:25});
  assert.equal((await k.assigned(peer))[0].effort.minutes,25);
  await k.takeTeamTask(peer,run,'x',2,false);await k.takeTeamTask(peer,run,'x',3,true);
  assert.equal((await k.assigned(peer))[0].effort,null);
  await assert.rejects(k.recordEffort(peer,data),/assigned/);
  await k.recordEffort(peer,{...data,assignment:4,minutes:5});
  await k.complete(peer,run,'x');await drain();
  await assert.rejects(k.recordEffort(peer,{...data,assignment:4}),/assigned/);
  await owner.query("UPDATE kernel.events SET occurred_at=now()-interval '1 day' WHERE tenant=$1 AND event='task.completed'",[tenant]);
  assert.deepEqual((await k.forecast(a,team,'UTC',4,7,[])).effort,{measured:1,completed:1,average:30,median:30,p90:30});
});

test('dispatch preserves specialist capacity and applies only reviewed tasks atomically',async t=>{
  const {k,a,peer,publish,drain}=await setup(t);
  const team=(await k.createUnit(a,'team','Support')).id;
  for(const p of [a,peer]){
    await k.setTeamMember(a,team,p.actor,true);
    const staff=(await k.organization(a)).staffing.find(s=>s.actor===p.actor);
    await k.setTeamCapacity(a,team,p.actor,1,staff.allocation_revision,p===a?['network']:[]);
  }
  const step={type:'humanTask',assignment:'team',assignee:team,instructions:'Help'};
  await publish('Simple',step);await publish('Specialist',{...step,requiredSkills:['network']});
  const first=await k.start(a,'Simple',1,randomUUID());await drain();await k.setPriority(a,first,3,1);
  const second=await k.start(a,'Specialist',1,randomUUID());await drain();
  const plan=await k.dispatchTeam(a,team);
  assert.deepEqual(plan.changes.map(p=>[p.run,p.provider]),[[first,peer.actor],[second,a.actor]]);
  for(const ids of [[],[first,first],[first,randomUUID()]])
    await assert.rejects(k.dispatchTeam(a,team,plan.token,ids),/distinct/);
  assert.equal((await k.teamQueue(a)).length,2);
  const applied=await k.dispatchTeam(a,team,plan.token,[second]);
  assert.equal(applied.more,true);assert.equal(applied.changes.length,1);
  assert.equal((await k.teamQueue(a))[0].run,first);
  await assert.rejects(k.dispatchTeam(a,team,plan.token,[first]),/changed/);
});

test('a single unrestricted desk has zero reserved hours throughout long and short projections',async t=>{
  const {a,k,peer}=await setup(t);
  const team=(await k.createUnit(a,'team','Only team')).id;
  await k.setTeamMember(a,team,peer.actor,true);
  const row=(await k.organization(a)).staffing.find(r=>r.team===team);
  await k.setTeamCapacity(a,team,peer.actor,4,row.allocation_revision);
  for(const days of [7,14,28,90]){
    const series=await k.forecast(a,team,'UTC',8,days,[]);
    assert.ok(series.future.every(d=>d.shared===0&&d.hours===8&&d.reserved===0));
    assert.equal(project(series,baseline).reserved,0);
  }
});

test('service updates enforce catalog eligibility, tenant boundaries, retries and current feedback',async t=>{
  const {k,tenant,a,peer,owner,publish}=await setup(t);
  const definition='Help',id=randomUUID();
  await publish(definition,{type:'humanTask',assignee:a.actor,instructions:'Help'});
  const edit={id,revision:0,kind:'incident' as const,state:'published' as const,definition,
    title:'Printer outage',body:'Use the second floor',starts_at:null,ends_at:null};
  await assert.rejects(k.publishNotice(peer,edit),/denied/);
  await assert.rejects(k.serviceNotices(peer),/denied/);
  await k.join(peer.actor,'Peer',(await k.invite(a,'initiator')).code);
  const other={actor:a.actor,...await k.createWorkspace(a.actor,'Lead','Other')};
  await assert.rejects(k.publishNotice(other,edit),/published service/);
  const published=await k.publishNotice(a,edit);
  assert.deepEqual(await k.publishNotice(a,edit),published);
  assert.deepEqual(await k.serviceNotices(other),[]);
  const reaction={...published,sequence:0,following:true,helpful:false};
  await assert.rejects(k.respondToNotice(other,reaction),/changed/);
  assert.deepEqual(await k.respondToNotice(peer,reaction),{sequence:1});
  assert.deepEqual(await k.respondToNotice(peer,reaction),{sequence:1});
  await assert.rejects(k.respondToNotice(peer,{...reaction,helpful:true}),/changed/);
  const [first]=(await k.advisoryBoard(a)).rows;
  assert.equal(first.followers,1);assert.equal(first.negative,1);assert.equal(first.history.length,1);
  const [visible]=await k.serviceNotices(a);
  assert.equal(visible.following,false);assert.equal(visible.helpful,null);assert.equal(visible.author,undefined);
  const changes=await Promise.allSettled(['A','B'].map(body=>k.publishNotice(a,{...edit,revision:1,body})));
  assert.equal(changes.filter(c=>c.status==='fulfilled').length,1);
  await assert.rejects(k.respondToNotice(peer,reaction),/changed/);
  const [updated]=await k.serviceNotices(peer);
  assert.equal(updated.unread,true);assert.equal(updated.helpful,null);
  assert.equal((await k.advisoryBoard(a)).rows[0].negative,0);
  const {id:team}=await k.createUnit(a,'team','Restricted');
  await owner.query('UPDATE kernel.service_directory SET audience=$3 WHERE tenant=$1 AND definition=$2',[tenant,definition,team]);
  assert.deepEqual(await k.serviceNotices(peer),[]);
  await assert.rejects(k.respondToNotice(peer,{...reaction,revision:2,sequence:1}),/changed/);
  await k.setTeamMember(a,team,peer.actor,true);
  await k.publishNotice(a,{...edit,revision:2,state:'resolved',body:'Fixed'});
  assert.equal((await k.serviceNotices(peer))[0].phase,'resolved');
  await k.publishNotice(a,{...edit,revision:3,state:'withdrawn'});
  assert.deepEqual(await k.serviceNotices(peer),[]);
  await assert.rejects(k.publishNotice(a,{...edit,revision:4}),/changed/);
  assert.equal((await k.advisoryBoard(a)).rows[0].history.length,4);
});

test('maintenance windows and guide lifecycle use the latest revision before filtering',async t=>{
  const {k,tenant,a,owner,publish}=await setup(t);
  const definition='Support',id=randomUUID(),stamp=(h:number)=>new Date(Date.now()+h*3600000).toISOString();
  await publish(definition,{type:'humanTask',assignee:a.actor,instructions:'Help'});
  const window={id,revision:0,kind:'maintenance' as const,state:'published' as const,definition,
    title:'Upgrade',body:'Use offline mode',starts_at:stamp(1),ends_at:stamp(3)};
  await assert.rejects(k.publishNotice(a,{...window,ends_at:stamp(-1)}),/later end/);
  await k.publishNotice(a,window);
  assert.equal((await k.serviceNotices(a))[0].phase,'scheduled');
  await k.publishNotice(a,{...window,revision:1,starts_at:stamp(-2)});
  assert.equal((await k.serviceNotices(a))[0].phase,'active');
  await owner.query('UPDATE kernel.service_advisories SET ends_at=$3 WHERE tenant=$1 AND id=$2 AND revision=2',[tenant,id,stamp(-1)]);
  assert.deepEqual(await k.serviceNotices(a),[]);
  const guide={...window,id:randomUUID(),kind:'guide' as const,starts_at:null,ends_at:null};
  await k.publishNotice(a,guide);
  await assert.rejects(k.publishNotice(a,{...guide,revision:1,state:'resolved'}),/type/);
  assert.equal((await k.serviceNotices(a))[0].phase,'guide');
  await k.publishNotice(a,{...guide,revision:1,state:'withdrawn'});
  assert.deepEqual(await k.serviceNotices(a),[]);
});

test('a suggested service opens for review and keeps the original draft private and recoverable',async t=>{
  const {k,a,publish}=await setup(t);
  const definition='Printer',id=randomUUID(),suggestion={id:randomUUID(),definition,version:1};
  await publish(definition,{type:'humanTask',assignee:a.actor,instructions:'Help'});
  const answers={subject:'Printer',details:'Private notes',context:''};
  const files=[{id:randomUUID(),name:'original.txt',data:Buffer.from('Private').toString('base64')}];
  await assert.rejects(k.generalDraft(a,id,'general',answers,files,{...suggestion,version:2}),/changed/);
  assert.equal((await k.requesterCatalog(a)).drafts.length,0);
  for(let i=0;i<2;i++)assert.deepEqual(await k.generalDraft(a,id,'general',answers,files,suggestion),{id:suggestion.id});
  assert.equal((await k.requesterCatalog(a)).drafts.length,2);
  assert.equal((await k.requestDraft(a,id)).draft!.answers.details,'Private notes');
  assert.deepEqual((await k.requestDraft(a,suggestion.id)).draft!.answers,{});
});

test('request experience separates respondent counts, first responses and linked follow-ups without exposing individual scores',async t=>{
  const {k,tenant,a,peer,publish,drain,owner}=await setup(t);
  const service='Secure print';
  await publish(service,{type:'humanTask',assignee:a.actor,instructions:'Check the printer'});
  const users=[a,peer,{tenant,actor:randomUUID()}];
  for(const user of users.slice(1))await k.join(user.actor,'Reader',(await k.invite(a,'initiator')).code);
  const runs=[];
  const rating={revision:0,satisfaction:5,ease:4};
  for(const user of users){
    const run=await k.start(user,service,1,randomUUID());runs.push(run);
    await assert.rejects(k.rateRequest(user,run,rating),/closed/);
    await drain();await k.complete(a,run,'x');await drain();
  }
  const [first,second,third]=runs;
  const other={actor:a.actor,...await k.createWorkspace(a.actor,'Operator','Other workspace')};
  await assert.rejects(k.rateRequest(other,first,rating),/closed/);
  await assert.rejects(k.rateRequest(peer,first,rating),/closed/);
  await assert.rejects(k.experience(peer,30),/denied/);
  await assert.rejects(k.experience(a,4),/period/);
  for(const ease of [0,6,2.1,'3',null])await assert.rejects(k.rateRequest(a,first,{...rating,ease}),/ratings/);
  const saved=await k.rateRequest(a,first,rating);
  assert.deepEqual(await k.rateRequest(a,first,rating),saved);
  assert.deepEqual((await k.requestDetail(a,first)).rating,saved);
  await k.rateRequest(peer,second,rating);
  assert.equal((await k.experience(a,30))[0].satisfied,null);
  await k.rateRequest(users[2],third,{...rating,satisfaction:2,ease:1});
  await k.followClosed(a,first,randomUUID(),'Please recheck this.');
  await k.followClosed(a,first,randomUUID(),'One other question.');
  const open=await k.start(a,service,1,randomUUID());
  const row=(await k.experience(a,30)).find(r=>r.service===service)!;
  assert.deepEqual([row.total,row.responded,row.open_unanswered,row.followed,row.closed,row.responses,row.satisfied,row.ease],
    [4,3,1,1,3,3,67,3]);
  const csv=experienceCSV([{...row,service:'=Danger,"Summary"'}],30);
  assert.ok(csv.includes("'=Danger,"));assert.ok(!csv.includes(open));assert.ok(csv.endsWith(',67,3'));
  assert.equal(row.pending?.[0].run,open);assert.ok(row.p90!==null&&row.median!==null&&row.p90>=row.median);
  assert.deepEqual(await k.experience(other,30),[]);
  const conflict=await Promise.allSettled([1,2].map(ease=>k.rateRequest(a,first,{...rating,revision:1,ease})));
  assert.equal(conflict.filter(r=>r.status==='fulfilled').length,1);
  const clear={revision:2,satisfaction:null,ease:null};
  await k.rateRequest(a,first,clear);
  assert.deepEqual(await k.rateRequest(a,first,clear),{...clear,revision:3});
  assert.equal((await k.experience(a,30)).find(r=>r.service===service)?.ease,null);
  assert.equal((await owner.query("SELECT FROM kernel.events WHERE tenant=$1 AND run=$2 AND event IN ('request.rated','request.rating_removed')",[tenant,first])).rowCount,3);
});

test('customer scores require ticket ownership and an enabled portal, and remain separate from staff data',async t=>{
  const {k,a,tenant,drain}=await setup(t);
  const customer=randomUUID(),settings={revision:0,slug:randomUUID(),enabled:true,title:'Portal',intro:'Help',accent:'plum',
    forms:[{topic:'Print',prompt:'What happened?',provider:a.actor}]};
  await k.portalSettings(a,settings);
  const {run}=await k.support(tenant,customer,'submit',{revision:1,id:randomUUID(),topic:'Print',subject:'Stuck',details:'Paper jam'}) as {run:string};
  await drain();await k.complete(a,run,'fulfill');await drain();
  const edit={run,revision:0,satisfaction:4,ease:2};
  await assert.rejects(k.support(tenant,randomUUID(),'rate',edit),/unavailable/);
  await assert.rejects(k.rateRequest(a,run,edit),/closed/);
  await k.support(tenant,customer,'rate',edit);
  const detail=await k.support(tenant,customer,'ticket',{run}) as {rating:{satisfaction:number}};
  assert.equal(detail.rating.satisfaction,4);
  const [row]=await k.experience(a,14);
  assert.deepEqual([row.channel,row.service,row.responses,row.satisfied],['Portal','Print',1,null]);
  await k.portalSettings(a,{...settings,revision:1,enabled:false});
  await assert.rejects(k.support(tenant,customer,'rate',edit),/denied/);
});

test('draft activity measures committed actions without counting retries, edits or expired records as discards',async t=>{
  const {k,a,tenant,peer,owner,publish}=await setup(t);
  await publish('Door',{type:'humanTask',assignee:a.actor,instructions:'Open'});
  const first=randomUUID(),second=randomUUID(),third=randomUUID();
  await k.join(peer.actor,'Another requester',(await k.invite(a,'initiator')).code);
  await assert.rejects(k.draftActivity(peer,7),/denied/);
  for(const id of [first,first,second])await k.createRequestDraft(a,id,'Door',1);
  await k.createRequestDraft(peer,third,'Door',1);
  const revision=(await k.requestDraft(a,first)).draft!.revision;
  await k.submitRequestDraft(a,first,revision);await k.submitRequestDraft(a,first,revision);
  await k.discardRequestDraft(a,second,1);
  await owner.query("UPDATE kernel.intake_drafts SET updated_at=now()-interval '8 days' WHERE tenant=$1 AND id=$2",[tenant,third]);
  const customer=randomUUID(),config={slug:randomUUID(),enabled:true,title:'Service desk',accent:'teal',intro:'How can we help?',
    forms:[{topic:'Help',prompt:'What happened?',provider:a.actor}],revision:0};
  await k.portalSettings(a,config);
  const input={id:randomUUID(),revision:1,draftRevision:0,topic:'Help',subject:'Private',details:'Details'};
  await k.support(tenant,customer,'save-draft',input);
  await k.support(tenant,customer,'save-draft',{...input,draftRevision:1});
  for(let n=0;n<2;n++)await k.support(tenant,customer,'submit',{...input,draftRevision:2});
  const id=randomUUID();
  await k.support(tenant,customer,'save-draft',{...input,id});
  assert.equal((await k.draftActivity(a,7))[1].pending,1);
  await k.support(tenant,customer,'discard-draft',{id,draftRevision:1});
  await k.support(tenant,customer,'save-draft',{...input,id:randomUUID()});
  await owner.query("UPDATE kernel.support_drafts SET expires_at=now()-interval '1 hour' WHERE tenant=$1",[tenant]);
  assert.deepEqual(await k.draftActivity(a,7),[
    {channel:'Workspace',created:3,submitted:1,discarded:1,pending:1,inactive:1},
    {channel:'Portal',created:3,submitted:1,discarded:1,pending:0,inactive:0}]);
  assert.equal((await k.requesterCatalog(peer)).drafts[0].inactive,true);
  assert.equal((await k.requesterCatalog(a)).drafts.length,0);
  await assert.rejects(k.requestDraft(a,third),/unavailable/);
  await owner.query("UPDATE kernel.draft_activity SET day=day-8 WHERE tenant=$1",[tenant]);
  assert.equal((await k.draftActivity(a,7))[0].created,0);
  assert.equal((await k.draftActivity(a,14))[0].created,3);
});
