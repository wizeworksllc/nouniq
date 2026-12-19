import {Button,Checkbox,Table,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {KeyRound,Laptop,LogOut,Smartphone} from 'lucide-react';
import {useEffect,useState} from 'react';
import {api,Feedback,useAction,useResource,type Role,type Workspace} from './common.tsx';
import {Face,Heading,RowItem,Rows,Shape,Sheet,Tag,when} from './parts.tsx';
import {jobNames,signOut} from './frame.tsx';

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
  return <ToggleGroup aria-label="How it looks" value={[look]} onValueChange={([value])=>{if(!value)return;
    setLook(value);document.dispatchEvent(new CustomEvent('nouniq-appearance',{detail:value}));}}>{looks.map(([value,label])=><ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}</ToggleGroup>;
}
type Session={id:string;token:string;updatedAt:string;userAgent?:string|null};
function device(agent?:string|null){
  const a=agent??'';
  const browser=/Edg\//.test(a)?'Edge':/Firefox\//.test(a)?'Firefox':/Chrome\//.test(a)?'Chrome':/Safari\//.test(a)?'Safari':'a browser';
  const system=/iPhone/.test(a)?'iPhone':/iPad/.test(a)?'iPad':/Android/.test(a)?'Android phone':/Windows/.test(a)?'Windows computer':/Mac OS/.test(a)?'Mac':/Linux/.test(a)?'Linux computer':'Computer';
  return {name:system+', '+browser,phone:/iPhone|Android|iPad/.test(a)};
}
function SignIn({user}:{user:string}){
  const list=useResource<Session[]>('/api/auth/list-sessions'),current=useResource<{session:{id:string}}|null>('/api/auth/get-session'),action=useAction();
  const here=current.data?.session.id;
  const rows=[...list.data??[]].sort((a,b)=>Number(b.id===here)-Number(a.id===here)||b.updatedAt.localeCompare(a.updatedAt));
  return <Sheet title="Sign-in" id="sign-in"><Feedback error={list.error}/>{action.notice}
    <Rows><RowItem shape={<Shape noun="process"><KeyRound/></Shape>} title="Password" detail="A change signs you out everywhere else.">
        <Button variant="outline" onClick={()=>location.assign('/?account')}>Change it</Button></RowItem>
      {rows.map(s=>{const d=device(s.userAgent);return <RowItem key={s.id} shape={<Shape noun="thing">{d.phone?<Smartphone/>:<Laptop/>}</Shape>} title={d.name}
        detail={s.id===here?'You are here now.':'Last used '+when(s.updatedAt,true)+'.'}>{s.id===here?<Tag tone="primary">Now</Tag>:
          <Button variant="outline" disabled={action.busy} aria-label={'Sign out '+d.name} onClick={()=>void action.act(async()=>{await api('/api/auth/revoke-session',{token:s.token});await list.reload();return d.name+' is signed out.';})}>Sign it out</Button>}</RowItem>;})}</Rows>
    <p className="m-0 text-sm text-muted">Your user ID for support: <code>{user}</code></p></Sheet>;
}
export function YouPage({base,w,name,user}:{base:string;w:Workspace;name:string;user:string}){
  useEffect(()=>{document.title='You · NounIQ';},[]);
  const roles=(['initiator','provider','manager','designer'] as Role[]).filter(r=>w.roles.includes(r));
  return <div className="flex flex-col gap-7"><Heading shape={<Face name={name} size={84}/>} title={name} lead={w.title+'. You can: '+roles.map(r=>jobNames[r].title.toLowerCase().replace('nouniq','NounIQ')).join(', ')+'.'}><Button variant="outline" onClick={()=>void signOut()}><LogOut size={18}/>Sign out</Button></Heading>
    <div className="grid items-start gap-4 lg:grid-cols-[1.85fr_1fr]"><Sheet title="What we send you" id="what-we-send"><Table><thead><tr><th scope="col">When it is about</th><th scope="col">In NounIQ</th><th scope="col">Email</th></tr></thead>
        <tbody>{roles.map(r=><MailRow key={r} base={base} role={r}/>)}</tbody></Table></Sheet>
      <Sheet title="How it looks" id="how-it-looks"><Looks/></Sheet></div>
    <SignIn user={user}/></div>;
}
