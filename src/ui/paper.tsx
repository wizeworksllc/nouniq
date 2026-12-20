import {Button,Outline,Table} from '@wizeworks/silicaui-react';
import {Printer} from 'lucide-react';
import {useEffect,type ReactNode} from 'react';
import {rulesDate} from '../company.ts';
import {LinkButton} from './parts.tsx';

// A page that people must be able to read: the short version first, then each part with a name.
export type Part={id:string;title:string;body:ReactNode};
export type Short={paint:string;title:string;detail:string};
const day=new Date(rulesDate+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});
export const Points=({children}:{children:ReactNode[]})=><ul className="m-0 flex list-disc flex-col gap-2 pl-5 marker:text-primary">{children.map((c,i)=><li key={i}>{c}</li>)}</ul>;
export function Grid({head,rows}:{head:string[];rows:ReactNode[][]}){
  return <Table stack="2xl" className="w-full"><thead><tr>{head.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=>j?<td key={j} data-label={head[j]} className="align-top @max-2xl:mx-0! @max-2xl:basis-full">{c}</td>:<th key={j} scope="row" className="text-left align-top font-semibold">{c}</th>)}</tr>)}</tbody></Table>;
}
export function Paper({title,lead,short,parts,dated=true}:{title:string;lead:string;short?:Short[];parts:Part[];dated?:boolean}){
  // The browser looks for #a-part before this page exists, so we go there again.
  useEffect(()=>{if(location.hash)document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();},[]);
  return <main>
    <section className="px-page pt-8 pb-8 md:pt-12 md:pb-10"><h1 className="m-0 max-w-[15ch] text-display font-bold text-balance">{title}</h1><p className="mt-5 mb-0 max-w-[46ch] text-lead text-muted">{lead}</p></section>
    {short&&<section aria-label="The short version" className="px-page pb-8 md:pb-10"><ul className={'m-0 grid list-none gap-3 p-0 sm:grid-cols-2 '+(short.length===3?'lg:grid-cols-3':'xl:grid-cols-4')}>{short.map(s=>
      <li key={s.title} className={'flex flex-col gap-1.5 rounded-box p-panel '+s.paint}><strong className="text-band">{s.title}</strong><span>{s.detail}</span></li>)}</ul></section>}
    <div className="grid items-start gap-x-16 gap-y-8 px-page pb-section lg:grid-cols-[minmax(0,1fr)_minmax(0,2.6fr)]">
      <div className="flex flex-col items-start gap-6 lg:sticky lg:top-8 print:hidden"><Outline aria-label="On this page" className="max-lg:hidden outline-none!" items={parts.map(p=>({id:p.id,label:p.title}))}/>
        {dated&&<p className="m-0 text-muted">Last change: <time dateTime={rulesDate}>{day}</time></p>}<Button variant="outline" onClick={()=>print()}><Printer aria-hidden="true"/>Print or save it</Button></div>
      <article className="flex min-w-0 flex-col gap-11 rounded-box bg-base-100 p-[clamp(1.375rem,4vw,3.5rem)] max-md:-mx-page max-md:rounded-none">
        {parts.map(p=><section key={p.id} aria-labelledby={p.id} className="flex flex-col gap-4 [&>p]:m-0 [&>p]:max-w-[68ch] [&>ul]:max-w-[66ch]"><h2 id={p.id} className="m-0 scroll-mt-6 text-sheet">{p.title}</h2>{p.body}</section>)}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-base-300 pt-6 print:hidden"><span className="text-muted">Is something not clear?</span><LinkButton href="/contact?topic=privacy" variant="outline">Talk to us</LinkButton></div></article></div></main>;
}
