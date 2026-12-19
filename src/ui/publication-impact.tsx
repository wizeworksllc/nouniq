import { Button } from '@wizeworks/silicaui-react';
import { useEffect, useRef } from 'react';
import type { PublicationImpact } from '../kernel.ts';
import { Feedback, useResource } from './common.tsx';

export function ImpactReview({base,title,revision,close,onConflict}:{base:string;title:string;revision:number;close:()=>void;onConflict:()=>void}) {
  const params=new URLSearchParams({definition:title,revision:String(revision)});
  const {data,error,reload}=useResource<PublicationImpact>(base+'publication-impact?'+params);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  return <section className="data-panel" aria-labelledby="impact-title">
    <div className="panel-title"><h2 id="impact-title" ref={heading} tabIndex={-1}>Publication impact</h2>
      <Button variant="ghost" onClick={close}>Close review</Button></div>
    {error==='Stale draft revision'
      ? <><p role="alert">A newer draft revision is available.</p><Button variant="outline" onClick={onConflict}>Compare drafts</Button></>
      : <Feedback error={error}/>}
    {!data && !error && <p role="status">Checking saved revision {revision}…</p>}
    {data && !error && <>
      <p>{data.published===null?'Publishing would add '+title+' to the service catalog as version '+revision+'.':
        data.published===revision?'Version '+revision+' is already published.':
        'Version '+revision+' would replace version '+data.published+' for new requests.'}</p>
      <p>When no team is selected, the publishing administrator owns the service. Missing hours default to anytime intake with fulfillment by arrangement. The default review is in 90 days.</p>
      <h3>Catalog access</h3>
      <p>{data.eligible} eligible · {data.gaining} gaining access · {data.losing} losing access</p>
      <small>Based on current workspace requesters and the approvers assigned in this revision.</small>
      <h3>Open runs</h3>
      {data.openVersions.length?<><p>These runs continue on the version they started with.</p>
        <ul>{data.openVersions.map(v=><li key={v.version}>Version {v.version} · {v.runs} open {v.runs===1?'run':'runs'}</li>)}</ul></>:
        <p>This workflow has no open runs.</p>}
    </>}
    <Button variant="link" color="primary" onClick={()=>void reload()}>Refresh impact</Button>
  </section>;
}
