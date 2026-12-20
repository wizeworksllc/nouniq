import {Button,Card,CardBody,Checkbox,FileInput,Input,NativeSelect,Switch,Textarea} from '@wizeworks/silicaui-react';
import {ChevronRight,ExternalLink,Plus,Search} from 'lucide-react';
import {useState} from 'react';
import type {PortalService,PortalSettings,SupportForm} from '../support.ts';
import {api,Feedback,useAction,useResource,type Person} from './common.tsx';
import {encodeFile} from './files.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {Questions} from './intake.tsx';
import type {Organization} from './organization.tsx';
import {field,firstName,pictureFor,RowItem,Rows,Sheet,Strip,Tag,tick} from './parts.tsx';
import {Fold} from './service-report.tsx';
import {row,SettingPage,wide} from './setting-page.tsx';
import {portalAddress,reservedSlugs} from '../portal-address.ts';

// The server writes the support zone into the page. Without it, pages stay at /support/<name>.
const zone=document.querySelector<HTMLMetaElement>('meta[name="support-zone"]')?.content??'';
// The address as a person reads it, without https:// and the last slash.
const shown=(slug:string,domain?:string|null)=>portalAddress(location.origin,slug,domain,zone).replace(/^https?:\/\//,'').replace(/\/$/,'');

const fresh:PortalSettings={slug:'',title:'How can we help you?',intro:'Tell us what is wrong, or look at your request.',enabled:false,revision:0,accent:'teal',forms:[
  {topic:'Something is wrong',prompt:'What did you expect, and what happened?',provider:''},{topic:'I have a question',prompt:'What do you want to know?',provider:''}]};
const colors=[['teal','Teal'],['plum','Plum'],['slate','Slate']];
type Routes={services?:PortalService[];org?:Organization;workers:Person[]};

export function PortalPage({base,title,people,go}:{base:string;title:string;people:Person[];go:Go}){
  const url=base+'support-portal',saved=useResource<PortalSettings|null>(url),services=useResource<PortalService[]>(url+'/routes'),org=useResource<Organization>(base+'organization');
  const [draft,setDraft]=useState<PortalSettings>(),[open,setOpen]=useState(-1),[guide,setGuide]=useState(''),a=useAction();
  const now=draft??saved.data??fresh,change=(patch:Partial<PortalSettings>)=>setDraft({...now,...patch}),form=(i:number,patch:Partial<SupportForm>)=>change({forms:now.forms.map((f,n)=>n===i?{...f,...patch}:f)});
  const routes={services:services.data,org:org.data,workers:people.filter(p=>p.roles.includes('provider'))},guides=now.articles??[],isNew=saved.data===null,live=!!saved.data?.enabled,home=saved.data?portalAddress(location.origin,saved.data.slug,saved.data.verified?saved.data.domain:null,zone):'';
  const save=(next:PortalSettings)=>void a.act(async()=>{await api(url,next);await saved.reload();setDraft(undefined);changed();return next.enabled?'It is on the page now.':'Saved. The page is off.';});
  if(saved.data===undefined)return <SettingPage go={go} title="Support page for customers"><Feedback error={saved.error}/></SettingPage>;
  return <SettingPage go={go} title="Support page for customers" lead="People outside the company ask here. They need no account." actions={live&&<Button variant="outline" className="no-underline" render={<a href={home} target="_blank" rel="noopener"/>}><ExternalLink size={18}/>Open the page</Button>}>
    <Feedback error={services.error||org.error}/>{!draft&&a.notice}
    {!draft&&!live&&!isNew&&<Strip actions={<Button color="primary" disabled={a.busy} onClick={()=>save({...now,enabled:true})}>Turn it on</Button>}><strong>The page is off.</strong> Only you see what is here.</Strip>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]"><div className="flex min-w-0 flex-col gap-4">
      <Sheet label="How it looks"><div className="flex flex-col gap-5">
        {isNew&&<label className={field}>Short name in the web address<Input required maxLength={40} placeholder="kestrel-foods" value={now.slug} onChange={e=>change({slug:e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,'-')})}/><small>{reservedSlugs.includes(now.slug)?'This name is not free. Choose another name.':'The page is at '+shown(now.slug||'your-name')+'. You cannot change this name later.'}</small></label>}
        <label className={field}>Title<Input required maxLength={80} value={now.title} onChange={e=>change({title:e.target.value})}/></label>
        <div role="group" aria-labelledby="page-color" className="flex flex-col gap-1.5"><span id="page-color" className="font-semibold">Color</span><div className="flex flex-wrap gap-3.5 p-1">{colors.map(([id,name])=><Button key={id} color="primary" data-accent={id} aria-label={name} aria-pressed={now.accent===id} className={'btn-square '+(now.accent===id?'outline-2 outline-offset-3 outline-base-content':'')} onClick={()=>change({accent:id})}/>)}</div></div>
        <Address now={now} saved={saved.data} change={change} url={url} reload={saved.reload} dirty={!!draft}/></div></Sheet>
      <Sheet title="What they can ask about" id="portal-topics"><Rows>{now.forms.map((f,i)=><RowItem key={i} title={f.topic||'A new topic'} detail={goesTo(f,routes)} label={'Change the topic '+(f.topic||'without a name')} open={()=>setOpen(open===i?-1:i)} below={open===i&&<Topic f={f} routes={routes} change={patch=>form(i,patch)} remove={now.forms.length>1?()=>{change({forms:now.forms.filter((_,n)=>n!==i)});setOpen(-1);}:undefined}/>}>
          <Switch color="primary" className="relative z-1" aria-label={'Customers can ask about '+(f.topic||'this topic')} checked={!f.off} onCheckedChange={on=>form(i,{off:on?undefined:true})}/></RowItem>)}</Rows>
        {now.forms.length<8&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>{change({forms:[...now.forms,{topic:'',prompt:'What can we do for you?',provider:''}]});setOpen(now.forms.length);}}><Plus size={18}/>Add a topic</Button>}</Sheet>
      <Sheet title="Guides for customers" id="portal-guides" lead={guides.length?undefined:'A good guide answers the question before somebody asks.'}><Rows>{guides.map(g=>{const edit=(patch:Partial<typeof g>)=>change({articles:guides.map(x=>x.id===g.id?{...x,...patch}:x)});return <RowItem key={g.id} title={g.title||'A new guide'} detail={g.category} label={'Change the guide '+(g.title||'without a title')} open={()=>setGuide(guide===g.id?'':g.id)}
          below={guide===g.id&&<div className="flex flex-col gap-4 rounded-2xl bg-shell p-4"><div className={row}><label className={field+wide}>Title<Input autoFocus maxLength={120} value={g.title} onChange={e=>edit({title:e.target.value})}/></label><label className={field+wide}>Subject<Input maxLength={60} value={g.category} onChange={e=>edit({category:e.target.value})}/></label></div>
            <label className={field}>Text<Textarea className="w-full" rows={6} maxLength={6000} value={g.body} onChange={e=>edit({body:e.target.value})}/></label><Button variant="ghost" size="sm" color="error" className="self-end" onClick={()=>change({articles:guides.filter(x=>x.id!==g.id)})}>Take it out</Button></div>}>
          <Switch color="primary" className="relative z-1" aria-label={'Customers can read '+(g.title||'this guide')} checked={g.published} onCheckedChange={on=>edit({published:on})}/></RowItem>;})}</Rows>
        {guides.length<30&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>{const id=crypto.randomUUID();change({articles:[...guides,{id,title:'',body:'',category:'Help',published:false}]});setGuide(id);}}><Plus size={18}/>Write a guide</Button>}</Sheet>
      <Sheet label="More about the page"><Fold title="Company name, logo and small text"><More now={now} change={change}/></Fold></Sheet></div>
    <Preview now={now} title={title}/></div>
    {draft&&<div role="region" aria-label="Save your changes" className="sticky bottom-20 z-10 md:bottom-4"><Strip tone="primary" actions={<><Button variant="ghost" disabled={a.busy} onClick={()=>setDraft(undefined)}>Throw it away</Button>{!now.enabled&&<Button variant="outline" disabled={a.busy} onClick={()=>save(now)}>Save it</Button>}<Button color="primary" disabled={a.busy} onClick={()=>save({...now,enabled:true})}>{now.enabled?'Save it':'Save it and turn it on'}</Button></>}>
      {a.error?<span role="alert">{a.error}</span>:now.enabled?'Customers see the change after you save it.':'Customers do not see the page yet.'}</Strip></div>}
    {live&&!draft&&<Button variant="ghost" color="error" className="self-start" disabled={a.busy} onClick={()=>save({...now,enabled:false})}>Turn the page off</Button>}</SettingPage>;
}

