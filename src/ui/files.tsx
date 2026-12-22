import { Button, FileInput } from '@wizeworks/silicaui-react';
import { useState, useRef } from 'react';
import {field} from './parts.tsx';
import { api, Feedback, useAction, useResource } from './common.tsx';

export type PickedFile = { id:string; file:File };
const accept='.txt,.pdf,.png,.jpg,.jpeg';
export function FilePicker({change,multiple=false,disabled=false,keepOnInvalid=false}:{change:(files:PickedFile[])=>void;multiple?:boolean;disabled?:boolean;keepOnInvalid?:boolean}) {
  const [error,setError]=useState('');
  return <><label className={field}>{multiple?'Add photos or files':'Pick a file'}
    <FileInput disabled={disabled} multiple={multiple} accept={accept} onChange={e=>{
      const files=Array.from(e.target.files ?? []);
      if (files.length>10 || files.some(f=>!f.size || f.size>10485760)) {
        setError('Pick up to ten files. Each file can be up to 10 MB, and it cannot be empty.'); if (!keepOnInvalid) change([]);e.target.value='';return;
      }
      // All files of a new request go to the server in one message.
      if(files.reduce((n,f)=>n+f.size,0)>10485760){
        setError('These files are too big together. Pick up to 10 MB now. You can add more after you send this.');if(!keepOnInvalid)change([]);e.target.value='';return;
      }
      setError('');change(files.map(file=>({file,id:crypto.randomUUID()})));
    }}/></label><small className="text-sm text-muted">Text, PDF, PNG or JPEG. Up to 10 MB{multiple?' together':''}.</small><Feedback error={error}/></>;
}
export async function encodeFile({id,file}:PickedFile) {
  const data=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(Error('The file could not be read.'));
    reader.readAsDataURL(file);
  });
  return {id,name:file.name,data};
}
export const fileSize=(bytes:number)=>bytes<1048576?Math.ceil(bytes/1024)+' KB':(bytes/1048576).toFixed(1)+' MB';
type FileProps={base:string;run:string;role:'initiator'|'provider'|'manager';closed?:boolean};
export function Attachments(props:FileProps) {
  const [expanded,setExpanded]=useState(false);
  return <section className="files"><Button color="primary" variant="link" aria-expanded={expanded}
    onClick={()=>setExpanded(!expanded)}>{expanded?'Hide the files':'Files'}</Button>
    {expanded && <FileList {...props}/>}</section>;
}
export function FileList({base,run,role,closed}:FileProps) {
  const path=base+'files/'+run+'/'+role;
  const {data,error,reload}=useResource<{id:string;name:string;size:number;quarantined:boolean}[]>(path,true);
  const [selected,setSelected]=useState<PickedFile[]>([]);
  const form=useRef<HTMLFormElement>(null);
  const action=useAction();
  return <><Feedback error={error}/>{data?.length===0 && <p>No files yet.</p>}
    <ul>{data?.map(f=><li key={f.id}>{f.quarantined?<strong>{f.name}. We look at this file first.</strong>:<a href={path+'/'+f.id} download>{f.name}</a>} <span className="text-muted">{fileSize(f.size)}</span></li>)}</ul>
    {!closed && data && data.length<10 && <form ref={form} onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      if (!selected.length) return;
      await api(base+'files/add',{run,role,file:await encodeFile(selected[0])});
      form.current?.reset();setSelected([]);await reload();return 'The file is added.';
    });}}><FilePicker change={setSelected} disabled={action.busy}/>
    <Button type="submit" color="primary" disabled={!selected.length || action.busy}>Add the file</Button></form>}{action.notice}</>;
}
