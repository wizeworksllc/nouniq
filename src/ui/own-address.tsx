import {Button,Input} from '@wizeworks/silicaui-react';
import {Check,Circle,Copy,ExternalLink,LoaderCircle,TriangleAlert} from 'lucide-react';
import {useState} from 'react';
import type {Address} from '../own-address.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {changed} from './give.tsx';
import {field,Sheet,Strip,Tag} from './parts.tsx';

// A company's own address for its support page (ADR-031).
// One record works at every DNS provider. At Cloudflare, NounIQ can add it with a key.
const open=document.querySelector<HTMLMetaElement>('meta[name="own-address"]')?.content==='on';
const local=['localhost','127.0.0.1'].includes(location.hostname);
type Answer={address:Address|null;keyPage:string};

// Where each provider tells people how to add a CNAME record.
const help:Record<string,string>={
  Cloudflare:'https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/',
  GoDaddy:'https://www.godaddy.com/help/add-a-cname-record-19236',
  Namecheap:'https://www.namecheap.com/support/knowledgebase/article.aspx/9646/2237/how-to-create-a-cname-record-for-your-domain/',
  'Amazon Route 53':'https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/resource-record-sets-creating.html',
  'Azure DNS':'https://learn.microsoft.com/azure/dns/dns-operations-recordsets-portal',
  'Google Cloud DNS':'https://cloud.google.com/dns/docs/records'
};

// The name as most DNS pages ask for it: the part before the domain.
const shortName=(a:Address)=>a.zone&&a.hostname.endsWith('.'+a.zone)?a.hostname.slice(0,-a.zone.length-1):a.hostname;

export function OwnAddress({url,slug,page}:{url:string;slug:string;page:string}){
  const at=url+'/address';
  const [quick,setQuick]=useState(false);
  // Keep the answer while the poll speed changes. Without it, the answer goes blank,
  // the speed flips back, and the screen loads again and again.
  const now=useResource<Answer>(at,quick?5000:false,'own-address');
  const a=useAction();
  const address=now.data?.address;
  const busy=!!address&&['waiting','pending','removing'].includes(address.state);
  if(now.data&&busy!==quick)setQuick(busy);
  const send=(path:string,body:unknown,done:string)=>void a.act(async()=>{await api(at+path,body);await now.reload();changed();return done;});
  if(!open&&!address)return null;
  return <Sheet title="Your own address" id="own-address" lead={address?undefined:'Customers can open the page at an address of your company, such as help.yourcompany.com.'}>
    <Feedback error={now.error}/>
    {now.data&&!address&&<Start send={send} busy={a.busy} slug={slug} page={page}/>}
    {address&&<Steps address={address} keyPage={now.data!.keyPage} send={send} busy={a.busy}/>}
    {a.notice}</Sheet>;
}

function Start({send,busy,slug,page}:{send:(path:string,body:unknown,done:string)=>void;busy:boolean;slug:string;page:string}){
  const [name,setName]=useState('');
  return <form className="flex flex-col gap-3" onSubmit={e=>{e.preventDefault();send('',{hostname:name},'Now add the record.');}}>
    <label className={field}>Address<Input maxLength={240} placeholder="help.yourcompany.com" autoCapitalize="none" spellCheck={false} value={name} onChange={e=>setName(e.target.value.trim().toLowerCase())}/>
      <small>The page stays at {page} too. Use a name under your domain, not the domain alone.</small></label>
    <div className="flex flex-wrap gap-3"><Button type="submit" color="primary" disabled={busy||!name}>Use it</Button>
      {local&&<Button type="button" variant="link" color="primary" className="p-0" onClick={()=>setName(slug+'.localhost')}>Use a test address</Button>}</div>
  </form>;
}

