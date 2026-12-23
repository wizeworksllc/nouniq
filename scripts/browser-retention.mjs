// Run from the NounIQ checkout against the dedicated acceptance stack only.
import {execFileSync} from 'node:child_process';
import {randomUUID,randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {launchBrowser} from './browser-launch.mjs';
import {submitSignup} from './browser-signup.mjs';
const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321';
const browser=await launchBrowser();
let active;
try {
  const page=active=await browser.newPage({viewport:{width:1280,height:890}});
  page.setDefaultTimeout(15000);
  const button=name=>page.getByRole('button',{name,exact:true});
  async function api(path,data){
    const result=await page.request.fetch(origin+path,{method:data?'POST':'GET',headers:{Origin:origin},data});
    assert.ok(result.ok(),path+' returned '+result.status());
    return result.json();
  }
  await page.goto(origin+'/login');
  await button('I am new here').click();
  await page.getByLabel('Your name',{exact:true}).fill('Retention tester');
  await page.getByRole('textbox',{name:'Work email',exact:true}).fill('test-'+randomUUID()+'@example.test');
  await page.getByLabel('Password',{exact:true}).fill(randomBytes(24).toString('hex'));
  await submitSignup(page);await page.waitForURL('**/workspace');
  const {tenant}=await api('/api/workspaces',{title:'Disposable retention test',key:randomUUID()});
  assert.match(tenant,/^[a-f0-9-]{36}$/);
  const base='/api/tenants/'+tenant+'/',aged=randomUUID(),recent=randomUUID();
  for(const id of [aged,recent])await api(base+'general-draft',{id,category:'general',answers:{subject:'Test draft',details:'Synthetic example'},files:[]});
  assert.equal((await api(base+'requests')).drafts.length,2);
  const sql="UPDATE kernel.intake_drafts SET updated_at=now()-interval '45 days' WHERE tenant='"+tenant+"' AND id='"+aged+"'";
  const result=execFileSync('docker',['compose','-p',process.env.NOUNIQ_STACK??'nouniq-integration-check','exec','-T','-u','999','db','psql','-v','ON_ERROR_STOP=1','-U','postgres','nouniq','-c',sql],{encoding:'utf8',windowsHide:true});
  assert.match(result,/UPDATE 1/);
  const manage=action=>JSON.parse(execFileSync('docker',['compose','-p',process.env.NOUNIQ_STACK??'nouniq-integration-check','run','--no-deps','--rm','dev','node','scripts/managed-backups.ts',action,tenant],
    {encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}));
  const older=manage('capture').id;
  assert.match(older,/^[a-f0-9-]{36}$/);
  const adjust="UPDATE backup_store.archives SET created_at=now()-interval '45 days' WHERE tenant='"+tenant+"' AND id='"+older+"'";
  assert.match(execFileSync('docker',['compose','-p',process.env.NOUNIQ_STACK??'nouniq-integration-check','exec','-T','-u','999','db','psql','-v','ON_ERROR_STOP=1','-U','postgres','nouniq','-c',adjust],{encoding:'utf8',windowsHide:true}),/UPDATE 1/);
  manage('capture');
  await page.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view:'Administration',q:'Safety'}));
  // Each rule is a sentence with choices in it.
  await page.getByLabel('When a request that nobody sent can go').selectOption('30');
  await page.getByLabel('How often we make a backup').selectOption('24');
  await page.getByLabel('When an old backup can go').selectOption('30');
  await button('Save the rules').click();
  await button('Look at the list').click();
  const panel=page.getByRole('region',{name:'Ready to delete'});
  await panel.getByText('1 request that nobody sent',{exact:true}).waitFor();
  assert.equal(await panel.getByText(/closed request/).count(),0);
  assert.ok(await button('Delete them now').isDisabled());
  assert.ok(!(await panel.innerText()).includes('Test draft'));
  if(process.env.NOUNIQ_PUBLIC_EVIDENCE)await panel.screenshot({path:resolve(process.env.NOUNIQ_PUBLIC_EVIDENCE,'retention-preview.png')});
  await page.getByLabel(/I looked at the list/).check();
  await button('Delete them now').click();
  await page.getByText('They are gone. Look again, there can be more.').waitFor();
  assert.deepEqual((await api(base+'requests')).drafts.map(d=>d.id),[recent]);
  await page.getByRole('button',{name:/^Look (again|at the list)$/}).click();
  await page.getByText('Nothing is old enough now.',{exact:true}).waitFor();
  const open=()=>page.goto(origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view:'Administration',q:'Safety'}));
  const backups=page.getByRole('region',{name:'Backups',exact:true});
  assert.equal(manage('tick').status,'current');
  await open();
  await page.getByRole('heading',{level:1,name:/^Last backup: /}).waitFor();
  await page.getByText(/The next one is/).waitFor();
  console.log('Saved daily backup schedule and verified operator check-in without duplicate capture.');
  await backups.getByText('We always keep it',{exact:true}).waitFor();
  const approve=async()=>{
    await backups.getByText('Old enough to delete',{exact:true}).waitFor();
    await backups.getByRole('button',{name:/^Delete the backup/}).click();
    await backups.getByText('Delete this backup? You cannot get it back.').waitFor();
    await button('Yes, delete it').click();
    await backups.getByText('You said yes to delete',{exact:true}).waitFor();
  };
  await approve();
  await backups.getByRole('button',{name:/^Do not delete the backup/}).click();
  await backups.getByText('Old enough to delete',{exact:true}).waitFor();
  await backups.getByRole('button',{name:/^Never delete the backup/}).last().click();await backups.getByRole('button',{name:/^Let the backup go/}).waitFor();
  assert.deepEqual(manage('prune').removed,[]);
  await backups.getByRole('button',{name:/^Let the backup go/}).click();
  await approve();
  if(process.env.NOUNIQ_PUBLIC_EVIDENCE)await backups.screenshot({path:resolve(process.env.NOUNIQ_PUBLIC_EVIDENCE,'backups.png')});
  assert.deepEqual(manage('prune').removed,[older]);assert.equal(manage('verify').verified,1);
  await open();await backups.getByText('Deleted',{exact:true}).waitFor();
  console.log('Confirmed hold, approval, cancellation, operator removal and protected backup verification.');
  console.log('Browser confirmed retention review, explicit consent, removal of one aged synthetic draft, preservation of the fresh draft and empty recheck.');
 }catch(e){
  if(active&&process.env.NOUNIQ_PUBLIC_EVIDENCE)await active.screenshot({path:resolve(process.env.NOUNIQ_PUBLIC_EVIDENCE,'retention-debug.png')});
  throw e;
}finally{await browser.close();}
