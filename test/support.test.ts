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

test('the published projection hides drafts and portal answers are checked',async t=>{
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});
  t.after(()=>pool.end());
  const k=new Kernel(pool),actor=randomUUID();
  const a={actor,...await k.createWorkspace(actor,'Operator','Domain A')};
  const config={slug:randomUUID(),title:'Help',intro:'Questions',enabled:true,revision:0,accent:'teal',
    articles:[{id:randomUUID(),category:'Guides',title:'Draft',body:'Private',published:false}],
    forms:[{topic:'Help',prompt:'Describe the issue',provider:'',questions:[
      {id:'tool',kind:'choice',label:'Tool',required:true,options:['Editor','Viewer']},
      {id:'date',kind:'date',label:'First seen',required:true,when:{question:'tool',equals:'Editor'}}
    ]}]};
  await assert.rejects(k.portalSettings(a,{...config,forms:[{...config.forms[0],questions:[
    {id:'assetRef',label:'Asset',kind:'asset',required:true}]}]}),/dates only/);
  // The own address is not a setting: a saved domain is ignored (ADR-031).
  const x=await k.portalSettings(a,{...config,domain:randomUUID()+'.example.test',verified:true});
  assert.equal(x?.domain,'');assert.equal(x?.verified,false);
  const site=await k.findPortal(config.slug);
  assert.deepEqual(site.articles,[]);assert.equal(site.challenge,undefined);assert.equal(site.domain,null);
  const customer=randomUUID(),request={topic:'Help',revision:1,id:randomUUID(),subject:'File error',details:'Unable to open'};
  const send=(responses:unknown)=>k.support(a.tenant,customer,'submit',{...request,responses});
  await assert.rejects(send({tool:'Editor'}),/required question/);
  await assert.rejects(send({tool:'Wrong'}),/listed answer/);
  await assert.rejects(send({tool:'Editor',date:'2026-02-30'}),/valid date/);
  await send({tool:'Viewer'});
  await assert.rejects(send({tool:'Editor',date:'2026-01-01'}),/Start key conflicts/);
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

test('a customer adds files while they write, puts a picture in the text, and only they see the files before they send it',async t=>{
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});t.after(()=>pool.end());
  const k=new Kernel(pool),actor=randomUUID(),customer=randomUUID(),other=randomUUID(),admin={actor,...await k.createWorkspace(actor,'Operator','Pictures')};
  await k.portalSettings(admin,{slug:randomUUID(),enabled:true,title:'Help',intro:'Questions',accent:'teal',revision:0,forms:[{topic:'Orders',prompt:'What is wrong?',provider:actor}]});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
  const draft=randomUUID(),picture={id:randomUUID(),name:'screen.png',data:png.toString('base64')},note={id:randomUUID(),name:'note.txt',data:Buffer.from('Order 42').toString('base64')};
  const add=(file:unknown,who=customer)=>k.support(admin.tenant,who,'upload',{draft,file}) as Promise<{id:string;name:string;type:string;size:number}[]>;
  assert.deepEqual((await add(picture)).map(f=>[f.name,f.type,f.size]),[['screen.png','image/png',png.length]]);
  assert.equal((await add(note)).length,2);
  await assert.rejects(add(picture),/already added/);
  await assert.rejects(add({...picture,id:randomUUID(),name:'fake.png',data:Buffer.from('not a picture').toString('base64')}),/PNG or JPEG/);
  // Another customer cannot see or take out these files, and cannot send them.
  assert.deepEqual(await k.support(admin.tenant,other,'uploads',{draft}),[]);
  await assert.rejects(k.portalUpload(admin.tenant,other,picture.id),/unavailable/);
  assert.deepEqual(await k.portalUpload(admin.tenant,customer,picture.id),{name:'screen.png',bytes:png});
  const extra=await add({id:randomUUID(),name:'extra.txt',data:Buffer.from('x').toString('base64')});
  assert.equal((await k.support(admin.tenant,customer,'drop-upload',{draft,id:extra[2].id}) as unknown[]).length,2);
  // A file of 10 MB goes the whole way, and one byte more does not.
  const full=Buffer.concat([png,Buffer.alloc(10*1024*1024-png.length)]),large={id:randomUUID(),name:'large.png',data:full.toString('base64')};
  await assert.rejects(add({...large,data:Buffer.concat([full,Buffer.alloc(1)]).toString('base64')}),/10 MB|size/);
  const text='## What broke\n\nThe box is **open**.\n\n![screen.png](file:'+picture.id+')';
  const ask={id:draft,topic:'Orders',subject:'Open box',details:text,revision:1,files:[picture.id,note.id]};
  await assert.rejects(k.support(admin.tenant,other,'submit',ask),/file is gone/);
  await assert.rejects(k.support(admin.tenant,customer,'submit',{...ask,files:[note.id]}),/picture in your text/);
  const {run}=await k.support(admin.tenant,customer,'submit',ask) as {run:string};
  assert.deepEqual(await k.support(admin.tenant,customer,'submit',ask),{run});
  assert.deepEqual(await k.support(admin.tenant,customer,'uploads',{draft}),[]);
  const ticket=await k.support(admin.tenant,customer,'ticket',{run}) as {description:string;details:string;files:{id:string;name:string}[]};
  assert.equal(ticket.description,text);
  assert.equal(ticket.details,'Support / Orders\nWhat is wrong?\nWhat broke\n\nThe box is open.\n\n[Picture: screen.png]');
  assert.deepEqual(ticket.files.map(f=>f.name).sort(),['note.txt','screen.png']);
  assert.deepEqual((await k.portalFile(admin.tenant,customer,run,picture.id)).bytes,png);
  await k.support(admin.tenant,customer,'attach',{run,file:large});
  assert.ok((await k.portalFile(admin.tenant,customer,run,large.id)).bytes.equals(full));
  const second=randomUUID(),again={...large,id:randomUUID()};
  await k.support(admin.tenant,customer,'upload',{draft:second,file:again});
  const sent=await k.support(admin.tenant,customer,'submit',{id:second,topic:'Orders',subject:'Big picture',details:'See the file.',revision:1,files:[again.id]}) as {run:string};
  assert.ok((await k.portalFile(admin.tenant,customer,sent.run,again.id)).bytes.equals(full));
});

