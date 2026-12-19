import { Button, FileInput } from '@wizeworks/silicaui-react';
import { useState, useRef } from 'react';
import { api, Feedback, useAction, useResource } from './common.tsx';

export type PickedFile = { id:string; file:File };
const accept='.txt,.pdf,.png,.jpg,.jpeg';
export function FilePicker({change,multiple=false,disabled=false,keepOnInvalid=false}:{change:(files:PickedFile[])=>void;multiple?:boolean;disabled?:boolean;keepOnInvalid?:boolean}) {
  const [error,setError]=useState('');
  return <><label>{multiple?'Attach files (optional)':'Choose a file'}
    <FileInput disabled={disabled} multiple={multiple} accept={accept} onChange={e=>{
      const files=Array.from(e.target.files ?? []);
      if (files.length>5 || files.some(f=>!f.size || f.size>2097152)) {
        setError('Choose up to five nonempty files, each 2 MiB or smaller.'); if (!keepOnInvalid) change([]);e.target.value='';return;
      }
      setError('');change(files.map(file=>({file,id:crypto.randomUUID()})));
    }}/></label><small>Text, PDF, PNG or JPEG · 2 MiB per file</small><Feedback error={error}/></>;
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
type FileProps={base:string;run:string;role:'initiator'|'provider'|'manager';closed?:boolean};
export function Attachments(props:FileProps) {
  const [expanded,setExpanded]=useState(false);
  return <section className="files"><Button color="primary" variant="link" aria-expanded={expanded}
    onClick={()=>setExpanded(!expanded)}>{expanded?'Hide attachments':'Attachments'}</Button>
    {expanded && <FileList {...props}/>}</section>;
}
function FileList({base,run,role,closed}:FileProps) {
  const path=base+'files/'+run+'/'+role;
  const {data,error,reload}=useResource<{id:string;name:string;size:number;quarantined:boolean}[]>(path,true);
  const [selected,setSelected]=useState<PickedFile[]>([]);
  const form=useRef<HTMLFormElement>(null);
  const action=useAction();
  return <><Feedback error={error}/>{data?.length===0 && <p>No attachments yet.</p>}
    <ul>{data?.map(f=><li key={f.id}>{f.quarantined?<strong>{f.name} - Quarantined</strong>:<a href={path+'/'+f.id} download>{f.name}</a>} · {Math.ceil(f.size/1024)} KiB</li>)}</ul>
    {!closed && data && data.length<5 && <form ref={form} onSubmit={e=>{e.preventDefault();void action.act(async()=>{
      if (!selected.length) return;
      await api(base+'files/add',{run,role,file:await encodeFile(selected[0])});
      form.current?.reset();setSelected([]);await reload();return 'File attached.';
    });}}><FilePicker change={setSelected} disabled={action.busy}/>
    <Button type="submit" color="primary" disabled={!selected.length || action.busy}>Attach file</Button></form>}{action.notice}</>;
}
