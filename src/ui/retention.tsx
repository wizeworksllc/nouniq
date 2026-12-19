import {Input,Button,Checkbox,Collapse,CollapseContent,CollapseTitle,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {ReportData} from './display.tsx';
import type {BackupReview,BackupItem,Policy,Preview} from '../retention.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';

export function Retention({base}:{base:string}){
  const [open,setOpen]=useState(false);
  const {data,error,reload}=useResource<Policy>(open?base+'retention':null);
  return <Collapse onToggle={e=>setOpen(e.currentTarget.open)}><CollapseTitle>Retention controls</CollapseTitle>
    <CollapseContent><Feedback error={error}/>
      {open&&data&&<Editor key={data.revision} base={base} current={data} reload={reload}/>}
    </CollapseContent></Collapse>;
}

function Editor({base,current,reload}:{base:string;current:Policy;reload:()=>Promise<void>}){
  const [draft,change]=useState(current),[preview,setPreview]=useState<Preview>(),[confirmed,confirm]=useState(false);
  const {busy,notice,act}=useAction();
  const [run,select]=useState(''),[status,show]=useState<{revision:number;hold:boolean}>();
  const dirty=current.capture_hours!==draft.capture_hours||current.backup_days!==draft.backup_days||current.backup_keep!==draft.backup_keep||current.message_days!==draft.message_days||current.draft_days!==draft.draft_days||current.file_days!==draft.file_days;
  const revision=current.revision;
  function clear(){setPreview(undefined);confirm(false);}
  function period(label:string,field:'backup_days'|'message_days'|'draft_days'|'file_days'){
    return <label>{label}<NativeSelect value={draft[field]??''} disabled={busy} onChange={e=>{
      clear();change({...draft,[field]:Number(e.target.value)||null});
    }}><option value="">Keep indefinitely</option>
      {[30,90,180,365,730].map(n=><option key={n} value={n}>{n} days</option>)}</NativeSelect></label>;
  }
  return <div className="intake-form">
    <p>Save age limits to find eligible records. Review and confirm each cleanup before removal.</p>
    {period('Workspace drafts since last save','draft_days')}
    {period('Attachments since closure or later upload','file_days')}
    {period('Conversations since request closure','message_days')}
    <small>Cleanup replaces updates, handoff notes, questions and replies with a removal notice. Held conversations and requests with held files are excluded.</small>
    <label>Backup frequency<NativeSelect aria-label="Backup frequency" disabled={busy} value={draft.capture_hours??''}
      onChange={e=>{clear();change({...draft,capture_hours:Number(e.target.value)||null});}}>
      <option value="">Manual only</option><option value="6">Every 6 hours</option><option value="12">Every 12 hours</option>
      <option value="24">Daily</option><option value="168">Weekly</option></NativeSelect></label>
    <small>Scheduled capture requires a running backup operator for this workspace. Check its last check-in under Review backups. Cleanup always requires approval.</small>
    {period('Managed backups since capture','backup_days')}
    <label>Minimum recent backups to keep<NativeSelect disabled={busy} value={draft.backup_keep}
      onChange={e=>{clear();change({...draft,backup_keep:Number(e.target.value)});}}>
      {Array.from({length:50},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</NativeSelect></label>
    <small>Review backups separately below. Saving any policy change cancels pending backup approvals.</small>
    <small>Draft removal includes draft uploads. Set customer draft expiration separately under Public support portal.</small>
    <div className="buttons">
      <Button color="primary" disabled={busy||!dirty} onClick={()=>void act(async()=>{
        await api(base+'retention/save',draft);await reload();
      })}>Save retention policy</Button>
      <Button variant="outline" disabled={busy} onClick={()=>void act(async()=>{clear();change(current);await reload();})}>Reload retention policy</Button>
      <Button variant="outline" disabled={busy||dirty||(!current.draft_days&&!current.file_days&&!current.message_days)} onClick={()=>void act(async()=>{
        clear();setPreview(await api<Preview>(base+'retention/preview',{revision}));
      })}>Preview cleanup</Button>
    </div>
    <Collapse><CollapseTitle>Conversation holds</CollapseTitle><CollapseContent>
      <label>Request ID<Input disabled={busy} value={run} onChange={e=>{select(e.target.value.trim());show(undefined);}}/></label>
      <Button variant="outline" disabled={!run||busy} onClick={()=>void act(async()=>{
        show(undefined);show(await api<{revision:number;hold:boolean}>(base+'retention/hold',{run}));
      })}>Check hold</Button>
      {status&&<><p>{status.hold?'Conversation on hold':'No conversation hold'}</p>
        <Button disabled={busy} onClick={()=>void act(async()=>{
          clear();show(await api<{revision:number;hold:boolean}>(base+'retention/hold',{run,revision:status.revision,hold:!status.hold}));
        })}>{status.hold?'Release conversation hold':'Hold conversation'}</Button></>}
    </CollapseContent></Collapse>
    {preview&&<section aria-label="Cleanup preview">
      <h3>Cleanup preview</h3>
      <p>{preview.messages.length} {preview.messages.length===1?'conversation':'conversations'} from closed requests.</p>
      <p>{preview.drafts} private {preview.drafts===1?'draft':'drafts'} and {preview.files.length} {preview.files.length===1?'file':'files'} from closed requests in this batch.</p>
      {preview.protectedFiles>0&&<p>{preview.protectedFiles} held or quarantined {preview.protectedFiles===1?'file was':'files were'} excluded.</p>}
      <small>Each batch covers up to 100 drafts, 50 conversations and 50 files, oldest first. Draft contents and owners stay private.</small>
      {preview.files.length>0&&<ul>{preview.files.map(f=><li key={f.run+f.id}>Request {f.run} / File {f.id} / {f.age} days</li>)}</ul>}
      {preview.messages.length>0&&<ul>{preview.messages.map(m=><li key={m.run}>Request {m.run} / Updates {m.updates} / Handoff notes {m.notes} / Questions {m.questions}</li>)}</ul>}
      {preview.messages.length+preview.files.length+preview.drafts===0?<p>No eligible records.</p>:<>
        <p>Removal is permanent. Audit entries, backups and downloaded copies remain.</p>
        <label><Checkbox disabled={busy} checked={confirmed} onChange={e=>confirm(e.target.checked)}/>I reviewed this batch and authorize permanent removal</label>
        <Button color="error" disabled={busy||!confirmed} onClick={()=>void act(async()=>{
          try{
            await api(base+'retention/apply',{revision,token:preview.token,confirm:true});
            return 'Reviewed batch removed. Preview again to check for remaining records.';
          }finally{clear();}
        })}>Remove reviewed records</Button>
      </>}
    </section>}{notice}
    <Backups base={base} dirty={dirty||busy}/>
  </div>;
}

function Backups({base,dirty}:{base:string;dirty:boolean}){
  const [data,set]=useState<BackupReview>(),[page,move]=useState(0),[selected,choose]=useState('');
  const {busy,act,notice}=useAction();
  function query(index:number,item?:BackupItem,action?:string){
    void act(async()=>{
      choose('');
      const result=await api<BackupReview>(base+'retention/backups',{page:index,...(item&&{
        id:item.id,revision:item.revision,policyRevision:data?.revision,action,confirm:action==='approve'&&selected===item.id
      })});
      set(result);move(index);
    });
  }
  const locked=busy||dirty;
  return <section aria-label="Managed backups">
    <h3>Managed backups</h3>
    <p>Review private workspace copies. An operator runs cleanup after approval. External copies are outside this policy.</p>
    <Button variant="outline" disabled={locked} onClick={()=>query(0)}>{data?'Refresh backups':'Review backups'}</Button>
    {notice}
    {data&&<>
      <p>Workspace {data.tenant}</p>
      {data.schedule&&<section aria-label="Capture schedule">
        <h4>Every {data.schedule.hours} hours</h4>
        <p>{data.schedule.overdue?'Backup due now':'Next backup due '+new Date(data.schedule.due!).toLocaleString()}</p>
        <p>{data.schedule.checked?'Last operator check / '+new Date(data.schedule.checked).toLocaleString():'Waiting for the first operator check.'}</p>
        {data.schedule.failed&&<p role="alert">Capture failed at {new Date(data.schedule.failed).toLocaleString()}. Ask the operator to check storage and retry.</p>}
        {data.schedule.checked&&Date.now()-Date.parse(data.schedule.checked)>900000&&<p role="alert">The operator has not checked in for 15 minutes. Check the scheduler.</p>}
      </section>}
      {!data.items.length?<p>No managed backups on this page.</p>:
      <div className="report-table" tabIndex={0} role="region" aria-label="Backup inventory">
        <ReportData columns={['Captured','Status','Controls']} rows={data.items.map(b=>({
          key:b.id,cells:[<><time dateTime={b.created_at}>{new Date(b.created_at).toLocaleString()}</time><br/><small>{b.id}</small></>,
            b.state==='removed'?'Removed':b.state==='retiring'?'Removal started':b.held?'On hold':b.protected?'Protected minimum':
              b.approved?'Approved for removal':b.eligible?'Eligible for removal':'Retained',
            b.state==='active'?<div className="buttons">
              <Button variant="outline" disabled={locked} onClick={()=>query(page,b,b.held?'release':'hold')}>{b.held?'Release backup':'Hold backup'}</Button>
              {b.approved?<Button disabled={locked} onClick={()=>query(page,b,'cancel')}>Cancel approval</Button>:
                b.eligible&&<><label><Checkbox disabled={locked} checked={selected===b.id} onChange={e=>choose(e.target.checked?b.id:'')}/>Authorize permanent deletion of this copy</label>
                <Button color="error" disabled={locked||selected!==b.id} onClick={()=>query(page,b,'approve')}>Approve removal</Button></>}
            </div>:'Closed']
        }))}/>
      </div>}
      {(page>0||data.more)&&<div className="buttons">
        <Button disabled={locked||!page} onClick={()=>query(page-1)}>Previous backups</Button>
        <Button disabled={locked||!data.more} onClick={()=>query(page+1)}>Next backups</Button>
      </div>}
    </>}
  </section>;
}
