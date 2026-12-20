import {Alert,Button,Input,SearchInput} from '@wizeworks/silicaui-react';
import {ChevronRight} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import {Article,GuideLinks,useGuides} from './knowledge.tsx';
import {field,LinkButton,pictureFor,Section} from './parts.tsx';
import {AskForm} from './support-form.tsx';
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
  const inside=!!form||kind==='questions'||kind==='question',waits=items.filter(t=>t.respond).length;
  const buttons=site.signedIn?<><LinkButton href="#questions" color={inside||article?undefined:'paper'} variant={inside||article?'outline':'solid'}><span className="max-md:sr-only">All my </span><span className="max-md:capitalize">questions</span>, {items.length}</LinkButton>
    <Button variant="ghost" className={inside||article?'':'text-primary-content hover:text-base-content'} disabled={busy} onClick={()=>void act(async()=>{await call('logout',{});history.replaceState(null,'',location.pathname);location.reload();})}>Sign out</Button></>:
    <LinkButton href="#questions" color={inside||article?undefined:'paper'} variant={inside||article?'outline':'solid'}>Follow my question</LinkButton>;

  if(article)return <div className={frame}><PortalTop slug={slug} site={site}>{buttons}</PortalTop><Article a={article}/><PortalFoot site={site}/></div>;
  if(inside&&!site.signedIn)return <div className={frame}><PortalTop slug={slug} site={site}/><CodeSignIn work={work} done={load} about={form?.topic}/><PortalFoot site={site}/></div>;
  if(inside)return <div className={frame}><PortalTop slug={slug} site={site}>{buttons}</PortalTop>{form?<AskForm key={form.topic+site.revision} work={work} form={form} draft={drafts.find(d=>d.topic===form.topic&&d.form_revision===site.revision)} reload={load}/>:
    kind==='question'?<Question key={key} work={work} run={key} reload={load}/>:<Questions work={work} items={items} drafts={drafts} reload={load}/>}<PortalFoot site={site}/></div>;
  const search=guides.all.length>0,results=<GuideLinks guides={guides}/>;
  return <div className={frame}><div className="bg-primary text-primary-content"><PortalTop slug={slug} site={site} onBrand>{buttons}</PortalTop><div className="px-page pt-7 pb-10 md:pt-11 md:pb-16"><h1 id="support-title" tabIndex={-1} className="m-0 mb-6 text-shout font-bold text-balance wrap-anywhere">{site.title}</h1>
      <p className={'m-0 max-w-prose text-ask '+(search?'mb-5':'')}>{site.intro}</p>{search&&<SearchInput className="max-w-190 text-base-content [&_input]:h-16 [&_input]:text-lg" aria-label="Search the guides" placeholder="Search the guides" value={guides.term} onValueChange={guides.search}/>}</div></div>
    <main className="flex flex-1 flex-col gap-7 px-page"><News error={error} notice={notice}/>{waits>0&&<Alert color="note" className="m-0"><span className="flex-1 text-base-content">{waits===1?'We need your answer to one question.':'We need your answer to '+waits+' questions.'}</span><LinkButton href="#questions" color="paper">Answer</LinkButton></Alert>}
      {guides.term&&results}
      <div className={'grid gap-x-10 gap-y-8 '+(search&&!guides.term?'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]':'')}><section aria-labelledby="ask-us" className="min-w-0"><Section title="Ask us" id="ask-us"/><ul className="m-0 mt-3.5 grid list-none gap-3 p-0 sm:grid-cols-2">{site.forms.map(f=>{const {Icon}=pictureFor(f.topic,'general');
          return <li key={f.topic}><a href={'#'+encodeURIComponent('ask/'+f.topic)} className="flex h-full min-h-21 items-center gap-4 rounded-2xl bg-base-100 px-4.5 py-4 text-base-content no-underline hover:bg-shell"><Icon size={26} className="flex-none text-primary" aria-hidden="true"/><span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold">{f.topic}</span><span className="block text-sm text-muted">{drafts.some(d=>d.topic===f.topic&&d.form_revision===site.revision)?'You started this. Go on.':f.prompt}</span></span><ChevronRight size={18} className="flex-none text-muted" aria-hidden="true"/></a></li>;})}</ul></section>
        {!guides.term&&results}</div></main><PortalFoot site={site}/></div>;
}
