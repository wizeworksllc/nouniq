import {DisplayProvider} from './display.tsx';
import { Button, Input } from '@wizeworks/silicaui-react';
import {currentRoute,writeRoute} from './workspace-route.ts';
import { useEffect, useState, useRef, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  api,
  Feedback,
  labels,
  useAction,
  useResource,
  type Role,
  type Workspace,
} from './common.tsx';
import {Requests} from './ask.tsx';
import {Operations} from './work.tsx';
import {Guides} from './guides.tsx';
import {People,Places,Things} from './lookup.tsx';
import {MyWork} from './my-work.tsx';
import {TeamQueue} from './team-queue.tsx';
import {currentEntry,Dock,Finder,lastJob,rememberJob,SideNav,TopBar,useCounts,type Destination,type Frame} from './frame.tsx';
import {NewsPage} from './news.tsx';
import {YouPage} from './you.tsx';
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
      : w
        ? lastJob(w,w.roles)
        : undefined;
  useEffect(()=>{if(w&&role)rememberJob(w,role);},[w?.tenant,role]);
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
      <Chrome f={w&&role?{w,workspaces:list.data??[],role,view:setup?'Setup':view,base,name:user.name,go:navigate,select:id=>{if(canLeave())select(id);},setup:()=>{if(canLeave())setSetup(true);}}:undefined}>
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
            <div key={w.tenant + '/' + role + '/' + revision} className="contents">
              <DisplayProvider scope={[user.id,w.tenant,role??'',view]}>
              {view==='Inbox'&&role ? <NewsPage base={base} role={role} go={navigate}/> : view==='You' ? <YouPage base={base} w={w} name={user.name} user={user.id} role={role??'initiator'} go={navigate}/> :
              role === 'designer' ? (
                <Studio initialMember={view==='People'||view==='Administration'?query:''} historyFilter={view==='History'?query:''} initialDefinition={view==='Workflows'?query:''} base={base} actor={user.id} name={user.name} tab={view || 'Overview'} setTab={studioTab} onDirty={setDirty}
                  openService={w.roles.includes('initiator')?(q=>navigate({role:'initiator',view:'Services',query:q})):undefined}
                  openQueue={w.roles.includes('provider')?(run=>navigate({role:'provider',view:'',query:run})):undefined}/>
              ) : role === 'provider' ? (
                <Work base={base} view={view} query={query} name={user.name} w={w} go={navigate}/>
              ) : role === 'manager' ? (
                <Operations base={base} showReport={view==='Reports'} selection={view==='Withdrawal review'?'':query} withdrawalRun={view==='Withdrawal review'?query:undefined}/>
              ) : (
                <Requests manageDirectory={w.roles.includes('designer')?()=>navigate({role:'designer',view:'Administration',query:'Directory'}):undefined} changeView={setView} navigate={(v,q)=>navigate({role:"initiator",view:v,query:q})} base={base} actor={user.id} tenant={w.tenant} initialSearch={query} section={view} onDirty={setDirty} />
              )}
              </DisplayProvider>
            </div>
          )}
      </Chrome>
    </>
  );
}
// One page for each line of the menu. An address without a page opens My work.
const lookups={People,Places,Things};
function Work({base,view,query,name,w,go}:{base:string;view:string;query:string;name:string;w:Workspace;go:Frame['go']}){
  if(view==='Team queue')return <TeamQueue base={base} target={query} go={go}/>;
  if(view==='Guides')return <Guides base={base} initial={query} canWrite={w.roles.includes('manager')}/>;
  const Look=lookups[view as keyof typeof lookups];
  return Look?<Look base={base} role="provider" initial={query} go={go} canAsk={w.roles.includes('initiator')}/>:<MyWork base={base} initial={query} me={name} go={go}/>;
}
// People who ask get a bar at the top. People who do the work get a menu at the side.
function Chrome({f,children}:{f?:Frame;children:ReactNode}){
  // Ask and one request draw their own bands from edge to edge. Every other page gets the page margins here.
  const asks=f?.role==='initiator',own=asks&&!['Setup','Inbox','You'].includes(f.view),desk=f?.role==='provider'&&currentEntry(f.role,f.view)?.view==='';
  const main=<main id="content" tabIndex={-1} className={'layout w-full min-w-0 flex-1 outline-none '+(own?'flex flex-col':desk?'':asks||!f?'flex flex-col px-page pt-5 pb-28 md:pt-7 md:pb-16':'px-page pt-6 pb-28 md:px-[clamp(1rem,4vw,3.5rem)] md:pt-10 md:pb-12')}>{children}</main>;
  return f?<Framed f={f}>{main}</Framed>:main;
}
function Framed({f,children}:{f:Frame;children:ReactNode}){
  const [find,setFind]=useState(false),counts=useCounts(f.base,f.role),open=()=>setFind(true);
  return <><div className={f.role==='initiator'?'flex min-h-dvh flex-col':'flex min-h-dvh'}>{f.role==='initiator'?<TopBar f={f} counts={counts} find={open}/>:<SideNav f={f} counts={counts} find={open}/>}{children}</div>
    <Dock f={f} counts={counts} find={open}/><Finder f={f} open={find} change={setFind}/></>;
}
createRoot(document.querySelector('#app')!).render(<App />);
