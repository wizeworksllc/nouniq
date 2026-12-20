const form = document.querySelector('#account');
const status = document.querySelector('#status');
const problem = document.querySelector('#problem');
let creating = false;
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
  if(session&&!new URLSearchParams(location.search).has('account'))return openWorkspace();
  document.querySelector('#guest').hidden = Boolean(session);
  document.querySelector('#member').hidden = !session;
  document.querySelector('#email').textContent = session?.user.email ?? '';
  document.querySelector('#user-id').textContent = session?.user.id ?? '';
}
function failure(error) { status.textContent = ''; problem.textContent = error.message; problem.hidden = false; }
function say(words) { problem.hidden = true; status.textContent = words; }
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
  await request(creating ? 'sign-up/email' : 'sign-in/email', body);
  form.reset();
  // The workspace validates its own session. Do not strand a successful
  // sign-in on this form if the optional account lookup is throttled.
  if(!new URLSearchParams(location.search).has('account'))return openWorkspace();
  await refresh();
}));
document.querySelector('#sign-out').addEventListener('click', async () => {
  try { await request('sign-out', {}); await refresh(); } catch (error) { failure(error); }
});
function showRecovery(reset){
  document.querySelector('#guest').hidden=true;
  document.querySelector('#member').hidden=true;
  document.querySelector('#recovery').hidden=false;
  document.querySelector('#request-reset').hidden=reset;
  document.querySelector('#set-password').hidden=!reset;
  document.querySelector('#recovery-title').textContent=reset?'Make a new password':'No problem';
  document.querySelector('#recovery-lead').hidden=reset;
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
async function start(){
  if(query.has('recovery')){
    history.replaceState(null,'','/?recovery=1');
    showRecovery(!!token);
    if(!token)failure(Error('This link does not work now. Ask for a new one.'));
    return;
  }
  await refresh();
}
async function offerReset(){
  const result=await fetch('/api/account-capabilities');
  if(result.ok)document.querySelector('#forgot').hidden=!(await result.json()).passwordRecovery;
}
void offerReset().catch(()=>{});
start().catch(failure);

if(location.pathname==='/signup'&&!query.has('recovery'))document.querySelector('#switch').click();
