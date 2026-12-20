import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {Kernel} from '../src/kernel.ts';

test('portal access is scoped to the published workspace and verified customer across a reused connection',async t=>{
  const app=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
  t.after(()=>app.end());
  const k=new Kernel(app),actor=randomUUID(),customer=randomUUID();
  const first=await k.createWorkspace(actor,'Operator','Support A');
  const second=await k.createWorkspace(actor,'Operator','Support B');
  const admin={tenant:first.tenant,actor};
  const config={slug:randomUUID(),enabled:true,title:'Service desk',accent:'teal',intro:'How can we help?',
    forms:[{topic:'Help',prompt:'What happened?',provider:actor}],revision:0};
  assert.equal(await k.findPortal(config.slug),undefined);
  await assert.rejects(k.portalSettings({...admin,actor:customer},config),/Access denied/);
  await assert.rejects(k.portalSettings(admin,{...config,forms:[{...config.forms[0],provider:customer}]}),/active provider/);
  await k.portalSettings(admin,config);
  assert.deepEqual((await k.findPortal(config.slug)).forms,[{topic:'Help',prompt:'What happened?'}]);
  await assert.rejects(k.portalSettings({tenant:second.tenant,actor},config),/unavailable/);
  await k.portalSettings({tenant:second.tenant,actor},{...config,slug:randomUUID()});
  const command={id:randomUUID(),topic:'Help',subject:'Example',details:'A private description',revision:1};
  const firstTicket=await k.support(first.tenant,customer,'submit',command) as {run:string};
  const secondTicket=await k.support(second.tenant,customer,'submit',command) as {run:string};
  assert.notEqual(firstTicket.run,secondTicket.run);
  await assert.rejects(k.support(first.tenant,customer,'ticket',secondTicket),/unavailable/);
  await assert.rejects(k.support(first.tenant,randomUUID(),'ticket',firstTicket),/unavailable/);
  assert.deepEqual(await k.workspaces('portal:'+customer),[]);
  await assert.rejects(k.support(first.tenant,customer,'submit',{...command,topic:'Private'}),/form has changed/);
  await k.portalSettings(admin,{...config,revision:1,enabled:false});
  assert.equal(await k.findPortal(config.slug),undefined);
  await assert.rejects(k.support(first.tenant,customer,'tickets',{}),/Access denied/);
  await assert.rejects(k.portalSettings(admin,{...config,revision:1}),/changed/);
  assert.equal((await k.support(second.tenant,customer,'tickets',{}) as unknown[]).length,1);
});

test('domain activation needs a current challenge, published projection hides drafts and third party hosts are unique',async t=>{
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
  t.after(()=>pool.end());
  const k=new Kernel(pool),actor=randomUUID(),domain=randomUUID()+'.example.test';
  const a={actor,...await k.createWorkspace(actor,'Operator','Domain A')};
  const b={actor,...await k.createWorkspace(actor,'Operator','Domain B')};
  const config={slug:randomUUID(),domain,title:'Help',intro:'Questions',enabled:true,revision:0,verified:true,accent:'teal',
    articles:[{id:randomUUID(),category:'Guides',title:'Draft',body:'Private',published:false}],
    forms:[{topic:'Help',prompt:'Describe the issue',provider:'',questions:[
      {id:'tool',kind:'choice',label:'Tool',required:true,options:['Editor','Viewer']},
      {id:'date',kind:'date',label:'First seen',required:true,when:{question:'tool',equals:'Editor'}}
    ]}]};
  await assert.rejects(k.portalSettings(a,{...config,domain:'someone-else.localhost'}),/hostname/);
  await assert.rejects(k.portalSettings(a,{...config,forms:[{...config.forms[0],questions:[
    {id:'assetRef',label:'Asset',kind:'asset',required:true}]}]}),/dates only/);
  const x=await k.portalSettings(a,config),y=await k.portalSettings(b,{...config,slug:randomUUID()});
  const challenge=x.challenge;assert.ok(challenge);assert.equal(x.verified,false);assert.notEqual(x.challenge,y.challenge);
  assert.equal(await k.portalHost(domain),null);
  await assert.rejects(k.verifyPortal(a,1,async()=>[['wrong']]),/TXT record/);
  await k.verifyPortal(a,1,async name=>{
    assert.equal(name,'_nouniq.'+domain);
    return [['nouniq-verification=',challenge]];
  });
  assert.equal(await k.portalHost(domain),config.slug);
  await assert.rejects(k.verifyPortal(b,1,async()=>[['nouniq-verification='+y.challenge]]),/already connected/);
  const site=await k.findPortal(config.slug);
  assert.deepEqual(site.articles,[]);assert.equal(site.challenge,undefined);
  const customer=randomUUID(),request={topic:'Help',revision:2,id:randomUUID(),subject:'File error',details:'Unable to open'};
  const send=(responses:unknown)=>k.support(a.tenant,customer,'submit',{...request,responses});
  await assert.rejects(send({tool:'Editor'}),/required question/);
  await assert.rejects(send({tool:'Wrong'}),/listed answer/);
  await assert.rejects(send({tool:'Editor',date:'2026-02-30'}),/valid date/);
  await send({tool:'Viewer'});
  await assert.rejects(send({tool:'Editor',date:'2026-01-01'}),/Start key conflicts/);
  const updated=await k.portalSettings(a,{...config,domain:'',revision:2});
  assert.equal(await k.portalHost(domain),null);assert.notEqual(updated.challenge,x.challenge);
});

