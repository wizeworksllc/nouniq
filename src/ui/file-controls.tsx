import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,time,useAction,useResource,Feedback} from './common.tsx';

type FileInfo={closed:boolean;id:string;digest:string;content_type:string;size:number;added_at:string;quarantined:boolean;hold:boolean;control_revision:number};

export function FileControls({base}:{base:string}){
  const [run,set]=useState(''),[files,list]=useState<FileInfo[]>(),a=useAction();
  const [open,toggle]=useState(false),[page,changePage]=useState(0);
  const {data,error,reload}=useResource<{scanner:boolean;more:boolean;items:{run:string;blocked:number;held:number}[]}>(
    open?base+'files/restricted?page='+page:null);
  async function lookup(id:string){
    set(id);list(undefined);
    list(await api<FileInfo[]>(base+'files/control',{run:id}));
  }
  return <Collapse onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>Attachment controls</CollapseTitle><CollapseContent>
    <Feedback error={error}/>
    {data&&<section aria-label="Restricted attachments">
      <h3>Quarantine and retention holds</h3>
      <p>{data.scanner?'Downloads require a clean response from the configured scanner.':'No download scanner configured. Upload checks cover file type and selected PDF markers.'}</p>
      {!data.items.length&&<p>No restricted attachments on this page.</p>}
      {data.items.map(item=><div className="buttons" key={item.run}>
        <Button variant="link" disabled={a.busy} onClick={()=>void a.act(()=>lookup(item.run))}>Review request {item.run.slice(0,8)}</Button>
        <span>{item.blocked} blocked / {item.held} held</span>
      </div>)}
      <div className="buttons">
        {page>0&&<Button variant="outline" onClick={()=>changePage(page-1)}>Previous requests</Button>}
        {data.more&&<Button variant="outline" onClick={()=>changePage(page+1)}>More requests</Button>}
        <Button variant="outline" onClick={()=>void reload()}>Refresh restrictions</Button>
      </div>
    </section>}
    <p>Look up a request by its full ID. This view shows file fingerprints and access controls. Opening a file still requires access to the request.</p>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
      await lookup(run.trim());
    });}}>
      <label>Request ID for file review<Input required disabled={a.busy} value={run} onChange={e=>{set(e.target.value);list(undefined);}}/></label>
      <Button type="submit" disabled={a.busy}>Look up attachments</Button>
    </form>{a.notice}
    {files?.length===0&&<p>No matching files.</p>}
    {files?.map(f=><FileControl key={run+f.id} file={f} dispose={reason=>a.act(async()=>{
      await api(base+'files/dispose',{run:run.trim(),id:f.id,revision:f.control_revision,digest:f.digest,reason,confirm:true});
      await lookup(run.trim());await reload();return 'Attachment permanently removed from this request.';
    })} apply={async(action,reason)=>{
      list(await api<FileInfo[]>(base+'files/control',{run:run.trim(),id:f.id,revision:f.control_revision,action,reason}));
      await reload();
    }}/>)}
  </CollapseContent></Collapse>;
}
function FileControl({file:f,apply,dispose}:{file:FileInfo;dispose:(reason:string)=>Promise<void>;apply:(action:string,reason:string)=>Promise<void>}){
  const [action,choose]=useState(''),[reason,explain]=useState(''),[confirmed,confirm]=useState(false),a=useAction();
  return <form className="intake-form" onSubmit={e=>{e.preventDefault();void a.act(async()=>{
    if(action==='dispose'){if(confirmed&&reason)await dispose(reason);return;}
    await apply(action,reason);choose('');explain('');return 'Attachment controls updated.';
  });}}>
    <h3>{f.content_type} - {Math.ceil(f.size/1024)} KiB</h3>
    <p>{time(f.added_at)} / {f.quarantined?'Downloads blocked':'Available to participants'} / {f.hold?'Retention hold':'No hold'}</p>
    <small style={{overflowWrap:'anywhere'}}>SHA-256 {f.digest}</small>
    <label>File action<NativeSelect required value={action} onChange={e=>{choose(e.target.value);confirm(false);explain('');}}>
      <option value="">Choose an action</option>
      {f.quarantined?<option value="release">Release after verification</option>:<option value="quarantine">Block downloads</option>}
      {f.hold?<option value="unhold">Remove retention hold</option>:<option value="hold">Prevent deletion</option>}
      {f.closed&&!f.hold&&<option value="dispose">Permanently remove attachment</option>}
    </NativeSelect></label>
    {action==='dispose'?<>
      <label>Disposal reason<NativeSelect value={reason} required onChange={e=>{explain(e.target.value);confirm(false);}}>
        <option value="">Choose a reason</option><option value="expired">Retention period ended</option>
        <option value="mistake">Incorrect attachment</option><option value="privacy">Approved privacy request</option>
      </NativeSelect></label>
      <p>This removes the file and its name from the live request. An audit entry and fingerprints remain. Backups and existing downloads are unaffected.</p>
      <label><Checkbox checked={confirmed} disabled={!reason} onChange={e=>confirm(e.target.checked)}/>I verified this fingerprint and understand removal cannot be undone</label>
      <Button color="error" type="submit" disabled={a.busy||!reason||!confirmed}>Permanently remove file</Button>
    </>:<>
      <label>Reason for file action<Input required maxLength={300} value={reason} onChange={e=>explain(e.target.value)}/></label>
      <Button type="submit" disabled={a.busy||!action||!reason.trim()}>Apply file action</Button>
    </>}{a.notice}
  </form>;
}
