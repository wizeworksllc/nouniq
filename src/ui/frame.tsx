import {Button,Badge,CommandPalette,Dock as DockBar,DockItem,DockLabel,Drawer,DrawerContent,DrawerTitle,DropdownMenu,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger,Kbd,Navbar,NavbarEnd,Sidebar,SidebarContent,SidebarFooter,SidebarGroup,SidebarGroupLabel,SidebarHeader,SidebarItem,type CommandItem} from '@wizeworks/silicaui-react';
import {Bell,BookOpen,Box,CalendarOff,CirclePlus,CircleUserRound,History,Hourglass,Inbox as InboxIcon,ListChecks,ListTodo,LogOut,MapPin,Menu as MenuIcon,
  MessageCircleHeart,OctagonPause,Plus,Route,Search,Settings,UserRound,Users,ChevronsUpDown,type LucideIcon} from 'lucide-react';
import {useEffect,useState,type ReactElement,type ReactNode} from 'react';
import {api,roleNames,useResource,type Role,type Workspace} from './common.tsx';
import {Face,Pic,Shape,nounIcons,type Noun} from './parts.tsx';

export type Destination={role:Role;view:string;query?:string};
export type Go=(dest:Destination)=>void;
export type Entry={label:string;role:Role;view:string;icon:LucideIcon;count?:string;also?:string[];group?:string};
// One list says which page each role has, what it is called and which older addresses open it.
export const entries:Entry[]=[
  {label:'Ask',role:'initiator',view:'Overview',icon:CirclePlus,also:['','Services','New Request','Places']},
  {label:'Your requests',role:'initiator',view:'My requests',icon:ListChecks},
  {label:'Your things',role:'initiator',view:'Assets',icon:Box},
  {label:'Help',role:'initiator',view:'Help',icon:BookOpen},
  {label:'My work',role:'provider',view:'',icon:ListTodo,count:'mine',also:['Overview']},
  {label:'Team queue',role:'provider',view:'Team queue',icon:InboxIcon,count:'team'},
  {label:'People',role:'provider',view:'People',icon:UserRound,group:'Look up'},
  {label:'Places',role:'provider',view:'Places',icon:MapPin,group:'Look up'},
  {label:'Things',role:'provider',view:'Things',icon:Box,group:'Look up'},
  {label:'Guides',role:'provider',view:'Guides',icon:BookOpen,group:'Look up'},
  {label:'What is stuck',role:'manager',view:'Stuck',icon:OctagonPause,count:'stuck',also:['Overview']},
  {label:'Your team',role:'manager',view:'Team',icon:Users,also:['Plan']},
  {label:'All open work',role:'manager',view:'',icon:ListChecks,count:'open',also:['Same','Withdrawal review']},
  {label:'Guides',role:'manager',view:'Guides',icon:BookOpen,group:'Look after'},
  {label:'Things on loan',role:'manager',view:'Loans',icon:Box,group:'Look after'},
  {label:'Where time goes',role:'manager',view:'Reports',icon:Hourglass,group:'Look back'},
  {label:'What people say',role:'manager',view:'Ratings',icon:MessageCircleHeart,group:'Look back'},
  {label:'Cover my decisions',role:'manager',view:'Cover',icon:CalendarOff,group:'Your own'},
  {label:'Workflows',role:'designer',view:'Workflows',icon:Route,count:'workflows',also:['Build','Changes','New','Import']},
  {label:'Settings',role:'designer',view:'Administration',icon:Settings,also:['Overview','Email','Deliveries','Access','Requests']},
  {label:'Who changed what',role:'designer',view:'History',icon:History},
  {label:'People',role:'designer',view:'People',icon:UserRound,count:'people',group:'Look after'},
  {label:'Places',role:'designer',view:'Places',icon:MapPin,count:'places',group:'Look after'},
  {label:'Things',role:'designer',view:'Things',icon:Box,count:'things',group:'Look after'},
];
export const homeView:Record<Role,string>={initiator:'Overview',provider:'',manager:'Stuck',designer:'Overview'};
export const jobNames:Record<Role,{title:string;detail:string}>={
  initiator:{title:'Ask for things',detail:'Your requests and your things'},
  provider:{title:'Do the work',detail:'Your jobs and the team queue'},
  manager:{title:'Lead the team',detail:'Decisions, people and time'},
  designer:{title:'Set up NounIQ',detail:'Workflows, access and settings'},
};
const roleOrder:Role[]=['initiator','provider','manager','designer'];
// Everybody has these two pages, whatever their role.
export const shared=['Inbox','You'];
export function currentEntry(role:Role,view:string){
  return entries.find(e=>e.role===role&&e.view===view)??entries.find(e=>e.role===role&&e.also?.includes(view));
}