test('reviewed service questions, conditional answers and private drafts stay versioned and single use',async t=>{
  const app=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});t.after(()=>app.end());
  const k=new Kernel(app),actor=randomUUID(),customer=randomUUID(),stranger=randomUUID();
  const {tenant}=await k.createWorkspace(actor,'Provider','Desk'),a={tenant,actor};
  const nodes=[{type:'start',id:'s',questions:[{id:'item',label:'Device',required:true},{id:'body',label:'Problem',required:true},
    {id:'internal_option',label:'Preferred visit',kind:'choice',options:['Online','On site'],required:true},
    {id:'visit_date',label:'Visit date',kind:'date',when:{question:'internal_option',equals:'On site'},required:true}]},
    {type:'humanTask',id:'do',assignee:actor,instructions:'Plan repair'},{type:'end',id:'end',outcome:'Complete'}];
  await k.saveDraft(a,'Device assistance',{nodes,edges:[{from:'s',to:'do'},{from:'do',to:'end'}]});await k.publish(a,'Device assistance',1);
  const service=(await k.portalServices(a))[0],form={topic:'Help',prompt:'Details',service:service.key,provider:''};
  const config={slug:randomUUID(),title:'Help',intro:'Get help',enabled:true,accent:'teal',revision:0,forms:[form]};
  await assert.rejects(k.portalSettings(a,config),/approve/);
  await k.portalSettings(a,{...config,forms:[{...form,includeService:true}]});
  const site=await k.findPortal(config.slug);
  assert.doesNotMatch(JSON.stringify(site.forms),/internal_option|Device assistance|visit_date/);
  assert.equal(site.forms[0].questions[1].when.question,'intake_0');
  const request={id:randomUUID(),topic:'Help',revision:1,subject:'Monitor',details:'No power',responses:{intake_0:'On site'}};
  const draft={...request,draftRevision:0};
  await k.support(tenant,customer,'save-draft',draft);
  assert.deepEqual(await k.support(tenant,stranger,'drafts',{}),[]);
  await assert.rejects(k.support(tenant,stranger,'discard-draft',{id:draft.id,draftRevision:1}),/changed/);
  const other=(await k.createWorkspace(actor,'Provider','Elsewhere')).tenant;
  await k.portalSettings({tenant:other,actor},{...config,slug:randomUUID(),forms:[{...form,service:''}]});
  assert.deepEqual(await k.support(other,customer,'drafts',{}),[]);
  const edit={...draft,draftRevision:1};
  await k.support(tenant,customer,'save-draft',edit);
  await assert.rejects(k.support(tenant,customer,'save-draft',edit),/changed/);
  await assert.rejects(k.support(tenant,customer,'submit',{...edit,draftRevision:2}),/Visit date/);
  const submit={...edit,responses:{intake_0:'On site',intake_1:'2027-04-14'}};
  await assert.rejects(k.support(tenant,customer,'submit',submit),/draft changed/);
  assert.deepEqual(await k.support(tenant,customer,'tickets',{}),[]);
  await assert.rejects(k.support(tenant,customer,'submit',{...submit,draftRevision:undefined}),/Resume the saved draft/);
  const body={...submit,draftRevision:2};
  const result=await k.support(tenant,customer,'submit',body) as {run:string};
  assert.deepEqual(await k.support(tenant,customer,'submit',body),result);
  assert.deepEqual(await k.support(tenant,customer,'drafts',{}),[]);
  while(await k.advance({tenant,actor:'local-worker'})){}
  assert.equal((await k.assigned(a))[0].answers.filter((q:{value:string})=>q.value==='2027-04-14').length,1);
  const ticket=await k.support(tenant,customer,'ticket',result) as {responses:unknown[]};
  assert.equal(ticket.responses.length,2);
  await k.support(tenant,customer,'save-draft',{...draft,id:randomUUID()});
  const [pending]=await k.support(tenant,customer,'drafts',{}) as {id:string}[];
  await k.portalSettings(a,{...config,revision:1,forms:[{...form,includeService:true}]});
  await assert.rejects(k.support(tenant,customer,'submit',{...body,id:pending.id,revision:2,draftRevision:1}),/draft changed/);
  await k.support(tenant,customer,'discard-draft',{id:pending.id,draftRevision:1});
  assert.deepEqual(await k.support(tenant,customer,'drafts',{}),[]);
});

