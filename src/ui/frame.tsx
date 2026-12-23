import {Button,Badge,CommandPalette,Dock as DockBar,DockItem,DockLabel,Drawer,DrawerContent,DrawerTitle,DropdownMenu,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger,Kbd,Navbar,NavbarEnd,Sidebar,SidebarContent,SidebarFooter,SidebarGroup,SidebarGroupLabel,SidebarHeader,SidebarItem,type CommandItem} from '@wizeworks/silicaui-react';
import {ArrowLeft,Bell,BookOpen,Box,CalendarOff,CirclePlus,CircleUserRound,History,Hourglass,Inbox as InboxIcon,ListChecks,ListTodo,LogOut,MapPin,Menu as MenuIcon,
  MessageCircleHeart,OctagonPause,Plus,Route,Search,Settings,UserRound,Users,ChevronsUpDown,type LucideIcon} from 'lucide-react';
import {useEffect,useState,type ReactElement,type ReactNode} from 'react';
import {api,useResource,type Role,type Workspace} from './common.tsx';
import {Face,Pic,Shape,nounIcons,type Noun} from './parts.tsx';

export type Destination={role:Role;view:string;query?:string};
export type Go=(dest:Destination)=>void;
export type Entry={label:string;role:Role;view:string;icon:LucideIcon;count?:'mine'|'team'|'stuck'|'open';also?:string[];group?:Group};
type Group='Work'|'Directory'|'Manage'|'Review'|'Bottom';
// The order follows the day: do the work, look something up, manage it, then review it. Settings stays at the bottom.
const groupOrder:Group[]=['Work','Directory','Manage','Review'];
// One list says which page each role has, what it is called and which older addresses open it.
export const entries:Entry[]=[
  {label:'Ask',role:'initiator',view:'Overview',icon:CirclePlus,also:['','Services','New Request','Places']},
  {label:'Your requests',role:'initiator',view:'My requests',icon:ListChecks},
  {label:'Your things',role:'initiator',view:'Assets',icon:Box},
  {label:'Help',role:'initiator',view:'Help',icon:BookOpen},
  {label:'My work',role:'provider',view:'',icon:ListTodo,count:'mine',also:['Overview'],group:'Work'},
  {label:'Team queue',role:'provider',view:'Team queue',icon:InboxIcon,count:'team',group:'Work'},
  {label:'Blocked requests',role:'manager',view:'Stuck',icon:OctagonPause,count:'stuck',also:['Overview'],group:'Work'},
  {label:'All open work',role:'manager',view:'',icon:ListChecks,count:'open',also:['Same','Withdrawal review'],group:'Work'},
  {label:'People',role:'designer',view:'People',icon:UserRound,group:'Directory'},
  {label:'People',role:'provider',view:'People',icon:UserRound,group:'Directory'},
  {label:'Places',role:'designer',view:'Places',icon:MapPin,group:'Directory'},
  {label:'Places',role:'provider',view:'Places',icon:MapPin,group:'Directory'},
  {label:'Things',role:'designer',view:'Things',icon:Box,group:'Directory'},
  {label:'Things',role:'provider',view:'Things',icon:Box,group:'Directory'},
  {label:'Things',role:'manager',view:'Loans',icon:Box,group:'Directory'},
  {label:'Processes',role:'designer',view:'Workflows',icon:Route,also:['Build','Changes','New','Import'],group:'Directory'},
  {label:'Your team',role:'manager',view:'Team',icon:Users,also:['Plan'],group:'Manage'},
  {label:'Guides',role:'manager',view:'Guides',icon:BookOpen,group:'Manage'},
  {label:'Guides',role:'provider',view:'Guides',icon:BookOpen,group:'Directory'},
  {label:'Reports',role:'manager',view:'Reports',icon:Hourglass,group:'Review'},
  {label:'Feedback',role:'manager',view:'Ratings',icon:MessageCircleHeart,group:'Review'},
  {label:'Audit log',role:'designer',view:'History',icon:History,group:'Review'},
  {label:'Settings',role:'designer',view:'Administration',icon:Settings,also:['Overview','Email','Deliveries','Access','Requests'],group:'Bottom'},
];
// One menu for all the roles of a person. When two roles have the same page, the role that can do more opens it.
export const menuOf=(roles:readonly Role[])=>entries.filter((e,i)=>e.group&&roles.includes(e.role)&&!entries.slice(0,i).some(x=>x.group&&x.label===e.label&&roles.includes(x.role)));
const works=(w:Workspace)=>w.roles.some(r=>r!=='initiator');
export const homeView:Record<Role,string>={initiator:'Overview',provider:'',manager:'Stuck',designer:'Overview'};
export const jobNames:Record<Role,{title:string;detail:string}>={
  initiator:{title:'Ask for things',detail:'Your requests and your things'},
  provider:{title:'Do the work',detail:'Your jobs and the team queue'},
  manager:{title:'Lead the team',detail:'Decisions, people and time'},
  designer:{title:'Set up NounIQ',detail:'Workflows, access and settings'},
};
// Everybody has these two pages, whatever their role.
export const shared=['Inbox','You'];
export function currentEntry(role:Role,view:string){
  return entries.find(e=>e.role===role&&e.view===view)??entries.find(e=>e.role===role&&e.also?.includes(view));
}

