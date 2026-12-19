import {DisplayProvider} from './display.tsx';
import { AppShell, AppShellMain, Avatar, Button, Input } from '@wizeworks/silicaui-react';
import {currentRoute,writeRoute} from './workspace-route.ts';
import { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { ChevronDown, Menu, X } from 'lucide-react';
import {
  api,
  Feedback,
  labels,
  roleNames,
  useAction,
  useResource,
  type Role,
  type Workspace,
} from './common.tsx';
import { Requests, Provider, Operations } from './work.tsx';
import { AppBar, WorkspaceNav, type Destination } from './app-navigation.tsx';
import { Studio } from './studio.tsx';

function Setup({ onDone, cancel }: { onDone: (id: string) => Promise<void>; cancel?: () => void }) {
  const [mode, setMode] = useState<'create' | 'join'>('create'),
    [value, setValue] = useState('');
  const a = useAction();
  const pending = useRef({ title: '', key: '' });
  return (
    <section className="card setup panel">
      <h1>{mode === 'create' ? 'Create a workspace' : 'Join a workspace'}</h1>
      <p>
        {mode === 'create'
          ? 'You’ll be the administrator and can request, manage and deliver work. Invite your team next.'
          : 'Ask your administrator for a single-use code. If it has expired, ask for a new invitation.'}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void a.act(async () => {
            if (pending.current.title !== value)
              pending.current = { title: value, key: crypto.randomUUID() };
            const w = await api<{ tenant: string }>(
              mode === 'create' ? '/api/workspaces' : '/api/workspaces/join',
              mode === 'create' ? pending.current : { code: value }
            );
            await onDone(w.tenant);
          });
        }}
      >
        <label>
          {mode === 'create' ? 'Workspace name' : 'Invitation code'}
          <Input
            required
            maxLength={100}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
          />
        </label>
        <Button color="primary" type="submit" disabled={a.busy}>{mode === 'create' ? 'Create workspace' : 'Join workspace'}</Button>
      </form>
      {a.notice}
      <Button color="primary"
        variant="link"
        onClick={() => {
          setValue('');
          setMode(mode === 'create' ? 'join' : 'create');
        }}
      >
        {mode === 'create' ? 'I have an invitation' : 'Create a new workspace'}
      </Button>
      {cancel && (
        <Button color="primary" variant="link" onClick={cancel}>
          Back
        </Button>
      )}
    </section>
  );
}
function App() {
  const [retrying,setRetrying]=useState(false);
  const session = useResource<{ user: { id: string; name: string } } | null>('/api/auth/get-session');
  useEffect(() => {
    if (session.data === null) {
      if (location.search) sessionStorage.setItem('nouniq.returnQuery',location.search);
      location.replace('/login');
    }
  }, [session.data]);
  if (!session.data)
    return (
      <main>
        <Feedback error={session.error} message={!session.error ? 'Opening your workspace…' : ''} />
        {session.error&&<Button color="primary" disabled={retrying} onClick={async()=>{
          setRetrying(true);
          try{await session.reload();}finally{setRetrying(false);}
        }}>{retrying?'Retrying…':'Retry opening workspace'}</Button>}
      </main>
    );
  return <Shell user={session.data.user} />;
}
function Shell({ user }: { user: { id: string; name: string } }) {
  const list = useResource<Workspace[]>('/api/workspaces',15000);
  useEffect(()=>{
    const refresh=()=>{void list.reload();};
    window.addEventListener('workspace-access-review',refresh);window.addEventListener('focus',refresh);
    return ()=>{window.removeEventListener('workspace-access-review',refresh);window.removeEventListener('focus',refresh);};
  },[list.reload]);
  const [selected, setSelected] = useState(() => new URLSearchParams(location.search).get('workspace') || localStorage.getItem('nouniq.workspace.' + user.id) || '');
  const [menu,toggleMenu]=useState(false);
  const [setup, setSetup] = useState(false);
  const [dirty, setDirty] = useState(false);
  const params=new URLSearchParams(location.search);
  const [view,setView]=useState(()=>params.get('view') ?? (params.get('role') && params.get('role')!=='designer'?'':'Overview'));
  const [query,setQuery]=useState(()=>params.get('q') ?? '');
  const [revision,setRevision]=useState(0);
  const canLeave = () => !dirty || window.confirm('Leave with unsaved changes?');
  const [choice, setChoice] = useState<Role | undefined>(() => {
    const value=new URLSearchParams(location.search).get('role');
    return value && Object.hasOwn(labels,value) ? value as Role : undefined;
  });
  const w = selected?list.data?.find((w)=>w.tenant===selected):list.data?.[0];
  const role =
    choice && w?.roles.includes(choice)
      ? choice
      : w?.roles.includes('designer')
        ? 'designer'
        : w?.roles[0];
  function select(id: string) {
    localStorage.setItem('nouniq.workspace.' + user.id, id);
    writeRoute('/workspace',true);
    setSelected(id);
    setChoice(undefined);setView('Overview');setQuery('');
    setSetup(false);
  }
  useEffect(() => {
    document.title = (role ? labels[role] + ' · ' : '') + 'NounIQ';
  }, [role]);
  useEffect(()=>{
    const restore=()=>{
      const route=location.pathname+location.search;
      if(route===currentRoute.path)return;
      if(dirty && !window.confirm('Leave with unsaved changes?')){writeRoute(currentRoute.path);return;}
      const args=new URLSearchParams(location.search),r=args.get('role');
      currentRoute.path=route;setSelected(args.get('workspace')||'');
      setChoice(r && Object.hasOwn(labels,r)?r as Role:undefined);
      setView(args.get('view')??(r && r!=='designer'?'':'Overview'));setQuery(args.get('q')??'');setDirty(false);setSetup(false);setRevision(n=>n+1);
    };
    window.addEventListener('popstate',restore);return ()=>window.removeEventListener('popstate',restore);
  });
  const base = '/api/tenants/' + w?.tenant + '/';
  function navigate({role:r,view:v,query:q=''}:Destination) {
    if (!w || !w.roles.includes(r) || !canLeave()) return;
    toggleMenu(false);
    const url=new URLSearchParams({workspace:w.tenant,role:r});
    if(v) url.set('view',v);
    if(q && r==='initiator' && !v) url.set('request',q);else if(q) url.set('q',q);
    if(location.search!=='?'+url)writeRoute('/workspace?'+url);
    setChoice(r);setView(v);setQuery(q);setRevision(n=>n+1);setSetup(false);
  }
  function studioTab(v:string,q='') {
    setView(v);setQuery(q);
    if(w){
      const target='/workspace?'+new URLSearchParams({workspace:w.tenant,role:'designer',view:v,...(q?{q}:{})});
      if(location.pathname+location.search!==target)writeRoute(target);
    }
  }
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <AppShell className="layout">
          <aside className="rail app-shell-sidebar" data-expanded={menu} onKeyDown={e=>{if(e.key==='Escape'&&menu){toggleMenu(false);document.getElementById('rail-toggle')?.focus();}}}>
            {w&&<Button id="rail-toggle" variant="ghost" className="rail-toggle" aria-expanded={menu} aria-label="Navigation menu" onClick={()=>toggleMenu(!menu)}>{menu?<X/>:<Menu/>}</Button>}
            <div className="brand"><img className="brand-lockup" src="/branding/nouniq-horizontal-ivory.svg" alt="NounIQ"/></div>
            {w && <WorkspaceNav w={w} role={role} view={setup?'':view} go={navigate}/>}
            <a aria-label={"Account settings for "+user.name} className="account" href="/?account"><Avatar color="primary" aria-hidden="true">{user.name.trim().slice(0,1).toUpperCase()}</Avatar>
              <span><strong>{user.name}</strong><small>{role ? roleNames[role] : 'Account settings'}</small></span><ChevronDown size={16} aria-hidden="true"/></a>
          </aside>
        <div className="workspace-body">
        {w && role && <AppBar key={w.tenant} w={w} workspaces={list.data??[]} role={role} base={base} go={navigate}
          select={id=>{if(canLeave())select(id);}} setup={()=>{if(canLeave())setSetup(true);}}/>}
        <AppShellMain id="content" tabIndex={-1}>
          <Feedback error={list.error} />
          {!list.data ? (
            <p>Loading workspaces…</p>
          ) : selected && !w && !setup ? (
            <section className="data-panel"><h1>Workspace access unavailable</h1><p>Your account is signed in. An administrator can review your access to this workspace.</p>
              {list.data.map(other=><Button key={other.tenant} onClick={()=>select(other.tenant)}>{other.title}</Button>)}
              <Button variant="outline" onClick={()=>setSetup(true)}>Create or join a workspace</Button></section>
          ) : setup || !w ? (
            <Setup
              cancel={w ? () => setSetup(false) : undefined}
              onDone={async (id) => {
                await list.reload();
                select(id);
              }}
            />
          ) : (
            <div key={w.tenant + '/' + role + '/' + revision}>
              <DisplayProvider scope={[user.id,w.tenant,role??'',view]}>
              {(role!=='designer' || view!=='Overview') && <div className="context">{role && roleNames[role]}</div>}
              {role === 'designer' ? (
                <Studio initialMember={view==='People'||view==='Administration'?query:''} historyFilter={view==='History'?query:''} initialDefinition={view==='Workflows'?query:''} base={base} actor={user.id} name={user.name} tab={view || 'Overview'} setTab={studioTab} onDirty={setDirty}
                  openService={w.roles.includes('initiator')?(q=>navigate({role:'initiator',view:'Services',query:q})):undefined}
                  openQueue={w.roles.includes('provider')?(run=>navigate({role:'provider',view:'',query:run})):undefined}/>
              ) : role === 'provider' ? (
                <Provider changeView={setView} base={base} assignedFirst={view===''} initialSelection={view==='Team queue'?'':query} teamRun={view==='Team queue'?query:undefined} />
              ) : role === 'manager' ? (
                <Operations base={base} showReport={view==='Reports'} selection={view==='Withdrawal review'?'':query} withdrawalRun={view==='Withdrawal review'?query:undefined}/>
              ) : (
                <Requests manageDirectory={w.roles.includes('designer')?()=>navigate({role:'designer',view:'Administration',query:'Directory'}):undefined} changeView={setView} navigate={(v,q)=>navigate({role:"initiator",view:v,query:q})} base={base} tenant={w.tenant} name={user.name} initialSearch={query} section={view} onDirty={setDirty} />
              )}
              </DisplayProvider>
            </div>
          )}
        </AppShellMain>
        </div>
      </AppShell>
    </>
  );
}
createRoot(document.querySelector('#app')!).render(<App />);
