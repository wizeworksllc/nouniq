import {Button,SearchInput} from '@wizeworks/silicaui-react';
import {ChevronRight} from 'lucide-react';
import {GuideLinks,type useGuides} from './knowledge.tsx';
import {LinkButton,pictureFor,Section,sides,sinceDay} from './parts.tsx';
import {closed,News,Status,type Draft,type Site,type Ticket} from './support-parts.tsx';

type Guides=ReturnType<typeof useGuides>;
const page=(path:string)=>'#'+encodeURIComponent(path);
const started=(site:Site,drafts:Draft[],topic:string)=>drafts.some(d=>d.topic===topic&&d.form_revision===site.revision);

// The topics of the forms. A person who started one sees that it waits for them.
function Topics({site,drafts,rows}:{site:Site;drafts:Draft[];rows?:boolean}){
  return <ul className={'m-0 list-none p-0 '+(rows?'flex flex-col':'grid gap-3 sm:grid-cols-2')}>{site.forms.map(f=>{const {Icon}=pictureFor(f.topic,'general'),note=started(site,drafts,f.topic)?'You started this. Go on.':f.prompt;
    return <li key={f.topic} className={rows?'border-b border-base-300 last:border-0':''}><a href={page('ask/'+f.topic)} className={'flex h-full items-center gap-4 text-base-content no-underline '+(rows?'min-h-14 py-2.5 hover:underline':'min-h-21 rounded-2xl border border-base-300 bg-base-100 px-4.5 py-4 hover:border-line')}>
      <Icon size={rows?20:24} className="flex-none text-primary" aria-hidden="true"/><span className="min-w-0 flex-1 wrap-anywhere"><span className="block font-semibold">{f.topic}</span>{(!rows||note!==f.prompt)&&<span className="block text-sm text-muted">{note}</span>}</span>
      {!rows&&<ChevronRight size={18} className="flex-none text-muted" aria-hidden="true"/>}</a></li>;})}</ul>;
}

// The guides in groups, three of each group. The rest opens with the name of the group.
function Groups({guides:g}:{guides:Guides}){
  return <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-[repeat(auto-fit,minmax(min(18rem,100%),1fr))]">{g.subjects.map(s=>{const all=g.all.filter(a=>a.category===s),{Icon}=pictureFor(s,'general');
    return <li key={s} className="flex flex-col gap-3 rounded-2xl border border-base-300 bg-base-100 p-panel"><h3 className="m-0 flex items-center gap-3 text-lg font-semibold wrap-anywhere"><span className="flex size-10 flex-none items-center justify-center rounded-xl bg-primary/10"><Icon size={22} className="text-primary" aria-hidden="true"/></span>{s}</h3>
      <ul className="m-0 flex list-none flex-col p-0">{all.slice(0,3).map(a=><li key={a.id}><a href={'#article-'+a.id} className="flex min-h-11 items-center py-1 text-base-content no-underline hover:underline wrap-anywhere">{a.title}</a></li>)}</ul>
      {all.length>3&&<Button variant="link" color="primary" className="mt-auto self-start px-0" onClick={()=>g.pick(s)}>All {all.length} guides</Button>}</li>;})}</ul>;
}

// The first page for a person who is not signed in. Most questions have an answer in a guide, so the search comes first.
export function Welcome({site,guides:g,drafts,error,notice}:{site:Site;guides:Guides;drafts:Draft[];error:string;notice:string}){
  const any=g.all.length>0,looking=!!(g.term||g.about);
  return <>
    <div className="bg-primary text-primary-content"><div className="flex flex-col items-start gap-5 px-page pt-9 pb-12 md:pt-14 md:pb-18"><h1 id="support-title" tabIndex={-1} className="m-0 max-w-[18ch] text-shout font-bold text-balance wrap-anywhere">{site.title}</h1>
      <p className="m-0 max-w-prose text-ask">{site.intro}</p>
      {any&&<SearchInput className="w-full max-w-190 text-base-content [&_input]:h-16 [&_input]:text-lg" aria-label="Search the guides" placeholder="Search the guides" value={g.term} onValueChange={g.search}/>}
</div></div>
    <main className="flex flex-1 flex-col gap-12 px-page [&>div[role=status]:empty]:absolute pt-10 pb-14 md:gap-14 md:pt-12"><News error={error} notice={notice}/>
      {looking&&<GuideLinks guides={g}/>}
      {any&&!looking&&<section aria-labelledby="guide-groups" className="flex min-w-0 flex-col gap-4"><Section id="guide-groups" title="Guides" band/><Groups guides={g}/></section>}
      <section aria-labelledby="ask-us" className="flex min-w-0 flex-col gap-4"><div><Section id="ask-us" title={any?'No answer? Ask us':'Ask us'} band/><p className="mt-1.5 mb-0 text-muted">Pick what your question is about.</p></div><Topics site={site} drafts={drafts}/></section>
      <section aria-labelledby="asked" className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-2xl bg-primary/10 p-panel"><div className="min-w-0 flex-[1_1_24rem]"><Section id="asked" title="Did you ask us already?"/><p className="mt-1.5 mb-0">We send a code to your email. Then you see your questions and our answers. You need no password.</p></div>
        <LinkButton href="#questions" color="primary" size="lg">See my questions</LinkButton></section></main></>;
}