export type Frame={w:Workspace;workspaces:Workspace[];role:Role;view:string;base:string;name:string;go:Go;select:(id:string)=>void;setup:()=>void};
// The bell and the numbers are for the person, so they count every role that the person has.
// The news is the same for every role, so one question is enough. The numbers and reviews belong to a role.
export function useCounts(base:string,role:Role,roles:readonly Role[]){
  const own=(role:Role,path:string)=>roles.includes(role)?base+path+role:null;
  const mail=useResource<{unread:number}>(base+'inbox-count/'+role,15000);
  const nav=[useResource<Record<string,number>>(own('provider','nav-counts/'),15000),useResource<Record<string,number>>(own('manager','nav-counts/'),15000)];
  const reviews=[useResource<{id:string}[]>(own('provider','service-reviews/'),60000),useResource<{id:string}[]>(own('manager','service-reviews/'),60000),useResource<{id:string}[]>(own('designer','service-reviews/'),60000)];
  const again=[mail,...nav].map(x=>x.reload);
  useEffect(()=>{
    const refresh=()=>{for(const reload of again)void reload();};
    window.addEventListener('nouniq-changed',refresh);return ()=>window.removeEventListener('nouniq-changed',refresh);
  },again);
  return {news:(mail.data?.unread??0)+new Set(reviews.flatMap(r=>r.data??[]).map(r=>r.id)).size,nav:Object.assign({},...nav.map(n=>n.data)) as Record<string,number>};
}
export type Counts=ReturnType<typeof useCounts>;
export async function signOut(){
  await api('/api/auth/sign-out',{});
  location.assign('/login');
}

