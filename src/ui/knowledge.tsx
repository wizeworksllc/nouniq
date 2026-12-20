import {Button,ToggleGroup,ToggleGroupItem} from '@wizeworks/silicaui-react';
import {ArrowLeft,ChevronRight} from 'lucide-react';
import {useState} from 'react';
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
export function Article({a}:{a:Guide}){
  return <main className="flex flex-1 flex-col gap-5 px-page pt-2"><LinkButton href="#" variant="ghost" className="-ml-3 self-start"><ArrowLeft size={18}/>Back to the first page</LinkButton><article className="flex max-w-prose flex-col gap-4"><p className="m-0 text-muted">{a.category}</p><h1 id="support-title" tabIndex={-1} className="m-0 text-title font-bold text-balance wrap-anywhere">{a.title}</h1><p className="m-0 text-lg whitespace-pre-wrap wrap-anywhere">{a.body}</p></article>
    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-base-300 pt-5"><span className="text-muted">Does this not help?</span><LinkButton href="#" color="primary">Ask us</LinkButton></div></main>;
}
