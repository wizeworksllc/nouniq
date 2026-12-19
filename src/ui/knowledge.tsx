import {Button,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {ArrowRight,BookOpen,ArrowLeft} from 'lucide-react';
import {useEffect,useState} from 'react';
import type {Article} from '../support.ts';

export function Knowledge({articles}:{articles:Article[]}){
  const [search,filter]=useState(''),[category,select]=useState(''),[hash,setHash]=useState(location.hash);
  useEffect(()=>{
    const update=()=>setHash(location.hash);
    window.addEventListener('hashchange',update);
    return ()=>window.removeEventListener('hashchange',update);
  },[]);
  useEffect(()=>{
    if(hash.startsWith('#article-'))document.getElementById('knowledge')?.scrollIntoView();
  },[hash]);
  if(!articles.length)return null;
  const article=articles.find(a=>'#article-'+a.id===hash);
  const visible=articles.filter(a=>(!category||a.category===category)&&
    (a.title+' '+a.category+' '+a.body).toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="knowledge stack" aria-label="Knowledge base" id="knowledge">
    {article?<article className="stack">
      <a href="#knowledge"><ArrowLeft size={16}/>All articles</a>
      <small>{article.category}</small><h2>{article.title}</h2><p className="copy">{article.body}</p>
      <a href="#contact-support">Still need help? Contact support <ArrowRight size={16}/></a>
    </article>:<>
      <h2><BookOpen size={23} aria-hidden="true"/>Knowledge base</h2>
      <div className="knowledge-tools">
        <SearchInput aria-label="Search articles" placeholder="Search articles" value={search} onValueChange={filter}/>
        <NativeSelect aria-label="Article category" value={category} onChange={e=>select(e.target.value)}>
          <option value="">All categories</option>
          {[...new Set(articles.map(a=>a.category))].map(c=><option key={c}>{c}</option>)}
        </NativeSelect>
      </div>
      {!visible.length?<div className="bar"><p role="status">No articles found.</p>
        <Button variant="outline" onClick={()=>{filter('');select('');}}>Clear filters</Button></div>:
        <div className="article-links">{visible.map(a=><a key={a.id} href={'#article-'+a.id}>
          <span><small>{a.category}</small>{a.title}</span><ArrowRight size={17}/></a>)}</div>}
    </>}
  </section>;
}
