import {Button,Card,CardBody,Checkbox,FileInput,Input,NativeSelect,Switch,Textarea} from '@wizeworks/silicaui-react';
import {Copy,ExternalLink,Plus,Search} from 'lucide-react';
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
import {OwnAddress} from './own-address.tsx';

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
  const subjects=[...new Set((draft??saved.data??fresh).articles?.map(g=>g.category).filter(Boolean)??[])];
  const routes={services:services.data,org:org.data,workers:people.filter(p=>p.roles.includes('provider'))},guides=now.articles??[],isNew=saved.data===null,live=!!saved.data?.enabled,home=saved.data?portalAddress(location.origin,saved.data.slug,saved.data.verified?saved.data.domain:null,zone):'';
  const save=(next:PortalSettings)=>void a.act(async()=>{await api(url,next);await saved.reload();setDraft(undefined);changed();return next.enabled?'It is on the page now.':'Saved. The page is off.';});
  if(saved.data===undefined)return <SettingPage go={go} title="Support page for customers"><Feedback error={saved.error}/></SettingPage>;
  return <SettingPage go={go} title="Support page for customers" lead="People outside the company ask here. They need no account." actions={live&&<Button variant="outline" className="no-underline" render={<a href={home} target="_blank" rel="noopener"/>}><ExternalLink size={18}/>Open the page</Button>}>
    <Feedback error={services.error||org.error}/>{!draft&&a.notice}
    {!draft&&!live&&!isNew&&<Strip actions={<Button color="primary" disabled={a.busy} onClick={()=>save({...now,enabled:true})}>Turn it on</Button>}><strong>The page is off.</strong> Only you see what is here.</Strip>}
    {saved.data&&<Status page={shown(saved.data.slug,saved.data.verified?saved.data.domain:null)} href={home} live={live} topics={saved.data.forms.filter(f=>!f.off).length} guides={(saved.data.articles??[]).filter(g=>g.published).length}/>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]"><div className="flex min-w-0 flex-col gap-4">
      <Sheet label="How it looks" title="How it looks" id="portal-look"><div className="flex flex-col gap-5">
        {isNew&&<label className={field}>Short name in the web address<Input required maxLength={40} placeholder="kestrel-foods" value={now.slug} onChange={e=>change({slug:e.target.value.toLowerCase().replace(/[^a-z0-9-]/g,'-')})}/><small>{reservedSlugs.includes(now.slug)?'This name is not free. Choose another name.':'The page is at '+shown(now.slug||'your-name')+'. You cannot change this name later.'}</small></label>}
        <label className={field}>Title<Input required maxLength={80} value={now.title} onChange={e=>change({title:e.target.value})}/></label>
        <label className={field}>Words under the title<Textarea className="w-full" rows={2} maxLength={240} value={now.intro} onChange={e=>change({intro:e.target.value})}/></label>
        <div className={row}><label className={field+wide}>Company name<Input maxLength={60} placeholder={title} value={now.identityLabel??''} onChange={e=>change({identityLabel:e.target.value})}/><small>It stands at the top of each page.</small></label>
          <div role="group" aria-labelledby="page-color" className="flex flex-col gap-1.5"><span id="page-color" className="font-semibold">Color</span><div className="flex flex-wrap gap-3.5 p-1">{colors.map(([id,name])=><Button key={id} color="primary" data-accent={id} aria-label={name} aria-pressed={now.accent===id} className={'btn-square '+(now.accent===id?'outline-2 outline-offset-3 outline-base-content':'')} onClick={()=>change({accent:id})}/>)}</div></div></div>
        <Logo now={now} change={change}/></div></Sheet>
      {saved.data&&<OwnAddress url={url} slug={saved.data.slug} page={shown(saved.data.slug)}/>}
      <Sheet title="What they can ask about" id="portal-topics"><Rows>{now.forms.map((f,i)=><RowItem key={i} title={f.topic||'A new topic'} detail={goesTo(f,routes)} label={'Change the topic '+(f.topic||'without a name')} open={()=>setOpen(open===i?-1:i)} below={open===i&&<Topic f={f} routes={routes} change={patch=>form(i,patch)} remove={now.forms.length>1?()=>{change({forms:now.forms.filter((_,n)=>n!==i)});setOpen(-1);}:undefined}/>}>
          <Switch color="primary" className="relative z-1" aria-label={'Customers can ask about '+(f.topic||'this topic')} checked={!f.off} onCheckedChange={on=>form(i,{off:on?undefined:true})}/></RowItem>)}</Rows>
        {now.forms.length<8&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>{change({forms:[...now.forms,{topic:'',prompt:'What can we do for you?',provider:''}]});setOpen(now.forms.length);}}><Plus size={18}/>Add a topic</Button>}</Sheet>
      <Sheet title="Guides for customers" id="portal-guides" lead={guides.length?many(guides.filter(g=>g.published).length,'guide')+' on the page, in groups by subject. Customers see three of each group first.':'A good guide answers the question before somebody asks.'}><datalist id="guide-subjects">{subjects.map(x=><option key={x} value={x}/>)}</datalist><Rows>{[...guides].sort((a,b)=>subjects.indexOf(a.category)-subjects.indexOf(b.category)).map(g=>{const edit=(patch:Partial<typeof g>)=>change({articles:guides.map(x=>x.id===g.id?{...x,...patch}:x)});return <RowItem key={g.id} title={g.title||'A new guide'} detail={g.category} label={'Change the guide '+(g.title||'without a title')} open={()=>setGuide(guide===g.id?'':g.id)}
          below={guide===g.id&&<div className="flex flex-col gap-4 rounded-2xl bg-shell p-4"><div className={row}><label className={field+wide}>Title<Input autoFocus maxLength={120} value={g.title} onChange={e=>edit({title:e.target.value})}/></label><label className={field+wide}>Subject<Input list="guide-subjects" maxLength={60} value={g.category} onChange={e=>edit({category:e.target.value})}/></label></div>
            <label className={field}>Text<Textarea className="w-full" rows={6} maxLength={6000} value={g.body} onChange={e=>edit({body:e.target.value})}/></label><Button variant="ghost" size="sm" color="error" className="self-end" onClick={()=>change({articles:guides.filter(x=>x.id!==g.id)})}>Take it out</Button></div>}>
          <Switch color="primary" className="relative z-1" aria-label={'Customers can read '+(g.title||'this guide')} checked={g.published} onCheckedChange={on=>edit({published:on})}/></RowItem>;})}</Rows>
        {guides.length<30&&<Button variant="link" color="primary" className="self-start p-0" onClick={()=>{const id=crypto.randomUUID();change({articles:[...guides,{id,title:'',body:'',category:'Help',published:false}]});setGuide(id);}}><Plus size={18}/>Write a guide</Button>}</Sheet>
      <Sheet label="More about the page"><Fold title="Small text and saved drafts"><More now={now} change={change}/></Fold></Sheet></div>
    <div className="flex min-w-0 flex-col gap-2.5 lg:sticky lg:top-4"><p className="m-0 font-semibold text-muted">What customers see</p><Preview now={now} title={title} logo={live&&now.logo&&now.logo.id===saved.data?.logo?.id?'/api/support/'+saved.data.slug+'/logo?v='+now.logo.id:undefined}/></div></div>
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

