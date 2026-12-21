import {Alert,Button,Input} from '@wizeworks/silicaui-react';
import {useEffect,useRef,useState} from 'react';
import {Article,useGuides} from './knowledge.tsx';
import {field,LinkButton} from './parts.tsx';
import {AskForm} from './support-form.tsx';
import {Home,Welcome} from './support-home.tsx';
import {CodeSignIn,News,PageTitle,PortalFoot,PortalTop,type Detail,type Draft,type Site,type Ticket,type Work} from './support-parts.tsx';
import {Question,Questions} from './support-ticket.tsx';

// A customer who lost the address can type its short name.
export function Finder(){
  const [name,set]=useState(''),[wrong,warn]=useState(false);
  useEffect(()=>{document.title='Find your support page | NounIQ';},[]);
  return <main className="flex flex-col gap-7 px-page pt-10 pb-section md:pt-14"><div><h1 className="m-0 max-w-[14ch] text-display font-bold text-balance">Find your support page</h1><p className="mt-5 mb-0 max-w-[46ch] text-lead text-muted">Each company has its own page. Type the link or the short name that the company gave you.</p></div>
    <form className="m-0 flex max-w-160 flex-col items-start gap-5" onSubmit={e=>{
      e.preventDefault();
      const slug=name.trim().toLowerCase().replace(/^https?:\/\/[^/]+/,'').replace(/^\/?support\//,'').replace(/[/#?].*$/,'');
      if(!/^[a-z0-9-]{3,40}$/.test(slug))return warn(true);
      location.assign('/support/'+slug);
    }}><label className={field+' w-full'}>Link or short name<Input required placeholder="kestrel-foods" value={name} aria-invalid={wrong||undefined} onChange={e=>{set(e.target.value);warn(false);}}/></label>
      {wrong&&<Alert color="alarm" role="alert" className="m-0">We do not know this name. Look at it again, or ask the company.</Alert>}<Button type="submit" size="lg" color="primary">Open the page</Button></form></main>;
}

// The address says which page is open, so the Back button of the browser works.
const readPage=()=>decodeURIComponent(location.hash.slice(1));
export function Portal({slug}:{slug:string}){
  const [site,setSite]=useState<Site>(),[items,list]=useState<Ticket[]>([]),[drafts,keep]=useState<Draft[]>([]),[page,turn]=useState(readPage);
  const [busy,lock]=useState(false),[error,warn]=useState(''),[notice,inform]=useState(''),working=useRef(false);
  const guides=useGuides(site?.articles??[]);
  async function call<T>(action:string,data?:object):Promise<T>{
    const r=await fetch('/api/support/'+slug+'/'+action,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{}),value=await r.json();
    if(!r.ok){
      // Private words leave the screen when the visit ends or the page is gone.
      if([401,403,404].includes(r.status)){list([]);keep([]);setSite(now=>r.status===401&&now?{...now,signedIn:false}:undefined);}
      throw Error(value.error);
    }
    return value;
  }
  async function act(task:()=>Promise<string|void>){
    if(working.current)return;
    working.current=true;lock(true);warn('');inform('');
    try{inform(await task()||'');}catch(e){warn((e as Error).message);}finally{working.current=false;lock(false);}
  }
  async function load(){
    const info=await call<Site>('site');
    document.title=info.title+' | NounIQ support';document.documentElement.dataset.accent=info.accent;
    const [tickets,saved]=info.signedIn?await Promise.all([call<Ticket[]>('tickets',{}),call<Draft[]>('drafts',{})]):[[],[]];
    // The questions and the drafts come first, then the page. A form never opens empty when a draft is there.
    list(tickets);keep(saved);setSite(info);
  }
  useEffect(()=>{
    void act(load);
    const look=()=>{turn(readPage());warn('');inform('');};
    addEventListener('hashchange',look);return ()=>removeEventListener('hashchange',look);
  },[]);
  // The first page and the list show what is true now, also after an answer on another page or in another window.
  const opened=useRef(page);
  useEffect(()=>{
    if(!site?.signedIn||page!==''&&page!=='questions')return;
    const fresh=()=>{Promise.all([call<Ticket[]>('tickets',{}),call<Draft[]>('drafts',{})]).then(([tickets,saved])=>{list(tickets);keep(saved);},()=>{});};
    if(opened.current!==page)fresh();
    addEventListener('focus',fresh);return ()=>removeEventListener('focus',fresh);
  },[page,site?.signedIn]);
  useEffect(()=>{opened.current=page;},[page]);
  const first=useRef(true);
  useEffect(()=>{
    if(!site)return;
    if(first.current){first.current=false;if(!page)return;}
    scrollTo(0,0);document.getElementById('support-title')?.focus({preventScroll:true});
  },[page,!!site,site?.signedIn]);

  const frame='flex min-h-dvh flex-col gap-7';
  if(!site)return <div className={frame}><PortalTop slug={slug}/><main className="flex flex-1 flex-col items-start gap-5 px-page">{error?<><PageTitle>We cannot open this page.</PageTitle><News error={error} notice=""/><div className="flex flex-wrap gap-2.5"><Button color="primary" disabled={busy} onClick={()=>void act(load)}>Try again</Button></div></>:<p className="m-0">We open the page…</p>}</main><PortalFoot/></div>;

  const work:Work={call,act,busy,error,notice,slug,site},[kind,key='']=page.split(/\/(.*)/s);
  const article=kind.startsWith('article-')?site.articles?.find(a=>'article-'+a.id===kind):undefined,form=kind==='ask'?site.forms.find(f=>f.topic===key):undefined;
  const inside=!!form||kind==='questions'||kind==='question';
  const buttons=site.signedIn?<><LinkButton href="#questions" color={inside||article?undefined:'paper'} variant={inside||article?'outline':'solid'}><span className="max-md:sr-only">All my </span><span className="max-md:capitalize">questions</span>, {items.length}</LinkButton>
    <Button variant="ghost" className={inside||article?'':'text-primary-content hover:text-base-content'} disabled={busy} onClick={()=>void act(async()=>{await call('logout',{});history.replaceState(null,'',location.pathname);location.reload();})}>Sign out</Button></>:
    <LinkButton href="#questions" color={inside||article?undefined:'neutral'} variant={inside||article?'outline':'solid'}>Follow my question</LinkButton>;

  if(article)return <div className={frame}><PortalTop slug={slug} site={site}>{buttons}</PortalTop><Article a={article}/><PortalFoot site={site}/></div>;
  if(inside&&!site.signedIn)return <div className={frame}><PortalTop slug={slug} site={site}/><CodeSignIn work={work} done={load} about={form?.topic}/><PortalFoot site={site}/></div>;
  if(inside)return <div className={frame}><PortalTop slug={slug} site={site}>{buttons}</PortalTop>{form?<AskForm key={form.topic+site.revision} work={work} form={form} draft={drafts.find(d=>d.topic===form.topic&&d.form_revision===site.revision)} reload={load}/>:
    kind==='question'?<Question key={key} work={work} run={key} reload={load}/>:<Questions work={work} items={items} drafts={drafts} reload={load}/>}<PortalFoot site={site}/></div>;
  // Signed out, the page is white at the top and the color band holds the search. Signed in, the color band is the top.
  if(!site.signedIn)return <div className="flex min-h-dvh flex-col"><div className="border-b border-base-300 bg-base-100"><PortalTop slug={slug} site={site}>{buttons}</PortalTop></div><Welcome site={site} guides={guides} drafts={drafts} error={error} notice={notice}/><PortalFoot site={site}/></div>;
  return <div className="flex min-h-dvh flex-col"><div className="bg-primary text-primary-content"><PortalTop slug={slug} site={site} onBrand>{buttons}</PortalTop></div><Home site={site} guides={guides} items={items} drafts={drafts} error={error} notice={notice}/><PortalFoot site={site}/></div>;
}
