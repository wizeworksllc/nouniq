import { Button, Collapse, CollapseContent, CollapseTitle, Input } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {api,time,useAction} from './common.tsx';
type Entry={seq:string;occurred_at:string;event:string;actor:string;name:string|null;authority:string;definition:string;revision:number;run:string|null;node:string|null;cause:string};
type Page={rows:Entry[];next:string|null};
export function AuditHistory({base}:{base:string}){
  const [text,setText]=useState(''),[query,setQuery]=useState(''),[page,setPage]=useState<Page>(),[cursor,setCursor]=useState<string|null>(null);
  const action=useAction();
  async function find(search:string,before:string|null){
    const result=await api<Page>(base+'audit/search',{search,before,exportPage:false});
    setQuery(search);setCursor(before);setPage(result);
  }
  async function download(){
    const first=page?.rows[0];if(!first)return;
    // Anchor the export to the displayed page even if newer events have arrived.
    const before=(BigInt(first.seq)+1n).toString();
    const result=await api<Page>(base+'audit/search',{search:query,before,exportPage:true});
    const url=URL.createObjectURL(new Blob([JSON.stringify(result.rows,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='nouniq-audit-'+first.seq+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="data-panel"><h2>Audit history</h2><form className="intake-form" onSubmit={e=>{e.preventDefault();void action.act(()=>find(text.trim(),null));}}>
    <label>Search audit events<Input value={text} maxLength={180} placeholder="Workflow, event, person or request ID" onChange={e=>setText(e.target.value)}/></label>
    <Button type="submit" disabled={action.busy}>Search history</Button></form>{action.notice}
    {page && <><p>{page.rows.length} events on this page</p>{page.rows.map(e=><Collapse ghost key={e.seq}><CollapseTitle>{time(e.occurred_at)} · {e.event} · {e.definition}</CollapseTitle><CollapseContent>
      <p>{e.name??e.actor} · {e.authority} · Version {e.revision}</p><p>{e.run} {e.node}</p><p>{e.cause}</p></CollapseContent></Collapse>)}
      <div className="buttons"><Button disabled={!page.rows.length||action.busy} onClick={()=>void action.act(download)}>Export page as JSON</Button>
      {page.next && <Button disabled={action.busy} onClick={()=>void action.act(()=>find(query,page.next))}>Older events</Button>}
      {cursor && <Button disabled={action.busy} onClick={()=>void action.act(()=>find(query,null))}>Back to newest</Button>}</div></>}</section>;
}