function More({now,change}:{now:PortalSettings;change:(patch:Partial<PortalSettings>)=>void}){
  return <div className="flex flex-col gap-5 pt-3"><label className={field}>Words at the end of the page<Input maxLength={180} placeholder="We are here Monday to Friday, 9 to 5." value={now.footer??''} onChange={e=>change({footer:e.target.value})}/></label>
    <label className={field}>We keep a text that nobody sent<NativeSelect value={now.draftDays??''} onChange={e=>change({draftDays:Number(e.target.value)||null})}><option value="">Until the customer deletes it</option>{[7,30,90,180,365].map(n=><option key={n} value={n}>{n} days</option>)}</NativeSelect></label></div>;
}
function Logo({now,change}:{now:PortalSettings;change:(patch:Partial<PortalSettings>)=>void}){
  const a=useAction();
  return <div className="flex flex-col gap-2"><label className={field}>Logo<FileInput className="w-full" accept=".png,.jpg,.jpeg" disabled={a.busy} onChange={e=>{const file=e.target.files?.[0];if(file)void a.act(async()=>{if(!file.size||file.size>262144||!/\.(png|jpe?g)$/i.test(file.name))throw Error('Pick a PNG or JPEG picture up to 256 KB.');change({logo:await encodeFile({file,id:crypto.randomUUID()})});});}}/><small>PNG or JPEG, up to 256 KB. It takes the place of the company name. It stands on white. The preview shows it when the page is on and saved.</small></label>
    {now.logo&&<div className="flex flex-wrap items-center gap-3"><Tag>{now.logo.name}</Tag><Button variant="ghost" size="sm" color="error" onClick={()=>change({logo:null})}>Take it out</Button></div>}{a.notice}</div>;
}
// The state of the page in one line, and its address to copy.
function Status({page,href,live,topics,guides}:{page:string;href:string;live:boolean;topics:number;guides:number}){
  const [copied,mark]=useState(false);
  return <Sheet label="The page now"><div className="flex flex-wrap items-center gap-x-6 gap-y-3"><Tag tone={live?'primary':'warning'}>{live?'On':'Off'}</Tag>
    <span className="min-w-0 flex-[1_1_16rem] font-semibold wrap-anywhere">{page}</span><span className="text-muted">{many(topics,'topic')}, {many(guides,'guide')}</span>
    <Button size="sm" variant="outline" onClick={()=>void navigator.clipboard?.writeText(href).then(()=>{mark(true);setTimeout(()=>mark(false),2500);},()=>{})}><Copy size={16}/>{copied?'Copied':'Copy'}</Button><span role="status" className="sr-only">{copied?'The address is copied.':''}</span></div></Sheet>;
}
const many=(n:number,one:string)=>(n||'No')+' '+one+(n===1?'':'s');

