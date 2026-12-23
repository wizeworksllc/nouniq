import {createSourceClient} from '../src/source-client.ts';
import {submitSignup} from './browser-signup.mjs';
import {pageUrl} from './browser-parts.mjs';
// Signed synthetic monitoring source and an authenticated requester/provider browser session.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID,generateKeyPairSync} from 'node:crypto';
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {launchBrowser} from './browser-launch.mjs';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321',project=process.env.NOUNIQ_STACK??'nouniq-integration-check';
const folder=await mkdtemp(join(tmpdir(),'nouniq-source-')),configFile=join(folder,'source.json'),trustFile=join(folder,'trust.json');
const env={...process.env,NOUNIQ_PORT:process.env.NOUNIQ_PORT??'4321',NOUNIQ_MAIL_PORT:process.env.NOUNIQ_MAIL_PORT??'4326',NOUNIQ_RECOVERY_MAIL_FILE:resolve('dev/recovery-mail.example.test.json'),NOUNIQ_INBOUND_CONFIG_FILE:configFile,NOUNIQ_PACKAGE_TRUST_FILE:trustFile};
const baseFiles=['-f','compose.yaml','-f','dev/compose.recovery-mail.yaml'];
function configure(enabled){
  execFileSync('docker',['compose','-p',project,...baseFiles,...(enabled?['-f','dev/compose.inbound.yaml','-f','dev/compose.package-trust.yaml']:[]),'up','--no-deps','--no-build','-d','api'],{env,windowsHide:true,stdio:'pipe'});
}
async function ready(){
  for(let i=0;i<100;i++){
    if(await fetch(origin+'/api/account-capabilities').then(r=>r.ok).catch(()=>false))return;
    await new Promise(r=>setTimeout(r,200));
  }
  throw Error('Isolated API did not become ready');
}
async function verifyAlertBurst(send,api,base){
  const count=16,ids=new Map(),start=performance.now();
  let cursor=0;
  async function signed(operation,body,expected=200){
    const response=await send(operation,body);
    assert.equal(response.status,expected,operation+' '+body.eventId);
    return response.json();
  }
  async function lane(){
    while(cursor<count){
      const eventId='burst-'+ ++cursor,alias=eventId+'-sensor';
      await signed('signals',{eventId:alias,node:'resolve',signal:'Resolved'},202);
      const replays=await Promise.all(Array.from({length:3},()=>signed('requests',{eventId})));
      const run=replays[0].run;
      assert.ok(run&&replays.every(result=>result.run===run));
      const update={eventId:alias,relatedTo:eventId,summary:'Sensor confirmed '+eventId+'.'};
      await Promise.all([signed('events',update),signed('events',update)]);
      ids.set(run,update);
    }
  }
  await Promise.all(Array.from({length:4},lane));
  assert.equal(ids.size,count);
  const deadline=performance.now()+60_000;
  const pending=new Set(ids.keys());
  while(pending.size){
    const assigned=await api(base+'tasks');
    for(const task of assigned.filter(t=>pending.has(t.run))){
      await api(base+'tasks/'+task.run+'/investigate/complete',{});
      pending.delete(task.run);
    }
    assert.ok(performance.now()<deadline,'A burst incident did not reach its assigned responder');
    if(pending.size)await new Promise(r=>setTimeout(r,250));
  }
  for(const [run,update] of ids){
    let status;
    do{
      status=await signed('status',{eventId:update.eventId});
      assert.equal(status.run,run);
      if(status.state==='completed')break;
      assert.ok(performance.now()<deadline,'A correlated incident did not finish');
      await new Promise(r=>setTimeout(r,250));
    }while(true);
    const timeline=await signed('timeline',{eventId:update.relatedTo});
    assert.equal(timeline.events.filter(e=>e.summary===update.summary).length,1);
    assert.equal(timeline.events.filter(e=>e.event==='run.completed').length,1);
  }
  console.log('Passed signed burst of 48 root submissions, 32 related submissions and 16 early resolution signals. All 16 distinct incidents completed in '+((performance.now()-start)/1000).toFixed(1)+' seconds.');
}
const browser=await launchBrowser();
let configured=false,fileCreated=false,trustCreated=false;
try{
  const page=await browser.newPage(),faults=[];
  page.on('pageerror',e=>faults.push(e.message));
  const button=(name)=>page.getByRole('button',{name,exact:true});
  async function api(path,data){
    const res=await page.request.fetch(origin+path,{method:data?'POST':'GET',data,headers:{Origin:origin}});
    assert.ok(res.ok(),path+' returned '+res.status());return res.json();
  }
  await page.goto(origin+'/login');await button('I am new here').click();
  await page.getByLabel('Your name',{exact:true}).fill('Incident operator');
  await page.getByRole('textbox',{name:'Work email',exact:true}).fill('incident-'+randomUUID()+'@example.test');
  await page.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('hex'));
  await submitSignup(page);await page.waitForURL('**/workspace');
  const actor=(await api('/api/auth/get-session')).user.id;
  const {tenant}=await api('/api/workspaces',{title:'Incident response rehearsal',key:randomUUID()});
  const base='/api/tenants/'+tenant+'/',definition='Investigate lobby incident';
  const nodes=[{id:'s',type:'start'},{id:'investigate',type:'humanTask',assignee:actor,instructions:'Investigate the lobby sensor.'},
    {id:'resolve',type:'signal',name:'Resolved'},{id:'done',type:'end',outcome:'Lobby incident resolved'}];
  await api(base+'drafts',{definition,revision:0,graph:{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))}});
  await api(base+'publish',{definition,revision:1});
  const secret=randomBytes(32),stamp=Date.now();
  const source={tenant,actor,definition,version:1,timeline:true,signals:['Resolved'],holdEarlySignals:true,relatedEvents:true,diagnosticOrigins:['https://monitor.example.test'],
    keys:[{id:'rotation-b',secret:secret.toString('hex'),from:new Date(stamp-60000).toISOString(),until:new Date(stamp+3600000).toISOString()}]};
  const gateway={kind:'mail',tenant,mailbox:'desk@example.test',deliveryActor:actor,reviewActor:actor,senders:{'sender@example.test':actor},keys:source.keys};
  // The API runs as another user, so on Linux it must be able to read these two files. Only we can open the folder.
  await writeFile(configFile,JSON.stringify({monitor:source,budget:{...source,requestsPerMinute:1},gateway}),{mode:0o644});fileCreated=true;
  const releaseKeys=generateKeyPairSync('ed25519'),keyId='acceptance';
  const signer={id:keyId,privateKey:releaseKeys.privateKey.export({type:'pkcs8',format:'pem'}).toString()};
  const trusted=[{issuer:tenant,id:keyId,publicKey:releaseKeys.publicKey.export({type:'spki',format:'pem'}).toString()}];
  await writeFile(trustFile,JSON.stringify({[tenant]:{signer,trusted,requireSigned:true}}),{mode:0o644});trustCreated=true;
  configured=true;configure(true);await ready();
  const at=(role,view,extra)=>page.goto(pageUrl(origin,tenant,role,view,extra));
  await at('designer','Changes',{q:definition});
  const download=page.waitForEvent('download');await button('Save a copy as a file').click();
  const parts=[];for await(const part of await (await download).createReadStream())parts.push(part);
  const original=Buffer.concat(parts),envelope=JSON.parse(original);assert.equal(envelope.keyId,keyId);
  assert.equal(envelope.issuer,tenant);assert.ok(!original.toString().includes('PRIVATE KEY'));
  async function selectPackage(bytes,target='Signed incident copy'){
    await page.locator('input[type=file]:enabled').setInputFiles({name:'workflow.json',mimeType:'application/json',buffer:bytes});
    await page.getByLabel('Its name here').fill(target);
    await page.getByLabel(/^Person who does the work for /).selectOption(actor);
  }
  await at('designer','Import');
  await selectPackage(Buffer.from(JSON.stringify({...envelope,content:envelope.content.replace('Lobby incident resolved','Different outcome')})));
  await button('Bring it in').click();
  await page.getByText('The workflow signature could not be verified.',{exact:true}).waitFor();
  await selectPackage(original);await button('Bring it in').click();
  await page.getByText('It is here. Nobody sees it before you publish.').waitFor();
  await at('designer','Workflows');
  await page.getByRole('row').filter({hasText:'Signed incident copy'}).getByText(/Not live yet/).waitFor();

  const clients=Object.fromEntries(['monitor','budget','gateway'].map(name=>[name,
    createSourceClient({origin,source:name,keyId:'rotation-b',secret:secret.toString('hex')})]));
  const send=(action,data,name='monitor')=>clients[name](action,data);
  const contract=await (await page.request.get(origin+'/api/v1/openapi.json')).json();
  for(const operation of ['service','requests','events','status','signals','mail']){
    assert.ok(contract.paths['/api/v1/sources/{source}/'+operation].post.responses['429']);
  }
  const discovery=await send('service',{});
  assert.equal(discovery.status,200);
  assert.deepEqual(await discovery.json(),{definition,version:1,hours:'Intake anytime. Fulfillment by arrangement.',questions:[],summary:'',searchPhrases:''});
  const root={eventId:'main-alert',diagnosticUrl:'https://monitor.example.test/incidents/lobby'},summary='A second sensor confirmed the lobby outage.';
  const earlyEvent={eventId:'second-sensor',node:'resolve',signal:'Resolved'};
  const heldSignal=await send('signals',earlyEvent);assert.equal(heldSignal.status,202);assert.equal((await heldSignal.json()).state,'awaiting_request');
  const created=await send('requests',root);assert.equal(created.status,200);const {run}=await created.json();
  assert.equal((await (await send('requests',root)).json()).run,run);
  const related={eventId:'second-sensor',relatedTo:root.eventId,summary};
  assert.equal((await send('events',related)).status,200);assert.equal((await send('events',related)).status,200);
  const route=role=>origin+'/workspace?'+new URLSearchParams({workspace:tenant,role,...(role==='provider'?{q:run}:{view:'My requests',request:run})});
  await page.goto(route('initiator'));const event=page.getByRole('list',{name:'What happened'}).getByRole('listitem').filter({hasText:summary});await event.waitFor();
  assert.equal(await event.count(),1);
  // Linking the second sensor should apply the earlier recovery without a second signal.

  assert.equal(await page.getByRole('link',{name:'See what the monitor saw'}).count(),0);
  await page.goto(route('provider'));
  const diagnostics=page.getByRole('link',{name:'See what the monitor saw'});
  await diagnostics.waitFor();assert.equal(await diagnostics.getAttribute('href'),root.diagnosticUrl);
  await button('Mark it done').click();await page.getByText('Done. Good work.').first().waitFor();
  await page.goto(route('initiator'));await page.getByRole('main').getByText(/^Lobby incident resolved/).first().waitFor();
  const status=await (await send('status',{eventId:related.eventId})).json();assert.equal(status.state,'completed');assert.equal(status.run,run);
  if(process.argv.includes('--timeline')){
    const progress=await (await send('timeline',{eventId:related.eventId})).json();
    assert.equal(progress.run,run);assert.ok(progress.events.some(e=>e.summary==='Workflow completed'));
    assert.ok(!JSON.stringify(progress).includes(root.diagnosticUrl));
    assert.deepEqual((await (await send('timeline',{eventId:root.eventId,after:progress.next})).json()).events,[]);
    console.log('Passed signed requester timeline, linked event lookup, cursor and private diagnostic exclusion.');
  }
  assert.equal((await send('signals',earlyEvent)).status,200);
  assert.equal((await send('events',{...related,eventId:'late-event'})).status,400);
  let blocked;
  for(let i=0;i<4;i++){const response=await send('requests',{eventId:'budget-event'},'budget');if(response.status===429){blocked=response;break;}assert.equal(response.status,200);}
  assert.ok(blocked);assert.ok(Number(blocked.headers.get('retry-after'))>=1);assert.deepEqual(faults,[]);
  const [policy]=await api(base+'catalog-settings');
  await api(base+'catalog-settings',{id:policy.id,revision:policy.revision,retired:false,audience:null,hours:'',review:'2020-01-01'});
  await at('designer','Inbox');
  const reminder=page.getByRole('region',{name:'Look at these again'});
  await reminder.getByRole('button',{name:'Check '+definition,exact:true}).click();
  await reminder.getByLabel('What did you find?').fill('Checked responder routing and the resolution signal.');
  await reminder.getByLabel('Check it again on').fill('2099-01-03');
  await reminder.getByRole('button',{name:'It is right',exact:true}).click();
  await page.getByText('You checked “'+definition+'”. The next time is January 3, 2099.').waitFor();
  assert.equal((await api(base+'catalog-settings'))[0].review_on,'2099-01-03');
  assert.equal(await reminder.count(),0);assert.deepEqual(faults,[]);
  const mail={messageId:'gateway-hold',from:'sender@example.test',to:'desk@example.test',authenticated:false,automatic:false,subject:'Conference room',body:'Please inspect the display.'};
  const held=await send('mail',mail,'gateway');assert.equal(held.status,202);
  const review=await held.json();assert.equal(review.state,'held');
  const mailState=async()=>(await (await send('mail-status',{messageId:mail.messageId},'gateway')).json()).state;
  assert.equal(await mailState(),'held');
  await at('designer','Email');
  const incoming=page.getByRole('region',{name:'Came in, and waits for you'});
  await incoming.getByText(/^From gateway, /).waitFor();
  await incoming.getByRole('button',{name:'Open the email: Gateway could not verify the sender',exact:true}).click();
  await incoming.getByLabel('What did you find?').fill('Gateway confirmed the sender and will redeliver.');
  await button('Let it come in again').click();
  await page.getByText('The mail server can send it again now.').waitFor();
  assert.equal(await mailState(),'retry');
  const corrected=await send('mail',{...mail,authenticated:true},'gateway');assert.equal(corrected.status,200);
  const accepted=await corrected.json();assert.ok(accepted.run);
  assert.equal(await mailState(),'received');
  assert.equal((await (await send('mail',{...mail,authenticated:true},'gateway')).json()).run,accepted.run);
  await page.getByLabel('Which incoming emails').selectOption('received');
  await incoming.getByRole('button',{name:'Open the email: Gateway could not verify the sender',exact:true}).waitFor();
  let notice;
  for(let attempt=0;attempt<80&&!notice;attempt++){
    notice=(await api(base+'mail?term='+accepted.run)).rows.find(m=>m.run===accepted.run&&m.state==='sent');
    if(!notice)await new Promise(resolve=>setTimeout(resolve,250));
  }
  assert.ok(notice,'SMTP accepted a notification for the signed intake');
  const report={eventId:'dsn-1',messageId:'<'+notice.id+'@nouniq.test>',status:'bounced',code:'5.1.1'};
  assert.equal((await send('mail-delivery',report,'monitor')).status,401);
  assert.equal((await send('mail-delivery',{...report,code:'2.0.0'},'gateway')).status,400);
  assert.equal((await (await send('mail-delivery',report,'gateway')).json()).recorded,true);
  assert.equal((await (await send('mail-delivery',report,'gateway')).json()).recorded,false);
  await page.getByRole('region',{name:'Sent',exact:true}).getByRole('combobox',{name:'Status'}).selectOption('bounced');
  const bounced=page.getByRole('region',{name:'Sent',exact:true}).getByRole('listitem').filter({hasText:'Came back'}).first();
  await bounced.getByRole('button',{name:/^Details of the email to /}).click();await bounced.getByText(/gateway says “bounced”, 5\.1\.1/).waitFor();
  console.log('Passed signed bounce correlation, invalid status rejection, replay and the administrator delivery filter.');
  assert.deepEqual(faults,[]);
  // Each list has its own address, so a person can keep or send the link. Old links use the old name of the page.
  for(const [view,filter] of [['Requests','open'],['History','processing'],['Requests','week'],['History','period-14']]){
    await at('designer',view,{q:filter});
    const choice=page.getByRole('combobox',{name:'Status'});await choice.waitFor();
    assert.equal(await choice.inputValue(),filter);
    await page.reload();await choice.waitFor();assert.equal(await choice.inputValue(),filter);
    if(filter==='week')await page.getByRole('button',{name:new RegExp('^See each step of '+definition)}).first().waitFor();
  }
  await at('designer','Overview');await page.getByRole('button',{name:/^All requests/}).click();
  const list=page.getByRole('combobox',{name:'Status'});await list.selectOption('open');
  await page.waitForURL('**q=open');await page.reload();await list.waitFor();assert.equal(await list.inputValue(),'open');
  assert.deepEqual(faults,[]);
  await at('designer','Import');
  const updatedNodes=nodes.map(n=>n.type==='humanTask'?{...n,instructions:'Review the sensor and confirm the room.'}:n);
  await api(base+'drafts',{definition,revision:1,graph:{nodes:updatedNodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))}});
  await api(base+'publish',{definition,revision:2});
  const upgrade=await api(base+'workflows/export',{definition,version:2});
  await selectPackage(Buffer.from(JSON.stringify(upgrade)));await button('Show me what changes').click();
  const comparison=page.getByRole('region',{name:'What changes'});
  await comparison.getByRole('heading',{name:'From version 1 to version 2'}).waitFor();
  await comparison.getByText('Review the sensor and confirm the room.').first().waitFor();
  await button('Change it').click();await page.getByText('It is here. Nobody sees it before you publish.').waitFor();
  const leaf='Inspect device',parent='Device inspection bundle',destination='Site inspections',child=destination+' · '+leaf+' · 1';
  const graph=steps=>({nodes:steps,edges:steps.slice(1).map((n,i)=>({from:steps[i].id,to:n.id}))});
  const leafGraph=(instructions,outcome)=>graph([{id:'s',type:'start'},{id:'inspect',type:'humanTask',assignee:actor,instructions},{id:'e',type:'end',outcome}]);
  const parentGraph=version=>graph([{id:'s',type:'start'},{id:'linked',type:'children',workflows:[{definition:leaf,version}]},{id:'e',type:'end',outcome:'Inspection finished'}]);
  for(const [name,body] of [[leaf,leafGraph('Check the display.','Checked')],[parent,parentGraph(1)]]){
    await api(base+'drafts',{definition:name,revision:0,graph:body});await api(base+'publish',{definition:name,revision:1});
  }
  const firstBundle=await api(base+'workflows/export',{definition:parent,version:1});
  await selectPackage(Buffer.from(JSON.stringify(firstBundle)),destination);await button('Bring it in').click();
  await button('2. '+destination).waitFor();
  for(const name of [child,destination])await api(base+'publish',{definition:name,revision:1});
  await api(base+'drafts',{definition:child,revision:1,graph:leafGraph('Check the keyboard.','Site check complete')});
  for(const [name,body] of [[leaf,leafGraph('Check the dock.','Checked')],[parent,parentGraph(2)]]){
    await api(base+'drafts',{definition:name,revision:1,graph:body});await api(base+'publish',{definition:name,revision:2});
  }
  const nextBundle=await api(base+'workflows/export',{definition:parent,version:2});
  await selectPackage(Buffer.from(JSON.stringify(nextBundle)),destination);await button('Show me what changes').click();
  const decision=page.getByLabel(/^Which one do you keep for .*instructions/);await decision.waitFor();
  assert.ok(await button('Change it').isDisabled());await decision.selectOption('incoming');
  await button('Show me what changes').click();
  await page.getByLabel('Make all of it live now').check();
  await button('Change it and make it live').click();await page.getByText('The new version is live.',{exact:true}).waitFor();
  const renewed=JSON.parse((await api(base+'workflows/export',{definition:destination,version:2})).content);
  assert.equal(renewed.dependencies[0].version,3);
  assert.equal(renewed.dependencies[0].graph.nodes.find(n=>n.id==='inspect').instructions,'Check the dock.');
  assert.equal(renewed.dependencies[0].graph.nodes.find(n=>n.id==='e').outcome,'Site check complete');
  console.log('Passed signed dependency upgrade, field conflict resolution, retained local outcomes and atomic publication.');
  console.log('Passed signed workflow export, edited-file rejection, verified import and reviewed update of a destination draft.');
  assert.deepEqual(faults,[]);
  console.log('Passed all four home metric drilldowns and filtered history after refresh.');
  console.log('Passed signed mail hold, administrator review, gateway status, verified redelivery and duplicate suppression.');
  console.log('Passed signed service discovery, published OpenAPI contract and service recertification from Notifications.');
  {
    const synthetic={eventId:'monthly-sensor-test'};
    const reported=await (await send('requests',synthetic)).json();
    assert.ok(reported.run);
    await page.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'provider',q:reported.run}));
    await page.setViewportSize({width:320,height:740});
    await page.locator('summary').filter({hasText:'Is this a false alarm?'}).press('Enter');
    await page.getByLabel(/^Why is it a false alarm\?/).fill('The detector was undergoing maintenance.');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await button('Ask a manager').press('Enter');
    await page.getByText(/A manager checks if this is a false alarm/).waitFor();
    assert.ok(await button('Mark it done').isDisabled());
    await at('manager','Stuck');
    const review=page.getByRole('region',{name:'Stop these requests?'}).getByRole('listitem').filter({hasText:'false alarm'});
    await review.getByText(/The detector was undergoing maintenance\./).waitFor();
    await review.getByRole('button',{name:/^Look at /}).click();
    await review.getByLabel(/^What do you tell /).fill('Scheduled test confirmed by facilities.');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await review.getByRole('button',{name:'Yes, close it',exact:true}).press('Enter');
    await review.waitFor({state:'hidden'});
    const closed=await (await send('status',synthetic)).json();
    assert.equal(closed.state,'cancelled');assert.equal(closed.outcome,'Closed as a false alarm');
    assert.equal((await send('signals',{...synthetic,node:'resolve',signal:'Resolved'})).status,400);
    assert.equal((await (await send('requests',synthetic)).json()).run,reported.run);
    await page.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:'My requests',request:reported.run}));
    await page.getByRole('main').getByText(/false alarm/i).first().waitFor();
    assert.deepEqual(faults,[]);
    console.log('Passed responder false alarm review, manager closure, requester history, duplicate delivery and late recovery rejection.');
  }
  {
    const provider=await browser.newPage();
    provider.on('pageerror',e=>faults.push(e.message));
    provider.setDefaultTimeout(12000);
    await provider.goto(origin+'/login');await provider.getByRole('button',{name:'I am new here'}).click();
    await provider.getByLabel('Your name',{exact:true}).fill('Facilities provider');
    await provider.getByRole('textbox',{name:'Work email',exact:true}).fill('facilities-'+randomUUID()+'@example.test');
    await provider.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('hex'));
    await submitSignup(provider);await provider.waitForURL('**/workspace');
    const {code}=await api(base+'invites',{role:'provider'});
    const joined=await provider.request.post(origin+'/api/workspaces/join',{data:{code},headers:{Origin:origin}});
    assert.ok(joined.ok());
    const owner=(await (await provider.request.get(origin+'/api/auth/get-session')).json()).user.id;
    await api(base+'reassign',{run:accepted.run,node:'fulfill',provider:owner,revision:1,reason:'Handle email request'});
    await provider.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'provider',q:accepted.run}));
    await provider.getByRole('textbox',{name:/^Write to /}).fill('Our team will inspect the screen at noon.');
    await provider.getByRole('button',{name:'Send',exact:true}).click();
    await provider.getByRole('list',{name:'What happened'}).getByText('Our team will inspect the screen at noon.').waitFor();
    const update=(await api(base+'mail?term='+accepted.run)).rows.find(m=>m.run===accepted.run&&m.event==='provider.message');
    assert.ok(update);
    const reply={...mail,authenticated:true,messageId:'shared-update',inReplyTo:'<'+update.id+'@nouniq.test>',body:'Please use the east entrance.'};
    for(let i=0;i<2;i++)assert.equal((await (await send('mail',reply,'gateway')).json()).run,accepted.run);
    await provider.getByText(reply.body,{exact:true}).waitFor();
    assert.equal(await provider.getByText(reply.body,{exact:true}).count(),1);
    await provider.getByRole('button',{name:'Mark it done',exact:true}).click();
    await provider.getByText('Done. Good work.').first().waitFor();
    await page.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:'My requests',request:accepted.run}));
    await page.getByText('Do you still need help?',{exact:true}).click();
    await page.getByLabel('What is still wrong?').fill('The issue returned after closing time.');
    await button('Ask again').click();
    await page.getByText('The issue returned after closing time.',{exact:true}).first().waitFor();
    await page.getByRole('button',{name:/^See .*Conference room/}).click();
    await page.getByText(reply.body,{exact:true}).waitFor();
    assert.deepEqual(faults,[]);
    console.log('Passed provider message, signed gateway reply, duplicate suppression and linked requester follow-up.');
    await provider.close();
  }
  if(process.argv.includes('--burst'))await verifyAlertBurst(send,api,base);
  console.log('Passed real signed intake, resolution before alert creation, duplicate and related alerts, requester timeline, provider completion, status and rate limiting.');
}finally{
  try{if(configured){configure(false);await ready();}}finally{
    await browser.close();if(fileCreated)await unlink(configFile);if(trustCreated)await unlink(trustFile);await rmdir(folder);
  }
}
