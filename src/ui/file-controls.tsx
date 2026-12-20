import {Button,Checkbox,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {Paperclip} from 'lucide-react';
import {useState} from 'react';
import {api,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {field,RowItem,Rows,Shape,Sheet,Tag,tick,when} from './parts.tsx';
import {row,SettingPage,Turns,wide} from './setting-page.tsx';

type FileInfo={closed:boolean;id:string;digest:string;content_type:string;size:number;added_at:string;quarantined:boolean;hold:boolean;control_revision:number};
type Restricted={scanner:boolean;more:boolean;items:{run:string;blocked:number;held:number}[]};
// An administrator can stop, keep or delete a file here, but cannot read it.
export function FileControls({base,go}:{base:string;go:Go}){
  const [page,setPage]=useState(0),list=useResource<Restricted>(base+'files/restricted?page='+page),[run,setRun]=useState(''),[files,setFiles]=useState<FileInfo[]>(),a=useAction();
  const look=async(id:string)=>{setRun(id);setFiles(undefined);setFiles(await api<FileInfo[]>(base+'files/control',{run:id}));};
  return <SettingPage go={go} title="Files" lead={list.data&&(list.data.scanner?'A scanner looks at each file before somebody opens it.':'There is no virus scanner yet. We check only the kind of file.')}><Feedback error={list.error}/>
    {list.data&&<Sheet title="Files with a rule" id="restricted-files">{!list.data.items.length&&<p className="m-0 text-muted">No file is stopped or kept now.</p>}<Rows>{list.data.items.map(i=><RowItem key={i.run} shape={<Shape noun="thing"><Paperclip/></Shape>} title={'Request '+i.run.slice(0,8)} detail={[i.blocked&&i.blocked+' that nobody can open',i.held&&i.held+' that we never delete'].filter(Boolean).join(', ')} label={'Look at the files of request '+i.run.slice(0,8)} open={()=>void a.act(()=>look(i.run))}/>)}</Rows><Turns page={page} more={list.data.more} turn={setPage} label="More files"/></Sheet>}
    <Sheet title="Files of one request" id="files-of-one" lead="You see the kind and the size of each file. You do not see what is in it."><form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();void a.act(()=>look(run.trim()));}}><label className={field+wide}>Number of the request<Input required disabled={a.busy} value={run} onChange={e=>{setRun(e.target.value);setFiles(undefined);}}/></label><Button type="submit" variant="outline" disabled={a.busy||!run.trim()}>Look it up</Button></form>{a.notice}
      {files?.length===0&&<p role="status" className="m-0 text-muted">This request has no files.</p>}
      {files&&<Rows>{files.map(f=><OneFile key={f.id+f.control_revision} f={f} save={async(action,reason)=>{
        if(action==='dispose'){await api(base+'files/dispose',{run:run.trim(),id:f.id,revision:f.control_revision,digest:f.digest,reason,confirm:true});await look(run.trim());}
        else setFiles(await api<FileInfo[]>(base+'files/control',{run:run.trim(),id:f.id,revision:f.control_revision,action,reason}));
        await list.reload();changed();}}/>)}</Rows>}</Sheet></SettingPage>;
}
const sizeOf=(n:number)=>n<1048576?Math.ceil(n/1024)+' KB':Math.round(n/104857.6)/10+' MB';
function OneFile({f,save}:{f:FileInfo;save:(action:string,reason:string)=>Promise<void>}){
  const [action,pick]=useState(''),[reason,setReason]=useState(''),[sure,setSure]=useState(false),a=useAction(),gone=action==='dispose';
  const choose=(next:string)=>{pick(next);setReason('');setSure(false);},kind=f.content_type==='text/plain'?'Text':f.content_type.split('/').pop()!.toUpperCase();
  return <RowItem shape={<Shape noun="thing"><Paperclip/></Shape>} title={kind+' file, '+sizeOf(f.size)} detail={when(f.added_at,true)+'. Fingerprint '+f.digest.slice(0,16)+'…'}
    below={action&&<form className="m-0 flex flex-col gap-3 rounded-2xl bg-shell p-4" onSubmit={e=>{e.preventDefault();void a.act(async()=>{await save(action,reason);});}}>
      {gone?<label className={field}>Why?<NativeSelect required value={reason} onChange={e=>{setReason(e.target.value);setSure(false);}}><option value="">Pick one</option><option value="expired">It is old enough</option><option value="mistake">It is the wrong file</option><option value="privacy">Somebody asked us to delete it, and we may</option></NativeSelect></label>:
        <label className={field}>Why?<Input autoFocus required maxLength={300} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
      {gone&&<><p className="m-0 text-sm wrap-anywhere">The whole fingerprint: {f.digest}. The file and its name go away. Backups and copies that people saved stay.</p><label className={tick}><Checkbox color="primary" checked={sure} disabled={!reason} onChange={e=>setSure(e.target.checked)}/>This is the right file. I cannot get it back.</label></>}
      <div className="flex gap-2"><Button type="submit" color={gone?'error':'primary'} disabled={a.busy||!reason.trim()||gone&&!sure}>{gone?'Delete the file':'Save it'}</Button><Button variant="ghost" onClick={()=>choose('')}>Cancel</Button></div>{a.notice}</form>}>
    {f.quarantined&&<Tag tone="error">Nobody can open it</Tag>}{f.hold&&<Tag tone="primary">Never delete</Tag>}
    {!action&&<><Button variant="outline" size="sm" onClick={()=>choose(f.quarantined?'release':'quarantine')}>{f.quarantined?'It is safe':'Stop it'}</Button><Button variant="outline" size="sm" onClick={()=>choose(f.hold?'unhold':'hold')}>{f.hold?'Let it go':'Never delete'}</Button>
      {f.closed&&!f.hold&&<Button variant="ghost" size="sm" color="error" onClick={()=>choose('dispose')}>Delete</Button>}</>}</RowItem>;
}
