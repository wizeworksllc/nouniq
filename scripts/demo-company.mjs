// Makes one made-up company, Kestrel Foods, in the local test stack. The pictures on the website show it.
// It returns sign-ins that live only in memory. Use it only with the stack on localhost:4321.
import {codeIn,mailTo,signUpSubject} from './browser-signup.mjs';
import {execFileSync} from 'node:child_process';
import {randomBytes,randomUUID as id} from 'node:crypto';

export const origin='http://localhost:4321';
const wait=ms=>new Promise(done=>setTimeout(done,ms));
async function until(look,what){
  for(let i=0;i<80;i++){const found=await look();if(found)return found;await wait(400);}
  throw Error('This did not come: '+what);
}

async function person(name){
  const email=name.toLowerCase().replaceAll(' ','.')+'.'+Date.now().toString(36)+'@example.test',password=randomBytes(18).toString('hex');
  const post=(path,body)=>fetch(origin+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(body)});
  let proof={};
  if((await (await fetch(origin+'/api/account-capabilities')).json()).signUpCode){
    const asked=await post('/api/account/sign-up/code',{email});
    if(!asked.ok)throw Error(name+' code '+asked.status);
    proof={ticket:(await asked.json()).ticket,code:codeIn(await mailTo(email,signUpSubject))};
  }
  const r=await until(async()=>{
    const r=await post('/api/auth/sign-up/email',{name,email,password,terms:true,...proof});
    if(r.status===429){await wait(11000);return null;}
    if(!r.ok)throw Error(name+' '+r.status);
    return r;
  },name);
  const cookie=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),actor=(await r.json()).user.id;
  const call=async(path,body)=>{
    const r=await fetch(origin+path,{method:body?'POST':'GET',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:body&&JSON.stringify(body)}),data=await r.json();
    if(!r.ok)throw Error([name,path,r.status,JSON.stringify(data)].join(' '));
    return data;
  };
  return {name,email,password,cookie,actor,call};
}

