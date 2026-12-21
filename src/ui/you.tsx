import {Button,Checkbox,Table,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {Bell,BookOpen,Box,ChevronRight,KeyRound,Laptop,LogOut,Mail,Smartphone} from 'lucide-react';
import {useEffect,useState} from 'react';
import {device} from '../device.ts';
import {api,Feedback,useAction,useResource,type Role,type Workspace} from './common.tsx';
import {Face,Heading,RowItem,Rows,Shape,Sheet,sides,Tag,when} from './parts.tsx';
import {jobNames,signOut,type Go} from './frame.tsx';
import {DueBack} from './your-things.tsx';

const mailWords:Record<Role,{title:string;detail:string}>={
  initiator:{title:'Your requests',detail:'Somebody asks you something, decides or finishes'},
  provider:{title:'Your jobs',detail:'A job comes to you or your team, or somebody answers'},
  manager:{title:'Your decisions and your team',detail:'You must decide, or work is late or has no owner'},
  designer:{title:'NounIQ itself',detail:'A workflow or a system needs you'},
};
function MailRow({base,role}:{base:string;role:Role}){
  const path=base+'mail-preference/'+role,mail=useResource<{enabled:boolean}>(path),action=useAction();
  return <tr><th scope="row">{mailWords[role].title}<small className="block font-normal text-muted">{mailWords[role].detail}</small><Feedback error={mail.error||action.error}/></th><td>Always</td>
    <td><Checkbox color="primary" aria-label={'Send email about '+mailWords[role].title.toLowerCase()} disabled={!mail.data||action.busy} checked={mail.data?.enabled??false}
      onChange={e=>void action.act(async()=>{await api(path,{enabled:e.target.checked});await mail.reload();})}/></td></tr>;
}
const looks=[['light','Light'],['dark','Dark'],['auto','Automatic']] as const;
function Looks(){
  const [look,setLook]=useState(()=>document.documentElement.dataset.appearance??'light');
  return <ToggleGroup color="neutral" className="max-w-full flex-wrap self-start" aria-label="How it looks" value={[look]} onValueChange={([value])=>{if(!value)return;
    setLook(value);document.dispatchEvent(new CustomEvent('nouniq-appearance',{detail:value}));}}>{looks.map(([value,label])=><ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}</ToggleGroup>;
}
type Session={id:string;token:string;updatedAt:string;userAgent?:string|null};
function SignIn({user}:{user:string}){
  const list=useResource<Session[]>('/api/auth/list-sessions'),current=useResource<{session:{id:string};user:{email:string}}|null>('/api/auth/get-session'),can=useResource<{emailChange:boolean}>('/api/account-capabilities'),action=useAction();
  const here=current.data?.session.id;
  const rows=[...list.data??[]].sort((a,b)=>Number(b.id===here)-Number(a.id===here)||b.updatedAt.localeCompare(a.updatedAt));
  return <Sheet title="Sign-in" id="sign-in"><Feedback error={list.error}/>{action.notice}
    <Rows><RowItem shape={<Shape noun="process"><Mail/></Shape>} title="Email" detail={<span className="wrap-anywhere">{current.data?.user.email??'…'}</span>}>
        {can.data?.emailChange&&<Button variant="outline" aria-label="Change it: email" onClick={()=>location.assign('/?account=email')}>Change it</Button>}</RowItem>
      <RowItem shape={<Shape noun="process"><KeyRound/></Shape>} title="Password" detail="A change signs you out everywhere else.">
        <Button variant="outline" aria-label="Change it: password" onClick={()=>location.assign('/?account')}>Change it</Button></RowItem>
      {rows.map(s=>{const d=device(s.userAgent);return <RowItem key={s.id} shape={<Shape noun="thing">{d.phone?<Smartphone/>:<Laptop/>}</Shape>} title={d.name}
        detail={s.id===here?'You are here now.':'Last used '+when(s.updatedAt,true)+'.'}>{s.id===here?<Tag tone="primary">Now</Tag>:
          <Button variant="outline" disabled={action.busy} aria-label={'Sign out '+d.name} onClick={()=>void action.act(async()=>{await api('/api/auth/revoke-session',{token:s.token});await list.reload();return d.name+' is signed out.';})}>Sign it out</Button>}</RowItem>;})}</Rows>
    <p className="m-0 text-sm text-muted">Your user ID for support: <code>{user}</code></p></Sheet>;
}
export function YouPage({base,w,name,user,role,go}:{base:string;w:Workspace;name:string;user:string;role:Role;go:Go}){
  useEffect(()=>{document.title='You · NounIQ';},[]);
  const roles=(['initiator','provider','manager','designer'] as Role[]).filter(r=>w.roles.includes(r));
  return <div className="flex flex-1 flex-col gap-stack"><Heading shape={<Face name={name} size="xl"/>} title={name} lead={w.title+(roles.length>1?'. You can: '+roles.map(r=>jobNames[r].title.toLowerCase().replace('nouniq','NounIQ')).join(', ')+'.':'')}><Button variant="outline" className="max-md:hidden" onClick={()=>void signOut()}><LogOut size={18}/>Sign out</Button></Heading>
    {role==='initiator'&&<div className="contents md:hidden"><DueBack base={base} open={run=>go({role,view:'',query:run})}/></div>}
    {role==='initiator'&&<Sheet className="md:hidden" label="More pages"><Rows>{([['What is new','Inbox',Bell],['Your things','Assets',Box],['Help','Help',BookOpen]] as const).map(([title,view,Icon])=>
      <RowItem key={view} shape={<Icon className="text-muted" size={22} aria-hidden="true"/>} title={title} open={()=>go({role,view})}><ChevronRight size={18} aria-hidden="true"/></RowItem>)}</Rows></Sheet>}
    <div className={sides}><Sheet title="What we send you" id="what-we-send"><Table><thead><tr><th scope="col">When it is about</th><th scope="col">In NounIQ</th><th scope="col">Email</th></tr></thead>
        <tbody>{roles.map(r=><MailRow key={r} base={base} role={r}/>)}</tbody></Table></Sheet>
      <Sheet title="How it looks" id="how-it-looks"><Looks/></Sheet></div>
    <SignIn user={user}/>
    <Button variant="outline" className="md:hidden" onClick={()=>void signOut()}><LogOut size={18}/>Sign out</Button></div>;
}
