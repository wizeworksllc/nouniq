import test from 'node:test';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {fixture} from '../scripts/fixture.ts';
import {templates,templateSteps} from '../src/ui/templates.ts';

test('every shipped template reaches its configured outcome through assigned approvals and provider tasks',async t=>{
  const f=await fixture();t.after(f.close);const k=f.kernel;
  const {tenant}=await k.createWorkspace('admin','Admin','All services'),who=(actor:string)=>({tenant,actor}),a=who('admin');
  for(const [actor,role] of [['requester','initiator'],['provider','provider'],['approver','manager'],['delegate','manager']] as const)
    await k.join(actor,actor,(await k.invite(a,role)).code);
  const team=await k.createUnit(a,'team','Fulfillment');
  await k.setTeamMember(a,team.id,'provider',true);await k.setManager(a,'requester','approver');
  for(const template of templates){
    const nodes=templateSteps(template,'provider');
    for(const n of nodes){
      if(n.type==='approval' && n.assignment!=='requesterManager')n.assignee='approver';
      if(n.type==='humanTask' && n.assignment==='team')n.assignee=team.id;
    }
    await k.saveDraft(a,template.name,{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))});await k.publish(a,template.name,1);
    const run=await k.start(who('requester'),template.name,1,template.name,Object.fromEntries(template.questions.map((_,i)=>['q'+(i+1),'Example answer'])));
    for(let i=0;i<20;i++){
      while(await k.advance(who('local-worker'))){}
      const result=await k.inspect(a,run);
      if(result.state==='completed'){assert.equal(result.outcome,template.outcome);break;}
      const n=nodes.find(n=>n.id===result.node);
      if(n?.type==='approval'){
        const choices=await k.delegates(who('approver'),run,n.id);
        assert.ok(choices.some(c=>c.actor==='delegate'));assert.ok(!choices.some(c=>c.actor==='requester'));
        await assert.rejects(k.delegateApproval(who('approver'),run,n.id,1,'requester','Coverage'),/ineligible/);
        await k.delegateApproval(who('approver'),run,n.id,1,'delegate','Coverage');
        await assert.rejects(k.complete(who('approver'),run,n.id,'approved'),/unavailable/);
        await k.complete(who('delegate'),run,n.id,'approved');
      }else if(n?.type==='humanTask'){
        if(n.assignment==='team'){
          assert.ok((await k.inbox(who('provider'),'provider')).some(e=>e.event==='task.queued' && e.run===run));
          await k.takeTeamTask(who('provider'),run,n.id,1,true);
        }
        if(n.requireConfirmation){
          const id=randomUUID();await k.ask(who('provider'),run,n.id,id,'Please verify the repair.',true);
          await k.reply(who('requester'),run,n.id,id,'The repair works.','confirmed');
        }
        await k.complete(who('provider'),run,n.id);
      }else if(n?.type==='signal')await k.resumeWorkflow(a,run,n.id,n.name);
      else assert.fail('Unexpected waiting step');
    }
    assert.equal((await k.inspect(a,run)).state,'completed',template.name);
  }
  const metrics=await k.performance(who('approver'),7);
  assert.equal(metrics.reduce((n,r)=>n+r.completed,0),templates.reduce((n,t)=>n+t.tasks.length+Number(!!t.approval),0));
  assert.ok(metrics.every(r=>r.p90>=r.median && r.median>=0 && r.timed===0));
  await assert.rejects(k.performance(who('requester'),7),/denied/);
});
