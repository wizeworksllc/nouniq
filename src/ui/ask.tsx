import {Button,Input,NativeSelect,SearchInput,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {ArrowLeft,ArrowRight,ChevronRight,FilePenLine,MessageCircleQuestion,Search,Send,X} from 'lucide-react';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import type {Notice} from '../advisories.ts';
import {findServices,type CatalogEntry} from '../catalog.ts';
import type {Question} from '../intake.ts';
import type {PathStep} from '../request-path.ts';
import {Guidance,NewsStrip,type Feed} from './advisories.tsx';
import {ReplyForm} from './clarifications.tsx';
import {api,Feedback,Status,pageFrom,useAction,useResource,type Run} from './common.tsx';
import {RecordList,RequestEntry} from './directory.tsx';
import type {Needer} from '../for-others.ts';
import {SidePanel} from './table.tsx';
import {Back,Band,dueWords,Face,firstName,Heading,MiniPath,nounIcons,Page,Path,Pic,pictureFor,RowItem,Rows,Section,Shape,Sheet,sides,stepNow,stepWords,Strip,Tag,tail,when,type Noun} from './parts.tsx';
import {RequestDetail} from './request-detail.tsx';
import {RequestDraft} from './request-draft.tsx';
import {SavedViews} from './saved-views.tsx';
import {writeRoute} from './workspace-route.ts';
import {YourThings} from './your-things.tsx';

type Service=CatalogEntry & {hours?:string;version:number;questions:Question[]};
type Draft={id:string;definition:string;version:number;updated_at:string;subject:string|null;request_type:string|null;inactive:boolean};
export type Ask=Run & {for_name?:string|null;asked_by?:string|null;request_type?:string|null;path?:PathStep[];question?:{id:string;node:string;question:string;confirmation:boolean;by:string|null}|null};
type RequestPage={runs:Ask[];matched:number;page:number;open:number;total:number;awaiting_reply:number};

const nameOf=(r:{subject?:string|null;definition:string})=>r.subject||r.definition;
// Said only when somebody else is part of it.
const forWords=(r:Ask)=>r.for_name?'For '+r.for_name+'. ':r.asked_by?r.asked_by+' asked for you. ':'';
const isClosed=(r:Run)=>['completed','rejected','cancelled'].includes(r.state);
// One sentence about what happens now. The first true line is the one to show.
function nowWords(r:Ask){
  if(r.outcome)return r.outcome;
  if(r.needs_reply)return r.question?.confirmation?'Tell us if it works.':(r.question?firstName(r.question.by):'A related team')+' has a question for you.';
  if(r.directory_waiting)return 'The connection to Microsoft is off now. We go on when it is on again.';
  if(r.verifying_access)return 'We check your access.';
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
const asksYou=(r:Ask)=>r.needs_reply&&!isClosed(r);
// The request that waits for this person comes first.
const needFirst=(runs?:Ask[])=>runs&&[...runs].sort((a,b)=>Number(asksYou(b))-Number(asksYou(a)));
const anytime='Intake anytime. Fulfillment by arrangement.';
const askBox='rounded-2xl border-2 border-base-content bg-base-100 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-warning';
const askInput='bare h-auto min-w-0 flex-1 border-0 bg-transparent px-0 py-3 text-ask shadow-none';
function AskRow({r,open,big}:{r:Ask;open:(run:string)=>void;big?:boolean}){
  const answer=big&&asksYou(r)&&<Strip actions={<Button color="primary" onClick={()=>open(r.run)}>{r.question?.confirmation?'Tell us':'Answer'}</Button>}>
    <p className="m-0"><QuestionWords r={r}/></p></Strip>;
  return <RowItem big={big} shape={<Pic text={nameOf(r)} kind={r.request_type} size={big?'lg':'md'}/>} title={nameOf(r)} detail={forWords(r)+nowWords(r)} open={()=>open(r.run)} below={answer||undefined}>
    <span className="md:min-w-44">{isClosed(r)?<Status run={r}/>:!!r.path?.length&&<MiniPath steps={r.path}/>}</span><span className="max-md:hidden md:min-w-36">{timeWords(r)}</span>{!big&&<ChevronRight className="max-md:hidden" size={18} aria-hidden="true"/>}</RowItem>;
}
function QuestionWords({r}:{r:Ask}){
  return r.question?.confirmation?<><strong>Does it work now?</strong> {r.question.question}</>:r.question?<><strong>{firstName(r.question.by)} asks:</strong> {r.question.question}</>:<>A related team needs your answer.</>;
}

type Props={manageDirectory?:()=>void;changeView:(view:string)=>void;navigate:(view:string,query?:string)=>void;
  base:string;tenant:string;actor:string;initialSearch:string;section:string;onDirty:(v:boolean)=>void};
export function Requests({base,tenant,actor,onDirty,initialSearch,section,navigate,changeView,manageDirectory}:Props){
  const catalog=useResource<{services:Service[];drafts:Draft[]}>(base+'request-catalog',true),a=useAction();
  const updates=useResource<Notice[]>(base+'service-updates',15000);
  const feed:Feed={base,rows:updates.error?[]:updates.data??[],reload:updates.reload};
  const keys=useRef(new Map<string,string>());
  // "for:" and an id in the address: the request is for that person.
  const [needer,pickNeeder]=useState<Needer>(),asked=initialSearch.startsWith('for:')?initialSearch.slice(4):'';
  const found=useResource<Needer[]>(asked?base+'people-to-ask-for?'+new URLSearchParams({id:asked}):null),[own,forMe]=useState(false),who=needer??(own?undefined:found.data?.[0]),lost=!!asked&&!needer&&!own&&!who;
  const choose=(p?:Needer)=>{pickNeeder(p);forMe(!p);};
  const param=(key:string)=>{const p=new URLSearchParams(location.search);return p.get('workspace')===tenant?p.get(key)??'':'';};
  const [draft,setDraft]=useState(()=>param('draft')),[run,setRun]=useState(()=>param('request')),[notice,setNotice]=useState('');
  function openRun(id:string){
    writeRoute('/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:'My requests',request:id}));
    setNotice('');setDraft('');setRun(id);changeView('My requests');scrollTo(0,0);
  }
  function openDraft(id:string){
    writeRoute('/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view:section,draft:id}),true);
    setNotice('');setDraft(id);scrollTo(0,0);
  }
  function closeDraft(message?:string,id?:string){
    const view=id||section==='New Request'?'My requests':section;
    writeRoute('/workspace?'+new URLSearchParams({workspace:tenant,role:'initiator',view,...(id?{request:id}:{})}),true);
    setDraft('');setRun(id??'');setNotice(message??'');changeView(view);void catalog.reload();scrollTo(0,0);
  }
  function keyFor(...parts:unknown[]){
    const id=JSON.stringify(parts),key=keys.current.get(id)??crypto.randomUUID();
    keys.current.set(id,key);return key;
  }
  function begin(service:Service,form:boolean){
    void a.act(async()=>{
      const key=keyFor(service.definition,service.version,form,who?.id);
      if(form){await api(base+'intake/create',{id:key,definition:service.definition,version:service.version,for:who?.id});openDraft(key);}
      else{const started=await api<{run:string}>(base+'start',{definition:service.definition,version:service.version,key,for:who?.id});closeDraft('We have your request.',started.run);}
      keys.current.clear();
      if(form)await catalog.reload();
    });
  }
  function sendWords(words:string){
    void a.act(async()=>{
      const sent=await api<{run:string}>(base+'general-request',{key:keyFor('words',words,who?.id),subject:words.slice(0,120),details:words,context:'',category:'general',files:[],for:who?.id});
      keys.current.clear();closeDraft('We have your request.',sent.run);
    });
  }
  const services=catalog.data?.services;
  // Guides and news count as search words too, so a person finds the service that they are about.
  const searchable=(services??[]).map(s=>({...s,summary:[s.summary,...feed.rows.filter(p=>p.definition===s.definition).map(p=>p.title+' '+p.body)].join(' '),original:s}));
  const manage=manageDirectory&&<Button variant="outline" onClick={manageDirectory}>Change things and places</Button>;
  if(draft)return <Page>{!['Overview','Services'].includes(section)&&<Back to="Your requests" onClick={()=>closeDraft(undefined)}/>}<RequestDraft feed={feed} key={draft} id={draft} base={base} services={services} onDirty={onDirty} close={closeDraft}/></Page>;
  if(run)return <OneRequest key={run} base={base} run={run} feed={feed} notice={notice} open={openRun} back={()=>navigate('My requests')}/>;
  if(section==='New Request')return <Page><Back to="Help" onClick={()=>navigate('Help')}/><RequestEntry catalog={searchable} feed={feed} openDraft={openDraft} base={base} loading={a.busy||!catalog.data&&!catalog.error} serviceNotice={<><Feedback error={catalog.error}/>{a.notice}</>}
    startService={definition=>{const s=services?.find(x=>x.definition===definition);if(s)begin(s,true);}} initial={initialSearch} onDirty={onDirty} submitted={id=>closeDraft('We have your request.',id)}/></Page>;
  if(section==='My requests')return <Page><YourRequests base={base} notice={notice} drafts={catalog.data?.drafts??[]} services={services} open={openRun} openDraft={openDraft}/></Page>;
  if(section==='Assets')return <Page><Back to="You" onClick={()=>navigate('You')}/><YourThings base={base} actor={actor} open={openRun} report={id=>navigate('New Request',id)} manage={manage}/></Page>;
  if(section==='Places')return <Page><Back to="Help" onClick={()=>navigate('Help')}/><Heading title="Where is the problem?" lead="Pick a place. Then tell us what is wrong.">{manage}</Heading>
    <RecordList base={base} kind="place" request={id=>navigate('New Request',id)}/></Page>;
  if(section==='Help')return <Page><Back to="You" onClick={()=>navigate('You')}/><Help feed={feed} error={updates.error} ask={()=>navigate('New Request','general')} places={()=>navigate('Places')} all={()=>navigate('Services')}/></Page>;
  return <AskPage base={base} services={services} searchable={searchable} feed={feed} busy={a.busy||lost} begin={begin} open={openRun} initial={asked?'':initialSearch} needer={who} choose={choose} all={section==='Services'}
    error={catalog.error||updates.error||found.error||(lost&&found.data?'This person is not here anymore. Pick somebody else.':'')} notice={<>{notice&&<Feedback message={notice}/>}{a.notice}</>} finished={()=>navigate('My requests','finished')} send={sendWords}/>;
}

const nounOrder:Noun[]=['person','place','thing','process'];
// One common service for each kind of noun first, then the rest.
function common(services:Service[]){
  const first=nounOrder.flatMap(n=>services.find(s=>pictureFor(s.definition).noun===n)??[]);
  return [...first,...services.filter(s=>!first.includes(s))].slice(0,4);
}
function Tile({service:s,busy,begin}:{service:Service;busy:boolean;begin:()=>void}){
  const noun=pictureFor(s.definition).noun,Icon=nounIcons[noun];
  return <Button color="paper" aria-label={'Ask for '+s.definition} disabled={busy} onClick={begin}
    className="h-auto w-full min-w-0 justify-start gap-2.5 rounded-2xl p-2 text-left font-normal whitespace-normal md:gap-3.5 md:p-3">
    <Shape noun={noun} size="fit"><Icon/></Shape><span className="min-w-0"><span className="block leading-tight font-semibold">{s.definition}</span>{s.summary&&<span className="block truncate text-sm text-muted max-md:hidden">{s.summary.replace(/\.$/,'')}</span>}</span></Button>;
}
function AskPage({base,services,searchable,feed,busy,begin,open,initial,all,error,notice,send,finished,needer,choose}:{base:string;needer?:Needer;choose:(p?:Needer)=>void;services?:Service[];searchable:(Service & {original:Service})[];feed:Feed;busy:boolean;
  begin:(s:Service,form:boolean)=>void;open:(run:string)=>void;initial:string;all:boolean;error:string;notice:ReactNode;send:(text:string)=>void;finished:()=>void}){
  const [picking,pick]=useState(false),[search,setSearch]=useState(initial),words=search.trim(),listing=!!words||all;
  const list=useResource<RequestPage>(base+'request-page?'+new URLSearchParams({page:'0',term:'',status:'open',anchor:''}),true);
  // Something is broken now, or something that the person follows changed.
  const news=feed.rows.filter(p=>p.unread||p.kind==='incident'&&p.phase==='active');
  const matches=findServices(searchable,words).map(m=>({phrase:m.phrase,service:m.service.original}));
  return <><Band className="gap-5 pt-4 pb-6 md:pt-9 md:pb-13">
      <h1 className="m-0 text-hero font-bold">What do you need?</h1>
      <div className={askBox}><form className="m-0 flex items-center gap-2 py-1.5 pr-2 pl-5 md:py-2.5" onSubmit={e=>{e.preventDefault();document.getElementById('available-services')?.focus();}}>
          <Input aria-label="What do you need?" className={askInput} placeholder="Say it in your own words" autoComplete="off" maxLength={240} value={search} onChange={e=>setSearch(e.target.value)}/>
          {words&&<Button type="button" variant="ghost" className="btn-square" aria-label="Clear" onClick={()=>setSearch('')}><X size={20}/></Button>}</form>
        {listing&&<div className="flex flex-col border-t border-base-300 p-2"><h2 id="available-services" tabIndex={-1} className="sr-only">{words?'These can help':'What you can ask for'}</h2>
          {words&&services&&<p role="status" className="sr-only">{matches.length===0?'Nothing matches those words.':matches.length===1?'One thing matches.':matches.length+' things match.'}</p>}
          {matches.map(({service:s,phrase},i)=><div key={s.definition} className={'rounded-xl '+(words&&!i?'bg-calm':'')}>
            <Button variant="ghost" aria-label={'Ask for '+s.definition} disabled={busy} className="h-auto w-full justify-start gap-4 rounded-xl px-3.5 py-3 text-left font-normal whitespace-normal" onClick={()=>begin(s,!!s.questions.length)}>
              <Pic text={s.definition}/><span className="min-w-0 flex-1"><span className="block font-semibold">{s.definition}</span><span className="block text-sm text-muted">{[s.summary,phrase&&'Matches “'+phrase+'”.',s.hours!==anytime&&s.hours].filter(Boolean).join(' ')}</span></span><ArrowRight className="text-primary" size={20} aria-hidden="true"/></Button>
            {(feed.rows.some(p=>p.definition===s.definition)||!s.questions.length)&&<div className="flex flex-col items-start gap-1 px-3.5 pb-3 md:pl-18"><Guidance feed={feed} definition={s.definition}/>
              {!s.questions.length&&<Button variant="link" className="px-0" disabled={busy} onClick={()=>begin(s,true)}>Add a file first</Button>}</div>}</div>)}
          {words&&<Button variant="ghost" disabled={busy} className="h-auto w-full justify-start gap-4 rounded-xl px-3.5 py-3 text-left font-normal whitespace-normal" onClick={()=>send(words)}>
            <span aria-hidden="true" className="grid size-11 flex-none place-items-center rounded-full border-2 border-line text-muted"><Send size={18}/></span>
            <span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold">Send “{words}” as written</span><span className="block text-sm text-muted">A person reads it and finds the right team.</span></span></Button>}</div>}</div>
      {needer?<p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1"><Face name={needer.name} size="xs"/><span>This is for <strong className="font-semibold">{needer.name}</strong>{needer.job&&<span className="text-muted">, {needer.job}</span>}.</span>
          <Button variant="link" className="px-0" onClick={()=>pick(true)}>Change</Button><Button variant="link" className="px-0" onClick={()=>choose()}>It is for me</Button></p>:
        <Button variant="link" className="self-start px-0" onClick={()=>pick(true)}>Ask for somebody else</Button>}
      <WhoNeedsIt base={base} open={picking} close={()=>pick(false)} choose={p=>{choose(p);pick(false);}}/>
      <Feedback error={error}/>{notice}
      {!listing&&services&&<nav aria-label="Common requests" className="grid grid-cols-2 gap-2.5 md:gap-3 xl:grid-cols-4">{common(services).map(s=><Tile key={s.definition} service={s} busy={busy} begin={()=>begin(s,!!s.questions.length)}/>)}</nav>}</Band>
    <Band sheet labelledby="your-requests">{news.length>0&&<section aria-label="What you must know" className="m-0 flex flex-col gap-3 pb-6">{news.map(p=><NewsStrip key={p.id} post={p} feed={feed}/>)}</section>}<div className="pb-2 md:pb-4"><Section band id="your-requests" title="Your requests" actions={<Button variant="link" className="px-0" onClick={finished}>See finished ones</Button>}/></div><Feedback error={list.error}/>
      {list.data?.runs.length===0&&<p className="m-0 text-muted">Nothing is open. Ask above and follow it here.</p>}
      <div className="border-base-300 md:border-t"><Rows label="Open requests">{needFirst(list.data?.runs)?.map(r=><AskRow key={r.run} r={r} open={open} big/>)}</Rows></div></Band></>;
}

// Everybody can ask for everybody, so this shows only a name and a job.
function WhoNeedsIt({base,open,close,choose}:{base:string;open:boolean;close:()=>void;choose:(p:Needer)=>void}){
  const [term,setTerm]=useState(''),ready=term.trim().length>1,list=useResource<Needer[]>(open&&ready?base+'people-to-ask-for?'+new URLSearchParams({term:term.trim()}):null);
  return <SidePanel title="Who is it for?" open={open} close={close}><SearchInput autoFocus aria-label="Search people" placeholder="Search a name or a job" maxLength={100} value={term} onValueChange={setTerm}/><Feedback error={list.error}/>
    {ready&&!!list.data?.length&&<Rows label="People">{list.data.map(p=><RowItem key={p.id} shape={<Face name={p.name} size="sm"/>} title={p.name} detail={p.job??undefined} open={()=>choose(p)}/>)}</Rows>}
    {ready&&list.data?.length===0&&<p role="status" className="m-0">Nobody here has that name or job. An administrator can add the person in “People”.</p>}
    <p className="m-0 text-sm text-muted">The person gets news about the request by email. They see that you asked.</p></SidePanel>;
}

const finishedKinds={closed:'All finished',failed:'Could not be done',no_reply:'Closed with no answer',withdrawn:'Cancelled'};
// Saved views keep the names that older workspaces already stored.
const savedNames:Record<string,string>={open:'Open requests',reply:'Waiting for me',closed:'Closed requests',failed:'Failed fulfillment',no_reply:'Closed without reply',withdrawn:'Withdrawn requests',all:'All requests'};
function YourRequests({base,notice,drafts,services,open,openDraft}:{base:string;notice:string;drafts:Draft[];services?:Service[];open:(run:string)=>void;openDraft:(id:string)=>void}){
  const asked=new URLSearchParams(location.search).get('q')==='finished';
  const [tab,setTab]=useState<'open'|'finished'|'drafts'>(asked?'finished':'open'),[status,setStatus]=useState(asked?'closed':'open'),[term,setTerm]=useState(''),[finding,setFinding]=useState(false),[page,setPage]=useState(0);
  const list=useResource<RequestPage>(base+'request-page?'+new URLSearchParams({page:String(page),term,status,anchor:''}),true,base+'request-page'),d=list.data,at=pageFrom(d?.page,page,list.updating);
  function show(next:string){setStatus(next);setPage(0);setTab(next==='open'||next==='reply'||next==='all'?'open':'finished');}
  const [draftKind,pickDrafts]=useState(''),unsent=drafts.map(x=>{const now=services?.find(s=>s.definition===x.definition);return {...x,name:x.subject||x.definition,old:x.inactive,gone:!x.request_type&&!!services&&!now,changed:!!now&&now.version!==x.version};});
  const found=unsent.filter(x=>(x.name+' '+x.definition).toLowerCase().includes(term.trim().toLowerCase())&&(!draftKind||x[draftKind as 'old'|'gone'|'changed']));
  const need=d?.awaiting_reply??0,rest=Math.max(0,(d?.open??0)-need),more=need?' more':'';
  const title=!d?'Your requests':need===1?'One request needs you.':need?need+' requests need you.':d.open?'Nothing needs you now.':'Nothing is open.';
  return <><Heading title={<><span className="max-md:hidden">{title}</span><span className="md:hidden">Your requests</span></>} lead={d&&(rest===1?'One'+more+' is on the way.':rest===2?'Two'+more+' are on the way.':rest?rest+more+' are on the way.':need?undefined:'Ask for something and follow it here.')}>
      <Button variant="ghost" className="btn-square md:hidden" aria-label="Find a request" aria-expanded={finding} onClick={()=>{setFinding(!finding);setTerm('');}}><Search size={22}/></Button>
      <SearchInput className={'w-full sm:w-85 '+(finding||term?'':'max-md:hidden')} aria-label="Find a request" placeholder="Find a request" maxLength={256} value={term} onValueChange={v=>{setTerm(v);setPage(0);}}/></Heading>
    <Feedback message={notice} error={list.error}/>
    <div className="flex flex-wrap items-center gap-3"><ToggleGroup aria-label="Which requests" color="neutral" className="max-md:w-full max-md:[&_button]:flex-1 max-md:[&_button]:px-2" value={[tab]} onValueChange={([v])=>{if(v==='drafts')setTab('drafts');else if(v)show(v==='open'?'open':'closed');}}>
        <ToggleGroupItem value="open">Open{d?', '+d.open:''}</ToggleGroupItem><ToggleGroupItem value="finished">Finished{d?', '+(d.total-d.open):''}</ToggleGroupItem><ToggleGroupItem value="drafts">Not sent, {drafts.length}</ToggleGroupItem></ToggleGroup>
      {tab==='open'&&(need>1||status==='reply')&&<Button variant={status==='reply'?'solid':'outline'} aria-pressed={status==='reply'} onClick={()=>show(status==='reply'?'open':'reply')}>Only the ones that need me</Button>}
      {tab==='drafts'&&unsent.some(x=>x.old||x.gone||x.changed)&&<NativeSelect aria-label="Which unsent requests" className="w-auto" value={draftKind} onChange={e=>pickDrafts(e.target.value)}><option value="">All of them</option><option value="old">Not touched for a week</option><option value="changed">The form is new</option><option value="gone">No longer offered</option></NativeSelect>}
      {tab==='finished'&&<NativeSelect aria-label="How it ended" className="w-auto" value={status} onChange={e=>show(e.target.value)}>{Object.entries(finishedKinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</NativeSelect>}</div>
    {tab==='open'&&d?.runs.filter(asksYou).map(r=><Strip key={r.run} icon={MessageCircleQuestion} actions={<Button color="primary" onClick={()=>open(r.run)}>{r.question?.confirmation?'Tell us':'Answer'}</Button>}>
          <p className="m-0"><strong>{nameOf(r)}.</strong> {r.question?.confirmation?'Does it work now?':r.question?firstName(r.question.by)+' asks: '+r.question.question:'A related team needs your answer.'}</p></Strip>)}
    <div className={tail}>{tab==='drafts'?<Sheet>{found.length>0&&<Rows label="Not sent">{found.map(x=><RowItem key={x.id} shape={<Pic text={x.name} kind={x.request_type}/>} title={x.name} detail={'Saved '+when(x.updated_at,true)} open={()=>openDraft(x.id)} label={'Finish '+x.name}>
          {x.old&&<Tag>Not touched for a week</Tag>}{x.gone&&<Tag tone="error">No longer offered</Tag>}{x.changed&&<Tag tone="warning">The form is new</Tag>}<FilePenLine size={18} aria-hidden="true"/></RowItem>)}</Rows>}
        {!found.length&&drafts.length>0&&<p role="status" className="m-0 text-muted">No unsent request matches.</p>}
        {!drafts.length&&<p className="m-0 text-muted">You have no unsent requests.</p>}</Sheet>:
      <Sheet><Rows label={tab==='open'?'Open requests':'Finished requests'}>{needFirst(d?.runs)?.map(r=><AskRow key={r.run} r={r} open={open}/>)}</Rows>
          {d?.runs.length===0&&<p className="m-0 text-muted">{term?'No request matches those words.':tab==='open'?'Nothing is open.':'Nothing here yet.'}</p>}
          {d&&(d.page>0||d.matched>(d.page+1)*10)&&<nav aria-label="More requests" className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={!at} onClick={()=>setPage(at-1)}>Newer</Button>
            <span>Page {d.page+1} of {Math.ceil(d.matched/10)}</span><Button variant="outline" disabled={d.matched<=(at+1)*10} onClick={()=>setPage(at+1)}>Older</Button></nav>}</Sheet>}
    {tab!=='drafts'&&<SavedViews base={base} role="initiator" filters={{term,status:savedNames[status]}} apply={v=>{setTerm(v.term);show(Object.keys(savedNames).find(k=>savedNames[k]===v.status)??'open');}}/>}</div></>;
}

function OneRequest({base,run,feed,notice,open,back}:{base:string;run:string;feed:Feed;notice:string;open:(run:string)=>void;back:()=>void}){
  const list=useResource<RequestPage>(base+'request-page?'+new URLSearchParams({page:'0',term:'',status:'all',anchor:run}),true);
  const r=list.data?.runs.find(x=>x.run===run),found=!!r;
  useEffect(()=>{if(found)document.getElementById('run-'+run)?.focus();},[found,run]);
  const ask=r&&!isClosed(r)&&r.question?.confirmation?r.question:undefined;
  return <><Band className="gap-stack pt-2 pb-8 md:pt-6 md:pb-11">{r?.parent?<div><Button variant="ghost" className="-ml-3 px-3" onClick={()=>open(r.parent!)}><ArrowLeft size={20}/>The main request</Button></div>:<Back to="Your requests" onClick={back}/>}
      <Feedback message={notice} error={list.error}/>
      {list.data&&!r&&<p role="status">You cannot see this request.</p>}
      {r&&(ask?<><Heading big id={'run-'+run} shape={<Pic text={nameOf(r)} kind={r.request_type} size="xl"/>} title="Does it work?" lead={nameOf(r)+'. '+ask.question+' The request stays open until you answer.'}/>
          <ReplyForm context={{base,run,reload:list.reload}} entry={{...ask,answer:null}} by={ask.by}/></>:
        <Heading big id={'run-'+run} title={nameOf(r)} lead={forWords(r)+nowWords(r)+' '+timeWords(r)+'.'}>{isClosed(r)&&<Status run={r}/>}</Heading>)}
      {!!r?.path?.length&&<div className="md:pt-2"><Path steps={r.path}/></div>}</Band>
    {r&&<Band sheet><RequestDetail base={base} run={r} feed={feed} open={open}/></Band>}</>;
}

function Help({feed,error,ask,places,all}:{feed:Feed;error:string;ask:()=>void;places:()=>void;all:()=>void}){
  const [search,setSearch]=useState(''),words=search.trim().toLowerCase();
  const match=feed.rows.filter(p=>(p.title+' '+p.body+' '+p.definition).toLowerCase().includes(words));
  const news=match.filter(p=>p.kind!=='guide'),guides=match.filter(p=>p.kind==='guide');
  return <><Heading title="How can we help?"/>
    <div className={askBox}><div className="flex items-center gap-3 py-1.5 pr-2 pl-5 md:py-2"><Search size={22} aria-hidden="true"/>
      <Input type="search" className={askInput} aria-label="Search guides" placeholder="Search guides, like “set up my phone”" maxLength={160} value={search} onChange={e=>setSearch(e.target.value)}/></div></div><Feedback error={error}/>
    {news.map(p=><NewsStrip key={p.id} post={p} feed={feed}/>)}
    <div className={sides}><Sheet title="Guides" id="guides">{guides.map(p=><div key={p.id} className="flex items-start gap-4 border-t border-base-300 pt-3"><Pic text={p.title+' '+p.definition}/><div className="min-w-0 flex-1"><Guidance feed={{...feed,rows:[p]}} definition={p.definition}/></div></div>)}
        {!guides.length&&<p className="m-0 text-muted">{words?'No guide matches those words. Ask a person.':'There are no guides yet.'}</p>}</Sheet>
      <Sheet title="Talk to a person" id="talk" lead="Tell us what you need. A manager sends it to the right person."><Button color="primary" onClick={ask}>Ask a question</Button><Button variant="outline" onClick={places}>Report a problem in a place</Button>
        <Button variant="link" onClick={all}>See everything you can ask for</Button></Sheet></div></>;
}
