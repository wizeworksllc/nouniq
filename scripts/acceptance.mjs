import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const cwd=fileURLToPath(new URL('..',import.meta.url));
const env={...process.env,WORKER_TENANT:'',NOUNIQ_PORT:'4321',NOUNIQ_MAIL_PORT:'4326',LOCAL_TEST_ORIGIN:'http://localhost:4321',
  NOUNIQ_RECOVERY_MAIL_FILE:resolve(cwd,'dev/recovery-mail.example.test.json')};
const stack=['compose','-p','nouniq-integration-check','-f','compose.yaml','-f','dev/compose.recovery-mail.yaml'];
function run(binary,args,input){
  const result=spawnSync(binary,args,{cwd,env,windowsHide:true,input,stdio:[input?'pipe':'inherit','inherit','inherit']});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(binary+' '+args.join(' ')+' exited with '+(result.signal||result.status));
}
const compose=(...args)=>run('docker',[...stack,...args]);
const browser=(script,...args)=>run(process.execPath,['scripts/'+script+'.mjs',...args]);
console.log('Browser walkthrough channel',env.PLAYWRIGHT_CHANNEL||'chrome');
function verifyRecovery(){
  // The database image runs /bin/sh, including when Git checks files out on Windows.
  const script=readFileSync(resolve(cwd,'scripts/rehearse-postgres-restore.sh'),'utf8').replace(/\r\n/g,'\n');
  run('docker',[...stack,'exec','-T','-u','postgres','db','sh','-s','--','nouniq'],script);
  browser('browser-restore');
}
if(process.argv.includes('--restore-only')){
  verifyRecovery();
  process.exit(0);
}
// Catch script syntax errors before the long-running workflow and recovery scenarios.
for(const file of readdirSync(resolve(cwd,'scripts')).filter(name=>name.endsWith('.mjs')))
  run(process.execPath,['--check','scripts/'+file]);
compose('up','--build','-d','api');
compose('stop','worker');
try{
  compose('run','--build','--rm','--no-deps','dev','npm','test');
  compose('run','--rm','--no-deps','dev','npm','run','check');
}finally{compose('up','--no-deps','--no-build','-d','worker');}
// The release repeats this part on main. The pull request runs all of it.
if(process.argv.includes('--tests-only'))process.exit(0);
browser('browser-queue-mobile');
browser('browser-test','--display-only');
browser('browser-test','--views-only');
browser('browser-test','--messages-only');
browser('browser-test','--message-retry-only');
browser('browser-test','--team-transfer-only');
browser('browser-test','--confirmation-only');
browser('browser-test','--onboarding-only','--onboarding-exceptions');
browser('browser-test','--timer-only');
browser('browser-test','--manager-page-only');
browser('browser-source','--timeline','--burst');
browser('browser-test','--navigation-only','--all-route-scans','--role-actions','--mobile-themes');
browser('browser-test','--access-only');
browser('browser-test','--nouns-only');
browser('browser-account');
browser('browser-email-change');
browser('browser-email-domains');
browser('browser-people');browser('browser-for-others');
browser('browser-agents');
browser('browser-marketing');
browser('browser-portal');
browser('browser-fallback');
browser('browser-voting');
browser('browser-advisories');
browser('browser-retention');
browser('browser-test','--allocation-history','--dispatch-control','--borrower-return','--receipt-history');
verifyRecovery();
console.log('Acceptance passed across the database, four browser roles, signed integrations and both restore rehearsals.');
