import { Badge, SearchInput, Button, Card, CardBody, CardActions, Checkbox, Input, NativeSelect, Textarea } from '@wizeworks/silicaui-react';
import {Guidance,type Feed} from './advisories.tsx';
import {findServices,type CatalogEntry} from '../catalog.ts';
import {priorityNames} from '../priority.ts';
import {DeadlineEditor,RegionalCalendars} from './deadline.tsx';
import type {Targets} from '../service-targets.ts';
import {Collection} from './collection.tsx';
import {MapPin,Package,Layers3,FileText,MessagesSquare} from 'lucide-react';
import {EquipmentHistory} from './equipment.tsx';
import {NounDetails,NounAdmin} from './noun-records.tsx';
import {SimilarRequests} from './similar-requests.tsx';
import {BulkCatalog} from './bulk-catalog.tsx';
import {DirectoryImport} from './directory-import.tsx';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, Feedback, useAction, useResource, type Person } from './common.tsx';
import type { DirectoryRecord } from '../intake.ts';
import type { Organization } from './organization.tsx';
import { FilePicker, encodeFile, type PickedFile } from './files.tsx';

type Kind='asset'|'place';
type Policy={targets:Targets|null;version:number|null;owner:string|null;issues:string[];id:string;definition:string;retired:boolean;child_only:boolean;audience:string|null;hours:string;review_on:string|null;revision:number};
export function RecordList({base,kind,request,openRequest}:{base:string;kind:Kind;request:(id:string)=>void;openRequest:(run:string)=>void}){
  const {data,error}=useResource<DirectoryRecord[]>(base+'records/initiator',true);
  const records=data?.filter(r=>r.kind===kind);
  const equipment=kind==='asset';
  return <>
    <Collection title={equipment?'Things you can ask about':'Places'} label={equipment?'Thing':'Place'}
      column={equipment?'Can you get it?':'Number'} searchLabel={equipment?'Find a thing':'Find a place'} error={error}
      filter={equipment?{name:'Can you get it?',all:'All things',options:['Free','Somebody has it']}:undefined}
      empty={equipment?'There are no things to show.':'There are no places to show.'}
      rows={records?.map(r=>{
        const status=r.on_loan?'Somebody has it':'Free';
        return {id:r.id,name:r.title,icon:equipment?Package:MapPin,terms:r.reference,groups:equipment?[status]:[],
          detail:equipment?r.reference:undefined,
          value:equipment?<Badge variant="soft" color={r.on_loan?'neutral':'success'}>{status}</Badge>:r.reference,
          actions:<Button variant="outline" color="primary" aria-label={'Get help with '+r.title} onClick={()=>request(r.id)}>Get help</Button>};
      })}/>
    {equipment&&<div className="data-panel loan-panel"><EquipmentHistory base={base} openRequest={openRequest}/></div>}
  </>;
}
export function RequestEntry({base,initial,startService,serviceNotice,loading,submitted,onDirty,openDraft,catalog,feed,words=''}:{words?:string;
  catalog:(CatalogEntry & {version:number;original:CatalogEntry})[];feed:Feed;openDraft:(id:string)=>void;base:string;initial:string;startService:(definition:string)=>void;serviceNotice:React.ReactNode;loading:boolean;submitted:(id:string)=>void;onDirty:(v:boolean)=>void}){
  const {data,error}=useResource<DirectoryRecord[]>(base+'records/initiator',10000);
  const [mode,setMode]=useState(initial?initial==='general'?'general':'record':''),[context,setContext]=useState(initial==='general'?'':initial);
  const [subject,setSubject]=useState(words.slice(0,120)),[details,setDetails]=useState(words.length>120?words:''),[files,setFiles]=useState<PickedFile[]>([]);
  const action=useAction(),key=useRef(crypto.randomUUID());
  const targets=useRef(new Map<string,string>());
  const matches=subject.trim().length>=3?findServices(catalog,subject).slice(0,3):[];
  function save(service?:CatalogEntry & {version:number}){
    void action.act(async()=>{
      const ref=JSON.stringify([service?.definition,service?.version]);
      const target=targets.current.get(ref)??crypto.randomUUID();
      targets.current.set(ref,target);
      const result=await api<{id:string}>(base+'general-draft',{id:key.current,category:category==='service'?(previous||'general'):category,answers:{subject,details,context},
        files:await Promise.all(files.map(encodeFile)),...(service?{target,definition:service.definition,version:service.version}:{})});
      openDraft(result.id);
    });
  }
  const [search,filter]=useState('');
  const [previous,remember]=useState('');
  const [limit,setLimit]=useState(5);
  const selected=data?.find(r=>r.id===context);
  useEffect(()=>{if(mode==='record' && selected)setMode(selected.kind);},[mode,selected]);
  const dirty=!!(subject||details||files.length||context!==''&&context!==initial);
  useEffect(()=>{onDirty(dirty);const guard=(e:BeforeUnloadEvent)=>{if(dirty)e.preventDefault();};window.addEventListener('beforeunload',guard);
    return ()=>{onDirty(false);window.removeEventListener('beforeunload',guard);};},[dirty,onDirty]);
  const category=mode==='record'?selected?.kind:mode;
  const choose=(value:string)=>{
    if(value===category)return;
    if(!value&&mode!=='service')remember(category||'');
    if(value&&value!=='service'&&previous!==value)setContext('');
    setMode(value);filter('');setLimit(5);
    if(value)requestAnimationFrame(()=>document.getElementById('request-kind')?.focus());
  };
  const icons:Record<string,typeof Package>={asset:Package,place:MapPin,service:Layers3,general:MessagesSquare,custom:FileText};
  const types=[
    ['service','Request a service','Find a published service or application'],
    ['asset','Equipment or asset','Get help with a device or equipment'],
    ['place','Place or facility','Report a problem with a room or building'],
    ...(data?.some(r=>r.kind==='custom')?[['custom','Workspace record','Link a request to an existing business record']]:[]),
    ['general','General request','Describe anything else for your team']
  ];
  const results=findServices(catalog,search);
  return <><div className="page-heading"><div><h1>New request</h1><p>What do you need help with?</p></div>
    {mode&&<Button variant="outline" disabled={action.busy} onClick={()=>choose('')}>Change type</Button>}</div>
    <div className="data-panel">
    {!mode&&<div className="request-kinds" aria-label="Request type">{types.map(([id,label,tip])=>{const Icon=icons[id];return <Button key={id} variant="outline" aria-label={label} onClick={()=>choose(id)}><strong><Icon size={20} aria-hidden="true"/>{label}</strong><span>{tip}</span></Button>})}</div>}
    {mode&&<div id="request-kind" tabIndex={-1}>
    {mode==='service'?<>
      <h2>Request a service</h2>
      <label>Find a service<SearchInput value={search} maxLength={160} onValueChange={v=>{filter(v);setLimit(5)}}/></label>
      {serviceNotice}
      {loading&&<p role="status">Loading services…</p>}
      {results.slice(0,limit).map(({service:s})=><article key={s.definition} className="row"><div><h3>{s.definition}</h3><p>{s.original.summary}</p></div>
        <Button variant="outline" color="primary" disabled={action.busy||loading} aria-label={'Review '+s.definition}
          onClick={()=>dirty?save(s):startService(s.definition)}>{dirty?'Save draft and review':'Review'}</Button></article>)}
      {results.length>limit&&<Button variant="outline" onClick={()=>setLimit(limit+5)}>Show more services</Button>}
      {!loading&&!results.length&&<p>No matching services. <Button variant="link" onClick={()=>choose('general')}>Send a general request</Button></p>}
      <small>Review opens a saved draft. Submit when ready.</small>{action.notice}
    </>:<>
    <Feedback error={error}/>{mode==='record'&&!data&&!error?<p role="status">Loading the selected record…</p>:<form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      const result=await api<{run:string}>(base+'general-request',{key:key.current,subject,details,context,category,files:await Promise.all(files.map(encodeFile))});submitted(result.run);
    });}}><h2>{category==='asset'?'Equipment request':category==='place'?'Facilities request':'Request details'}</h2>
      {(category==='asset'||category==='place'||category==='custom'||mode==='record') && <>
        <label>Find by name or reference<SearchInput maxLength={160} value={search} onValueChange={filter}/></label>
        <label>Related record<NativeSelect aria-label="Related record" value={context} onChange={e=>setContext(e.target.value)}>
        <option value="">{category==='custom'?'Select a workspace record':'Unlisted or unknown'}</option>{data?.filter(r=>r.kind===category&&(r.id===context||(r.title+" "+r.reference).toLowerCase().includes(search.trim().toLowerCase()))).map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}</option>)}</NativeSelect></label>
        {selected&&<strong>{selected.title} · {selected.reference}</strong>}
        {search&&data&&!data.some(r=>r.kind===category&&(r.title+' '+r.reference).toLowerCase().includes(search.trim().toLowerCase()))&&<p role="status">No records match. Try another name or reference.</p>}
      </>}
      {mode==='record' && data && !selected && <p role="alert">This record is unavailable. Choose a request type above to continue.</p>}
      {category==='custom' && !selected && <p>Choose the item this request concerns, such as a project. Its reference will stay with the request.</p>}
      {category==='custom' && selected && <NounDetails key={selected.id} base={base} id={selected.id}/>}
      <label>Request title<Input required maxLength={120} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
      <label>What needs to happen?<Textarea required maxLength={1000} value={details} onChange={e=>setDetails(e.target.value)}/></label>
      {!!matches.length&&<section className="service-suggestions" aria-label="Suggested services"><h3>Suggested services</h3>
        <p>Review a service or keep writing here. Your original notes and files stay in a separate draft in My requests.</p>
        {matches.map(({service:s,phrase})=><Card key={s.definition}><CardBody><h4>{s.definition}</h4>
          {s.original.summary&&<p>{s.original.summary}</p>}{phrase&&<p>Matches your title / {phrase}</p>}
          <Guidance feed={feed} definition={s.definition}/>
          <CardActions><Button type="button" variant="outline" disabled={action.busy||!category} onClick={()=>save(s)}
            aria-label={'Save draft and review '+s.definition}>Save draft and review</Button></CardActions>
        </CardBody></Card>)}</section>}
      <SimilarRequests base={base} subject={subject} context={context}/>
      <FilePicker multiple keepOnInvalid disabled={action.busy} change={setFiles}/>
      <p>A manager will send this to a provider or team. Follow progress in My requests.</p>{action.notice}
      <div className="buttons"><Button type="button" variant="outline" disabled={action.busy||!dirty||!category} onClick={()=>save()}>Save for later</Button>
      <Button type="submit" color="primary"  disabled={action.busy || !subject.trim() || !details.trim() || (mode==='record'||category==='custom') && !selected}>Submit request</Button></div>
    </form>}</>}</div>}</div></>;
}