function Steps({address,keyPage,send,busy}:{address:Address;keyPage:string;send:(path:string,body:unknown,done:string)=>void;busy:boolean}){
  const {state,hostname}=address;
  const stop=<Button variant="ghost" color="error" disabled={busy} onClick={()=>send('/stop',{},'You stopped using '+hostname+'.')}>Stop using it</Button>;
  if(state==='active')return <div className="flex flex-col items-start gap-3">
    <p className="m-0">Customers open the page at <a className="link link-primary wrap-anywhere" href={'https://'+hostname+'/'} target="_blank" rel="noreferrer">{hostname}<ExternalLink size={14} className="ml-1 inline"/></a>.</p>
    {address.legacy&&<p className="m-0 text-sm text-muted">You connected this address before we made its browser lock for you. Make sure your own server still sends customers to the page.</p>}
    {stop}</div>;
  if(state==='removing')return <p className="m-0" role="status"><LoaderCircle size={16} className="mr-2 inline animate-spin"/>We are taking {hostname} off. This takes a minute.</p>;
  const found=state==='pending'||address.seen===address.target;
  const items:[done:boolean,now:boolean,text:string][]=[
    [found,state==='waiting','We find the record'],[false,state==='pending','We make the browser lock'],[false,false,'Customers can open the page']];
  return <div className="flex flex-col gap-5">
    {state==='stuck'&&<Strip tone="error" icon={TriangleAlert} role="alert" actions={<Button color="primary" disabled={busy} onClick={()=>send('/check',{},'We look again for 3 more days.')}>Try again</Button>}>
      <strong>{hostname} does not work yet.</strong> {address.problem??''}</Strip>}
    {!found&&<Record address={address}/>}
    {!found&&address.dnsHost==='Cloudflare'&&<ForMe keyPage={keyPage} send={send} busy={busy}/>}
    <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="What happens next">{items.map(([done,going,text])=><li key={text} className="flex items-center gap-2">
      {done?<Check size={18} className="text-success" aria-hidden/>:going&&state!=='stuck'?<LoaderCircle size={18} className="animate-spin text-primary" aria-hidden/>:<Circle size={18} className="text-muted" aria-hidden/>}
      <span>{text}</span>{done&&<span className="sr-only">: done</span>}{going&&state!=='stuck'&&<span className="sr-only">: now</span>}</li>)}</ol>
    {state==='waiting'&&address.seen&&address.seen!==address.target&&<p className="m-0 text-sm text-warning" role="status">{hostname} points to {address.seen} now. Change it to the value above.</p>}
    {state!=='stuck'&&<p className="m-0 text-sm text-muted">We look on our own for 3 days. A new record can take some minutes, and sometimes some hours.</p>}
    <div className="flex flex-wrap gap-3">{state!=='stuck'&&<Button variant="outline" disabled={busy} onClick={()=>send('/check',{},'We look again now.')}>Check now</Button>}{stop}</div>
  </div>;
}

function Record({address}:{address:Address}){
  const [copied,setCopied]=useState('');
  const name=shortName(address);
  const copy=(label:string,value:string)=>void navigator.clipboard.writeText(value).then(()=>setCopied(label));
  const mail='mailto:?subject='+encodeURIComponent('Please add a DNS record for '+address.hostname)+'&body='+encodeURIComponent(
    'Please add this DNS record'+(address.zone?' to '+address.zone:'')+'.\n\nType: CNAME\nName: '+name+'\nValue: '+address.target+'\nProxy: off (DNS only)\n\nIt opens our support page at https://'+address.hostname+'/.\n');
  const cell=(label:string,value:string,copyable=true)=><div className="flex min-w-0 flex-col gap-1"><dt className="text-sm text-muted">{label}</dt>
    <dd className="m-0 flex items-center gap-2 font-mono text-sm wrap-anywhere">{value}{copyable&&<Button size="xs" variant="ghost" aria-label={'Copy the '+label.toLowerCase()} onClick={()=>copy(label,value)}><Copy size={14}/>{copied===label?'Copied':'Copy'}</Button>}</dd></div>;
  return <div className="@container flex flex-col gap-3 rounded-2xl bg-shell p-4">
    <p className="m-0"><strong>Add one record where you manage your domain.</strong>{address.dnsHost&&<> Your domain is at <Tag>{address.dnsHost}</Tag>.</>}</p>
    <dl className="m-0 grid gap-3 @xl:grid-cols-[auto_minmax(0,1fr)_minmax(0,2fr)]">{cell('Type','CNAME',false)}{cell('Name',name)}{cell('Value',address.target)}</dl>
    {address.dnsHost==='Cloudflare'&&<p className="m-0 text-sm">At Cloudflare, turn the orange cloud off. The record must be "DNS only".</p>}
    <div className="flex flex-wrap gap-3">{help[address.dnsHost]&&<a className="btn btn-link btn-primary p-0" href={help[address.dnsHost]} target="_blank" rel="noreferrer">How to add it at {address.dnsHost}<ExternalLink size={14}/></a>}
      <a className="btn btn-link btn-primary p-0" href={mail}>Email the steps</a></div>
  </div>;
}

// The key goes to Cloudflare once and then is gone. NounIQ never keeps it.
function ForMe({keyPage,send,busy}:{keyPage:string;send:(path:string,body:unknown,done:string)=>void;busy:boolean}){
  const [key,setKey]=useState('');
  return <form className="flex flex-col gap-3 rounded-2xl border border-base-300 p-4" onSubmit={e=>{e.preventDefault();send('/cloudflare',{key},'We added the record.');setKey('');}}>
    <p className="m-0"><strong>Or we add it for you.</strong> Make a Cloudflare key for your domain, then paste it here. We use it one time. We do not keep it.</p>
    <a className="btn btn-outline self-start" href={keyPage} target="_blank" rel="noreferrer">Make a key<ExternalLink size={14}/></a>
    <label className={field}>Cloudflare key<Input type="password" autoComplete="off" spellCheck={false} value={key} onChange={e=>setKey(e.target.value.trim())}/>
      <small>On the Cloudflare page, choose your domain under "Zone Resources". Then make the key and copy it.</small></label>
    <Button type="submit" color="primary" className="self-start" disabled={busy||!key}>Add it</Button>
  </form>;
}