export async function demoCompany(){
  const people={};
  for(const name of ['Nadia Karim','Elena Brandt','Theo Lindqvist','Priya Raman','Sam Duarte','Maya Okafor','Omar Haddad','Ana Silva','Ben Cole'])people[name.split(' ')[0]]=await person(name);
  const {Nadia,Elena,Theo,Priya,Sam,Maya,Omar,Ana,Ben}=people;
  const {tenant}=await Nadia.call('/api/workspaces',{title:'Kestrel Foods',key:id()}),B='/api/tenants/'+tenant+'/';
  const set=(path,body)=>Nadia.call(B+path,body);
  const sql=text=>execFileSync('docker',['compose','-p','nouniq-integration-check','exec','-T','db','gosu','postgres','psql','-U','postgres','-d','nouniq','-q','-v','ON_ERROR_STOP=1','-c',text]);
  // Move everything that happened so far into the past. The pictures need real waiting time, and nobody wants to wait for it.
  // The worker gets a moment first, so a step that opens does not open after the move.
  const later=async hours=>{await wait(2500);sql(
    `DO $$ DECLARE t record; BEGIN SET LOCAL session_replication_role=replica;
      FOR t IN SELECT c.table_name,string_agg(format('%1$I=%1$I-interval ''${hours*60} minutes''',c.column_name),',') AS sets FROM information_schema.columns c JOIN information_schema.tables b USING(table_schema,table_name)
        WHERE c.table_schema='kernel' AND b.table_type='BASE TABLE' AND c.data_type='timestamp with time zone' AND c.column_name<>'directory_changed_at' AND EXISTS(SELECT FROM information_schema.columns k WHERE k.table_schema='kernel' AND k.table_name=c.table_name AND k.column_name='tenant') GROUP BY 1
      LOOP EXECUTE format('UPDATE kernel.%I SET %s WHERE tenant=''${tenant}''',t.table_name,t.sets); END LOOP; END $$`);};

  for(const [p,roles] of [[Elena,['manager','initiator']],[Theo,['provider','initiator']],[Priya,['provider','initiator']],[Sam,['provider','initiator']],[Maya,['initiator']],[Omar,['initiator']],[Ana,['initiator']],[Ben,['initiator']]])
    for(const role of roles){const {code}=await set('invites',{role});await p.call('/api/workspaces/join',{code});}
  for(const p of [Theo,Priya,Sam,Maya,Omar,Ana,Ben])await set('organization/manager',{actor:p.actor,manager:Elena.actor});
  const desk=(await set('organization/team',{name:'Service desk',department:null})).id,fac=(await set('organization/team',{name:'Facilities',department:null})).id;
  const members=[[desk,Theo,4,['laptops','network']],[desk,Priya,4,['apps','network']],[fac,Sam,5,['repairs']],[fac,Theo,1,[]]];
  for(const [team,p] of members)await set('organization/member',{team,actor:p.actor,enabled:true});
  for(const [team,p,slots,skills] of members){
    const now=(await set('organization')).staffing.find(m=>m.team===team&&m.actor===p.actor);
    await set('organization/capacity',{team,actor:p.actor,slots,revision:now.allocation_revision,skills,staffing:{zone:'UTC',expires:{},off:[],shifts:[{days:[1,2,3,4,5,6,7],opens:'00:00',closes:'23:59'}]}});
  }
  const records={};
  for(const [kind,list] of [['place',[['DEN-3','Denver, floor 3'],['DEN-2','Denver, floor 2 kitchen'],['DEN-R5','Denver, Room 5'],['AUS-1','Austin, ground floor'],['BOI-W','Boise warehouse'],['BOI-O','Boise office']]],
    ['asset',[['CAM-04','Camera for events'],['PRJ-02','Projector'],['K3-00231','Power laptop, 14 inch'],['K3-00455','Power laptop, 14 inch'],['K3-00817','Everyday laptop, 13 inch'],['MON-118','Monitor, 27 inch'],['PHN-77','Work phone'],['SCN-31','Barcode scanner'],['DOCK-9','Laptop dock']]]])
    for(const [reference,title] of list){records[reference]=id();await set('records/save',{id:records[reference],revision:0,kind,reference,title,custodian:null,archived:false});}

  const live=async(definition,nodes)=>{
    const graph={nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))};
    const {revision}=await set('drafts',{definition,graph,revision:0});
    return (await set('publish',{definition,revision})).version;
  };
  const q=(id,label,more={})=>({id,label,required:true,...more}),end=outcome=>({id:'end',type:'end',outcome}),due=minutes=>({calendar:'elapsed',minutes,zone:'America/New_York'});
  const sizes={kind:'choice',options:['Everyday, 13 inch','Power, 14 inch','Help me choose']};
  const laptop=[{id:'start',type:'start',summary:'Get a laptop that fits your work. We move your files for you.',searchPhrases:'my laptop is slow\nbattery\nreplace my computer\nnew laptop',questions:[q('q1','Which one fits your work?',sizes),q('q2','Where should it go?',{kind:'place'}),q('q3','Anything we should know?',{required:false})]},
    {id:'yes',type:'approval',assignee:Elena.actor,instructions:'Say yes or no to the laptop.',onReject:'The laptop was not approved.',bypassWhen:{question:'q1',equals:'Everyday, 13 inch'},deadline:due(2880)},
    {id:'setup',type:'humanTask',assignee:Theo.actor,instructions:'Set up the laptop and move the files.',deadline:due(2880)},
    {id:'bring',type:'humanTask',assignee:Theo.actor,instructions:'Bring it to the desk.',requireConfirmation:true},end('The laptop works.')];
  const V={
    laptop:await live('New laptop',laptop),
    app:await live('Get into an app',[{id:'start',type:'start',summary:'Ask for access or a license. Paid seats need a yes from a manager.',searchPhrases:'figma\nlicense\naccess to software',questions:[q('q1','Which app do you need?'),q('q2','What will you use it for?')]},
      {id:'yes',type:'approval',assignee:Elena.actor,instructions:'Say yes or no to the paid seat.',onReject:'The seat was not approved.'},{id:'give',type:'humanTask',assignee:Priya.actor,instructions:'Give access and check that it works.',deadline:due(1440)},end('You have access.')]),
    fix:await live('Fix something here',[{id:'start',type:'start',summary:'Tell us about a broken door, light, tap or room.',searchPhrases:'broken\nleaking tap\ntoo cold\nlight does not work',questions:[q('q1','Where is it?',{kind:'place'}),q('q2','What is wrong?')]},
      {id:'fix',type:'humanTask',assignment:'team',assignee:fac,instructions:'Look at it and repair it.',deadline:due(2880)},end('It is fixed.')]),
    start:await live('Bring someone on board',[{id:'start',type:'start',summary:'Accounts, desk and laptop for a new person.',searchPhrases:'new hire\nsomebody starts',questions:[q('q1','Who starts?'),q('q2','When do they start?',{kind:'date'}),q('q3','Where will they work?',{kind:'place'})]},
      {id:'acc',type:'humanTask',assignment:'team',assignee:desk,instructions:'Make the accounts.',deadline:due(4320)},{id:'desk',type:'humanTask',assignment:'team',assignee:fac,instructions:'Get the desk ready.',deadline:due(4320)},end('Everything is ready for day one.')]),
    wifi:await live('Report a problem',[{id:'start',type:'start',summary:'Something stopped working? Tell us.',searchPhrases:'wi-fi\nslow\nerror\nnot working',questions:[q('q1','What happens?'),q('q2','Where are you?',{kind:'place',required:false})]},
      {id:'look',type:'humanTask',assignment:'team',assignee:desk,instructions:'Find out what is wrong and fix it.',requireConfirmation:true,deadline:due(480)},end('The problem is gone.')]),
    badge:await live('Open a door',[{id:'start',type:'start',summary:'Change which doors a person can open.',searchPhrases:'badge\ndoor',questions:[q('q1','Which door?'),q('q2','Who needs it?')]},{id:'door',type:'humanTask',assignment:'team',assignee:fac,instructions:'Change the badge.',deadline:due(2880)},end('The badge opens the door.')])
  };
  const ask=(p,definition,version,answers)=>p.call(B+'start',{definition,version,key:id(),answers}).then(r=>r.run);
  const job=(p,run)=>until(async()=>(await p.call(B+'tasks')).find(t=>t.run===run),'job '+run);
  const decide=async(run,decision,message='')=>{
    const row=await until(async()=>(await Elena.call(B+'operations-page?term=&owner=&service=&state=&approvalTerm='+run+'&systemTerm=&assignmentPage=0&approvalPage=0&systemPage=0')).queues.approvals.rows.find(r=>r.run===run),'decision '+run);
    await Elena.call(B+'decisions',{run,node:row.node,revision:row.assignment_revision,decision,message});
  };
  const take=async(p,run)=>{
    const row=await until(async()=>(await p.call(B+'team-page?term='+run+'&urgent=false&page=0')).rows.find(r=>r.run===run),'queue '+run);
    await p.call(B+'team-queue/claim',{run,node:row.node,revision:row.assignment_revision});await job(p,run);
  };
  const finish=async(p,run,minutes)=>{
    const t=await job(p,run);
    if(minutes)await p.call(B+'team-queue/effort',{run,node:t.node,assignment:t.assignment_revision,revision:0,minutes});
    await p.call(B+'tasks/'+run+'/'+t.node+'/complete',{revision:t.assignment_revision});
  };
  const question=async(p,run,words,confirmation=false)=>{const t=await job(p,run);await p.call(B+'ask',{run,node:t.node,id:id(),question:words,confirmation,revision:t.assignment_revision});};
  const answer=async(p,run,words)=>{
    const open=await until(async()=>(await p.call(B+'request-detail/'+run)).clarifications.find(c=>!c.answer),'question '+run);
    await p.call(B+'reply',{run,node:open.node,id:open.id,answer:words,...(open.confirmation?{verdict:'confirmed'}:{})});
  };
  const tell=async(p,run,body)=>{await job(p,run);const u=await p.call(B+'updates/provider/'+run);await p.call(B+'updates/provider/'+run,{...u.target,id:id(),body});};

  // Last week. Finished work, so the reports have something to say.
  const apps=[];for(const [p,app] of [[Ana,'Slack'],[Omar,'Notion'],[Ben,'Salesforce'],[Maya,'Miro']])apps.push([p,await ask(p,'Get into an app',V.app,{q1:app,q2:'Work with my team.'})]);
  const fixes=[];for(const [p,place,words] of [[Ana,'AUS-1','The front door does not close.'],[Omar,'BOI-W','A light is out above dock 4.'],[Ben,'DEN-R5','The screen stays dark.']])fixes.push(await ask(p,'Fix something here',V.fix,{q1:records[place],q2:words}));
  const doors=[];for(const p of [Ana,Ben,Omar])doors.push(await ask(p,'Open a door',V.badge,{q1:'Side door',q2:p.name}));
  await later(4);
  for(const run of fixes)await take(Sam,run);
  for(const run of doors)await take(Sam,run).catch(()=>take(Theo,run));
  await later(7);
  for(const [i,run] of fixes.entries())await finish(Sam,run,[45,30,60][i]);
  await later(20);
  for(const [,run] of apps)await decide(run,'approved','Good idea.');
  for(const run of doors)await finish((await Sam.call(B+'tasks')).some(t=>t.run===run)?Sam:Theo,run,15);
  await later(5);
  for(const [p,run] of apps){
    await finish(Priya,run);
    const scores=p===Ben?{satisfaction:3,ease:2}:{satisfaction:5,ease:4};
    await until(()=>p.call(B+'requests/rate',{run,revision:0,...scores}).then(()=>true,()=>false),'rating');
  }
  const old=[];for(const p of [Ana,Ben])old.push([p,await ask(p,'New laptop',V.laptop,{q1:'Power, 14 inch',q2:records['AUS-1'],q3:''})]);
  await later(41);
  for(const [,run] of old)await decide(run,'approved');
  await later(22);
  for(const [,run] of old)await finish(Theo,run);
  await later(3);
  for(const [,run] of old)await question(Theo,run,'Does it work?',true);
  await later(2);
  for(const [p,run] of old)await answer(p,run,'It works.');
  for(const [,run] of old)await finish(Theo,run);
  const scanner=(await Omar.call(B+'start',{definition:'Report a problem',version:V.wifi,key:id(),answers:{q1:'The scanner at dock 2 does not read labels.',q2:records['BOI-W']}})).run;
  // The camera for the food fair.
  const camera=(await Maya.call(B+'general-request',{key:id(),subject:'Borrow the camera for the food fair',details:'I need it from Monday to Wednesday.',context:records['CAM-04'],category:'asset',files:[]})).run;
  const page='operations-page?term='+camera+'&owner=&service=&state=&approvalTerm=&systemTerm=&assignmentPage=0&approvalPage=0&systemPage=0';
  const row=await until(async()=>(await Elena.call(B+page)).queues.assignments.rows.find(r=>r.run===camera),'camera');
  await Elena.call(B+'reassign',{run:camera,node:row.node,revision:row.assignment_revision,provider:Theo.actor,reason:'Theo has the camera.'});
  const t=await job(Theo,camera);
  await Theo.call(B+'equipment/work',{run:camera,node:t.node,asset:records['CAM-04'],loan:id(),action:'issue',due:new Date(Date.now()+4*864e5).toISOString().slice(0,10)});
  await finish(Theo,camera);
  await later(26);
  // Yesterday and today.
  const mine=await ask(Maya,'New laptop',V.laptop,{q1:'Power, 14 inch',q2:records['DEN-3'],q3:'The battery lasts about an hour and the fan is always on.'});
  const tap=await ask(Maya,'Fix something here',V.fix,{q1:records['DEN-2'],q2:'The kitchen tap drips all day.'});
  await later(15);
  await take(Priya,scanner);await later(2);
  await question(Priya,scanner,'We changed the battery and the scanner reads again. Does it work for you?',true);
  await decide(mine,'approved');await take(Sam,tap);
  await Omar.call(B+'general-request',{key:id(),subject:'Move two desks near the window',details:'We want more light for the packing team.',context:records['BOI-O'],category:'place',files:[]});
  const omars=await ask(Omar,'New laptop',V.laptop,{q1:'Everyday, 13 inch',q2:records['BOI-W'],q3:''});
  await ask(Ben,'New laptop',V.laptop,{q1:'Help me choose',q2:records['AUS-1'],q3:'I travel a lot.'});
  await ask(Elena,'Bring someone on board',V.start,{q1:'Jonah Reyes, operations planner',q2:new Date(Date.now()+15*864e5).toISOString().slice(0,10),q3:records['DEN-3']});
  await job(Theo,omars);
  await later(1.4);
  await tell(Theo,mine,'Your new one is on my bench. I am moving your apps now. Your files come over on their own.');
  await tell(Sam,tap,'I ordered a new part. I come back when it is here.');
  await ask(Maya,'Get into an app',V.app,{q1:'Figma',q2:'Design the new packaging.'});
  await ask(Omar,'Open a door',V.badge,{q1:'Cold storage in Boise',q2:'Lena Fischer'});
  await later(.6);
  for(const [p,words] of [[Omar,'Wi-Fi is slow in the warehouse'],[Ben,'The Wi-Fi stops every ten minutes'],[Ana,'Slow Wi-Fi, pages do not load']]){await ask(p,'Report a problem',V.wifi,{q1:words,q2:records['BOI-W']});await later(.15);}
  await ask(Ana,'Fix something here',V.fix,{q1:records['DEN-R5'],q2:'Room 5 is too cold for meetings.'});
  await question(Theo,mine,'Do you want to keep your old dock?');
  await Elena.call(B+'service-board',{id:id(),revision:0,kind:'incident',state:'published',definition:'Report a problem',title:'Wi-Fi is slow in the Boise warehouse',body:'We know. Priya looks at it now. Use the cable at the packing desk until it works.',starts_at:null,ends_at:null});
  await Elena.call(B+'service-board',{id:id(),revision:0,kind:'guide',state:'published',definition:'New laptop',title:'Move your files to a new laptop',body:'Sign in with your work account. Your files come over on their own. Wait about one hour.',starts_at:null,ends_at:null});
  await later(.2);
  // A change to a workflow that nobody has made live yet.
  const {drafts}=await set('studio'),draft=drafts.find(d=>d.definition==='New laptop'),nodes=[...laptop.slice(0,4),{id:'tell',type:'notify',message:'Your laptop is on the way.'},laptop[4]];
  await set('drafts',{definition:'New laptop',revision:draft.revision,graph:{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))}});
  // The support page for customers.
  const slug='kestrel-'+tenant.slice(0,6),guide=(title,category,body)=>({id:id(),title,category,body,published:true});
  await set('support-portal',{slug,title:'How can we help you?',intro:'Most answers are here. If not, ask us.',enabled:true,revision:0,accent:'teal',identityLabel:'Kestrel Foods',footer:'',logo:null,domain:'',draftDays:null,
    forms:[{topic:'An order is late or wrong',prompt:'What did you expect, and what happened?',provider:Theo.actor,questions:[q('order','What is the order number?'),q('want','What do you want?',{kind:'choice',options:['Send it again','Give the money back','I am not sure']})]},
      {topic:'An invoice',prompt:'Ask for a copy or a change',provider:''},{topic:'A broken product',prompt:'Send us a photo',provider:''},{topic:'Something else',prompt:'Say it your way',provider:''}],
    articles:[guide('When does my order come?','Orders','We drive on Tuesday and Friday.\nYou get a message one day before.'),guide('Change or stop an order','Orders','You can change an order until 3:00 PM on the day before.'),guide('Send back a product','Orders','Keep the box. We take it back with the next truck.'),
      guide('Get an invoice again','Money','Ask us for a copy. Tell us the number of the order.'),guide('Opening hours in December','Our shop','We are closed on December 25 and January 1.'),guide('Who do I call at night?','Our shop','Write to us. We answer in the morning.')]});
  // The app takes this time for the hour of the request, but it moves with each step.
  sql(`UPDATE kernel.runs r SET queued_at=e.at FROM (SELECT tenant,run,min(occurred_at) AS at FROM kernel.events WHERE tenant='${tenant}' GROUP BY 1,2) e WHERE (e.tenant,e.run)=(r.tenant,r.run)`);
  return {tenant,people,slug,records,runs:{laptop:mine,tap,scanner}};
}
