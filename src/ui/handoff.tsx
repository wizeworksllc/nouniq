import { Button, Textarea } from '@wizeworks/silicaui-react';
import { useState } from 'react';
import { api, Empty, Feedback, time, useAction, useResource } from './common.tsx';

type Props={base:string;role:'provider'|'manager';run:string;node?:string;revision?:number};
type Entry={seq:string;event:string;occurred_at:string;instructions:string;author:string;body:string|null;
  previous_owner:string|null;new_owner:string|null;reason:string|null};

export function Handoff(props:Props) {
  const [open,setOpen]=useState(false);
  return <div className="handoff"><Button variant="outline" color="primary" aria-expanded={open}
    onClick={()=>setOpen(!open)}>{open?'Hide handoff':'View handoff'}</Button>
    {open && <Journal {...props}/>}</div>;
}

function Journal({base,role,run,node,revision}:Props) {
  const {data,error,reload}=useResource<Entry[]>(base+'handoff/'+role+'/'+run,true);
  return <section aria-label="Internal handoff" className="handoff-journal">
    <h3>Internal handoff</h3><p>Visible to workspace managers and the currently assigned provider.</p>
    <Feedback error={error}/>
    {!error && data && <>
      {data.length===0 ? <Empty>No internal notes or transfers yet.</Empty> : <ol className="timeline">
        {data.map(entry=><li key={entry.seq}>
          <strong>{entry.event==='source.diagnostics_attached'?'Monitoring diagnostics':entry.event==='task.team_changed'?entry.author+' routed '+(entry.previous_owner??'unassigned work')+' to '+entry.new_owner:entry.event==='task.reassigned'?(entry.previous_owner??'Unassigned')+' → '+entry.new_owner:entry.event==='task.claimed'?entry.author+' claimed the task':entry.event==='task.released'?'Task returned to the team queue':entry.author+' added a note'}</strong>
          <p>{entry.event==='source.diagnostics_attached' && entry.body
            ? <a href={entry.body} target="_blank" rel="noopener noreferrer">Open source diagnostics</a> : entry.body??entry.reason}</p>
          <small>{entry.event==='task.reassigned'?entry.author+' · ':''}{entry.instructions!==entry.reason&&entry.instructions+' · '}{time(entry.occurred_at)}</small>
        </li>)}
      </ol>}
    </>}
    {data && node && revision!==undefined && <div hidden={!!error}>
      <NoteForm key={node} {...{base,role,run,node,revision,reload}}/>
    </div>}
  </section>;
}

function NoteForm({base,role,run,node,revision,reload}:Required<Props>&{reload:()=>Promise<void>}) {
  const [body,setBody]=useState(''),[id,setId]=useState(()=>crypto.randomUUID());
  const [expected,setExpected]=useState(revision);
  const action=useAction();
  const changed=body.length>0 && expected!==revision;
  return <form onSubmit={e=>{
    e.preventDefault();
    void action.act(async()=>{
      await api(base+'handoff/note',{role,run,node,revision:expected,id,body});
      setBody('');setId(crypto.randomUUID());
      await reload();
      return 'Internal note saved.';
    });
  }}>
    <label>Internal note<Textarea maxLength={1000} required value={body} disabled={action.busy} onChange={e=>{
      if(!body) setExpected(revision);
      setBody(e.target.value);setId(crypto.randomUUID());
    }}/></label>
    {changed && <p role="alert">The assignment changed while you were writing.
      <Button type="button" variant="link" onClick={()=>setExpected(revision)}>Use current assignment</Button></p>}
    <Button type="submit" color="primary" disabled={action.busy || !body.trim() || changed}>Post internal note</Button>
    {action.notice}
  </form>;
}