function goesTo(f:SupportForm,{services,org,workers}:Routes){
  if(f.team)return org?'Goes to '+(org.teams.find(t=>t.id===f.team)?.name??'a team that is gone'):'';
  if(f.service){const s=services?.find(x=>x.key===f.service);return services?s?'Starts “'+s.definition+'”':'The workflow changed. Pick it again.':'';}
  const person=workers.find(p=>p.actor===f.provider);
  return f.provider?person?'Goes to '+firstName(person.name):'Goes to a person who cannot do the work now':'A manager sees it first';
}
function Topic({f,routes:{services,org,workers},change,remove}:{f:SupportForm;routes:Routes;change:(patch:Partial<SupportForm>)=>void;remove?:()=>void}){
  const service=services?.find(s=>s.key===f.service);
  return <div className="flex flex-col gap-4 rounded-2xl bg-shell p-4"><div className={row}><label className={field+wide}>Topic<Input autoFocus maxLength={48} value={f.topic} onChange={e=>change({topic:e.target.value})}/></label>
      <label className={field+wide}>Who gets it<NativeSelect value={f.team?'team/'+f.team:f.service?'service/'+f.service:f.provider} onChange={e=>{const v=e.target.value,[kind]=v.split('/');change({provider:kind==='team'||kind==='service'?'':v,team:kind==='team'?v.slice(5):undefined,service:kind==='service'?v.slice(8):undefined,includeService:false});}}>
        <option value="">A manager sees it first</option>{f.team&&!org?.teams.some(t=>t.id===f.team)&&<option value={'team/'+f.team}>A team that is gone</option>}{org?.teams.map(t=><option key={t.id} value={'team/'+t.id}>Team: {t.name}</option>)}
        {f.service&&!service&&<option value={'service/'+f.service}>A workflow that changed</option>}{services?.map(s=><option key={s.key} value={'service/'+s.key}>Workflow: {s.definition}</option>)}
        {f.provider&&!workers.some(p=>p.actor===f.provider)&&<option value={f.provider}>A person who cannot do the work now</option>}{workers.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label></div>
    <label className={field}>What we ask first<Input maxLength={160} value={f.prompt} onChange={e=>change({prompt:e.target.value})}/></label>
    {service?.extra.length?<div className="flex flex-col gap-2"><p className="m-0">This workflow has more questions. Everybody can read them on the page:</p><ul className="m-0 pl-5">{service.extra.map(q=><li key={q.id}>{q.label}{q.options&&' ('+q.options.join(', ')+')'}{q.providerOnly&&' – the answer is private'}</li>)}</ul>
      <label className={tick}><Checkbox color="primary" checked={!!f.includeService} onChange={e=>change({includeService:e.target.checked})}/>Customers can see these questions</label></div>:null}
    <Questions external questions={f.questions??[]} change={questions=>change({questions})}/>{remove&&<Button variant="ghost" size="sm" color="error" className="self-end" onClick={remove}>Take the topic out</Button>}</div>;
}

function Address({now,saved,change,url,reload,dirty}:{now:PortalSettings;saved:PortalSettings|null;change:(patch:Partial<PortalSettings>)=>void;url:string;reload:()=>Promise<void>;dirty:boolean}){
  const a=useAction(),same=!!saved?.domain&&saved.domain===(now.domain??''),local=!!now.domain?.endsWith('.localhost');
  return <div className="flex flex-col gap-2"><label className={field}>Web address<Input maxLength={240} placeholder="help.example.com" value={now.domain??''} onChange={e=>change({domain:e.target.value.trim().toLowerCase()})}/>
      <small>{same&&saved.verified?'This address is yours. We checked it.':!now.domain?saved?'The page is at '+shown(saved.slug)+'. You can use your own address too.':'You can add your own address later.':same?'We did not check this address yet.':'Save it first. Then we check that it is yours.'}</small></label>
    {!now.domain&&saved&&['localhost','127.0.0.1'].includes(location.hostname)&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>change({domain:saved.slug+'.localhost'})}>Use a test address on this computer</Button>}
    {same&&!saved.verified&&<div className="flex flex-col items-start gap-3 rounded-2xl bg-shell p-4">{!local&&<><p className="m-0">Ask the person who looks after your web address to add this TXT record (a small text that shows that it is yours):</p><p className="m-0 text-sm wrap-anywhere"><strong>_nouniq.{saved.domain}</strong><br/>nouniq-verification={saved.challenge}</p></>}
      <Button color="primary" disabled={dirty||a.busy} onClick={()=>void a.act(async()=>{await api(url+'/verify',{revision:saved.revision});await reload();changed();return 'This address is yours.';})}>Check it now</Button></div>}{a.notice}</div>;
}
function More({now,change}:{now:PortalSettings;change:(patch:Partial<PortalSettings>)=>void}){
  const a=useAction();
  return <div className="flex flex-col gap-5 pt-3"><label className={field}>Company name<Input maxLength={60} value={now.identityLabel??''} onChange={e=>change({identityLabel:e.target.value})}/></label>
    <label className={field}>Words under the title<Textarea className="w-full" rows={2} maxLength={240} value={now.intro} onChange={e=>change({intro:e.target.value})}/></label><label className={field}>Words at the end of the page<Input maxLength={180} placeholder="We are here Monday to Friday, 9 to 5." value={now.footer??''} onChange={e=>change({footer:e.target.value})}/></label>
    <label className={field}>Logo<FileInput className="w-full" accept=".png,.jpg,.jpeg" disabled={a.busy} onChange={e=>{const file=e.target.files?.[0];if(file)void a.act(async()=>{if(!file.size||file.size>262144||!/\.(png|jpe?g)$/i.test(file.name))throw Error('Pick a PNG or JPEG picture up to 256 KB.');change({logo:await encodeFile({file,id:crypto.randomUUID()})});});}}/><small>PNG or JPEG, up to 256 KB. It stands on a light color.</small></label>
    {now.logo&&<div className="flex flex-wrap items-center gap-3"><Tag>{now.logo.name}</Tag><Button variant="ghost" size="sm" color="error" onClick={()=>change({logo:null})}>Take it out</Button></div>}{a.notice}
    <label className={field}>We keep a text that nobody sent<NativeSelect value={now.draftDays??''} onChange={e=>change({draftDays:Number(e.target.value)||null})}><option value="">Until the customer deletes it</option>{[7,30,90,180,365].map(n=><option key={n} value={n}>{n} days</option>)}</NativeSelect></label></div>;
}

