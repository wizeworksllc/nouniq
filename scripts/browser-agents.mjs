// An AI agent gets an account, connects with the official MCP client, and works one ticket. A manager decides (ADR-038).
import {submitSignup} from './browser-signup.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {AxeBuilder} from '@axe-core/playwright';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {launchBrowser} from './browser-launch.mjs';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321',callback='http://127.0.0.1:47999/callback';
const shots=process.argv[2];if(shots)mkdirSync(shots,{recursive:true});
const browser=await launchBrowser(),end=randomUUID().slice(0,6)+'.example',password=randomBytes(24).toString('base64url');
const wide={width:1280,height:900},phone={width:390,height:844};
const tab=async(viewport=wide)=>{const p=await (await browser.newContext({viewport,reducedMotion:'reduce'})).newPage();p.setDefaultTimeout(20000);return p;};
const look=async(p,name)=>{
  if(shots)await p.screenshot({path:shots+'/'+name+'.png',fullPage:true});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' fits the screen');
  const {violations}=await new AxeBuilder({page:p}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
  assert.deepEqual(violations.map(v=>v.id+': '+v.nodes.map(n=>n.target).join(' ')),[],name);
};
const button=(p,name)=>p.getByRole('button',{name,exact:true}),heading=(p,name)=>p.getByRole('heading',{name});
async function account(p,name,email){
  await p.goto(origin+'/signup');
  await p.getByLabel('Your name',{exact:true}).fill(name);
  await p.getByRole('textbox',{name:'Work email',exact:true}).fill(email);
  await p.getByLabel('Password',{exact:true}).fill(password);
  await submitSignup(p);await p.waitForURL('**/workspace');
}
const api=(p,path,body)=>p.evaluate(async([path,body])=>{const r=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});if(!r.ok)throw Error(path+' '+r.status+' '+await r.text());return r.json();},[path,body]);
const until=async(work,what)=>{for(let i=0;i<80;i++){const found=await work();if(found)return found;await new Promise(done=>setTimeout(done,250));}throw Error('This did not happen: '+what);};
const join=async(p,code)=>{await button(p,'I have an invite').click();await p.getByLabel('Your code',{exact:true}).fill(code);await button(p,'Go in').click();};