test('a team lead reads and writes in the conversation of a customer question, with pictures, also when somebody else has the job',async t=>{
  const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1});t.after(()=>pool.end());
  const k=new Kernel(pool),actor=randomUUID(),customer=randomUUID(),admin={actor,...await k.createWorkspace(actor,'Operator','Lead talk')};
  await k.portalSettings(admin,{slug:randomUUID(),enabled:true,title:'Help',intro:'Questions',accent:'teal',revision:0,forms:[{topic:'Orders',prompt:'What is wrong?',provider:actor}]});
  const {run}=await k.support(admin.tenant,customer,'submit',{id:randomUUID(),topic:'Orders',subject:'Broken jar',details:'It came **broken**.',revision:1}) as {run:string};
  while(await k.advance({tenant:admin.tenant,actor:'local-worker'})){}
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const first=await k.updates(admin,'manager',run,0);
  assert.ok(first.target,'the lead can write to the customer');
  const shot={id:randomUUID(),name:'label.png',data:png};
  const post=(body:string)=>k.updates(admin,'manager',run,0,{...first.target!,id:randomUUID(),body});
  await assert.rejects(post('See this:\n\n![label.png](file:'+shot.id+')'),/not with this request/);
  assert.equal(await k.addFile(admin,run,'manager',shot),true);
  assert.deepEqual((await k.listFiles(admin,run,'manager')).map((f:{name:string})=>f.name),['label.png']);
  assert.equal((await k.getFile(admin,run,'manager',shot.id)).name,'label.png');
  const words='## The new jar\n\nIt goes out **today**.\n\n![label.png](file:'+shot.id+')';
  assert.equal((await post(words)).rows.at(-1)?.body,words);
  // The customer reads it and writes back with a picture of their own.
  const seen=await k.support(admin.tenant,customer,'ticket',{run}) as {node:string;revision:number;messages:{body:string;mine:boolean}[]};
  assert.deepEqual(seen.messages.map(m=>[m.body,m.mine]),[[words,false]]);
  const mine={id:randomUUID(),name:'box.png',data:png};
  await k.support(admin.tenant,customer,'attach',{run,file:mine});
  const reply='Thank you. **Here** is the box:\n\n![box.png](file:'+mine.id+')';
  const back=await k.support(admin.tenant,customer,'message',{run,id:randomUUID(),node:seen.node,revision:seen.revision,body:reply}) as {messages:{body:string}[]};
  assert.equal(back.messages.at(-1)?.body,reply);
  assert.equal((await k.updates(admin,'manager',run,0)).rows.length,2);
  // A person without the lead role cannot read it this way.
  await assert.rejects(k.updates({tenant:admin.tenant,actor:randomUUID()},'manager',run,0),/denied/);
  // What an employee asks stays with the person who does the job.
  const own=await k.generalRequest(admin,randomUUID(),'A private matter','Only for the person who does it','',[],'general');
  while(await k.advance({tenant:admin.tenant,actor:'local-worker'})){}
  await assert.rejects(k.updates(admin,'manager',own.run,0),/unavailable/);
  await assert.rejects(k.listFiles(admin,own.run,'manager'),/unavailable/);
  // The lead reads the first words of the customer too.
  assert.equal((await k.openRequest(admin,run)).description,'It came **broken**.');
});
