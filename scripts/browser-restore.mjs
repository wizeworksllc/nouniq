import {signUpSubject,submitSignup} from './browser-signup.mjs';
// Standalone rehearsal for the dedicated integration Compose stack. All accounts and stores are synthetic.
import {execFileSync} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {launchBrowser} from './browser-launch.mjs';

const source=process.env.NOUNIQ_STACK??'nouniq-integration-check',clone='nouniq-restore-'+randomUUID().slice(0,8);
const sourcePort=Number(process.env.NOUNIQ_PORT??4321),clonePort=4331,sourceMail=Number(process.env.NOUNIQ_MAIL_PORT??4326),cloneMail=4336;
const env=(copy)=>({...process.env,NOUNIQ_PORT:String(copy?clonePort:sourcePort),NOUNIQ_MAIL_PORT:String(copy?cloneMail:sourceMail)});
const docker=(args,copy=false)=>execFileSync('docker',args,{env:env(copy),encoding:'utf8',maxBuffer:8*1024*1024,windowsHide:true});
const compose=(name,...args)=>docker(['compose','-f','compose.yaml','-p',name,...args],name===clone);
const origin=p=>'http://localhost:'+p;
const stores=['pgdata','signing','mail-data','receipt-data','managed-backups'];
for(const volume of stores){
  assert.equal(docker(['volume','inspect',source+'_'+volume,'--format','{{index .Labels "com.docker.compose.project"}}']).trim(),source);
}
const browser=await launchBrowser();
const page=await browser.newPage();page.setDefaultTimeout(20000);
const suffix=randomUUID(),email='restore-'+suffix+'@example.test';
async function api(path,body){
  return page.evaluate(async({path,body})=>{
    const response=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if(!response.ok)throw Error('Workspace command failed with '+response.status);return response.json();
  },{path,body});
}
async function waitFor(check){
  for(let i=0;i<120;i++){const result=await check();if(result)return result;await new Promise(r=>setTimeout(r,500));}
  throw Error('Timed out waiting for the restored service');
}
async function mail(port){return (await (await fetch(origin(port)+'/api/v1/search?query='+encodeURIComponent('to:'+email))).json()).messages.filter(m=>m.Subject!==signUpSubject);}
let stopped=false,created=false;
try{
  await page.goto(origin(sourcePort)+'/login');
  await page.getByRole('button',{name:'I am new here',exact:true}).click();
  await page.getByLabel('Your name',{exact:true}).fill('Recovery operator');await page.getByRole('textbox',{name:'Work email',exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('hex'));await submitSignup(page);
  await page.waitForURL('**/workspace');const actor=(await api('/api/auth/get-session')).user.id;
  const {tenant}=await api('/api/workspaces',{title:'Recovery rehearsal',key:randomUUID()});
  const base='/api/tenants/'+tenant+'/',definition='Recovered equipment handoff';
  const assetFile={format:'nouniq.directory.v1',records:[{kind:'asset',reference:'LT-RESTORE',title:'Recovery laptop',custodian:actor,archived:false}]};
  assert.deepEqual(await api(base+'records/import',{package:assetFile}),{created:1,existing:0});
  const equipment=(await api(base+'records/initiator'))[0],type=randomUUID(),record=randomUUID();
  await api(base+'noun-types/save',{id:type,revision:0,title:'Recovery asset group',fields:[
    {key:'f1',label:'Member equipment',kind:'relation',required:true,target:'asset'}]});
  await api(base+'noun/save',{id:record,revision:0,type,version:1,title:'Restored kit',reference:'KIT-RESTORE',custodian:actor,
    archived:false,values:{f1:equipment.id}});
  const custom=await api(base+'noun/initiator/'+record);
  assert.equal(custom.links[0].id,equipment.id);
  const nodes=[{id:'s',type:'start'},{id:'receipt',type:'issueReceipt',scenario:'normal'},
    {id:'work',type:'humanTask',assignee:actor,instructions:'Verify the restored request.'},{id:'e',type:'end',outcome:'Restored request fulfilled'}];
  await api(base+'drafts',{definition,revision:0,graph:{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))}});
  await api(base+'publish',{definition,revision:1});const {run}=await api(base+'start',{definition,version:1,key:randomUUID(),answers:{}});
  await waitFor(async()=>(await api(base+'tasks')).some(t=>t.run===run));const receipt=(await api(base+'deliveries')).find(d=>d.run===run);
  assert.equal(receipt.state,'confirmed');const message=await waitFor(async()=>(await mail(sourceMail))[0]);
  const update={id:randomUUID(),node:'work',revision:1,body:'Please bring the charging cable.'};
  await api(base+'updates/initiator/'+run,update);
  const backup=(project,action)=>JSON.parse(compose(project,'run','--rm','--no-deps','dev','node','scripts/managed-backups.ts',action,tenant));
  const copy=backup(source,'capture');
  assert.match(copy.digest,/^[0-9a-f]{64}$/);
  // Create independent destination volumes before briefly quiescing the synthetic source.
  created=true;
  for(const service of ['api','worker','migrate','receipt-receiver','dev'])docker(['tag',source+'-'+service+':latest',clone+'-'+service+':latest']);
  compose(clone,'create','--no-build','api','dev');
  const interrupted=performance.now();
  stopped=true;compose(source,'stop','api','worker','mailpit','receipt-receiver','db');
  for(const store of stores){
    const dest=clone+'_'+store;
    assert.equal(docker(['volume','inspect',dest,'--format','{{index .Labels "com.docker.compose.project"}}']).trim(),clone);
    docker(['run','--rm','--network','none','--mount','type=volume,source='+source+'_'+store+',target=/source,readonly',
      '--mount','type=volume,source='+dest+',target=/copy','postgres:18','cp','-a','/source/.','/copy/']);
  }
  compose(source,'up','-d','--no-build','api');stopped=false;
  await waitFor(async()=>{try{return (await fetch(origin(sourcePort)+'/api/account-capabilities')).ok;}catch{return false;}});
  const sourceReady=performance.now();
  compose(clone,'up','-d','--no-build','api');
  await waitFor(async()=>{try{return (await fetch(origin(clonePort))).ok;}catch{return false;}});
  await page.goto(origin(clonePort)+'/workspace?'+new URLSearchParams({workspace:tenant,role:'provider',q:run}));
  const detail=page.getByRole('region',{name:'This job'});await detail.getByRole('heading',{name:definition}).waitFor();
  assert.equal((await api('/api/auth/get-session')).user.id,actor);
  assert.equal(backup(clone,'verify').verified,1);
  assert.equal((await api(base+'retention/backups',{page:0})).items[0].id,copy.id);
  console.log('Verified the restored managed backup against the copied workspace inventory and checksum.');
  await detail.getByRole('region',{name:'Messages and notes'}).getByText(update.body,{exact:true}).waitFor();
  assert.equal((await api(base+'updates/initiator/'+run,update)).rows.length,1);
  assert.deepEqual((await api(base+'records/initiator')).find(r=>r.id===equipment.id),equipment);
  assert.deepEqual(await api(base+'noun/initiator/'+record),custom);
  assert.deepEqual(await api(base+'records/import',{package:assetFile}),{created:0,existing:1});
  assert.ok((await mail(cloneMail)).some(m=>m.ID===message.ID));
  const reread=compose(clone,'exec','-T','worker','node','--input-type=module','-e',
    "import {sendReceipt} from './src/send-receipt.ts';const r=await sendReceipt({id:process.argv[1],scenario:'normal'}); console.log(r.receipt??'missing');",receipt.id).trim();
  assert.equal(reread,receipt.receipt);
  await detail.getByRole('button',{name:'Mark it done',exact:true}).click();
  await waitFor(async()=>(await api(base+'history/'+run)).state==='completed');
  await page.goto(origin(sourcePort)+'/workspace');assert.equal((await api(base+'history/'+run)).state,'waiting');
  const seconds=ms=>(ms/1000).toFixed(1);
  console.log('Passed: source API responded '+seconds(sourceReady-interrupted)+' s after quiescing began. Verified the recovered session and task outcome on the clone in '+seconds(performance.now()-interrupted)+' s from that same point.');
  console.log('Passed: restored PostgreSQL, shared messages, session signing key, captured email and receipt store. The restored worker completed the pending task and a repeated receipt kept its original identity. The source request remained waiting.');
}finally{
  try{if(stopped)compose(source,'up','-d','--no-build','api');}
  finally{try{if(created)compose(clone,'--profile','tools','down','--volumes','--rmi','local');}finally{await browser.close();}}
}
