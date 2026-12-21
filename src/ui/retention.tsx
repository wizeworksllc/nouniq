import {Button,Checkbox,Input} from '@wizeworks/silicaui-react';
import {Archive,TriangleAlert} from 'lucide-react';
import {useState} from 'react';
import type {BackupItem,BackupReview,Policy,Preview} from '../retention.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {exact,field,RowItem,Rows,Shape,Sheet,Strip,Tag,tick,when,type Tone} from './parts.tsx';
import {Pick} from './sentence-fields.tsx';
import {row,SettingPage,Turns,wide} from './setting-page.tsx';

const ages:[number,string][]=[[30,'30 days'],[90,'90 days'],[180,'180 days'],[365,'1 year'],[730,'2 years']];
type Age='backup_days'|'message_days'|'draft_days'|'file_days';
const same=(a:Policy,b:Policy)=>(['capture_hours','backup_days','backup_keep','message_days','draft_days','file_days'] as const).every(k=>(a[k]??null)===(b[k]??null));
const count=(n:number,one:string)=>n+' '+one+(n===1?'':'s');

// Backups, and how long we keep things. A person looks at each list before something goes away.
export function Safety({base,go}:{base:string;go:Go}){
  const rules=useResource<Policy>(base+'retention'),[page,setPage]=useState(0),[copies,setCopies]=useState<BackupReview>(),[failed,setFailed]=useState('');
  const load=async(index=page,edit?:object)=>{const r=await api<BackupReview>(base+'retention/backups',{page:index,...edit});setCopies(r);setPage(index);setFailed('');};
  const [started,start]=useState(false);
  if(!started){start(true);void load(0).catch(e=>setFailed((e as Error).message));}
  const plan=copies?.schedule,latest=plan?.latest??copies?.items.find(b=>b.state==='active')?.created_at,broken=!!plan?.failed&&(!latest||new Date(plan.failed)>new Date(latest)),asleep=!!plan?.checked&&Date.now()-Date.parse(plan.checked)>9e5;
  const title=!copies?'Backups and how long we keep things':latest?'Last backup: '+exact(latest)+'.':plan?'There is no backup yet.':'There is no backup plan yet.';
  return <SettingPage go={go} title={title} lead={!copies?undefined:plan?broken?'The newest try did not work.':plan.overdue?'The next one is late.':plan.due?'The next one is '+(new Date(plan.due).toDateString()===new Date().toDateString()?'at '+when(plan.due):when(plan.due,true).replace('Tomorrow','tomorrow'))+'.':'The first one comes soon.':'Pick how often, in the first sentence.'}>
    <Feedback error={rules.error||failed}/>
    {broken&&<Strip icon={TriangleAlert} tone="error"><p className="m-0"><strong>The backup of {exact(plan!.failed!)} did not work.</strong> Ask the person who runs the backups to look at the disk.</p></Strip>}
    {plan&&(!plan.checked||asleep)&&!broken&&<Strip icon={TriangleAlert}><p className="m-0"><strong>{plan.checked?'The backup program does not answer.':'The backup program did not start yet.'}</strong> {plan.checked?'We heard from it '+exact(plan.checked)+'.':'Somebody must start it on the server. Then the first backup comes.'}</p></Strip>}
    {rules.data&&copies&&<Rules key={rules.data.revision} base={base} now={rules.data} reload={async()=>{await Promise.all([rules.reload(),load(0)]);}} copies={copies} load={load} page={page}/>}</SettingPage>;
}