test('a topic that is off stays in the settings but customers cannot see it or use it',async t=>{
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
  t.after(()=>pool.end());
  const k=new Kernel(pool),actor=randomUUID(),customer=randomUUID(),admin={actor,...await k.createWorkspace(actor,'Operator','Topics')};
  const config={slug:randomUUID(),enabled:true,title:'Help',intro:'Questions',accent:'plum',revision:0,
    forms:[{topic:'Orders',prompt:'What is wrong?',provider:''},{topic:'Invoices',prompt:'Which one?',provider:randomUUID(),off:true}]};
  await assert.rejects(k.portalSettings(admin,{...config,forms:config.forms.map(f=>({...f,provider:'',off:true}))}),/at least one topic/);
  const saved=await k.portalSettings(admin,config);
  assert.deepEqual(saved!.forms.map(f=>[f.topic,f.off??false]),[['Orders',false],['Invoices',true]]);
  assert.deepEqual((await k.findPortal(config.slug)).forms.map((f:{topic:string})=>f.topic),['Orders']);
  await assert.rejects(k.support(admin.tenant,customer,'submit',{id:randomUUID(),topic:'Invoices',subject:'Wrong',details:'A wrong amount',revision:1}),/form has changed/);
  assert.equal((await k.settingsPage(admin)).facts.topics,1);
});

test('a customer says that it is solved, only for their own open question, and a manager closes it',async t=>{
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});t.after(()=>pool.end());
  const k=new Kernel(pool),actor=randomUUID(),customer=randomUUID(),admin={actor,...await k.createWorkspace(actor,'Operator','Solved')};
  await k.portalSettings(admin,{slug:randomUUID(),enabled:true,title:'Help',intro:'Questions',accent:'teal',revision:0,forms:[{topic:'Orders',prompt:'What is wrong?',provider:actor}]});
  const {run}=await k.support(admin.tenant,customer,'submit',{id:randomUUID(),topic:'Orders',subject:'Two boxes',details:'They are missing',revision:1}) as {run:string};
  while(await k.advance({tenant:admin.tenant,actor:'local-worker'})){}
  const say={run,id:randomUUID()};
  await assert.rejects(k.support(admin.tenant,randomUUID(),'solved',say),/unavailable/);
  assert.equal((await k.support(admin.tenant,customer,'solved',say) as {closing:boolean}).closing,true);
  assert.equal((await k.support(admin.tenant,customer,'solved',say) as {closing:boolean}).closing,true);
  await assert.rejects(k.support(admin.tenant,customer,'solved',{run,id:randomUUID()}),/already under review/);
  const [waiting]=await k.pendingWithdrawals(admin);
  assert.equal(waiting.run,run);assert.equal(waiting.reason,'The customer says that it is solved.');
});