function AccountMenu({f,children,find}:{f:Frame;children:ReactElement;find?:()=>void}){
  return <DropdownMenu><DropdownMenuTrigger>{children}</DropdownMenuTrigger><DropdownMenuContent align="end">
    {f.workspaces.length>1&&<><DropdownMenuGroup><DropdownMenuLabel>Workspace</DropdownMenuLabel>{f.workspaces.map(i=><DropdownMenuItem key={i.tenant} aria-current={i.tenant===f.w.tenant?'true':undefined} onClick={()=>f.select(i.tenant)}>{i.title}{i.tenant===f.w.tenant&&<Badge variant="soft" color="primary" className="ml-auto">Now</Badge>}</DropdownMenuItem>)}</DropdownMenuGroup><DropdownMenuSeparator/></>}
    {f.role==='initiator'&&works(f.w)&&<DropdownMenuItem onClick={()=>f.go(workHome(f.w))}><ListTodo size={18}/>Back to work</DropdownMenuItem>}
    {find&&<DropdownMenuItem onClick={find}><Search size={18}/>Find anything<Kbd size="sm" className="ml-auto max-md:hidden">Ctrl K</Kbd></DropdownMenuItem>}
    <DropdownMenuItem onClick={()=>f.go({role:f.role,view:'You'})}><CircleUserRound size={18}/>You and your settings</DropdownMenuItem>
    {f.w.roles.includes('manager')&&<DropdownMenuItem onClick={()=>f.go({role:'manager',view:'Cover'})}><CalendarOff size={18}/>Out of office</DropdownMenuItem>}
    <DropdownMenuItem onClick={f.setup}><Plus size={18}/>Create or join a workspace</DropdownMenuItem>
    <DropdownMenuItem onClick={()=>void signOut()}><LogOut size={18}/>Sign out</DropdownMenuItem>
  </DropdownMenuContent></DropdownMenu>;
}
const isOn=(f:Frame,e:Entry)=>!shared.includes(f.view)&&currentEntry(f.role,f.view)?.label===e.label;
export function TopBar({f,counts,find}:{f:Frame;counts:Counts;find:()=>void}){
  return <Navbar role="banner" className={'flex-wrap gap-x-5 gap-y-2 bg-transparent px-page pt-5 pb-2 md:pb-4 '+(['Overview','Services'].includes(f.view)?'':'max-md:hidden')}><Button variant="link" className="h-auto p-0" aria-label="NounIQ, go to Ask" onClick={()=>f.go({role:'initiator',view:'Overview'})}>
      <img className="logo-light h-10 md:h-12" src="/branding/nouniq-horizontal-color.svg" alt=""/><img className="logo-dark h-10 md:h-12" src="/branding/nouniq-horizontal-ivory.svg" alt=""/></Button>
    <NavbarEnd className="gap-x-5">{works(f.w)&&<Button variant="outline" className="max-md:hidden" onClick={()=>f.go(workHome(f.w))}><ArrowLeft size={18}/>Back to work</Button>}<nav aria-label="Main" className="flex flex-wrap gap-1.5 max-md:hidden">{entries.filter(e=>e.role==='initiator').map(e=><Button key={e.label} variant={isOn(f,e)?'solid':'ghost'} color={isOn(f,e)?'sand':undefined} className={'px-3 '+(isOn(f,e)?'':'font-medium')} aria-current={isOn(f,e)?'page':undefined}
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
// From Ask, a person goes back to the work they did last.
export function workHome(w:Workspace):Destination{const role=lastJob(w,w.roles.filter(r=>r!=='initiator'));return {role,view:homeView[role]};}
export function SideNav({f,counts,find}:{f:Frame;counts:Counts;find:()=>void}){
  const menu=menuOf(f.w.roles);
  const line=(e:Entry)=><SidebarItem key={e.label} icon={<e.icon/>} active={isOn(f,e)} trailing={e.count&&counts.nav[e.count]?<span className="text-sm text-muted">{counts.nav[e.count]}</span>:undefined} onClick={()=>f.go({role:e.role,view:e.view})}>{e.label}</SidebarItem>;
  return <Sidebar data-theme="dark" className="side sticky top-0 h-dvh max-md:hidden"><SidebarHeader className="flex-row items-center justify-between border-0 px-5 pt-5 pb-2"><img className="h-9" src="/branding/nouniq-horizontal-ivory.svg" alt="NounIQ"/>
      <Button variant={f.view==='Inbox'?'solid':'ghost'} className="btn-square relative -mr-2" aria-current={f.view==='Inbox'?'page':undefined} aria-label={'What is new'+(counts.news?', '+counts.news+' not seen':'')} onClick={()=>f.go({role:f.role,view:'Inbox'})}><Bell size={20}/>
        {counts.news>0&&<span aria-hidden="true" className="absolute top-2 right-2 size-2.5 rounded-full bg-warning"/>}</Button></SidebarHeader>
    <SidebarContent><SidebarItem className="border border-line" icon={<Search/>} trailing={<Kbd size="sm">Ctrl K</Kbd>} aria-keyshortcuts="Control+K" onClick={find}>Find anything</SidebarItem>
      {f.w.roles.includes('initiator')&&<SidebarItem icon={<CirclePlus/>} onClick={()=>f.go({role:'initiator',view:'Overview'})}>Ask for something</SidebarItem>}
      {groupOrder.map(g=>{const own=menu.filter(e=>e.group===g);return own.length>0&&<SidebarGroup key={g} role="navigation" aria-label={g}><SidebarGroupLabel>{g}</SidebarGroupLabel>{own.map(line)}</SidebarGroup>;})}</SidebarContent>
    <SidebarFooter>{menu.some(e=>e.group==='Bottom')&&<div role="navigation" aria-label="Settings">{menu.filter(e=>e.group==='Bottom').map(line)}</div>}
      <AccountMenu f={f}><SidebarItem icon={<Face name={f.name} size="sm"/>} trailing={<ChevronsUpDown size={16}/>} aria-label={f.name+', your account'}>{f.name}</SidebarItem></AccountMenu></SidebarFooter>
  </Sidebar>;
}
export function Dock({f,counts,find}:{f:Frame;counts:Counts;find:()=>void}){
  const [more,setMore]=useState(false);
  const asks=f.role==='initiator',menu=asks?entries.filter(e=>e.role==='initiator'):menuOf(f.w.roles),first=menu.slice(0,2),open=(dest:Destination)=>{setMore(false);f.go(dest);};
  const line=(label:string,icon:ReactNode,act:()=>void,extra?:ReactNode)=><Button key={label} variant="ghost" className="w-full justify-start gap-3" onClick={act}>{icon}{label}{extra}</Button>;
  return <><DockBar color="primary" aria-label="Main on a phone" className="fixed inset-x-0 bottom-0 z-20 md:hidden">
      {first.map(e=><DockItem key={e.label} active={isOn(f,e)} onClick={()=>f.go({role:e.role,view:e.view})}><e.icon/><DockLabel>{e.label}</DockLabel></DockItem>)}
      {!asks&&<DockItem onClick={find}><Search/><DockLabel>Find</DockLabel></DockItem>}
      {asks?<DockItem active={['You','Inbox','Assets','Help'].includes(f.view)} aria-label={counts.news?'You, '+counts.news+' new':undefined} onClick={()=>f.go({role:f.role,view:'You'})}><span className="relative"><UserRound/>{counts.news>0&&<span aria-hidden="true" className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-warning"/>}</span><DockLabel>You</DockLabel></DockItem>:
      <DockItem aria-expanded={more} active={shared.includes(f.view)||menu.slice(2).some(e=>isOn(f,e))} onClick={()=>setMore(true)}><MenuIcon/><DockLabel>More</DockLabel></DockItem>}</DockBar>
    <Drawer open={more} onOpenChange={setMore}><DrawerContent side="bottom"><DrawerTitle>More</DrawerTitle><nav aria-label="More pages">
      {f.w.roles.includes('initiator')&&line('Ask for something',<CirclePlus size={20}/>,()=>open({role:'initiator',view:'Overview'}))}
      {menu.slice(2).map(e=>line(e.label,<e.icon size={20}/>,()=>open(e)))}
      {line('What is new',<Bell size={20}/>,()=>open({role:f.role,view:'Inbox'}),counts.news>0&&<Badge variant="soft" color="warning">{counts.news}</Badge>)}
      {f.workspaces.filter(i=>i.tenant!==f.w.tenant).map(i=>line('Go to '+i.title,<Route size={20}/>,()=>{setMore(false);f.select(i.tenant);}))}
      {line('You and your settings',<CircleUserRound size={20}/>,()=>open({role:f.role,view:'You'}))}
      {f.w.roles.includes('manager')&&line('Out of office',<CalendarOff size={20}/>,()=>open({role:'manager',view:'Cover'}))}
      {line('Create or join a workspace',<Plus size={20}/>,()=>{setMore(false);f.setup();})}
      {line('Sign out',<LogOut size={20}/>,()=>void signOut())}</nav></DrawerContent></Drawer></>;
}

type Hit={role:Role;kind:string;title:string;target:string;detail?:string|null;code?:string|null};
const kinds:Record<string,{group:string;noun?:Noun}>={
  'Member':{group:'People',noun:'person'},'Person':{group:'People',noun:'person'},'Location':{group:'Places',noun:'place'},'Equipment':{group:'Things',noun:'thing'},
  'Workspace record':{group:'Records',noun:'thing'},'My request':{group:'Your requests'},'Assigned task':{group:'Your work'},'Team task':{group:'Team queue'},'Assignment':{group:'Open work'},
  'Service':{group:'Ask for something'},'Workflow':{group:'Processes',noun:'process'},'Execution':{group:'What happened'},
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
  // One line for each page. The pages of Ask show only when somebody looks for them.
  const pages:Entry[]=[...menuOf(f.w.roles),...f.w.roles.includes('manager')?[{label:'Out of office',role:'manager' as const,view:'Cover',icon:CalendarOff}]:[],...entries.filter(e=>e.role==='initiator'&&f.w.roles.includes('initiator'))];
  for(const e of pages.filter(e=>term?e.label.toLowerCase().includes(term.toLowerCase()):(e.role==='initiator')===(f.role==='initiator')))
    items.push({id:'page/'+e.role+e.label,label:e.label,group:'Pages',icon:<e.icon/>,onSelect:()=>f.go({role:e.role,view:e.view})});
  return <CommandPalette items={items} filter={false} open={open} onOpenChange={change} query={query} onQueryChange={setQuery} label="Find anything" inputLabel="Find anything" placeholder="A person, a place, a thing or a request"
    emptyMessage={error||(term&&!hits?'Looking…':'Nothing matches. Try a name, a place or a number on the thing.')}/>;
}
