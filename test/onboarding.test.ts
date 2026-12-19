import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture} from '../scripts/fixture.ts';
import {validateChildInputs,childAnswers} from '../src/child-inputs.ts';

test('child mappings validate field types, required visibility and the permitted data passed to each child',()=>{
  const q={id:'date',label:'Start date',kind:'date' as const,required:true};
  const target={...q,id:'first'},mapping=[{from:'date',to:'first'}];
  validateChildInputs([q],[target],mapping);
  assert.throws(()=>validateChildInputs([{...q,kind:'text'}],[target],mapping),/compatible/);
  assert.throws(()=>validateChildInputs([{...q,required:false}],[target],mapping),/must supply/);
  assert.throws(()=>validateChildInputs([q],[target],[{from:'missing',to:'first'}]),/missing/);
  assert.deepEqual({...childAnswers([target],mapping,[{...q,value:'2027-02-01'},{id:'private',label:'Personal note',value:'Internal'}])},{first:'2027-02-01'});
});

test('onboarding publishes atomically, pins hidden department workflows, maps intake, and joins before readiness review',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Administrator','Onboarding');
  const who=(actor:string)=>({tenant,actor}),a=who('admin'),worker=who('local-worker'),r=who('starter'),manager=who('supervisor');
  for(const [actor,role] of [['starter','initiator'],['supervisor','manager'],['it','provider'],['people','provider'],['facilities','provider']] as const)
    await k.join(actor,actor,(await k.invite(a,role)).code);
  const team=await k.createUnit(a,'team','IT operations');
  await k.setTeamMember(a,team.id,'it',true);
  const settings={name:'New hire',owners:['provider/people','team/'+team.id,'provider/facilities'],manager:'supervisor'};
  await assert.rejects(k.installOnboarding(r,randomUUID(),settings),/denied/);
  await assert.rejects(k.installOnboarding(a,randomUUID(),{...settings,owners:['provider/people','provider/missing','provider/facilities']}),/eligible provider/);
  assert.equal((await k.versions(a,settings.name+' · People operations')).length,0);
  const command=randomUUID();await Promise.all([k.installOnboarding(a,command,settings),k.installOnboarding(a,command,settings)]);
  await assert.rejects(k.installOnboarding(a,command,{...settings,name:'Other name'}),/different settings/);
  assert.deepEqual((await k.requests(r)).services.map(s=>s.definition),[settings.name]);
  await assert.rejects(k.start(r,'New hire · IT',1,'direct',{employee:'Sam',startDate:'2027-02-01'}),/available/);
  const run=await k.start(r,'New hire',1,'hire',{newHire:'Sam',firstDay:'2027-02-01'});
  const drain=async()=>{while(await k.advance(worker)){}};
  await drain();assert.equal((await k.operations(manager)).find(row=>row.run===run)?.waiting_children,true);
  const pending=(await k.teamQueue(who('it')))[0];await k.takeTeamTask(who('it'),pending.run,pending.node,pending.assignment_revision,true);
  const q={page:0,status:'reply',term:'',anchor:''},question=randomUUID();
  await k.ask(who('it'),pending.run,pending.node,question,'Can we substitute a loaner?');
  const waiting=await k.requestPage(r,q);
  assert.equal(waiting.awaiting_reply,1);assert.equal(waiting.matched,1);assert.equal(waiting.runs[0].run,run);
  assert.ok(waiting.runs[0].needs_reply);assert.equal((await k.requestPage(a,q)).awaiting_reply,0);
  const children=(await k.requestDetail(r,run)).children;
  assert.deepEqual(children.filter(c=>c.needs_reply).map(c=>c.run),[pending.run]);
  await k.reply(r,pending.run,pending.node,question,'Yes');
  assert.equal((await k.requestPage(r,q)).matched,0);
  for(const actor of ['people','it','facilities']){
    const task=(await k.assigned(who(actor)))[0];
    assert.deepEqual(task.answers.map((answer:{value:string})=>answer.value),['Sam','2027-02-01']);
    assert.ok(!(await k.operations(manager)).some(row=>row.run===run && row.kind==='approval'));
    await k.complete(who(actor),task.run,task.node);await drain();
  }
  assert.ok((await k.operations(manager)).some(row=>row.run===run && row.kind==='approval'));
  await k.complete(manager,run,'readiness','approved');await drain();
  assert.equal((await k.inspect(a,run)).outcome,'Employee ready to start');
});