// The app of the agent, as the official client sees it.
const app={redirectUrl:callback,clientMetadata:{client_name:'Helper <b>app</b>',redirect_uris:[callback],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none'},
  state:()=>'walk',clientInformation(){return this.info;},saveClientInformation(v){this.info=v;},tokens(){return this.saved;},saveTokens(v){this.saved=v;},redirectToAuthorization(url){this.link=url;},saveCodeVerifier(v){this.verifier=v;},codeVerifier(){return this.verifier;}};
try{
  const boss=await tab();
  await account(boss,'Nadia Karim','nadia@'+end);
  const {tenant}=await api(boss,'/api/workspaces',{title:'Kestrel',first:['repair'],key:randomUUID()}),base='/api/tenants/'+tenant+'/',at=(role,view='')=>origin+'/workspace?'+new URLSearchParams({workspace:tenant,role,view});

  // The administrator makes a code for an agent. The account of the agent has no pages for work.
  await boss.goto(at('designer','People'));
  await button(boss,'Invite people').click();await button(boss,'Get a code').click();const panel=boss.getByRole('dialog',{name:'Get a code'});
  await panel.getByRole('combobox',{name:'Role'}).selectOption('agent');
  await boss.getByText('Make a new account for the agent first').waitFor();
  await button(panel,'Get a code').click();
  const code=await boss.getByLabel('The code',{exact:true}).inputValue();
  await look(boss,'1-invite');
  const agent=await tab();
  await account(agent,'Pip','agent@'+end);
  await join(agent,code);
  await heading(agent,'This is an agent account').waitFor();
  const address=await until(()=>agent.getByLabel('The address').inputValue(),'the address of the agents');
  assert.equal(address,origin+'/mcp');
  await look(agent,'2-agent-home');
  // An account that does something else here cannot become an agent.
  const second=(await api(boss,base+'invites',{role:'agent'})).code;
  await boss.goto(origin+'/workspace');
  assert.equal((await api(boss,'/api/workspaces/join',{code:second})).alone,true);

  // The agent needs a manager first.
  await boss.goto(at('designer','Administration')+'&q=Teams');
  await boss.getByLabel('Manager of Pip (agent)').selectOption({label:'Nadia Karim'});
  await boss.getByText('Saved.').waitFor();

  // The app connects. The browser of a person signs in and says yes.
  const connect=async()=>{const client=new Client({name:'walk',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(address),{authProvider:app});await client.connect(transport);return client;};
  await assert.rejects(connect());
  const person=await tab(phone);let back;
  await person.route('http://127.0.0.1:47999/**',route=>{back=new URL(route.request().url());return route.fulfill({body:'Back in the app'});});
  const signIn=async email=>{await person.locator('#guest').waitFor();await person.getByRole('textbox',{name:'Work email',exact:true}).fill(email);await person.getByLabel('Password',{exact:true}).fill(password);await button(person,'Sign in').click();};
  await person.goto(String(app.link));
  await signIn('nadia@'+end);
  await heading(person,'This is not an agent account').waitFor();
  await look(person,'3-not-an-agent');
  await button(person,'Other account').click();
  await signIn('agent@'+end);
  await heading(person,'Connect Helper <b>app</b>?').waitFor();
  assert.match(await person.locator('#agent').innerText(),/127\.0\.0\.1:47999/);
  await look(person,'4-connect');
  await person.reload();await heading(person,/Connect Helper/).waitFor();
  await button(person,'Connect').click();
  await until(()=>back,'the way back to the app');
  assert.equal(back.searchParams.get('state'),'walk');
  await new StreamableHTTPClientTransport(new URL(address),{authProvider:app}).finishAuth(back.searchParams.get('code'));
  const client=await connect(),call=async(name,args={})=>JSON.parse((await client.callTool({name,arguments:args})).content[0].text);
  assert.deepEqual((await call('list_my_tickets')).tickets,[]);

  // Somebody asks, and the manager gives the ticket to the agent.
  await api(boss,base+'general-request',{key:randomUUID(),subject:'The printer is slow',details:'It needs five minutes for one page.',context:'',files:[],category:'asset'});
  await boss.goto(at('manager','Stuck'));
  await button(boss,'Give it to').first().click();
  await boss.getByRole('menuitem',{name:/Pip \(agent\)/}).click();
  const [ticket]=await until(async()=>{const {tickets}=await call('list_my_tickets');return tickets.length&&tickets;},'the ticket of the agent');
  const id=ticket.ticket,{step}=await call('read_ticket',{ticket:id});
  await call('add_private_note',{ticket:id,step,note:'The driver is from 2019.'});

  const card=boss.getByRole('article',{name:/printer is slow, from Pip/}),draft=(kind,text)=>call('draft_message',{ticket:id,step,kind,text});
  const show=async()=>{await boss.goto(at('manager','Stuck'));await card.waitFor();};
  await draft('question','Which printer is it?');await show();
  await boss.getByText(/agent waits for you/).waitFor();
  await look(boss,'5-question');
  await boss.setViewportSize(phone);await look(boss,'6-question-phone');await boss.setViewportSize(wide);
  await button(card,'I know it').click();
  await card.getByLabel(/What is the answer/).fill('The one on floor 2.');
  await look(boss,'7-answer');
  await button(card,'Give answer').click();await card.waitFor({state:'detached'});
  assert.equal((await call('read_ticket',{ticket:id})).drafts[0].reply,'The one on floor 2.');

  // The agent adds a picture and a document. The manager looks at both before the person who asked can.
  const attach=async(name,bytes)=>{const {file,address}=await call('attach_file',{ticket:id,step,name});assert.equal((await fetch(address,{method:'PUT',body:bytes})).status,200);return file;};
  const files=[await attach('new driver.png',await boss.screenshot()),await attach('guide.txt','Print a page.')];
  await call('draft_message',{ticket:id,step,kind:'message',text:'I put a new driver in.',files});await show();
  const seen=async(place,name)=>{const p=place.getByRole('img',{name});await p.scrollIntoViewIfNeeded();await until(()=>p.evaluate(i=>i.complete&&i.naturalWidth>0),'the picture '+name);};
  await seen(card,'new driver.png');
  assert.deepEqual((await api(boss,base+'updates/initiator/'+id)).rows,[]);
  const [paper]=await Promise.all([boss.waitForEvent('download'),card.getByRole('link',{name:'guide.txt'}).click()]);assert.equal(paper.suggestedFilename(),'guide.txt');
  await look(boss,'7b-files');
  await boss.setViewportSize(phone);await look(boss,'7c-files-phone');await boss.setViewportSize(wide);
  await button(card,'Change it').click();
  await card.getByLabel(/Your version/).fill('The printer has a new driver now.');
  await button(card,'Send it').click();await card.waitFor({state:'detached'});
  assert.deepEqual((await api(boss,base+'updates/initiator/'+id)).rows.map(r=>[r.body,r.name]),[['The printer has a new driver now.\n\n![new driver.png](file:'+files[0]+')\n\nFile: guide.txt','Pip (agent)']]);
  await boss.goto(at('initiator','My requests')+'&request='+id);await seen(boss,'new driver.png');await look(boss,'7d-person');

  await call('finish_ticket',{ticket:id,step,report:'I changed the driver.'});await show();
  await button(card,'Not yet').click();await card.getByLabel(/What is missing/).fill('Print a page first.');
  await button(card,'Not done yet').click();await card.waitFor({state:'detached'});
  await call('finish_ticket',{ticket:id,step,report:'I changed the driver and printed a page. It took 8 seconds.'});await show();
  await look(boss,'8-finish');
  await button(card,'Yes, done').click();await card.waitFor({state:'detached'});
  await until(async()=>!(await call('list_my_tickets')).tickets.length,'the end of the ticket');

  // The administrator stops the connection.
  await boss.goto(at('designer','Access'));
  await boss.getByRole('heading',{name:'Connected agents'}).waitFor();
  await boss.getByText('Helper <b>app</b>').first().waitFor();
  await look(boss,'9-connections');
  await boss.getByRole('button',{name:/^Stop Helper/}).click();
  await boss.getByText('This connection does not work anymore.').waitFor();
  assert.equal((await fetch(address,{method:'POST',headers:{Authorization:'Bearer '+app.saved.access_token}})).status,401);
  await boss.goto(at('designer','History'));
  await boss.getByRole('searchbox',{name:'Search the log'}).fill('Pip');await boss.locator('tbody tr').first().getByRole('button').first().click();
  await boss.getByRole('dialog',{name:'Log entry'}).getByText(/stopped a connection of Pip/).waitFor();
  console.log('An agent joined, connected, worked one ticket under a manager, and lost its connection.');
}finally{await browser.close();}