// What a customer sees, with the changes that are not saved yet. It is a picture, not a page you can use.
function Preview({now,title}:{now:PortalSettings;title:string}){
  return <Card role="img" aria-label={'The page: '+now.title+'. Topics: '+now.forms.filter(f=>!f.off).map(f=>f.topic).join(', ')} data-theme="light" data-accent={now.accent} className="overflow-hidden border-base-300 bg-base-100 bg-none lg:sticky lg:top-4"><div className="flex flex-col gap-4 bg-primary px-page py-8 text-primary-content md:px-8 md:py-9"><p className="m-0 font-semibold">{now.identityLabel||title}</p><p className="m-0 text-sheet font-bold text-balance wrap-anywhere">{now.title||'…'}</p>
      {(now.articles??[]).some(g=>g.published)?<span className="flex items-center gap-3 rounded-field bg-base-100 px-4 py-3 text-muted"><Search size={20}/>Search the guides</span>:<p className="m-0">{now.intro}</p>}</div>
    <CardBody className="gap-2.5 px-page py-6 md:px-8">{now.forms.filter(f=>!f.off).map((f,i)=>{const {Icon}=pictureFor(f.topic,'general');return <span key={i} className="flex items-center gap-4 rounded-field bg-base-200 px-4 py-4"><Icon size={22} className="flex-none text-muted"/><span className="min-w-0 flex-1 font-semibold wrap-anywhere">{f.topic||'A new topic'}</span><ChevronRight size={18} className="flex-none text-muted"/></span>;})}
      {now.footer&&<p className="mt-2 mb-0 text-sm text-muted">{now.footer}</p>}</CardBody></Card>;
}