// Questions that need the person come first, then the open ones, then the closed ones.
const rank=(t:Ticket)=>t.respond&&!closed(t)?0:closed(t)?2:1;
function Card({t}:{t:Ticket}){
  const asks=rank(t)===0,title=<a href={page('question/'+t.run)} className="text-base-content no-underline hover:underline">{t.subject}</a>;
  return <li className={'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border p-panel '+(asks?'border-note-content/30 bg-note':'border-base-300 bg-base-100')}>
    <div className="min-w-0 flex-[1_1_18rem]"><h3 className="m-0 text-lg font-semibold wrap-anywhere">{title}</h3><p className="m-0 text-muted">{t.topic}, {sinceDay(t.queued_at)}</p></div>
    <div className="flex flex-wrap items-center gap-3"><Status item={t}/>{asks&&<LinkButton href={page('question/'+t.run)} color="neutral" aria-label={'Answer: '+t.subject}>Answer</LinkButton>}</div></li>;
}

// The first page for a person who is signed in: their own questions first, and a way to ask a new one.
export function Home({site,guides:g,items,drafts,error,notice}:{site:Site;guides:Guides;items:Ticket[];drafts:Draft[];error:string;notice:string}){
  const open=items.filter(t=>!closed(t)).length,waits=items.filter(t=>rank(t)===0).length,shown=[...items].sort((a,b)=>rank(a)-rank(b)||b.queued_at.localeCompare(a.queued_at)).slice(0,4);
  const lead=!items.length?'You have no questions with us yet.':(open===1?'You have one open question.':'You have '+open+' open questions.')+(waits===1?' One needs your answer.':waits>1?' '+waits+' need your answer.':'');
  const ask=()=>{const to=document.getElementById('ask-us');to?.scrollIntoView({behavior:'smooth'});to?.focus({preventScroll:true});};
  return <main className="flex flex-1 flex-col gap-8 px-page [&>div[role=status]:empty]:absolute pt-9 pb-14 md:pt-12">
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4"><div className="min-w-0"><h1 id="support-title" tabIndex={-1} className="m-0 text-title font-bold text-balance">Hello again</h1><p className="mt-2 mb-0 text-lg text-muted">{lead}</p></div>
      <Button color="primary" size="lg" className="lg:hidden" onClick={ask}>Ask something</Button></header>
    <News error={error} notice={notice}/>
    <div className={sides+' gap-x-10 gap-y-8'}>
      <section aria-labelledby="mine" className="flex min-w-0 flex-col gap-4"><Section id="mine" title="Your questions" band/>
        {shown.length?<ul className="m-0 flex list-none flex-col gap-3 p-0">{shown.map(t=><Card key={t.run} t={t}/>)}</ul>:<p className="m-0">When you ask us something, you see it here, with our answers.</p>}
        {items.length>0&&<LinkButton href="#questions" variant="link" color="primary" className="self-start px-0">See all your questions</LinkButton>}</section>
      <aside className="flex min-w-0 flex-col gap-5">
        <section aria-labelledby="ask-us" className="flex flex-col gap-2 rounded-2xl border border-base-300 bg-base-100 p-panel"><Section id="ask-us" title="Ask us something new"/><Topics site={site} drafts={drafts} rows/></section>
        {g.all.length>0&&<section aria-labelledby="find" className="flex flex-col gap-3 rounded-2xl bg-primary/10 p-panel"><Section id="find" title="Find an answer"/>
          <SearchInput aria-label="Search the guides" placeholder="Search the guides" value={g.term} onValueChange={g.search}/>
          {g.term||g.about||g.open?<GuideLinks guides={g}/>:<><ul className="m-0 flex list-none flex-col p-0">{g.all.slice(0,3).map(a=><li key={a.id}><a href={'#article-'+a.id} className="flex min-h-11 items-center py-1 text-base-content no-underline hover:underline wrap-anywhere">{a.title}</a></li>)}</ul>
            {g.all.length>3&&<Button variant="link" color="primary" className="self-start px-0" onClick={()=>g.more(true)}>All guides, {g.all.length}</Button>}</>}</section>}
      </aside></div></main>;
}
