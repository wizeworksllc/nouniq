import { Button, Kbd, NativeSelect, SearchInput } from '@wizeworks/silicaui-react';
import { Bell, BriefcaseBusiness, ChartNoAxesColumnIncreasing, CircleHelp, ClipboardCheck, House, Layers3, LayoutGrid, MapPin, Network, Package, Plus, Search, Settings, UserRound } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useResource, type Role, type Workspace } from './common.tsx';
import { api, Feedback, time, useAction } from './common.tsx';
import { notificationView,mailSubjects } from '../mail-events.ts';
import {ServiceReviews,type Review,type ReviewList} from './service-reviews.tsx';
import { MailPreference } from './mail.tsx';

export type Destination={role:Role;view:string;query?:string};
export const entries = [
  {label:'Requests',role:'initiator',view:'My requests',icon:BriefcaseBusiness},
  {label:'Workflows',role:'designer',view:'Workflows',icon:Network},
  {label:'Services',role:'initiator',view:'Services',icon:Layers3},
  {label:'Assets',role:'initiator',view:'Assets',icon:Package},
  {label:'My work',role:'provider',view:'',icon:ClipboardCheck},
  {label:'People',role:'designer',view:'People',icon:UserRound},
  {label:'Places',role:'initiator',view:'Places',icon:MapPin},
  {label:'Reports',role:'manager',view:'Reports',icon:ChartNoAxesColumnIncreasing},
  {label:'Administration',role:'designer',view:'Administration',icon:Settings},
] as const;
export type Go=(dest:Destination)=>void;
export function WorkspaceNav({w,role,view,go}:{w:Workspace;role?:Role;view:string;go:Go}) {
  const home=w.roles.includes('designer')?'designer':w.roles[0];
  return <nav aria-label="Workspace views"><Button className="nav" variant="ghost" aria-current={view==='Overview'||!view&&role==='initiator'&&role===home?'page':undefined}
    onClick={()=>go({role:home,view:'Overview'})}><House size={21}/>Home</Button>
    {entries.filter(item=>w.roles.includes(item.role)).map(({label,role:r,view:v,icon:Icon})=><Button key={label} className={'nav '+(v==='Administration'?'nav-admin':'')}
      variant="ghost" aria-current={r===role && (view===v||r==='manager'&&(!view||view==='Withdrawal review')||r==='provider'&&view==='Team queue')?'page':undefined} onClick={()=>go({role:r,view:v})}><Icon size={21}/>{label}</Button>)}</nav>;
}
type SearchHit={role:Role;kind:string;title:string;target:string};
function WorkspaceMatches({base,query,roles,go}:{base:string;query:string;roles:Role[];go:Go}){
  const [items,setItems]=useState<SearchHit[]>(),[error,setError]=useState('');
  const permissions=roles.join(',');
  useEffect(()=>{
    let active=true;setItems(undefined);setError('');
    let timer:number;
    const refresh=async()=>{
      if(!active)return;
      if(document.hidden){timer=window.setTimeout(refresh,2000);return;}
      try{
        const groups=await Promise.all((permissions.split(',') as Role[]).map(async role=>
          (await api<Omit<SearchHit,'role'>[]>(base+'search',{role,term:query})).map(s=>({...s,role}))));
        if(active){
          const results=groups.flat();
          setItems(results);setError('');
          // Keep a search started during assignment up to date while the panel is open.
          timer=window.setTimeout(refresh,results.length?8000:2000);
        }
      }catch(e){if(active){setItems(undefined);setError((e as Error).message);}}
    };
    timer=window.setTimeout(refresh,180);
    return ()=>{active=false;clearTimeout(timer);};
  },[base,query,permissions]);
  return <><strong>Workspace results</strong><Feedback error={error}/>{items?.map(s=>{
    const view=s.kind==='Equipment'||s.kind==='Location'||s.kind==='Workspace record'?'New Request':s.kind==='Service'?'Services':s.kind==='Workflow'?'Workflows':
      s.kind==='Team task'?'Team queue':s.kind==='Member'?'People':s.kind==='Execution'?'History':'';
    return <Button variant="ghost" className="menu-action" key={s.role+'/'+s.kind+'/'+s.target} onClick={()=>go({role:s.role,view,query:s.target})}><Search size={16}/>{s.title}<small>{s.kind}{['My request','Assignment','Assigned task'].includes(s.kind)&&' · '+s.target.slice(0,8)}</small></Button>;
  })}{items?.length===0 && <small>No matching records</small>}</>;
}
type InboxItem={id:string;run:string;role:Role;event:string;created_at:string;definition:string;subject?:string;read:boolean};
function Inbox({base,role,go,reviews,refresh}:{base:string;role:Role;go:Go;reviews:ReviewList;refresh:()=>Promise<void>}){
  const [unread,setUnread]=useState(false);
  const path=base+'inbox/'+role+(unread?'?unread=1':'');
  const box=useResource<InboxItem[]>(path,true),action=useAction();
  const shown=box.data?.filter(m=>!m.read).map(m=>m.id)??[];
  async function mark(ids:string[]){
    await api(path,{ids});
    await Promise.all([refresh(),box.reload()]);
  }
  return <><h2>Notifications</h2><Feedback error={box.error}/>
    <div className="buttons">
      <Button variant="outline" disabled={action.busy} aria-pressed={unread} onClick={()=>setUnread(!unread)}>{unread?'Show recent':'Unread only'}</Button>
      {shown.length>0&&<Button variant="link" disabled={action.busy} onClick={()=>void action.act(()=>mark(shown))}>Mark shown read ({shown.length})</Button>}
    </div>
    {box.data?.length===0 && <p>{unread?'You’re caught up.':'No notifications yet.'}</p>}
    {box.data?.length===50&&<small>Showing the latest 50{unread?' unread':''} notifications.</small>}
    <ul className="inbox-items">{box.data?.map(m=><li key={m.id}><Button variant="ghost" className="menu-action" disabled={action.busy} onClick={()=>void action.act(async()=>{
      if(!m.read)await mark([m.id]);go({role:m.role,view:notificationView(m.event),query:m.run});
    })}><strong>{mailSubjects[m.event]??m.event}</strong><span>{m.subject||m.definition} · {time(m.created_at)}{m.read?'':' · Unread'}</span></Button>
    {!m.read && <Button variant="link" disabled={action.busy} onClick={()=>void action.act(()=>mark([m.id]))}>Mark read</Button>}</li>)}</ul>
    {action.notice}{role!=='initiator' && <ServiceReviews base={base} role={role} list={reviews}/>}<MailPreference base={base} role={role}/></>;
}
export function AppBar({w,workspaces,base,role,go,select,setup}:{w:Workspace;workspaces:Workspace[];base:string;role:Role;go:Go;select:(id:string)=>void;setup:()=>void}) {
  const reviews=useResource<Review[]>(role==='initiator'?null:base+'service-reviews/'+role,60000);
  const due=role==='initiator'?0:reviews.data?.length??0;
  const count=useResource<{unread:number}>(base+'inbox-count/'+role,15000);
  const unread=count.data?.unread??0,total=unread+due;
  const description=[unread&&unread+' unread notifications',due&&due+' service reviews due'].filter(Boolean).join(', ');
  const [panel,setPanel]=useState(''),[query,setQuery]=useState('');
  const root=useRef<HTMLElement>(null), search=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search.current?.focus();setPanel('search');}
      else if(e.key==='Escape'){if(root.current?.contains(document.activeElement))root.current.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus();setPanel('');}};
    const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setPanel('');};
    document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);
    return ()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);};
  },[]);
  function visit(dest:Destination){setPanel('');setQuery('');go(dest);}
  const matches=entries.filter(item=>w.roles.includes(item.role)&&item.label.toLowerCase().includes(query.trim().toLowerCase()));
  return <header ref={root} className="appbar app-shell-header">
    <div className="app-search"><SearchInput ref={search} maxLength={160} aria-label="Search NounIQ" placeholder="Search NounIQ..." value={query}
      onFocus={()=>setPanel('search')} onValueChange={value=>{setQuery(value);setPanel('search');}}/><Kbd size="sm">Ctrl K</Kbd>
      {panel==='search' && <div className="bar-pop search-results"><strong>Go to</strong>{matches.map(m=><Button variant="ghost" className="menu-action" key={m.label} onClick={()=>visit(m)}><m.icon size={17}/>{m.label}</Button>)}
        {!matches.length && <small>No matching pages</small>}{query.trim() && <WorkspaceMatches base={base} query={query.trim()} roles={w.roles} go={visit}/>}</div>}</div>
    <div className="bar-actions">{w.roles.includes('initiator') && <Button className="new-request" aria-label="New Request" title="New Request" onClick={()=>visit({role:'initiator',view:'New Request'})}><Plus size={20} aria-hidden="true"/><span>New Request</span></Button>}
    {([{key:'notifications',label:'Notification preferences',Icon:Bell},{key:'help',label:'Help',Icon:CircleHelp},{key:'workspace',label:'Workspace menu',Icon:LayoutGrid}]).map(({key,label,Icon})=><Button variant="ghost" shape="square"
      key={key} className="bar-icon" aria-label={label} title={key==='notifications'&&description?description:label} aria-expanded={panel===key}
      aria-description={key==='notifications'&&description?description:undefined}
      onClick={()=>{if(key==='notifications'&&panel!==key){void reviews.reload();void count.reload();}setPanel(panel===key?'':key);}}><Icon size={23}/>
      {key==='notifications'&&total>0 && <span className="review-count" aria-hidden="true">{total>99?'99+':total}</span>}</Button>)}</div>
    {['notifications','help','workspace'].includes(panel) && <section className="bar-pop utility-pop">
      {panel==='notifications' && <Inbox refresh={count.reload} base={base} role={role} go={visit} reviews={reviews}/>}
      {panel==='help' && <><h2>Workspace help</h2>
        {role==='initiator' && <><p>Use New Request for a service, equipment, a location or a general request. My requests shows who needs to act and lets you reply to questions.</p>
          <Button variant="ghost" className="menu-action" onClick={()=>visit({role,view:'New Request'})}>Start a request</Button>
          <Button variant="ghost" className="menu-action" onClick={()=>visit({role,view:'My requests'})}>Track my requests</Button></>}
        {role==='provider' && <><p>Work assigned to you appears in My work. When a workflow assigns a step to one of your teams, claim it from Team queue to begin.</p>
          <Button variant="ghost" className="menu-action" onClick={()=>visit({role,view:''})}>Open my assigned work</Button>
          <Button variant="ghost" className="menu-action" onClick={()=>visit({role,view:'Team queue'})}>Open team queue</Button></>}
        {role==='manager' && <><p>Choose Assignment queue in Operations or Reports to assign a provider. For manager triage, you can also send work to a team queue or change teams. A provider claims it from the queue. Approval steps appear when a workflow routes a decision to you.</p>
          <Button variant="ghost" className="menu-action" onClick={()=>visit({role,view:''})}>Open operations</Button></>}
        {role==='designer' && <><p>Give a member the Provider role in People. In Workflows, set a provider task’s assignment to a person, a team queue or manager triage, then publish. New runs use that assignment.</p>
          <Button variant="ghost" className="menu-action" onClick={()=>visit({role,view:'People'})}>Manage workspace members</Button>
          <Button variant="ghost" className="menu-action" onClick={()=>visit({role,view:'Workflows'})}>Configure workflow assignments</Button></>}
      </>}
      {panel==='workspace' && <><label>Workspace<NativeSelect value={w.tenant} onChange={e=>{setPanel('');select(e.target.value);}}>
        {workspaces.map(i=><option key={i.tenant} value={i.tenant}>{i.title}</option>)}</NativeSelect></label>
        <label>Appearance<NativeSelect data-appearance="" defaultValue={document.documentElement.dataset.theme}>
          <option value="light">Light</option><option value="dark">Dark</option></NativeSelect></label>
        <Button variant="ghost" className="menu-action" onClick={()=>{setPanel('');setup();}}><Plus size={16}/>Create or join workspace</Button></>}
    </section>}</header>;
}