function Rules({base,now,reload,copies,load,page}:{base:string;now:Policy;reload:()=>Promise<void>;copies:BackupReview;load:(page?:number,edit?:object)=>Promise<void>;page:number}){
  const [draft,change]=useState(now),a=useAction(),dirty=!same(now,draft);
  const age=(label:string,key:Age,never='never')=><Pick who label={label} value={String(draft[key]??'')} change={v=>change({...draft,[key]:Number(v)||null})}><option value="">{never}</option>{ages.map(([n,words])=><option key={n} value={n}>after {words}</option>)}</Pick>;
  return <><Sheet label="The rules"><form className="m-0 flex flex-col gap-4 py-1" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await api(base+'retention/save',draft);await reload();changed();});}}>
      <div className="flex flex-col gap-3 text-ask leading-[1.9] sm:text-band sm:leading-[1.7]"><p className="m-0">Make a backup <Pick who label="How often we make a backup" value={String(draft.capture_hours??'')} change={v=>change({...draft,capture_hours:Number(v)||null})}><option value="">only by hand</option><option value="6">every 6 hours</option><option value="12">every 12 hours</option><option value="24">every day</option><option value="168">every week</option></Pick>.
          Always keep the last <Pick who label="How many backups we always keep" value={String(draft.backup_keep??1)} change={v=>change({...draft,backup_keep:Number(v)})}>{Array.from({length:50},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</Pick>. Older ones can go {age('When an old backup can go','backup_days')}.</p>
        <p className="m-0">When a request is closed, its files can go {age('When files can go','file_days')} and its messages {age('When messages can go','message_days')}.</p>
        <p className="m-0">A request that nobody sent can go {age('When a request that nobody sent can go','draft_days')}.</p></div>
      <p className="m-0 text-muted">Nothing goes away by itself. You look at the list first, and then you say yes.</p>
      {dirty&&<div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Button type="submit" color="primary" disabled={a.busy}>Save the rules</Button><Button variant="ghost" onClick={()=>change(now)}>Cancel</Button>{copies.items.some(b=>b.approved)&&<span className="text-muted">Then you must say yes again for the old backups.</span>}</div>}</form>{a.notice}</Sheet>
    <div className="grid items-start gap-4 lg:grid-cols-2"><Ready base={base} now={now} dirty={dirty}/><Never base={base}/></div><Copies data={copies} page={page} load={load} locked={dirty}/></>;
}

// The list is made new each time. The server deletes only exactly the things on this list.
function Ready({base,now,dirty}:{base:string;now:Policy;dirty:boolean}){
  const [list,setList]=useState<Preview>(),[sure,setSure]=useState(false),a=useAction(),rules=!!(now.draft_days||now.file_days||now.message_days),total=list?list.messages.length+list.files.length+list.drafts:0;
  const look=async()=>{setSure(false);setList(undefined);setList(await api<Preview>(base+'retention/preview',{revision:now.revision}));};
  const remove=()=>void a.act(async()=>{try{await api(base+'retention/apply',{revision:now.revision,token:list!.token,confirm:true});changed();return 'They are gone. Look again, there can be more.';}finally{setList(undefined);setSure(false);}});
  return <Sheet title="Ready to delete" id="ready-to-delete" lead={!rules?'With the rules of now, we keep everything.':list?undefined:'Look at what is old enough. This does not delete anything.'}>
    {list&&(total?<><Rows>{list.messages.length>0&&<RowItem title={'Messages of '+count(list.messages.length,'closed request')} detail={<Numbers list={list.messages.map(m=>m.run)}/>}/>}
        {list.files.length>0&&<RowItem title={count(list.files.length,'file')+' of closed requests'} detail={<Numbers list={list.files.map(f=>f.run)}/>}/>}
        {list.drafts>0&&<RowItem title={count(list.drafts,'request')+' that nobody sent'} detail="Only the owner could see them."/>}</Rows>
      <p className="m-0 text-sm text-muted">The list “Who changed what” stays. Old backups still have these things.{list.protectedFiles?' '+count(list.protectedFiles,'file')+' must stay, so we left '+(list.protectedFiles===1?'it':'them')+' out.':''}</p>
      <label className={tick}><Checkbox color="primary" checked={sure} disabled={a.busy} onChange={e=>setSure(e.target.checked)}/>I looked at the list. Delete all of it. I cannot get it back.</label>
      <div className="flex flex-wrap gap-2"><Button color="error" disabled={!sure||a.busy||dirty} onClick={remove}>Delete them now</Button><Button variant="ghost" onClick={()=>setList(undefined)}>Cancel</Button></div></>:<p role="status" className="m-0">Nothing is old enough now.</p>)}
    {rules&&!total&&<Button variant="outline" className="self-start" disabled={a.busy||dirty} onClick={()=>void a.act(look)}>{list?'Look again':'Look at the list'}</Button>}{a.notice}</Sheet>;
}
const Numbers=({list}:{list:string[]})=><>{[...new Set(list)].slice(0,6).map(id=>id.slice(0,8)).join(', ')}{new Set(list).size>6&&' and '+(new Set(list).size-6)+' others'}</>;

function Never({base}:{base:string}){
  const [run,setRun]=useState(''),[found,setFound]=useState<{run:string;revision:number;hold:boolean}>(),a=useAction();
  const ask=async(body:object,id:string)=>setFound(await api<{run:string;revision:number;hold:boolean}>(base+'retention/hold',{run:id,...body}));
  return <Sheet title="Never delete these" id="never-delete" lead="For example, when a lawyer needs the messages of one request."><form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();void a.act(async()=>{setFound(undefined);await ask({},run.trim().replace(/^number\s+/i,''));});}}>
      <label className={field+wide}>Number of the request<Input required value={run} onChange={e=>{setRun(e.target.value);setFound(undefined);}}/></label><Button type="submit" variant="outline" disabled={!run.trim()||a.busy}>Look it up</Button></form>
    {found&&<div role="status" className="flex flex-wrap items-center gap-3"><span className="min-w-0 flex-1">{found.hold?'We keep the messages of this request, always.':'The normal rule is for this request.'}</span><Button color={found.hold?undefined:'primary'} variant={found.hold?'outline':'solid'} disabled={a.busy} onClick={()=>void a.act(()=>ask({revision:found.revision,hold:!found.hold},found.run))}>{found.hold?'Let it go':'Never delete it'}</Button></div>}
    <p className="m-0 text-sm text-muted">The number is on the request page and in “All requests”. To keep one file, open “Files”. To keep a backup, use the list below.</p>{a.notice}</Sheet>;
}