export type Frame={w:Workspace;workspaces:Workspace[];role:Role;view:string;base:string;name:string;go:Go;select:(id:string)=>void;setup:()=>void};
export function useCounts(base:string,role:Role){
  const mail=useResource<{unread:number}>(base+'inbox-count/'+role,15000);
  const nav=useResource<Record<string,number>>(role==='initiator'?null:base+'nav-counts/'+role,15000);
  const reviews=useResource<unknown[]>(role==='initiator'?null:base+'service-reviews/'+role,60000);
  useEffect(()=>{
    const refresh=()=>{void mail.reload();void nav.reload();};
    window.addEventListener('nouniq-changed',refresh);return ()=>window.removeEventListener('nouniq-changed',refresh);
  },[mail.reload,nav.reload]);
  return {news:(mail.data?.unread??0)+(reviews.data?.length??0),nav:nav.data??{}};
}
export type Counts=ReturnType<typeof useCounts>;
export async function signOut(){
  await api('/api/auth/sign-out',{});
  location.assign('/login');
}

function AccountMenu({f,children,find}:{f:Frame;children:ReactElement;find?:()=>void}){
  const roles=roleOrder.filter(r=>f.w.roles.includes(r));
  return <DropdownMenu><DropdownMenuTrigger>{children}</DropdownMenuTrigger><DropdownMenuContent align="end">
    {roles.length>1&&<><DropdownMenuGroup><DropdownMenuLabel>What do you do now?</DropdownMenuLabel>{roles.map(r=><DropdownMenuItem key={r} aria-current={r===f.role?'true':undefined} onClick={()=>f.go({role:r,view:homeView[r]})}>{jobNames[r].title}{r===f.role&&<Badge variant="soft" color="primary" className="ml-auto">Now</Badge>}</DropdownMenuItem>)}</DropdownMenuGroup><DropdownMenuSeparator/></>}
    {f.workspaces.length>1&&<><DropdownMenuGroup><DropdownMenuLabel>Workspace</DropdownMenuLabel>{f.workspaces.map(i=><DropdownMenuItem key={i.tenant} aria-current={i.tenant===f.w.tenant?'true':undefined} onClick={()=>f.select(i.tenant)}>{i.title}{i.tenant===f.w.tenant&&<Badge variant="soft" color="primary" className="ml-auto">Now</Badge>}</DropdownMenuItem>)}</DropdownMenuGroup><DropdownMenuSeparator/></>}
    {find&&<DropdownMenuItem onClick={find}><Search size={18}/>Find anything<Kbd size="sm" className="ml-auto max-md:hidden">Ctrl K</Kbd></DropdownMenuItem>}
    <DropdownMenuItem onClick={()=>f.go({role:f.role,view:'You'})}><CircleUserRound size={18}/>You and your settings</DropdownMenuItem>
    <DropdownMenuItem onClick={f.setup}><Plus size={18}/>Create or join a workspace</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>void signOut()}><LogOut size={18}/>Sign out</DropdownMenuItem>
  </DropdownMenuContent></DropdownMenu>;
}
const isOn=(f:Frame,e:Entry)=>!shared.includes(f.view)&&currentEntry(f.role,f.view)===e;
export function TopBar({f,counts,find}:{f:Frame;counts:Counts;find:()=>void}){
  return <Navbar role="banner" className={'flex-wrap gap-x-5 gap-y-2 bg-transparent px-page pt-5 pb-2 md:pb-4 '+(['Overview','Services'].includes(f.view)?'':'max-md:hidden')}><Button variant="link" className="h-auto p-0" aria-label="NounIQ, go to Ask" onClick={()=>f.go({role:'initiator',view:'Overview'})}>
      <img className="logo-light h-10 md:h-12" src="/branding/nouniq-horizontal-color.svg" alt=""/><img className="logo-dark h-10 md:h-12" src="/branding/nouniq-horizontal-ivory.svg" alt=""/></Button>
    <NavbarEnd className="gap-x-5"><nav aria-label="Main" className="flex flex-wrap gap-1.5 max-md:hidden">{entries.filter(e=>e.role==='initiator').map(e=><Button key={e.label} variant={isOn(f,e)?'solid':'ghost'} color={isOn(f,e)?'sand':undefined} className={'px-3 '+(isOn(f,e)?'':'font-medium')} aria-current={isOn(f,e)?'page':undefined}
      onClick={()=>f.go({role:e.role,view:e.view})}>{e.label}</Button>)}</nav>
      <Button variant={f.view==='Inbox'?'solid':'ghost'} color={f.view==='Inbox'?'sand':undefined} className="btn-square relative max-md:hidden" aria-current={f.view==='Inbox'?'page':undefined} aria-label={'What is new'+(counts.news?', '+counts.news+' not seen':'')} onClick={()=>f.go({role:f.role,view:'Inbox'})}><Bell size={21}/>
        {counts.news>0&&<span aria-hidden="true" className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-warning"/>}</Button>
      <AccountMenu f={f} find={find}><Button variant="link" className="btn-square p-0 no-underline" aria-label={f.name+', your account'}><Face name={f.name}/></Button></AccountMenu></NavbarEnd>
  </Navbar>;
}
const jobKey=(w:Workspace)=>'nouniq.job.'+w.tenant;
export function rememberJob(w:Workspace,role:Role){if(role!=='initiator')try{localStorage.setItem(jobKey(w),role);}catch{/* The next visit opens the first role. */}}
export function lastJob(w:Workspace,roles:Role[]):Role{
  let saved:string|null=null;try{saved=localStorage.getItem(jobKey(w));}catch{/* Storage is closed in this browser. */}
  return roles.find(r=>r===saved)??(['designer','manager','provider','initiator'] as Role[]).find(r=>roles.includes(r))??roles[0];
}
export function SideNav({f,counts,find}:{f:Frame;counts:Counts;find:()=>void}){
  const own=entries.filter(e=>e.role===f.role),groups=[...new Set(own.map(e=>e.group??''))];
  const ask=f.w.roles.includes('initiator');
  if(ask&&!groups.includes('Your own'))groups.push('Your own');
  const count=(n?:number)=>n===undefined?undefined:<span className="text-sm text-muted">{n}</span>;
  return <Sidebar data-theme="dark" className="side sticky top-0 h-dvh max-md:hidden"><SidebarHeader className="border-0 px-5 pt-5"><img className="h-9" src="/branding/nouniq-horizontal-ivory.svg" alt="NounIQ"/></SidebarHeader>
    <SidebarContent><SidebarItem className="mb-1 border border-line" icon={<Search/>} trailing={<Kbd size="sm">Ctrl K</Kbd>} aria-keyshortcuts="Control+K" onClick={find}>Find anything</SidebarItem>
      {groups.map(g=><SidebarGroup key={g} role="navigation" aria-label={g||roleNames[f.role]}>{g&&<SidebarGroupLabel>{g}</SidebarGroupLabel>}
        {g==='Your own'&&ask&&<SidebarItem icon={<CirclePlus/>} onClick={()=>f.go({role:'initiator',view:'Overview'})}>Ask for something</SidebarItem>}
        {own.filter(e=>(e.group??'')===g).map(e=><SidebarItem key={e.label} icon={<e.icon/>} active={isOn(f,e)} trailing={e.count?count(counts.nav[e.count]):undefined} onClick={()=>f.go({role:e.role,view:e.view})}>{e.label}</SidebarItem>)}</SidebarGroup>)}</SidebarContent>
    <SidebarFooter className="border-0"><SidebarItem icon={<Bell/>} active={f.view==='Inbox'} trailing={counts.news?count(counts.news):undefined} onClick={()=>f.go({role:f.role,view:'Inbox'})}>What is new</SidebarItem>
      <AccountMenu f={f}><SidebarItem icon={<Face name={f.name} size="sm"/>} trailing={<ChevronsUpDown size={16}/>} aria-label={f.name+', '+roleNames[f.role]+', your account'}>{f.name}<small className="block font-normal">{jobNames[f.role].title}</small></SidebarItem></AccountMenu></SidebarFooter>
  </Sidebar>;
}
const docks:Record<Role,string[]>={initiator:['Ask','Your requests'],provider:['My work','Team queue'],manager:['What is stuck','All open work'],designer:['Workflows','Settings']};
export function Dock({f,counts,find}:{f:Frame;counts:Counts;find:()=>void}){
  const [more,setMore]=useState(false);
  const own=entries.filter(e=>e.role===f.role),open=(dest:Destination)=>{setMore(false);f.go(dest);};
  const line=(label:string,icon:ReactNode,act:()=>void,extra?:ReactNode)=><Button key={label} variant="ghost" className="w-full justify-start gap-3" onClick={act}>{icon}{label}{extra}</Button>;
  const roles=roleOrder.filter(r=>f.w.roles.includes(r)&&r!==f.role);
  return <><DockBar color="primary" aria-label="Main on a phone" className="fixed inset-x-0 bottom-0 z-20 md:hidden">
      {docks[f.role].map(l=>{const e=own.find(x=>x.label===l)!;return <DockItem key={l} active={isOn(f,e)} onClick={()=>f.go({role:e.role,view:e.view})}><e.icon/><DockLabel>{l}</DockLabel></DockItem>;})}
      {f.role!=='initiator'&&<DockItem onClick={find}><Search/><DockLabel>Find</DockLabel></DockItem>}
      {f.role==='initiator'?<DockItem active={['You','Inbox','Assets','Help'].includes(f.view)} aria-label={counts.news?'You, '+counts.news+' new':undefined} onClick={()=>f.go({role:f.role,view:'You'})}><span className="relative"><UserRound/>{counts.news>0&&<span aria-hidden="true" className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-warning"/>}</span><DockLabel>You</DockLabel></DockItem>:
      <DockItem aria-expanded={more} active={shared.includes(f.view)} onClick={()=>setMore(true)}><MenuIcon/><DockLabel>More</DockLabel></DockItem>}</DockBar>
    <Drawer open={more} onOpenChange={setMore}><DrawerContent side="bottom"><DrawerTitle>More</DrawerTitle><nav aria-label="More pages">
      {own.filter(e=>!docks[f.role].includes(e.label)).map(e=>line(e.label,<e.icon size={20}/>,()=>open(e)))}
      {line('What is new',<Bell size={20}/>,()=>open({role:f.role,view:'Inbox'}),counts.news>0&&<Badge variant="soft" color="warning">{counts.news}</Badge>)}
      {roles.map(r=>line(jobNames[r].title,<UserRound size={20}/>,()=>open({role:r,view:homeView[r]})))}
      {f.workspaces.filter(i=>i.tenant!==f.w.tenant).map(i=>line('Go to '+i.title,<Route size={20}/>,()=>{setMore(false);f.select(i.tenant);}))}
      {line('You and your settings',<CircleUserRound size={20}/>,()=>open({role:f.role,view:'You'}))}
      {line('Create or join a workspace',<Plus size={20}/>,()=>{setMore(false);f.setup();})}
      {line('Sign out',<LogOut size={20}/>,()=>void signOut())}</nav></DrawerContent></Drawer></>;
}

type Hit={role:Role;kind:string;title:string;target:string;detail?:string|null;code?:string|null};
const kinds:Record<string,{group:string;noun?:Noun}>={
  'Member':{group:'People',noun:'person'},'Person':{group:'People',noun:'person'},'Location':{group:'Places',noun:'place'},'Equipment':{group:'Things',noun:'thing'},
  'Workspace record':{group:'Records',noun:'thing'},'My request':{group:'Your requests'},'Assigned task':{group:'Your work'},'Team task':{group:'Team queue'},'Assignment':{group:'Open work'},
  'Service':{group:'Ask for something'},'Workflow':{group:'Workflows',noun:'process'},'Execution':{group:'What happened'},
};
export function destinationOf(hit:Hit):Destination{
  const {kind,role,target}=hit;
  if(role==='initiator')return {role,view:kind==='Service'?'Services':kind==='My request'?'':'New Request',query:target};
  const view=kind==='Person'?'People':kind==='Equipment'?'Things':kind==='Location'?'Places':kind==='Workflow'?'Build':kind==='Team task'?'Team queue':kind==='Member'?'People':kind==='Execution'?'Requests':'';
  return {role,view,query:target};
}
export function Finder({f,open,change}:{f:Frame;open:boolean;change:(open:boolean)=>void}){
  const [query,setQuery]=useState(''),[hits,setHits]=useState<Hit[]>(),[error,setError]=useState('');
  const term=query.trim();
  const roles=[f.role,...f.w.roles.filter(r=>r!==f.role)].join(',');
  useEffect(()=>{
    setHits(undefined);setError('');
    if(!open||!term)return;
    let live=true,timer=0;
    // A new request can appear while the window is open, so an open search looks again.
    const look=async()=>{
      if(document.hidden){timer=window.setTimeout(look,2000);return;}
      try{
        const found=(await Promise.all((roles.split(',') as Role[]).map(async role=>(await api<Omit<Hit,'role'>[]>(f.base+'search',{role,term})).map(h=>({...h,role}))))).flat();
        if(live){setHits(found);setError('');timer=window.setTimeout(look,found.length?8000:2000);}
      }catch(e){if(live){setHits(undefined);setError((e as Error).message);}}
    };
    timer=window.setTimeout(look,180);
    return ()=>{live=false;clearTimeout(timer);};
  },[open,term,roles,f.base]);
  const items:CommandItem[]=[],seen=new Set<string>();
  for(const hit of hits??[]){
    const kind=kinds[hit.kind]??{group:'Other'},same=(kind.noun??kind.group)+hit.target;
    if(seen.has(same))continue;
    seen.add(same);
    const Icon=kind.noun&&nounIcons[kind.noun];
    items.push({id:hit.role+hit.kind+hit.target,label:hit.title,description:hit.detail??undefined,shortcut:hit.code??undefined,group:kind.group,onSelect:()=>f.go(destinationOf(hit)),
      icon:kind.noun==='person'?<Face name={hit.title} size="sm"/>:kind.noun&&Icon?<Shape noun={kind.noun} size="sm"><Icon/></Shape>:<Pic text={hit.title} size="sm"/>});
  }
  for(const e of entries.filter(e=>f.w.roles.includes(e.role)&&(term?e.label.toLowerCase().includes(term.toLowerCase()):e.role===f.role)))
    items.push({id:'page/'+e.role+e.label,label:e.label,description:f.w.roles.length>1?jobNames[e.role].title:undefined,group:'Pages',icon:<e.icon/>,onSelect:()=>f.go(e)});
  return <CommandPalette items={items} filter={false} open={open} onOpenChange={change} query={query} onQueryChange={setQuery} label="Find anything" inputLabel="Find anything" placeholder="A person, a place, a thing or a request"
    emptyMessage={error||(term&&!hits?'Looking…':'Nothing matches. Try a name, a place or a number on the thing.')}/>;
}
