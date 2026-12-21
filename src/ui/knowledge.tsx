import {Button,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {ArrowLeft,ChevronRight} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import type {Article as Guide} from '../support.ts';
import {LinkButton,Section} from './parts.tsx';

const few=5;
export function useGuides(all:Guide[]){
  const [term,search]=useState(''),[about,pick]=useState(''),[open,more]=useState(false);
  const found=all.filter(a=>(!about||a.category===about)&&[a.title,a.category,a.body].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  return {all,found,term,search,about,pick,open,more,subjects:[...new Set(all.map(a=>a.category))]};
}
export function GuideLinks({guides:g}:{guides:ReturnType<typeof useGuides>}){
  if(!g.all.length)return null;
  const shown=g.term||g.about||g.open?g.found:g.found.slice(0,few);
  return <section aria-labelledby="guides" className="min-w-0"><Section id="guides" title={!g.term?'Maybe this helps':g.found.length===1?'1 guide':g.found.length+' guides'}/>
    {g.subjects.length>1&&(g.open||g.term||g.about)&&<ToggleGroup className="mt-3 flex-wrap" size="sm" aria-label="Subject" value={[g.about]} onValueChange={([v])=>g.pick(String(v??''))}>{['',...g.subjects].map(s=><ToggleGroupItem key={s} value={s}>{s||'All'}</ToggleGroupItem>)}</ToggleGroup>}
    {g.found.length?<ul className="m-0 mt-2 list-none p-0">{shown.map((a,i)=><li key={a.id} className={i?'border-t border-base-300':''}><a href={'#article-'+a.id} className="flex min-h-13 items-center justify-between gap-4 py-2 font-medium text-base-content no-underline hover:underline"><span className="min-w-0 wrap-anywhere">{a.title}</span><ChevronRight size={18} className="flex-none text-muted" aria-hidden="true"/></a></li>)}</ul>:
      <div role="status" className="mt-3 flex flex-wrap items-center gap-4"><span className="text-muted">No guide has these words. You can ask us.</span><Button variant="outline" onClick={()=>{g.search('');g.pick('');}}>Show all guides</Button></div>}
    {shown.length<g.found.length&&<Button variant="link" color="primary" className="px-0" onClick={()=>g.more(true)}>All guides, {g.found.length}</Button>}</section>;
}
// A link back to the page before. It is the first thing on each inner page.
export const BackTo=({href='#',children='Back to the first page'}:{href?:string;children?:ReactNode})=><LinkButton href={href} variant="ghost" className="-ml-3 self-start"><ArrowLeft size={18}/>{children}</LinkButton>;
export function Article({a,all}:{a:Guide;all:Guide[]}){
  const more=all.filter(g=>g.category===a.category&&g.id!==a.id).slice(0,5);
  return <main className="flex flex-1 flex-col gap-5 px-page"><BackTo/>
    <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <article className="flex min-w-0 flex-col gap-4 rounded-2xl border border-base-300 bg-base-100 p-panel md:px-10 md:py-9"><p className="m-0 text-muted">{a.category}</p><h1 id="support-title" tabIndex={-1} className="m-0 max-w-[24ch] text-title font-bold text-balance wrap-anywhere">{a.title}</h1><p className="m-0 max-w-prose text-lg whitespace-pre-wrap wrap-anywhere">{a.body}</p></article>
      <aside className="flex min-w-0 flex-col gap-5">
        {more.length>0&&<section aria-labelledby="more-guides" className="flex flex-col gap-2 rounded-2xl border border-base-300 bg-base-100 p-panel"><Section id="more-guides" title={'More about '+a.category}/>
          <ul className="m-0 flex list-none flex-col p-0">{more.map(g=><li key={g.id} className="border-b border-base-300 last:border-0"><a href={'#article-'+g.id} className="flex min-h-12 items-center justify-between gap-3 py-2 text-base-content no-underline hover:underline"><span className="min-w-0 wrap-anywhere">{g.title}</span><ChevronRight size={18} className="flex-none text-muted" aria-hidden="true"/></a></li>)}</ul></section>}
        <section aria-labelledby="no-help" className="flex flex-col items-start gap-3 rounded-2xl bg-primary/10 p-panel"><Section id="no-help" title="Does this not help?"/><p className="m-0">Pick a topic on the first page and tell us what is wrong. We answer you on this site.</p><LinkButton href="#" color="primary">Ask us</LinkButton></section>
      </aside></div></main>;
}