export function DirectoryAdmin({base,people,area,openService}:{openService?:(query:string)=>void;base:string;people:Person[];area:string}){
  const registry=useResource<DirectoryRecord[]>(base+'records/designer'), policies=useResource<Policy[]>(base+'catalog-settings');
  const org=useResource<Organization>(base+'organization'),[selected,setSelected]=useState(''),[policyId,setPolicy]=useState('');
  const record=registry.data?.find(r=>r.id===selected),policy=policies.data?.find(s=>s.id===policyId);
  return <><div hidden={area!=="Services"}><section className="data-panel"><h2>Service availability</h2><Feedback error={policies.error||org.error}/>
    {policies.data&&<section aria-label="Service readiness"><h3>Service readiness</h3>
      {policies.data.some(s=>s.version&&!s.retired&&!s.child_only&&s.issues.length>0)&&
        <CatalogDefaults base={base} refresh={policies.reload}/>}
      {policies.data.filter(s=>s.version&&!s.retired&&!s.child_only&&s.issues.length).length===0?<p>No outstanding catalog checks.</p>:
        policies.data.filter(s=>s.version&&!s.retired&&!s.child_only&&s.issues.length).map(s=><div key={s.id}>
          <Button variant="link" color="primary" onClick={()=>setPolicy(s.id)}>{s.definition}</Button> {s.issues.join(' / ')}
        </div>)}</section>}
    {policy&&<div className="bar"><p>Accountable owner - {policy.owner??'Unassigned'}</p>
      {openService&&!!policy.version&&!policy.child_only&&!policy.retired&&<Button variant="link" onClick={()=>openService(policy.definition)}>Find in Services</Button>}</div>}
    <label>Service to configure<NativeSelect aria-label="Service to configure" value={policyId} onChange={e=>setPolicy(e.target.value)}>
      <option value="">Choose a service</option>{policies.data?.map(s=><option key={s.id} value={s.id}>{s.definition}{s.retired?' · Retired':''}</option>)}</NativeSelect></label>
    {policy && <PolicyForm key={policy.id+'/'+policy.revision} base={base} policy={policy} policies={policies.data??[]} teams={org.data?.teams??[]} refresh={policies.reload}/>}</section>
    {!!policies.data?.length && <BulkCatalog base={base} services={policies.data} teams={org.data?.teams??[]} refresh={policies.reload}/>}
    </div><div hidden={area!=="Records"}><NounAdmin base={base} people={people} records={registry.data??[]} refresh={registry.reload}/></div><div hidden={area!=="Identities"}><EntraMembers base={base} people={people}/></div><div hidden={area!=="Directory"}><section className="data-panel"><h2>Equipment and locations</h2><Feedback error={registry.error}/>
    <label>Directory record<NativeSelect aria-label="Directory record" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Create a record</option>
      {registry.data?.filter(r=>r.kind!=='custom').map(r=><option key={r.id} value={r.id}>{r.reference} · {r.title}{r.archived?' · Archived':''}</option>)}</NativeSelect></label>
    <RecordForm key={selected+'/'+(record?.revision??0)} base={base} record={record} people={people} saved={async id=>{await registry.reload();setSelected(id);}}/>{record?.kind==='asset'&&<EquipmentHistory key={record.id} base={base} asset={record.id}/>}</section><DirectoryImport base={base} reload={registry.reload} people={people}/></div></>;
}
function DirectoryDispatch({base}:{base:string}){
  const list=useResource<{paused:boolean;revision:number;reason:string|null;queued:number;sending:number;confirmed:number;manual:number}>(base+'entra/dispatch',true);
  const [reason,setReason]=useState(''),[expected,setExpected]=useState<number>(),action=useAction(),state=list.data;
  return <section aria-label="Directory dispatch"><h3>Directory dispatch</h3><Feedback error={list.error}/>{state&&<>
    <p>{state.paused?'Dispatch paused':'Dispatch enabled'} · {state.queued} queued · {state.sending} in flight · {state.confirmed} verified · {state.manual} sent for manual verification</p>
    {state.reason&&<p>Last change · {state.reason}</p>}
    {expected===undefined?<Button variant="outline" onClick={()=>{setExpected(state.revision);setReason('');}}>{state.paused?'Resume directory dispatch':'Pause directory dispatch'}</Button>:
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      await api(base+'entra/dispatch',{paused:!state.paused,revision:expected,reason});setExpected(undefined);await list.reload();
    });}}><p>{state.paused?'Queued requests will become eligible for verification.':'New attempts will wait. An already dispatched check can finish.'}</p>
      <label>Reason for dispatch change<Input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      {expected!==state.revision&&<p>Another administrator changed dispatch. Review the new state.</p>}
      <div className="buttons"><Button type="submit" disabled={!reason.trim()||expected!==state.revision||action.busy}>Save dispatch change</Button>
      <Button type="button" variant="outline" onClick={()=>setExpected(undefined)}>Cancel dispatch change</Button></div></form>}{action.notice}</>}</section>;
}
function EntraMembers({base,people}:{base:string;people:Person[]}){
  const [member,setMember]=useState('');
  return <section className="data-panel"><h2>Microsoft Entra identities</h2><p>Link a requester to the directory account that receives software access.</p>
    <DirectoryDispatch base={base}/><label>Workspace member<NativeSelect aria-label="Workspace member" value={member} onChange={e=>setMember(e.target.value)}>
    <option value="">Choose a member</option>{people.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label>
    {member&&<MemberMapping key={member} base={base} member={member}/>}</section>;
}

function MemberMapping({base,member}:{base:string;member:string}){
  const mapping=useResource<{actor:string;object_id:string}[]>(base+'entra/members?'+new URLSearchParams({actor:member}));
  const [draft,setDraft]=useState<string>(),[conflict,setConflict]=useState(false),action=useAction();
  const current=mapping.data?.[0]?.object_id??null;
  const value=draft??current??'';
  return <><Feedback error={mapping.error}/>{mapping.data&&<form className="intake-form" onSubmit={e=>{
    e.preventDefault();void action.act(async()=>{
      const next=value.trim()||null;
      try{await api(base+'entra/members',{actor:member,objectId:next,expected:current});}
      catch(error){if(error instanceof ApiError&&error.status===409)setConflict(true);throw error;}
      await mapping.reload();setDraft(undefined);
      return next?'Identity linked.':'Identity link removed.';
    });
  }}><label>Entra user object ID<Input value={value} onChange={e=>setDraft(e.target.value)} placeholder="Directory object ID"/></label>
    <Button type="submit" disabled={action.busy||conflict||(value.trim().toLowerCase()||null)===current}>{value.trim()?'Save identity link':'Remove identity link'}</Button>
    {conflict&&<Button type="button" variant="outline" onClick={()=>void action.act(async()=>{
      await mapping.reload();setDraft(undefined);setConflict(false);return 'Current mapping reloaded.';
    })}>Reload current mapping</Button>}{action.notice}</form>}</>;
}
function PolicyForm({base,policy,teams,refresh,policies}:{base:string;policies:Policy[];policy:Policy;teams:{id:string;name:string}[];refresh:()=>Promise<void>}){
  const [audience,setAudience]=useState(policy.audience??''),[retired,setRetired]=useState(policy.retired),[childOnly,setChildOnly]=useState(policy.child_only);
  const [targets,setTargets]=useState<Targets|null>(policy.targets);
  const reusable=policies.filter(s=>s.id!==policy.id&&s.targets);
  const [hours,setHours]=useState(policy.hours),[review,setReview]=useState(policy.review_on??'');const a=useAction();
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'catalog-settings',{id:policy.id,revision:policy.revision,retired,childOnly,audience:audience||null,hours,review:review||null,targets});await refresh();
  });}}><label>Available to<NativeSelect aria-label="Available to" value={audience} onChange={e=>setAudience(e.target.value)}><option value="">All requesters</option>
    {teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</NativeSelect></label><label>Service hours<Input maxLength={240} value={hours} onChange={e=>setHours(e.target.value)}/></label>
    <label>Review date<Input type="date" value={review} onChange={e=>setReview(e.target.value)}/></label>
    {reusable.length>0&&<label>Copy service targets<NativeSelect value="" onChange={e=>{
      const from=reusable.find(s=>s.id===e.target.value);if(from)setTargets(from.targets);
    }}><option value="">Choose a service</option>{reusable.map(s=><option key={s.id} value={s.id}>{s.definition}</option>)}</NativeSelect></label>}
    <DeadlineEditor service provider policy={targets?.clock} change={clock=>setTargets(clock?{...targets,clock,response:targets?.response??Math.min(clock.minutes,30)}:null)}/>
    {targets&&<RegionalCalendars label="Resolution" policy={targets.clock} change={clock=>setTargets({...targets,clock})}/>}
    {targets&&<label>First response target (minutes)<Input type="number" min={1} max={targets.clock.minutes} required value={targets.response||''}
      onChange={e=>setTargets({...targets,response:Number(e.target.value)})}/></label>}
    {targets&&<DeadlineEditor service provider response policy={targets.responseClock} change={responseClock=>setTargets({...targets,responseClock})}/>}
    {targets&&<RegionalCalendars label="Response" policy={targets.responseClock} change={responseClock=>setTargets({...targets,responseClock})}/>}
    {targets&&<div><h3>Priority targets</h3>
      <p>Unchecked priorities use the base targets. A priority change keeps the original start time and preserves the target for a response already sent.</p>
      {[0,2,3].map(level=>{
        const name=priorityNames[level],value=targets.byPriority?.[level];
        function update(next?:{response:number;resolution:number;alwaysOn?:boolean}){
          if(!targets)return;
          const byPriority={...targets.byPriority};
          if(next)byPriority[level]=next;else delete byPriority[level];
          setTargets({...targets,byPriority});
        }
        return <div key={level}><label><Checkbox color="primary" checked={!!value} onChange={e=>update(e.target.checked?
          {response:targets.response,resolution:targets.clock.minutes}:undefined)}/>Customize {name.toLowerCase()} priority</label>
          {value&&<div className="intake-form">
            <label><Checkbox color="primary" checked={!!value.alwaysOn} onChange={e=>update({...value,alwaysOn:e.target.checked})}/>Use 24-hour coverage for {name.toLowerCase()} priority</label>
            <small>Counts every day for both targets, including holidays. Reply pauses still apply.</small>
            <label>{name} response (minutes)<Input type="number" required min={1} max={value.resolution} value={value.response||''}
              onChange={e=>update({...value,response:Number(e.target.value)})}/></label>
            <label>{name} resolution (minutes)<Input type="number" required min={1} max={43200} value={value.resolution||''}
              onChange={e=>update({...value,resolution:Number(e.target.value)})}/></label>
          </div>}</div>;
      })}</div>}
    <label><Checkbox color="primary" checked={childOnly} onChange={e=>setChildOnly(e.target.checked)}/>Only start from a parent workflow</label>
    <label><Checkbox color="primary" checked={retired} onChange={e=>setRetired(e.target.checked)}/>Retire service from intake</label>
    <Card><CardBody>
      <h3>Impact on new requests</h3>
      <p>{policy.definition} · {retired?'Retired from intake':childOnly?'Only available through a parent workflow':!policy.version?'Requires publication before intake':audience?'Available to '+(teams.find(t=>t.id===audience)?.name??'the selected team'):'Available to all requesters'}</p>
      <p>{targets?'Base targets in minutes · First response '+targets.response+' · Resolution '+targets.clock.minutes:'No service time targets'}</p>
    </CardBody></Card>
    <Button type="submit" disabled={a.busy}>Save service settings</Button>{a.notice}</form>;
}
function RecordForm({base,record,people,saved}:{base:string;record?:DirectoryRecord;people:Person[];saved:(id:string)=>Promise<void>}){
  const [id]=useState(()=>record?.id??crypto.randomUUID()),[kind,setKind]=useState<Kind>(record?.kind==='place'?'place':'asset');
  const [reference,setReference]=useState(record?.reference??''),[title,setTitle]=useState(record?.title??'');
  const [custodian,setCustodian]=useState(record?.custodian??''),[archived,setArchived]=useState(record?.archived??false);const a=useAction();
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    await api(base+'records/save',{id,revision:record?.revision??0,kind,reference,title,custodian:custodian||null,archived});await saved(id);
  });}}><label>Record type<NativeSelect aria-label="Record type" disabled={!!record} value={kind} onChange={e=>setKind(e.target.value as Kind)}><option value="asset">Equipment</option><option value="place">Location</option></NativeSelect></label>
    <label>Reference<Input required maxLength={100} disabled={!!record} value={reference} onChange={e=>setReference(e.target.value)}/></label>
    <label>Record name<Input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    <label>Requester visibility<NativeSelect aria-label="Requester visibility" value={custodian} onChange={e=>setCustodian(e.target.value)}><option value="">All workspace requesters</option>
    {people.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}</NativeSelect></label>
    {record && <label><Checkbox color="primary" checked={archived} onChange={e=>setArchived(e.target.checked)}/>Archive record</label>}
    <Button type="submit" disabled={a.busy || !reference.trim() || !title.trim()}>{record?'Save record':'Create record'}</Button>{a.notice}</form>;
}

