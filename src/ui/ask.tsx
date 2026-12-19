import {Button,Card,CardBody,Input,NativeSelect,SearchInput,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {ArrowLeft,CalendarClock,ChevronRight,FilePenLine,MessageCircleQuestion,Plus,TriangleAlert} from 'lucide-react';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import type {Notice} from '../advisories.ts';
import {findServices,type CatalogEntry} from '../catalog.ts';
import type {Question} from '../intake.ts';
import type {PathStep} from '../request-path.ts';
import {Guidance,type Feed} from './advisories.tsx';
import {api,Feedback,Status,useAction,useResource,type Run} from './common.tsx';
import {RecordList,RequestEntry} from './directory.tsx';
import {BorrowerReminders,EquipmentHistory} from './equipment.tsx';
import {dueWords,firstName,Heading,MiniPath,Pic,RowItem,Rows,Sheet,stepNow,stepWords,Strip,Tag,when} from './parts.tsx';
import {RequestDetail} from './request-detail.tsx';
import {RequestDraft} from './request-draft.tsx';
import {SavedViews} from './saved-views.tsx';
import {writeRoute} from './workspace-route.ts';

type Service=CatalogEntry & {hours?:string;version:number;questions:Question[]};
type Draft={id:string;definition:string;version:number;updated_at:string;subject:string|null;request_type:string|null;inactive:boolean};
export type Ask=Run & {request_type?:string|null;path?:PathStep[];question?:{id:string;node:string;question:string;confirmation:boolean;by:string|null}|null};
type Page={runs:Ask[];matched:number;page:number;open:number;total:number;awaiting_reply:number};

const stack='flex flex-col gap-7';
const nameOf=(r:{subject?:string|null;definition:string})=>r.subject||r.definition;
const isClosed=(r:Run)=>['completed','rejected','cancelled'].includes(r.state);
// One sentence about what happens now. The first true line is the one to show.
function nowWords(r:Ask){
  if(r.outcome)return r.outcome;
  if(r.needs_reply)return r.question?firstName(r.question.by)+' needs your answer.':'A related team needs your answer.';
  if(r.directory_waiting||r.verifying_access)return 'We check your access.';
  if(r.waiting_children)return 'We wait for related work.';
  if(r.wake_at)return 'It starts again '+when(r.wake_at,true)+'.';
  if(r.waiting_signal)return 'We wait for '+r.waiting_signal+'.';
  if(r.blocked_reason||r.missing_manager||r.delivery==='blocked')return 'An administrator must look at this.';
  if(r.delivery)return 'We wait for the other system to confirm.';
  if(r.kind==='humanTask'&&r.unassigned&&!r.queued_team)return 'A manager picks a person for this.';
  const now=stepNow(r.path);
  return now?stepWords(now)+'.':'We work on it.';
}
function timeWords(r:Ask){
  if(isClosed(r))return 'Closed '+when(r.updated_at??r.queued_at);
  return r.due_at?dueWords(r.due_at):'Asked '+when(r.queued_at);
}
function AskRow({r,open}:{r:Ask;open:(run:string)=>void}){
  return <RowItem shape={<Pic text={nameOf(r)} kind={r.request_type}/>} title={nameOf(r)} detail={nowWords(r)} open={()=>open(r.run)}>
    {isClosed(r)?<Status run={r}/>:!!r.path?.length&&<MiniPath steps={r.path}/>}<span className="min-w-32">{timeWords(r)}</span><ChevronRight size={18} aria-hidden="true"/></RowItem>;
}
function Questions({runs,open}:{runs:Ask[]|undefined;open:(run:string)=>void}){
  return <>{runs?.filter(r=>r.needs_reply&&!isClosed(r)).map(r=><Strip key={r.run} icon={MessageCircleQuestion} actions={<Button color="primary" onClick={()=>open(r.run)}>{r.question?.confirmation?'Tell us':'Answer'}</Button>}>
    <p className="m-0"><strong>{nameOf(r)}.</strong> {r.question?.confirmation?'Does it work now?':r.question?firstName(r.question.by)+' asks: '+r.question.question:'A related team needs your answer.'}</p></Strip>)}</>;
}

export function Requests({base,tenant,onDirty,initialSearch,section,navigate,changeView,manageDirectory}:{manageDirectory?:()=>void;changeView:(view:string)=>void;navigate:(view:string,query?:string)=>void;
  base:string;tenant:string;initialSearch:string;section:string;onDirty:(v:boolean)=>void}){
  const catalog=useResource<{services:Service[];drafts:Draft[]}>(base+'request-catalog',true),a=useAction();
  const updates=useResource<Notice[]>(base+'service-updates',15000);
  const feed:Feed={base,rows:updates.error?[]:updates.data??[],reload:updates.reload};
  const keys=useRef(new Map<string,string>());
  const param=(key:string)=>{const p=new URLSearchParams(location.search);return p.get('workspace')===tenant?p.get(key)??'':'';};
  const [draft,setDraft]=useState(()=>param('draft')),[run,setRun]=useState(()=>param('request')),[notice,setNotice]=useState('');
  const [wish,setWish]=useState<string>();
  function openRun(id:string){
    writeRoute('/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:'My requests',request:id}));
    setNotice('');setDraft('');setRun(id);changeView('My requests');
  }
  function openDraft(id:string){
    writeRoute('/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:section,draft:id}),true);
    setNotice('');setDraft(id);
  }
  function closeDraft(message?:string,id?:string){
    const view=id||section==='New Request'||wish!==undefined?'My requests':section;
    writeRoute('/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view,...(id?{request:id}:{})}),true);
    setDraft('');setWish(undefined);setRun(id??'');setNotice(message??'');changeView(view);void catalog.reload();
  }
  function begin(service:Service,form:boolean){
    void a.act(async()=>{
      const id=JSON.stringify([service.definition,service.version,form]),key=keys.current.get(id)??crypto.randomUUID();
      keys.current.set(id,key);
      if(form){await api(base+'intake/create',{id:key,definition:service.definition,version:service.version});openDraft(key);}
      else{const started=await api<{run:string}>(base+'start',{definition:service.definition,version:service.version,key});closeDraft('We have your request.',started.run);}
      keys.current.delete(id);
      if(form)await catalog.reload();
    });
  }
  const services=catalog.data?.services;
  // Guides and news count as search words too, so a person finds the service that they are about.
  const searchable=(services??[]).map(s=>({...s,summary:[s.summary,...feed.rows.filter(p=>p.definition===s.definition).map(p=>p.title+' '+p.body)].join(' '),original:s}));
  const manage=manageDirectory&&<Button variant="outline" onClick={manageDirectory}>Change things and places</Button>;
  if(draft)return <div className={stack}><Heading title="Tell us a little more" lead="We save what you type."/><RequestDraft feed={feed} key={draft} id={draft} base={base} services={services} onDirty={onDirty} close={closeDraft}/></div>;
  if(run)return <OneRequest key={run} base={base} run={run} feed={feed} notice={notice} open={openRun} back={()=>navigate('My requests')}/>;
  if(section==='New Request'||wish!==undefined)return <RequestEntry catalog={searchable} feed={feed} openDraft={openDraft} base={base} loading={a.busy||!catalog.data&&!catalog.error} serviceNotice={<><Feedback error={catalog.error}/>{a.notice}</>}
    startService={definition=>{const s=services?.find(x=>x.definition===definition);if(s)begin(s,true);}} initial={wish!==undefined?'general':initialSearch} words={wish} onDirty={onDirty} submitted={id=>closeDraft('We have your request.',id)}/>;
  if(section==='My requests')return <YourRequests base={base} notice={notice} drafts={catalog.data?.drafts??[]} services={services} open={openRun} openDraft={openDraft} ask={()=>navigate('Overview')}/>;
  if(section==='Assets')return <div className={stack}><Heading title="Your things" lead="What you have from work, and what you can borrow.">{manage}</Heading>
    <Sheet><EquipmentHistory base={base} openRequest={openRun}/></Sheet><RecordList base={base} kind="asset" request={id=>navigate('New Request',id)} openRequest={openRun}/>
    <p className="m-0 text-muted">Is something missing, or not yours? <Button variant="link" onClick={()=>navigate('New Request','general')}>Tell us</Button></p></div>;
  if(section==='Places')return <div className={stack}><Heading title="Where is the problem?" lead="Pick a place. Then tell us what is wrong.">{manage}</Heading>
    <RecordList base={base} kind="place" request={id=>navigate('New Request',id)} openRequest={openRun}/></div>;
  if(section==='Help')return <Help feed={feed} error={updates.error} ask={()=>navigate('New Request','general')} places={()=>navigate('Places')}/>;
  return <AskPage base={base} services={services} searchable={searchable} feed={feed} busy={a.busy} begin={begin} open={openRun} initial={initialSearch} all={section==='Services'}
    error={catalog.error||updates.error} notice={a.notice} things={()=>navigate('Assets')} finished={()=>navigate('My requests')} free={setWish}/>;
}

function AskPage({base,services,searchable,feed,busy,begin,open,initial,all,error,notice,free,things,finished}:{base:string;services?:Service[];searchable:(Service & {original:Service})[];feed:Feed;busy:boolean;
  begin:(s:Service,form:boolean)=>void;open:(run:string)=>void;initial:string;all:boolean;error:string;notice:ReactNode;free:(text:string)=>void;things:()=>void;finished:()=>void}){
  const [search,setSearch]=useState(initial),[showAll,setShowAll]=useState(all),words=search.trim(),wide=!!words||showAll;
  const list=useResource<Page>(base+'request-page?'+new URLSearchParams({page:'0',term:'',status:'open',anchor:''}),true);
  const matches=findServices(searchable,words).map(m=>({phrase:m.phrase,service:m.service.original}));
  const shown=wide?matches:matches.slice(0,4);
  const alerts=feed.rows.filter(p=>p.kind!=='guide'||p.following);
  return <div className={stack}><form className="flex flex-col gap-5" onSubmit={e=>{e.preventDefault();document.getElementById('available-services')?.focus();}}>
      <h1 className="m-0 text-5xl font-bold tracking-tight md:text-7xl">What do you need?</h1>
      <Input aria-label="What do you need?" className="h-auto w-full rounded-box px-6 py-5 text-xl" placeholder="Say it in your own words" maxLength={240} value={search} onChange={e=>setSearch(e.target.value)}/></form>
    <Feedback error={error}/>{notice}
    <section aria-labelledby="available-services" className="flex flex-col gap-3"><h2 id="available-services" tabIndex={-1} className={wide?'m-0 text-xl font-semibold':'sr-only'}>{words?'These can help':'What you can ask for'}</h2>
      {words&&services&&<p role="status" className="m-0 text-muted">{shown.length===0?'Nothing matches those words. Send it as you wrote it.':shown.length===1?'One thing matches.':shown.length+' things match.'}</p>}
      <div className={wide?'grid gap-3 md:grid-cols-2':'grid gap-3 sm:grid-cols-2 xl:grid-cols-4'}>{shown.map(({service:s,phrase})=><Card key={s.definition}><CardBody className="gap-2 p-3">
        <Button variant="ghost" aria-label={'Ask for '+s.definition} disabled={busy} className="flex h-auto w-full items-center justify-start gap-3.5 p-0 text-left font-normal whitespace-normal" onClick={()=>begin(s,!!s.questions.length)}>
          <Pic text={s.definition}/><span className="min-w-0"><strong className="block font-semibold">{s.definition}</strong><span className="block text-sm text-muted">{s.summary||(s.questions.length?s.questions.length+' short questions':'One tap and it is sent')}</span></span></Button>
        {wide&&<>{phrase&&<small className="text-muted">Matches “{phrase}”</small>}{s.hours&&<small className="text-muted">{s.hours}</small>}<Guidance feed={feed} definition={s.definition}/>
          {!s.questions.length&&<Button variant="link" disabled={busy} onClick={()=>begin(s,true)}>Add a file first</Button>}</>}</CardBody></Card>)}</div>
      <div className="flex flex-wrap gap-2">{words?<Button color="primary" onClick={()=>free(words)}>Send it as I wrote it</Button>:<Button variant="link" onClick={()=>free('')}>Something else</Button>}
        {!words&&(services?.length??0)>4&&<Button variant="link" onClick={()=>setShowAll(!showAll)}>{showAll?'Show less':'See all '+services!.length}</Button>}</div></section>
    {alerts.length>0&&<Sheet label="News">{alerts.map(p=><Guidance key={p.id} feed={{...feed,rows:[p]}} definition={p.definition}/>)}</Sheet>}
    <BorrowerReminders base={base} show={things}/>
    <Questions runs={list.data?.runs} open={open}/>
    <Sheet title="Your requests" id="your-requests" actions={<Button variant="link" onClick={finished}>See finished ones</Button>}><Feedback error={list.error}/>
      {list.data?.runs.length===0&&<p className="m-0 text-muted">Nothing is open. Ask above and follow it here.</p>}
      <Rows label="Open requests">{list.data?.runs.map(r=><AskRow key={r.run} r={r} open={open}/>)}</Rows></Sheet></div>;
}

const finishedKinds={closed:'All finished',failed:'Could not be done',no_reply:'Closed with no answer',withdrawn:'Cancelled'};
// Saved views keep the names that older workspaces already stored.
const savedNames:Record<string,string>={open:'Open requests',reply:'Waiting for me',closed:'Closed requests',failed:'Failed fulfillment',no_reply:'Closed without reply',withdrawn:'Withdrawn requests',all:'All requests'};
function YourRequests({base,notice,drafts,services,open,openDraft,ask}:{base:string;notice:string;drafts:Draft[];services?:Service[];open:(run:string)=>void;openDraft:(id:string)=>void;ask:()=>void}){
  const [tab,setTab]=useState<'open'|'finished'|'drafts'>('open'),[status,setStatus]=useState('open'),[term,setTerm]=useState(''),[page,setPage]=useState(0);
  const list=useResource<Page>(base+'request-page?'+new URLSearchParams({page:String(page),term,status,anchor:''}),true,base+'request-page'),d=list.data;
  function show(next:string){setStatus(next);setPage(0);setTab(next==='open'||next==='reply'||next==='all'?'open':'finished');}
  const need=d?.awaiting_reply??0,rest=Math.max(0,(d?.open??0)-need);
  const title=!d?'Your requests':need===1?'One request needs you.':need?need+' requests need you.':d.open?'Nothing needs you now.':'Nothing is open.';
  return <div className={stack}><Heading title={title} lead={d&&(rest===1?'One'+(need?' more':'')+' is on the way.':rest?rest+(need?' more':'')+' are on the way.':need?undefined:'Ask for something and follow it here.')}>
      <SearchInput aria-label="Find a request" placeholder="Find a request" maxLength={256} value={term} onValueChange={v=>{setTerm(v);setPage(0);}}/><Button color="primary" onClick={ask}><Plus size={18}/>Ask</Button></Heading>
    <Feedback message={notice} error={list.error}/>
    <div className="flex flex-wrap items-center gap-3"><ToggleGroup aria-label="Which requests" color="neutral" value={[tab]} onValueChange={([v])=>{if(v==='drafts')setTab('drafts');else if(v)show(v==='open'?'open':'closed');}}>
        <ToggleGroupItem value="open">Open{d?', '+d.open:''}</ToggleGroupItem><ToggleGroupItem value="finished">Finished{d?', '+(d.total-d.open):''}</ToggleGroupItem><ToggleGroupItem value="drafts">Not sent, {drafts.length}</ToggleGroupItem></ToggleGroup>
      {tab==='open'&&need>0&&<Button variant={status==='reply'?'solid':'outline'} aria-pressed={status==='reply'} onClick={()=>show(status==='reply'?'open':'reply')}>Only the ones that need me</Button>}
      {tab==='finished'&&<NativeSelect aria-label="How it ended" className="w-auto" value={status} onChange={e=>show(e.target.value)}>{Object.entries(finishedKinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</NativeSelect>}</div>
    {tab==='drafts'?<Sheet><Rows label="Not sent">{drafts.map(x=>{const now=services?.find(s=>s.definition===x.definition),name=x.subject||x.definition;
        return <RowItem key={x.id} shape={<Pic text={name} kind={x.request_type}/>} title={name} detail={'Saved '+when(x.updated_at,true)} open={()=>openDraft(x.id)} label={'Go on with '+name}>
          {x.inactive&&<Tag>Not touched for a week</Tag>}{!x.request_type&&services&&!now&&<Tag tone="error">No longer offered</Tag>}{now&&now.version!==x.version&&<Tag tone="warning">The form is new</Tag>}<FilePenLine size={18} aria-hidden="true"/></RowItem>;})}</Rows>
        {!drafts.length&&<p className="m-0 text-muted">You have no unsent requests.</p>}</Sheet>:
      <>{tab==='open'&&<Questions runs={d?.runs} open={open}/>}
        <Sheet><Rows label={tab==='open'?'Open requests':'Finished requests'}>{d?.runs.map(r=><AskRow key={r.run} r={r} open={open}/>)}</Rows>
          {d?.runs.length===0&&<p className="m-0 text-muted">{term?'No request matches those words.':tab==='open'?'Nothing is open.':'Nothing here yet.'}</p>}
          {d&&(d.page>0||d.matched>(d.page+1)*10)&&<nav aria-label="More requests" className="flex items-center gap-3"><Button variant="outline" disabled={!d.page} onClick={()=>setPage(d.page-1)}>Newer</Button>
            <span>Page {d.page+1} of {Math.ceil(d.matched/10)}</span><Button variant="outline" disabled={d.matched<=(d.page+1)*10} onClick={()=>setPage(d.page+1)}>Older</Button></nav>}</Sheet></>}
    {tab!=='drafts'&&<SavedViews base={base} role="initiator" filters={{term,status:savedNames[status]}} apply={v=>{setTerm(v.term);show(Object.keys(savedNames).find(k=>savedNames[k]===v.status)??'open');}}/>}</div>;
}

function OneRequest({base,run,feed,notice,open,back}:{base:string;run:string;feed:Feed;notice:string;open:(run:string)=>void;back:()=>void}){
  const list=useResource<Page>(base+'request-page?'+new URLSearchParams({page:'0',term:'',status:'all',anchor:run}),true);
  const r=list.data?.runs.find(x=>x.run===run),found=!!r;
  useEffect(()=>{if(found)document.getElementById('run-'+run)?.focus();},[found,run]);
  const confirm=r?.question?.confirmation&&!isClosed(r);
  return <div className={stack}><div><Button variant="link" className="px-0" onClick={r?.parent?()=>open(r.parent!):back}><ArrowLeft size={18}/>{r?.parent?'The main request':'Your requests'}</Button></div>
    <Feedback message={notice} error={list.error}/>
    {list.data&&!r&&<p role="status">You cannot see this request.</p>}
    {r&&<><Heading id={'run-'+run} shape={<Pic text={nameOf(r)} kind={r.request_type} size={76}/>} title={confirm?'Does it work?':nameOf(r)} lead={confirm?nameOf(r)+'. The request stays open until you answer.':nowWords(r)+' '+timeWords(r)+'.'}>{isClosed(r)&&<Status run={r}/>}</Heading>
      <RequestDetail base={base} run={r} feed={feed} open={open}/></>}</div>;
}

function Help({feed,error,ask,places}:{feed:Feed;error:string;ask:()=>void;places:()=>void}){
  const [search,setSearch]=useState(''),words=search.trim().toLowerCase();
  const match=feed.rows.filter(p=>(p.title+' '+p.body+' '+p.definition).toLowerCase().includes(words));
  const news=match.filter(p=>p.kind!=='guide'),guides=match.filter(p=>p.kind==='guide');
  return <div className={stack}><Heading title="How can we help?"/>
    <SearchInput aria-label="Search guides" placeholder="Search guides, like “set up my phone”" maxLength={160} value={search} onValueChange={setSearch}/><Feedback error={error}/>
    {news.map(p=><Strip key={p.id} icon={p.kind==='maintenance'?CalendarClock:TriangleAlert}><Guidance feed={{...feed,rows:[p]}} definition={p.definition}/></Strip>)}
    <div className="grid items-start gap-4 lg:grid-cols-[1.85fr_1fr]"><Sheet title="Guides" id="guides">{guides.map(p=><div key={p.id} className="flex items-start gap-4 border-t border-base-200 pt-3"><Pic text={p.title+' '+p.definition}/><div className="min-w-0 flex-1"><Guidance feed={{...feed,rows:[p]}} definition={p.definition}/></div></div>)}
        {!guides.length&&<p className="m-0 text-muted">{words?'No guide matches those words. Ask a person.':'There are no guides yet.'}</p>}</Sheet>
      <Sheet title="Talk to a person" id="talk" lead="Tell us what you need. A manager sends it to the right person."><Button color="primary" onClick={ask}>Ask a question</Button><Button variant="outline" onClick={places}>Report a problem in a place</Button></Sheet></div></div>;
}