// What a customer sees on the first page, with the changes that are not saved yet. It is a picture, not a page you can use.
function Preview({now,title,logo}:{now:PortalSettings;title:string;logo?:string}){
  const guides=(now.articles??[]).filter(g=>g.published),groups=[...new Set(guides.map(g=>g.category))].slice(0,3),topics=now.forms.filter(f=>!f.off),name=now.identityLabel||title;
  return <Card role="img" aria-label={'The first page: '+now.title+'. Topics: '+topics.map(f=>f.topic).join(', ')} data-theme="light" data-accent={now.accent} className="overflow-hidden border-base-300 bg-base-200 bg-none">
    <div className="flex items-center justify-between gap-3 border-b border-base-300 bg-base-100 px-5 py-3">{logo?<img src={logo} alt="" className="max-h-8 max-w-36"/>:now.logo?<span className="min-w-0 truncate rounded-field border border-dashed border-base-300 px-2 py-1 text-xs text-muted">{now.logo.name}</span>:<span className="min-w-0 truncate font-bold">{name}</span>}<span className="flex-none rounded-field bg-neutral px-3 py-1.5 text-sm font-semibold text-neutral-content">Follow my question</span></div>
    <div className="flex flex-col gap-3 bg-primary px-5 py-7 text-primary-content"><p className="m-0 text-sheet font-bold text-balance wrap-anywhere">{now.title||'…'}</p>{now.intro&&<p className="m-0 wrap-anywhere">{now.intro}</p>}
      {guides.length>0&&<span className="flex items-center gap-3 rounded-field bg-base-100 px-4 py-3 text-muted"><Search size={18}/>Search the guides</span>}</div>
    <div className="flex flex-col gap-5 px-5 py-6">
      {groups.length>0&&<div className="flex flex-col gap-2.5"><p className="m-0 font-semibold">Guides</p><div className="grid gap-2.5 sm:grid-cols-3">{groups.map(c=><div key={c} className="flex min-w-0 flex-col gap-1 rounded-field border border-base-300 bg-base-100 p-3"><span className="text-sm font-semibold wrap-anywhere">{c}</span>
        {guides.filter(g=>g.category===c).slice(0,2).map(g=><span key={g.id} className="truncate text-xs text-muted">{g.title||'A new guide'}</span>)}</div>)}</div></div>}
      <div className="flex flex-col gap-2.5"><p className="m-0 font-semibold">{groups.length?'No answer? Ask us':'Ask us'}</p><div className="grid gap-2 sm:grid-cols-2">{topics.map((f,i)=>{const {Icon}=pictureFor(f.topic,'general');
        return <span key={i} className="flex min-w-0 items-center gap-3 rounded-field border border-base-300 bg-base-100 px-3 py-3"><Icon size={18} className="flex-none text-primary"/><span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere">{f.topic||'A new topic'}</span></span>;})}</div></div>
      {now.footer&&<p className="m-0 text-sm text-muted wrap-anywhere">{now.footer}</p>}</div></Card>;
}