type DefaultPlan={token:string;changes:{name:string;version:number;owner:boolean;hours:string|null;review:string|null}[]};
function CatalogDefaults({base,refresh}:{base:string;refresh:()=>Promise<void>}){
  const [plan,setPlan]=useState<DefaultPlan>(),a=useAction();
  return <div>
    {!plan?<Button variant="outline" disabled={a.busy} onClick={()=>void a.act(async()=>{
      const result=await api<DefaultPlan>(base+'catalog/defaults-preview',{});
      if(!result.changes.length)return 'No missing settings can be filled automatically. Review the checks below.';
      setPlan(result);
    })}>Preview missing defaults</Button>:<>
      <p>Only the missing settings shown below will change. The original publisher must still be an administrator. Team assignments and existing requests stay unchanged.</p>
      <ul>{plan.changes.map(c=><li key={c.name}><strong>{c.name} v{c.version}</strong>
        {c.owner&&' / Owner: original publisher'}{c.hours&&' / '+c.hours}{c.review&&' / Review by '+c.review}</li>)}</ul>
      <div className="buttons"><Button color="primary" disabled={a.busy} onClick={()=>void a.act(async()=>{
        try{await api(base+'catalog/defaults-apply',{token:plan.token});}
        finally{setPlan(undefined);await refresh();}
      })}>Apply missing defaults</Button>
      <Button variant="ghost" disabled={a.busy} onClick={()=>setPlan(undefined)}>Cancel</Button></div>
    </>}{a.notice}
  </div>;
}