function state(b:BackupItem):[string,Tone]{
  if(b.state==='removed')return ['Deleted','neutral'];
  if(b.state==='retiring')return ['We delete it now','warning'];
  return b.held?['Never delete','primary']:b.approved?['You said yes to delete','warning']:b.protected?['We always keep it','primary']:b.eligible?['Old enough to delete','neutral']:['Kept','primary'];
}
function Copies({data,page,load,locked}:{data:BackupReview;page:number;load:(page?:number,edit?:object)=>Promise<void>;locked:boolean}){
  const [sure,setSure]=useState(''),a=useAction(),off=a.busy||locked;
  const act=(b:BackupItem,action:string)=>void a.act(async()=>{await load(page,{id:b.id,revision:b.revision,policyRevision:data.revision,action,confirm:action==='approve'});setSure('');changed();});
  return <Sheet title="Backups" id="backups">{!data.items.length&&<p className="m-0 text-muted">There are no backups here yet.</p>}{locked&&data.items.length>0&&<p className="m-0 text-muted">Save the rules first. Then you can change a backup.</p>}<Rows>{data.items.map(b=>{const [label,tone]=state(b),name=when(b.created_at,true);return <RowItem key={b.id} shape={<Shape noun="thing"><Archive/></Shape>} title={name} detail={'Number '+b.id.slice(0,8)}
      below={sure===b.id&&<div className="flex flex-wrap items-center gap-3 rounded-2xl bg-alarm p-4"><span className="min-w-0 flex-[1_1_14rem]">Delete this backup? You cannot get it back.</span><Button color="error" disabled={off} onClick={()=>act(b,'approve')}>Yes, delete it</Button><Button variant="ghost" onClick={()=>setSure('')}>Cancel</Button></div>}>
      <Tag tone={tone}>{label}</Tag>{b.state==='active'&&<><Button variant="outline" size="sm" disabled={off} aria-label={(b.held?'Let the backup go: ':'Never delete the backup: ')+name} onClick={()=>act(b,b.held?'release':'hold')}>{b.held?'Let it go':'Never delete'}</Button>
        {b.approved?<Button variant="outline" size="sm" disabled={off} aria-label={'Do not delete the backup: '+name} onClick={()=>act(b,'cancel')}>Do not delete it</Button>:b.eligible&&sure!==b.id&&<Button variant="ghost" size="sm" color="error" disabled={off} aria-label={'Delete the backup: '+name} onClick={()=>setSure(b.id)}>Delete</Button>}</>}</RowItem>;})}</Rows>
    {data.items.some(b=>b.approved)&&<p className="m-0 text-sm text-muted">The backup program deletes them the next time it runs.</p>}<Turns page={page} more={data.more} disabled={off} label="More backups" turn={n=>void a.act(()=>load(n))}/>{a.notice}</Sheet>;
}
