const form = document.querySelector('#account');
const status = document.querySelector('#status');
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
      ? 'Too many attempts. Try again in ' + Math.ceil(delay) + (Math.ceil(delay) === 1 ? ' second.' : ' seconds.')
      : 'Too many attempts. Wait a moment and try again.');
  }
  if (!response.ok) throw Error('The request failed. Check your details and try again.');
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
function failure(error) { status.textContent = error.message; }
document.querySelector('#switch').addEventListener('click', event => {
  creating = !creating;
  form.reset();
  status.textContent = '';
  document.querySelector('#name-field').hidden = !creating;
  form.elements.name.required = creating;
  document.querySelector('#signup-tip').hidden = !creating;
  form.elements.password.minLength = creating ? 12 : 1;
  form.elements.password.autocomplete = creating ? 'new-password' : 'current-password';
  const title = creating ? 'Create account' : 'Sign in';
  document.querySelector('#title').textContent = title;
  document.querySelector('#submit').textContent = title;
  event.target.textContent = creating ? 'Use an existing account' : 'Create an account';
  (creating ? form.elements.name : form.elements.email).focus();
});
form.addEventListener('submit', event => submitAccountForm(event, async () => {
  const body = { email: form.elements.email.value, password: form.elements.password.value };
  if (creating) body.name = form.elements.name.value;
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
  document.querySelector('#recovery-title').textContent=reset?'Choose a new password':'Reset password';
  document.querySelector(reset?'#set-password input':'#request-reset input').focus();
}
async function submitAccountForm(event,action){
  event.preventDefault();
  const control=event.currentTarget.querySelector('button');
  if(control.disabled)return;
  control.disabled=true;status.textContent='';
  try{await action();}catch(error){failure(error);}finally{control.disabled=false;}
}
document.querySelector('#forgot').onclick=()=>{status.textContent='';showRecovery(false);};
const recoveryForm=document.querySelector('#request-reset'),resetForm=document.querySelector('#set-password'),changeForm=document.querySelector('#change-password');
recoveryForm.onsubmit=e=>submitAccountForm(e,async()=>{
  await request('request-password-reset',{email:recoveryForm.elements.email.value,redirectTo:location.origin+'/?recovery=1'});
  status.textContent='If this address has an account, a reset link will arrive by email.';
});
const query=new URLSearchParams(location.search);
let token=query.get('token');
resetForm.onsubmit=e=>submitAccountForm(e,async()=>{
  await request('reset-password',{token,newPassword:resetForm.elements.newPassword.value});
  token=null;resetForm.reset();document.querySelector('#recovery').hidden=true;document.querySelector('#guest').hidden=false;
  form.elements.email.focus();status.textContent='Your password was reset. Sign in with your new password.';
});
changeForm.onsubmit=e=>submitAccountForm(e,async()=>{
  await request('change-password',{currentPassword:changeForm.elements.currentPassword.value,newPassword:changeForm.elements.newPassword.value,revokeOtherSessions:true});
  changeForm.reset();status.textContent='Password changed. Your other sessions were signed out.';
});
async function start(){
  if(query.has('recovery')){
    history.replaceState(null,'','/?recovery=1');
    showRecovery(!!token);
    if(!token)status.textContent='Request a fresh password reset link.';
    return;
  }
  await refresh();
  const result=await fetch('/api/account-capabilities');
  if(result.ok)document.querySelector('#forgot').hidden=!(await result.json()).passwordRecovery;
}
start().catch(failure);

if(location.pathname==='/signup')document.querySelector('#switch').click();
