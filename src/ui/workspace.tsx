import {DisplayProvider} from './display.tsx';
import {Button} from '@wizeworks/silicaui-react';
import {currentRoute,queryOf,viewOf,writeRoute} from './workspace-route.ts';
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import { createRoot } from 'react-dom/client';
import {
  Feedback,
  labels,
  useResource,
  type Role,
  type Workspace,
} from './common.tsx';
import {Requests} from './ask.tsx';
import {Lead} from './lead.tsx';
import {Guides} from './guides.tsx';
import {Places,Things} from './lookup.tsx';
import {People} from './people.tsx';
import {MyWork} from './my-work.tsx';
import {TeamQueue} from './team-queue.tsx';
import {currentEntry,Dock,Finder,lastJob,rememberJob,SideNav,TopBar,useCounts,type Destination,type Frame} from './frame.tsx';
import {NewsPage} from './news.tsx';
import {YouPage} from './you.tsx';
import {Admin} from './admin.tsx';
import {NoAccess,Start} from './start.tsx';
import {AgentHome} from './agent-home.tsx';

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
        <Feedback error={session.error} message={!session.error ? 'We open your workspace…' : ''} />
        {session.error&&<Button color="primary" disabled={retrying} onClick={async()=>{
          setRetrying(true);
          try{await session.reload();}finally{setRetrying(false);}
        }}>{retrying?'One moment…':'Try again'}</Button>}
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
  // Not state: a page that just saved can leave at once, before the next draw.
  const dirty = useRef(false), setDirty = useCallback((value: boolean) => { dirty.current = value; }, []);
  const params=new URLSearchParams(location.search);
  const [view,setView]=useState(()=>viewOf(params));
  const [query,setQuery]=useState(()=>queryOf(params));
  const [revision,setRevision]=useState(0);
  const canLeave = () => !dirty.current || window.confirm('Leave with unsaved changes?');
  const [choice, setChoice] = useState<Role | undefined>(() => {
    const value=new URLSearchParams(location.search).get('role');
    return value && Object.hasOwn(labels,value) ? value as Role : undefined;
  });
  const w = selected?list.data?.find((w)=>w.tenant===selected):list.data?.[0];
  // The account of an agent has no pages for work.
  const agent = !!w && (w.roles as string[]).includes('agent');
  const role = agent ? undefined :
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
      if(dirty.current && !window.confirm('Leave with unsaved changes?')){writeRoute(currentRoute.path);return;}
      const args=new URLSearchParams(location.search),r=args.get('role');
      currentRoute.path=route;setSelected(args.get('workspace')||'');
      setChoice(r && Object.hasOwn(labels,r)?r as Role:undefined);
      setView(viewOf(args));setQuery(queryOf(args));setDirty(false);setSetup(false);setRevision(n=>n+1);
    };
    window.addEventListener('popstate',restore);return ()=>window.removeEventListener('popstate',restore);
  });
  const base = '/api/tenants/' + w?.tenant + '/';
  function navigate({role:r,view:v,query:q=''}:Destination) {
    if (!w || !w.roles.includes(r) || !canLeave()) return;
    const url=new URLSearchParams({workspace:w.tenant,role:r});
    if(v) url.set('view',v);
    if(q && r==='initiator' && !v) url.set('request',q);else if(q) url.set(v==='History'?'who':'q',q); // Old links with History and q open one request.
    if(location.search!=='?'+url)writeRoute('/workspace?'+url);
    setChoice(r);setView(v);setQuery(q);setRevision(n=>n+1);setSetup(false);
  }
  return (
    <>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <Chrome f={w&&role?{w,workspaces:list.data??[],role,view:setup?'Setup':view,base,name:user.name,go:navigate,select:id=>{if(canLeave())select(id);},setup:()=>{if(canLeave())setSetup(true);}}:undefined}>
          <Feedback error={list.error} />
          {!list.data ? (
            <p>We open your workspace…</p>
          ) : selected && !w && !setup ? (
            <NoAccess others={list.data} open={select} start={()=>setSetup(true)}/>
          ) : setup || !w ? (
            <Start
              cancel={w ? () => setSetup(false) : undefined}
              done={async (id) => {
                await list.reload();
                select(id);
              }}
            />
          ) : agent ? (
            <AgentHome w={w} setup={()=>setSetup(true)}/>
          ) : (
            <div key={w.tenant + '/' + role + '/' + revision} className="contents">
              <DisplayProvider scope={[user.id,w.tenant,role??'',view]}>
              {view==='Inbox'&&role ? <NewsPage base={base} role={role} roles={w.roles} go={navigate}/> : view==='You' ? <YouPage base={base} w={w} name={user.name} user={user.id} role={role??'initiator'} go={navigate}/> :
              role === 'designer' ? (
                <Admin base={base} view={view} query={query} go={navigate} actor={user.id} w={w} onDirty={setDirty}/>
              ) : role === 'provider' ? (
                <Work base={base} view={view} query={query} name={user.name} w={w} go={navigate}/>
              ) : role === 'manager' ? (
                <Lead base={base} view={view} query={query} section={params.get('section')??''} name={user.name} w={w} go={navigate}/>
              ) : (
                <Requests manageDirectory={w.roles.includes('designer')?()=>navigate({role:'designer',view:'Places'}):undefined} changeView={setView} navigate={(v,q)=>navigate({role:"initiator",view:v,query:q})} base={base} actor={user.id} tenant={w.tenant} initialSearch={query} section={view} onDirty={setDirty} />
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
  return Look?<Look base={base} role="provider" initial={query} go={go} canAsk={w.roles.includes('initiator')} lends={w.roles.includes('manager')}/>:<MyWork base={base} initial={query} me={name} go={go}/>;
}
const bare=(f:Frame)=>f.role==='designer'&&f.view==='Build';
// People who ask get a bar at the top. People who do the work get a menu at the side.
function Chrome({f,children}:{f?:Frame;children:ReactNode}){
  // Ask and one request draw their own bands from edge to edge. Every other page gets the page margins here.
  const asks=f?.role==='initiator',own=asks&&!['Setup','Inbox','You'].includes(f.view),desk=f?.role==='provider'&&currentEntry(f.role,f.view)?.view==='';
  const main=<main id="content" tabIndex={-1} className={'layout w-full min-w-0 flex-1 outline-none '+(f&&bare(f)?'flex min-h-dvh flex-col':own?'flex flex-col':desk?'':asks||!f?'flex flex-col px-page pt-5 pb-28 md:pt-7 md:pb-16':'px-page pt-6 pb-28 md:px-[clamp(1rem,4vw,3.5rem)] md:pt-10 md:pb-12')}>{children}</main>;
  return f?<Framed f={f}>{main}</Framed>:main;
}
function Framed({f,children}:{f:Frame;children:ReactNode}){
  const [find,setFind]=useState(false),counts=useCounts(f.base,f.role,f.w.roles),open=()=>setFind(true);
  // The builder has its own bar and uses the whole screen.
  if(bare(f))return <>{children}<Finder f={f} open={find} change={setFind}/></>;
  return <><div className={f.role==='initiator'?'flex min-h-dvh flex-col':'flex min-h-dvh'}>{f.role==='initiator'?<TopBar f={f} counts={counts} find={open}/>:<SideNav f={f} counts={counts} find={open}/>}{children}</div>
    <Dock f={f} counts={counts} find={open}/><Finder f={f} open={find} change={setFind}/></>;
}
createRoot(document.querySelector('#app')!).render(<App />);
