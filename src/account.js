const form = document.querySelector('#account');
const status = document.querySelector('#status');
const problem = document.querySelector('#problem');
let creating = false;
let agentQuery = '', agentPage = false;
async function request(path, body) {
  let response = await fetch('/api/auth/' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  if(response.status===429&&body===undefined&&path==='get-session'){
    const value=response.headers.get('Retry-After')??response.headers.get('X-Retry-After')??'2';
    const ms=/^\d+$/.test(value)?Number(value)*1000:Date.parse(value)-Date.now();
    if(Number.isFinite(ms)&&ms<=30000){
      await new Promise(resolve=>setTimeout(resolve,Math.max(ms,1000)+250));
      response=await fetch('/api/auth/get-session');
    }
  }
  if (response.status === 429) {
    const delay = Number(response.headers.get('Retry-After') || response.headers.get('X-Retry-After'));
    throw Error(Number.isFinite(delay) && delay > 0
      ? 'That was a lot of tries. Try again in ' + Math.ceil(delay) + (Math.ceil(delay) === 1 ? ' second.' : ' seconds.')
      : 'That was a lot of tries. Wait a moment.');
  }
  if (path === 'sign-up/email' && response.status === 400) {
    const { message, field } = await response.json().catch(() => ({}));
    if (field === 'code') throw Object.assign(Error(message), { field });
  }
  if (!response.ok) throw Error({
    'sign-in/email': 'This email and password do not match. Look at them again.',
    'sign-up/email': 'We cannot make this account. Look at your words, or sign in if you have an account.',
    'reset-password': 'This link does not work now. Ask for a new one.',
    'change-password': 'That did not work. Look at your password again.'
  }[path] ?? 'That did not work. Try it again.');
  return response.json();
}
function openWorkspace(){
  const query=sessionStorage.getItem('nouniq.returnQuery');
  sessionStorage.removeItem('nouniq.returnQuery');
  location.replace('/workspace'+(query?.startsWith('?') ? query : ''));
}
async function refresh() {
  const session = await request('get-session');
  if(session&&agentQuery)return agentPage?reviewAgent():resumeAgent();
  if(session&&!new URLSearchParams(location.search).has('account'))return openWorkspace();
  if(session&&new URLSearchParams(location.search).get('account')==='email'&&(await can).emailChange)return changeEmail();
  document.querySelector('#sign-code').hidden = true;
  document.querySelector('#guest').hidden = Boolean(session);
  document.querySelector('#member').hidden = !session;
  document.querySelector('#email').textContent = session?.user.email ?? '';
  document.querySelector('#user-id').textContent = session?.user.id ?? '';
}
// The new screens show a problem above their form. The others show it at the end.
const alarms = [...document.querySelectorAll('.problem'), problem];
function failure(error) {
  say('');
  const alarm = document.querySelector('section:not([hidden]) .problem') ?? problem;
  alarm.textContent = error.message; alarm.hidden = false;
  const field = error.field && alarm.parentElement.querySelector('input[name=' + error.field + ']');
  if (field) { field.setAttribute('aria-invalid', 'true'); field.classList.add('input-alarm'); field.focus(); }
}
function say(words) {
  for (const alarm of alarms) alarm.hidden = true;
  for (const field of document.querySelectorAll('[aria-invalid]')) { field.removeAttribute('aria-invalid'); field.classList.remove('input-alarm'); }
  status.textContent = words;
}
document.querySelector('#switch').addEventListener('click', event => {
  creating = !creating;
  say('');
  document.querySelector('#name-field').hidden = !creating;
  form.elements.name.required = creating;
  document.querySelector('#signup-tip').hidden = !creating;
  document.querySelector('#agree').hidden = !creating;
  form.elements.terms.required = creating;
  form.elements.password.minLength = creating ? 12 : 1;
  form.elements.password.autocomplete = creating ? 'new-password' : 'current-password';
  document.title = (creating ? 'Make an account' : 'Sign in') + ' | NounIQ';
  document.querySelector('#title').textContent = creating ? 'Nice to meet you' : 'Hello again';
  document.querySelector('#submit').textContent = creating ? 'Create my account' : 'Sign in';
  event.target.textContent = creating ? 'I have an account' : 'I am new here';
  (creating ? form.elements.name : form.elements.email).focus();
});
form.addEventListener('submit', event => submitAccountForm(event, async () => {
  const body = { email: form.elements.email.value, password: form.elements.password.value };
  if (creating) Object.assign(body, { name: form.elements.name.value, terms: form.elements.terms.checked });
  if (creating && (await can).signUpCode) { newcomer = body; return sendSignCode(); }
  await enter(creating ? 'sign-up/email' : 'sign-in/email', body);
}));
async function enter(path, body) {
  await request(path, body);
  newcomer = null; form.reset();
  // The workspace validates its own session. Do not strand a successful
  // sign-in on this form if the optional account lookup is throttled.
  if(agentQuery)return resumeAgent();
  if(!new URLSearchParams(location.search).has('account'))return openWorkspace();
  await refresh();
}
// A new account needs the code from its inbox (ADR-037). Until then, the words stay in this page only.
let newcomer = null, ticket = '';
const signCodeForm = document.querySelector('#sign-code form');
async function sendSignCode() {
  const answer = await post('/api/account/sign-up/code', { email: newcomer.email });
  ticket = answer.ticket;
  signCodeForm.reset(); screen('sign-code', { new: answer.email });
}
signCodeForm.onsubmit = event => submitAccountForm(event, async () => {
  await enter('sign-up/email', { ...newcomer, ticket, code: signCodeForm.elements.code.value });
});
document.querySelector('#sign-other').onclick = () => { screen('guest'); form.elements.email.focus(); };
document.querySelector('#sign-again').onclick = async event => {
  event.target.disabled = true;
  try { await sendSignCode(); status.textContent = 'A new code is on its way.'; } catch (error) { failure(error); } finally { event.target.disabled = false; }
};
document.querySelector('#sign-out').addEventListener('click', async () => {
  try { await request('sign-out', {}); await refresh(); } catch (error) { failure(error); }
});
function showRecovery(reset){
  document.querySelector('#request-reset').hidden=reset;
  document.querySelector('#set-password').hidden=!reset;
  document.querySelector('#recovery-title').textContent=reset?'Make a new password':'No problem';
  document.querySelector('#recovery-lead').hidden=reset;
  screen('recovery');
  document.querySelector(reset?'#set-password input':'#request-reset input').focus();
}
async function submitAccountForm(event,action){
  event.preventDefault();
  const control=event.currentTarget.querySelector('button:not([type=button])');
  if(control.disabled)return;
  control.disabled=true;say('');
  try{await action();}catch(error){failure(error);}finally{control.disabled=false;}
}
document.querySelector('#forgot').onclick=()=>{say('');recoveryForm.elements.email.value=form.elements.email.value;showRecovery(false);};
for(const button of document.querySelectorAll('.show'))button.onclick=()=>{
  const input=button.parentElement.querySelector('input'),show=input.type==='password';
  input.type=show?'text':'password';button.textContent=show?'Hide':'Show';
  button.setAttribute('aria-label',(show?'Hide':'Show')+' the password');
};
const recoveryForm=document.querySelector('#request-reset'),resetForm=document.querySelector('#set-password'),changeForm=document.querySelector('#change-password');
recoveryForm.onsubmit=e=>submitAccountForm(e,async()=>{
  await request('request-password-reset',{email:recoveryForm.elements.email.value,redirectTo:location.origin+'/?recovery=1'});
  say('If this address has an account, the link comes by email.');
});
const query=new URLSearchParams(location.search);
let token=query.get('token');
resetForm.onsubmit=e=>submitAccountForm(e,async()=>{
  await request('reset-password',{token,newPassword:resetForm.elements.newPassword.value});
  token=null;resetForm.reset();document.querySelector('#recovery').hidden=true;document.querySelector('#guest').hidden=false;
  form.elements.email.focus();say('Your new password is ready. Sign in with it.');
});
changeForm.onsubmit=e=>submitAccountForm(e,async()=>{
  await request('change-password',{currentPassword:changeForm.elements.currentPassword.value,newPassword:changeForm.elements.newPassword.value,revokeOtherSessions:true});
  changeForm.reset();say('Your new password is ready. We signed you out on your other devices.');
});
// The link in an invite email (ADR-039): /join#code. The code proves the address, so there are no 8 numbers to type.
let invited=null;
const joinForm=document.querySelector('#join form'),inviteCode=()=>location.hash.slice(1);
async function showInvite(){
  try{invited=await post('/api/account/invite',{code:inviteCode()});}
  catch(error){if(error.status!==404)throw error;return screen('join-gone');}
  const session=await request('get-session'),{title,email,known}=invited,here=session?.user.email===email;
  if(session&&!here)return screen('join-other',{now:session.user.email,email});
  const fresh=!known&&!here;
  document.querySelector('#join-name').hidden=document.querySelector('#join-agree').hidden=document.querySelector('#join-tip').hidden=!fresh;
  document.querySelector('#join-password').hidden=here;
  document.querySelector('#join-forgot').hidden=!known||here||!(await can).passwordRecovery;
  const {name,password,terms}=joinForm.elements;
  name.required=terms.required=fresh;password.required=!here;password.minLength=fresh?12:1;password.autocomplete=fresh?'new-password':'current-password';
  invited.here=here;
  screen('join',{title,from:invited.from??'An administrator',email,how:here?'One more step, and you are in.':known?'Sign in, and you are in.':'Make your account, and you are in.'});
  (here?document.querySelector('#join h1'):fresh?name:password).focus();
}
joinForm.onsubmit=e=>submitAccountForm(e,async()=>{
  const {email,known,here}=invited,{name,password,terms}=joinForm.elements;
  if(!here){
    try{
      await request(known?'sign-in/email':'sign-up/email',{email,password:password.value,...(known?{}:{name:name.value,terms:terms.checked,ticket:'invite',code:inviteCode()})});
    }catch(error){if(error.field==='code')return screen('join-gone');throw error;}
    // Signed in now. If the next step fails, the same button tries only that step again.
    invited.here=true;
  }
  let answer;
  try{answer=await post('/api/workspaces/join',{code:inviteCode()});}
  catch(error){if(error.status!==404)throw error;return screen('join-gone');}
  if(!answer.tenant)throw Error('This account works as an AI agent there. A person needs a different account.');
  location.replace('/workspace?workspace='+answer.tenant);
});
document.querySelector('#join-other form').onsubmit=e=>submitAccountForm(e,async()=>{await request('sign-out',{});await showInvite();});
document.querySelector('#join-forgot').onclick=()=>{recoveryForm.elements.email.value=invited.email;showRecovery(false);};
if(location.pathname==='/join')window.addEventListener('hashchange',()=>location.reload());
async function start(){
  if(location.pathname==='/join')return showInvite();
  if(location.hash.startsWith('#undo=')){
    // The link takes an account back, so it does not stay in the address bar.
    undoToken=location.hash.slice(6);history.replaceState(null,'',location.pathname);
    return lookAtChange();
  }
  if(query.has('recovery')){
    history.replaceState(null,'','/?recovery=1');
    showRecovery(!!token);
    if(!token)failure(Error('This link does not work now. Ask for a new one.'));
    return;
  }
  await refresh();
}
const can=fetch('/api/account-capabilities').then(r=>r.ok?r.json():{}).catch(()=>({}));
void can.then(c=>{
  document.querySelector('#forgot').hidden=!c.passwordRecovery;
  document.querySelector('#to-new-email').hidden=!c.emailChange;
});

// A new email (ADR-036): the form, the code, done. The old address can undo it with a link.
function screen(id,values={}){
  say('');
  for(const section of document.querySelectorAll('main section'))section.hidden=section.id!==id;
  const now=document.getElementById(id);
  for(const [name,value] of Object.entries(values))for(const spot of now.querySelectorAll('[data-'+name+']'))spot.textContent=value;
  document.title=now.querySelector('h1').textContent+' | NounIQ';
  (now.querySelector('form:not([hidden]) input')??now.querySelector('h1')).focus();
}
const account=(path,body)=>post('/api/account/email'+path,body);
async function post(path,body){
  const response=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  const value=await response.json().catch(()=>({}));
  if(!response.ok)throw Object.assign(Error(value.error??'That did not work. Try it again.'),{field:value.field,status:response.status});
  return value;
}
const emailForm=document.querySelector('#new-email form'),codeForm=document.querySelector('#email-code form'),undoForm=document.querySelector('#email-undo form');
// The password stays in this page only, so that "New code" does not ask for it again.
let oldEmail='',wanted=null;
async function changeEmail(){
  const {email,waiting}=await account('');
  oldEmail=email;
  if(waiting){emailForm.elements.newEmail.value=waiting;screen('email-code',{new:waiting});}
  else screen('new-email',{old:email});
}
async function sendCode(){
  document.querySelector('#email-forgot').hidden=true;
  try{
    const {newEmail}=await account('/code',wanted);
    codeForm.reset();screen('email-code',{new:newEmail});
  }catch(error){
    if(error.field==='password')document.querySelector('#email-forgot').hidden=!(await can).passwordRecovery;
    throw error;
  }
}
emailForm.onsubmit=e=>submitAccountForm(e,async()=>{
  wanted={newEmail:emailForm.elements.newEmail.value,password:emailForm.elements.password.value};
  await sendCode();
});
codeForm.onsubmit=e=>submitAccountForm(e,async()=>{
  const {email}=await account('/confirm',{code:codeForm.elements.code.value});
  wanted=null;emailForm.reset();codeForm.reset();
  history.replaceState(null,'','/?account');
  screen('email-done',{new:email});
});
document.querySelector('#email-other').onclick=()=>screen('new-email',{old:oldEmail});
document.querySelector('#email-again').onclick=async event=>{
  // After a reload we do not have the password, so the form asks for it.
  if(!wanted){screen('new-email',{old:oldEmail});emailForm.elements.password.focus();return;}
  event.target.disabled=true;
  try{await sendCode();status.textContent='A new code is on its way.';}catch(error){failure(error);}finally{event.target.disabled=false;}
};
document.querySelector('#email-forgot').onclick=()=>{recoveryForm.elements.email.value=oldEmail;showRecovery(false);};
let undoToken='';
async function lookAtChange(){
  try{
    const {old,now,at}=await account('/look',{token:undoToken});
    screen('email-undo',{old,new:now,day:new Date(at).toLocaleDateString('en-US',{month:'long',day:'numeric'})});
  }catch(error){if(error.status!==410)throw error;screen('email-gone');}
}
undoForm.onsubmit=e=>submitAccountForm(e,async()=>{
  try{token=(await account('/undo',{token:undoToken})).reset;}
  catch(error){if(error.status!==410)throw error;return screen('email-gone');}
  document.querySelector('#recovery-title').textContent='Your old email is back';
  const lead=document.querySelector('#recovery-lead');
  lead.textContent='Every device is signed out. Make a new password now, so nobody else can get in.';lead.hidden=false;
  document.querySelector('#request-reset').hidden=true;resetForm.hidden=false;
  resetForm.querySelector('button:not([type=button])').textContent='Save my password';
  screen('recovery');
});

// An app wants to work as an agent (ADR-038). The signed request comes after the #, and only the server can say if it is right.
function readAgent(){const m=/^#agent(-consent)?\?(.+)$/.exec(location.hash);agentPage=!!m?.[1];agentQuery=m?.[2]??'';}
const signing=new Set(['sig','exp','ba_iat','ba_pl','ba_param']);
async function agentAuth(path,body){
  const response=await fetch('/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const value=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(Error(response.status===429?'That was a lot of tries. Wait a minute.':value?.message||'That did not work. Connect the agent again.'),{status:response.status});
  return value;
}
const lookAtAgent=()=>agentAuth('nouniq/agent-review',{oauth_query:agentQuery});
const agentRequest=()=>new URLSearchParams([...new URLSearchParams(agentQuery)].filter(([key])=>!signing.has(key)));
// Signed in now. The app starts again, and the server sends the browser to the page with the question.
async function resumeAgent(){
  const params=agentRequest(),prompts=(params.get('prompt')??'').split(' ').filter(Boolean);
  if(params.has('max_age')||prompts.includes('login')){
    const app=await lookAtAgent().catch(error=>{if(error.status===400)return null;throw error;});
    if(app&&!app.fresh)return screen('agent-again',{app:app.name});
  }
  // That sign-in is done. To ask for it again would never end.
  params.delete('max_age');
  const rest=prompts.filter(p=>p!=='login'&&p!=='create').join(' ');
  if(rest)params.set('prompt',rest);else params.delete('prompt');
  location.replace('/api/auth/oauth2/authorize?'+params);
}
const agentForm=document.querySelector('#agent form');
async function reviewAgent(){
  const app=await lookAtAgent();
  if(!app.places.length)return screen('agent-no',{account:app.account});
  agentForm.elements.workspace.replaceChildren(...app.places.map(p=>new Option(p.title,p.tenant)));
  screen('agent',{app:app.name,account:app.account,back:app.returnsTo.kind==='web'?app.returnsTo.name:app.returnsTo.kind==='local'?'an app on this computer ('+app.returnsTo.name+')':'the app that opens '+app.returnsTo.name+': links'});
}
async function answerAgent(accept){
  const done=await agentAuth('oauth2/consent',{accept,oauth_query:agentQuery}),target=done?.url??done?.redirect_uri;
  if(!target)throw Error('We cannot go back to the app. Connect it again.');
  location.assign(target);
}
agentForm.onsubmit=e=>submitAccountForm(e,async()=>{
  await agentAuth('nouniq/agent-grant',{oauth_query:agentQuery,workspace:agentForm.elements.workspace.value});
  await answerAgent(true);
});
document.querySelector('#agent-cancel').onclick=()=>void answerAgent(false).catch(failure);
async function agentSignIn(){await request('sign-out',{});agentPage=false;form.reset();screen('guest');form.elements.email.focus();}
document.querySelector('#agent-other').onclick=()=>void agentSignIn().catch(failure);
for(const id of ['agent-again','agent-no'])document.querySelector('#'+id+' form').onsubmit=e=>submitAccountForm(e,agentSignIn);
readAgent();
// Another request can come to the same tab while this page is open.
window.addEventListener('hashchange',()=>{readAgent();if(agentQuery)refresh().catch(failure);});
start().catch(failure);

if(location.pathname==='/signup'&&!query.has('recovery'))document.querySelector('#switch').click();
