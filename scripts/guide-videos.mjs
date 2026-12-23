// Records the video of each guide with ItsaDemo. Run it again when a screen changes.
//   docker compose -p nouniq-integration-check must run on localhost:4321 (see acceptance.mjs)
//   ItsaDemo must be next to this project, or set ITSADEMO to its folder. FFmpeg must be on PATH.
//   node scripts/guide-videos.mjs [guide id ...]
// Each video gets a new made-up company. The sign-in at the start is cut off.
// The videos go to recordings/guides. They stay on this computer until a person uploads them.
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {demoCompany,origin} from './demo-company.mjs';
import {guides} from '../src/ui/site-guides.ts';
import intros from '../demos/intros.mjs';

const root=fileURLToPath(new URL('..',import.meta.url)),demos=join(root,'demos','guides'),out=join(root,'recordings','guides');
const itsademo=resolve(process.env.ITSADEMO??join(root,'..','itsademo'),'bin','itsademo.js');
const only=process.argv.slice(2),ready=readdirSync(demos).filter(f=>f.endsWith('.mjs')).map(f=>f.slice(0,-4));
const todo=guides.map(g=>g.id).filter(id=>ready.includes(id)&&(!only.length||only.includes(id)));
if(!todo.length)throw Error('No guide video to make. Ready: '+ready.join(', '));
mkdirSync(out,{recursive:true});

function run(binary,args,env={}){
  const r=spawnSync(binary,args,{cwd:root,env:{...process.env,...env},windowsHide:true,stdio:['ignore','inherit','inherit']});
  if(r.error)throw r.error;
  return r.status;
}
// The person signs in off the record: these steps are cut from the video later.
function signIn(person,place){
  return {name:'Sign in',steps:[
    {action:'navigate',url:origin+'/workspace?'+new URLSearchParams(place)},
    {action:'waitFor',target:{css:'#account input[name=email]'}},
    {action:'fill',target:{css:'#account input[name=email]'},text:person.email},
    {action:'fill',target:{css:'#account input[name=password]'},secret:'nouniq-password'},
    {action:'click',target:{css:'#account #submit'}},
    {action:'waitFor',target:{css:'main'},timeout:20000},
    {action:'pause',duration:1500}]};
}
// How long the sign-in shows in the video, from the evidence of the run, so it can be cut.
// The recording starts after the first page loads, so that first step is not in the video.
// The cut stops 0.6 s before the end of the last pause, so the first words are never cut.
function signInLength(evidence){
  const steps=JSON.parse(readFileSync(evidence,'utf8')).steps.filter(s=>s.scene==='Sign in');
  return Math.max(0,steps.slice(1).reduce((n,s)=>n+s.ms,0)-600);
}
// The first card is 72 frames at 30 frames a second. The cut comes after it.
const card=2.4;

// What a guide file gets besides the company: a new address and password for a person who signs up on camera,
// and where the files for uploads are. The password is only typed into a password box, so the video shows dots.
const extra=()=>({origin,files:join(root,'demos','files'),newEmail:'jordan.'+randomBytes(2).toString('hex')+'@kestrelfoods.test',newPassword:'new-password'});
// A busy computer can make one try fail, so each video gets a second try with a new company.
async function make(id){
  const guide=guides.find(g=>g.id===id),plan=(await import(pathToFileURL(join(demos,id+'.mjs')).href)).default;
  console.log('\n'+id+': '+guide.title);
  const demo=await demoCompany(),more=extra(),video=await plan(demo,more),person=demo.people[video.who];
  // A guide with a path starts there, without a sign-in. Its first scene opens the page.
  const [first,...rest]=video.scenes;
  const scenes=video.path?[{...first,steps:[{action:'navigate',url:origin+video.path},...first.steps]},...rest]
    :[signIn(person,{workspace:demo.tenant,role:video.role,view:video.view??'',...(video.q?{q:video.q}:{})}),...video.scenes];
  const scenario={name:'NounIQ · '+guide.title,viewport:{width:1280,height:720},timeout:15000,voice:'af_heart',captions:'burn',
    brand:join(root,'demos','brand.yaml'),embedded:false,presentation:{title:guide.title,subtitle:intros[id],outro:'nouniq.com/docs'},scenes};
  const work=mkdtempSync(join(tmpdir(),'nouniq-video-')),file=join(work,id+'.json'),raw=join(work,id+'.mp4');
  try{
    writeFileSync(file,JSON.stringify(scenario,null,1));
    const secrets={ITSADEMO_SECRET_NOUNIQ_PASSWORD:person?.password??'',ITSADEMO_SECRET_NEW_PASSWORD:randomBytes(12).toString('hex')};
    const status=run(process.execPath,[itsademo,'record',file,'-o',raw],secrets);
    if(status!==0)return false;
    const cut=(signInLength(raw.replace(/\.mp4$/,'.run.json'))/1000).toFixed(2),final=join(out,id+'.mp4');
    // Keep the first card, take out the sign-in after it, and fade in from white like ItsaDemo does.
    const from=(card+Number(cut)).toFixed(2),graph=`[0:v]trim=0:${card},setpts=PTS-STARTPTS[v0];[0:v]trim=start=${from},setpts=PTS-STARTPTS,fade=t=in:st=0:d=0.3:color=white[v1];`+
      `[0:a]atrim=0:${card},asetpts=PTS-STARTPTS[a0];[0:a]atrim=start=${from},asetpts=PTS-STARTPTS[a1];[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]`;
    if(run('ffmpeg',['-y','-v','error','-i',raw,'-filter_complex',graph,'-map','[v]','-map','[a]','-c:v','libx264','-preset','slow','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart',final])!==0)return false;
    // The picture before the person presses play. By default a moment before the end, when the result shows.
    const length=Number(spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',final],{encoding:'utf8'}).stdout);
    const at=String(video.poster??Math.max(0,length-3.4)),poster=join(root,'src','pictures','video-'+id+'.webp');
    if(run('ffmpeg',['-y','-v','error','-ss',at,'-i',final,'-frames:v','1','-vf','scale=960:-2','-c:v','libwebp','-quality','80',poster])!==0)return false;
    console.log(id+': '+final+' (cut '+cut+' s of sign-in)');
    return true;
  }finally{rmSync(work,{recursive:true,force:true});}
}
const failed=[];
for(const id of todo){
  let done=false;
  for(let attempt=1;attempt<=2&&!done;attempt++){
    // The recording blocks this program, so the server closed the old connection. Let Node see that first.
    await new Promise(done=>setTimeout(done,500));
    try{done=await make(id);}catch(e){console.log(id+': try '+attempt+' stopped: '+e.message);}
  }
  if(!done)failed.push(id);
}
if(failed.length){console.log('\nThese did not work: '+failed.join(', '));process.exit(1);}
