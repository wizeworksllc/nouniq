import {Button,ChatBubble,Collapse,CollapseContent,CollapseTitle,FileInput,NativeSelect,SearchInput,Textarea} from '@wizeworks/silicaui-react';
import {CircleCheck,Download,FileText,Paperclip,RefreshCw,Wrench,X} from 'lucide-react';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import type {Rating} from '../experience.ts';
import {encodeFile,fileSize,type PickedFile} from './files.tsx';
import {SubmittedAnswers} from './intake.tsx';
import {exact,LinkButton,PathLines,RowItem,Rows,Section,Sheet,sinceDay,Strip,when,type PathLine} from './parts.tsx';
import {RequestRating} from './request-rating.tsx';
import {RichEditor,RichView,type PictureSource} from './rich-text.tsx';
import {BackTo} from './knowledge.tsx';
import {closed,goTo,News,PageTitle,Status,status,type Detail,type Draft,type Message,type Question as Asked,type Ticket,type Work} from './support-parts.tsx';

// The text that goes to the team starts with the topic and our question. The customer wrote only what comes after.
const own=(t:Detail)=>t.details.startsWith('Support / '+t.topic+'\n')?t.details.split('\n').slice(2).join('\n'):t.details;

export function Questions({work,items,drafts,reload}:{work:Work;items:Ticket[];drafts:Draft[];reload:()=>Promise<void>}){
  const {act,busy,call,site}=work,[term,search]=useState(''),[show,pick]=useState('all'),[away,ask]=useState('');
  const found=items.filter(t=>(show==='all'||(show==='reply'?t.respond&&!closed(t):show==='closed'?closed(t):!closed(t)))&&[t.run,t.topic,t.subject].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
  return <main className="flex flex-1 flex-col gap-7 px-page"><div className="flex flex-col gap-3"><BackTo/><PageTitle small>{items.length?'Your questions':'You have no questions yet.'}</PageTitle></div><News error={work.error} notice={work.notice}/>
    {drafts.length>0&&<Sheet id="not-sent" title="Not sent yet" className="max-md:self-stretch md:w-full md:max-w-240"><Rows>{drafts.map(d=>{const same=d.form_revision===site.revision&&site.forms.some(f=>f.topic===d.topic);return <RowItem key={d.id} title={d.subject||d.topic} detail={d.topic+', from '+sinceDay(d.updated_at)+(d.expires_at?'. We delete it '+when(d.expires_at):'')}
        below={!same&&<div className="flex flex-col gap-2 rounded-2xl bg-shell p-4"><p className="m-0">The form changed. Copy your words into a new question.</p><p className="m-0 whitespace-pre-wrap wrap-anywhere">{[d.details,...Object.values(d.responses)].filter(Boolean).join('\n')}</p></div>}>
      {away===d.id?<><span className="text-base-content">Throw it away?</span><Button size="sm" color="error" disabled={busy} onClick={()=>void act(async()=>{await call('discard-draft',{id:d.id,draftRevision:d.revision});await reload();return 'It is gone.';})}>Yes</Button><Button size="sm" variant="ghost" onClick={()=>ask('')}>No, keep it</Button></>:
        <>{same&&<Button size="sm" variant="outline" onClick={()=>goTo('ask/'+d.topic)}>Go on</Button>}<Button size="sm" variant="ghost" onClick={()=>ask(d.id)}>Throw it away</Button></>}</RowItem>;})}</Rows></Sheet>}
    {items.length>4&&<div className="flex max-w-240 flex-wrap gap-3"><SearchInput className="flex-[2_1_16rem]" aria-label="Search your questions" placeholder="Search your questions" value={term} onValueChange={search}/>
      <NativeSelect aria-label="Which questions" className="flex-[1_1_12rem]" value={show} onChange={e=>pick(e.target.value)}><option value="all">All questions</option><option value="open">Open</option><option value="reply">We need your answer</option><option value="closed">Closed</option></NativeSelect></div>}
    {!found.length&&items.length>0&&<p role="status" className="m-0 text-muted">We found no question like that.</p>}
    {found.length>0&&<Sheet label="Your questions" className="max-md:self-stretch md:w-full md:max-w-240"><Rows>{found.map(t=><RowItem key={t.run} big title={t.subject} detail={t.topic+', '+sinceDay(t.queued_at)} open={()=>goTo('question/'+t.run)}><Status item={t}/></RowItem>)}</Rows></Sheet>}
    <div className="flex flex-wrap gap-2.5"><LinkButton href="#" color="primary">Ask something new</LinkButton><Button variant="outline" disabled={busy} onClick={()=>void act(reload)}><RefreshCw size={18}/>Look again</Button></div></main>;
}

// What is true now, in four lines. A line has a time only if the app knows the time.
function happens(t:Detail,company:string):PathLine[]{
  const over=closed(t),asks=t.questions.find(q=>q.confirmation&&q.answer===null),[end]=status(t);
  if(over)return [{id:'1',state:'done',words:'You told us',time:when(t.queued_at)},t.state==='completed'?{id:'2',state:'done',words:end}:{id:'2',state:'stopped',words:end}];
  return [{id:'1',state:'done',words:'You told us',time:when(t.queued_at)},
    asks?{id:'2',state:'done',words:'We worked on it'}:{id:'2',state:'now',words:t.revision?'We work on it':'We find the right person',time:'Now',face:company},
    asks?{id:'3',state:'now',words:'You say if it is right',time:'Now',face:'You'}:{id:'3',state:'next',words:'You say if it is right'},
    {id:'4',state:'next',words:'Then we close it'}];
}

type Line={id:string;at:string;mine:boolean;body:string;extra?:ReactNode;rich?:PictureSource};
function Says({l,company}:{l:Line;company:string}){
  return <li className={'flex max-w-[min(35rem,88%)] flex-col '+(l.mine?'self-end':'self-start')}><ChatBubble color={l.mine?'calm':'paper'} className="max-w-none rounded-2xl px-4.5 py-3.5 text-base text-base-content">{l.rich?<RichView text={l.body} src={l.rich}/>:<span className="whitespace-pre-wrap wrap-anywhere">{l.body}</span>}{l.extra}</ChatBubble>
    <span className={'px-1 pt-1.5 text-sm text-muted '+(l.mine?'text-right':'')}>{l.mine?'You':company}, <time dateTime={l.at} title={new Date(l.at).toLocaleString()}>{exact(l.at)}</time></span></li>;
}
function Reply({q,send,busy}:{q:Asked;busy:boolean;send:(answer:string,verdict?:'confirmed'|'needs_work')=>void}){
  const [answer,write]=useState(''),[wrong,say]=useState(false);
  if(q.confirmation&&!wrong)return <div className="flex flex-wrap justify-end gap-2.5"><Button size="lg" color="primary" disabled={busy} onClick={()=>send('It is right.','confirmed')}><CircleCheck size={20}/>Yes, it is right</Button><Button size="lg" variant="outline" className="bg-base-100" disabled={busy} onClick={()=>say(true)}><Wrench size={20}/>No, something is wrong</Button></div>;
  return <form className="m-0 flex flex-col items-start gap-3 rounded-2xl bg-note p-panel" onSubmit={e=>{e.preventDefault();send(answer,q.confirmation?'needs_work':undefined);}}><label className="m-0 flex w-full flex-col gap-2 font-semibold">{q.confirmation?'What is wrong?':'Your answer'}<Textarea autoFocus={wrong} className="w-full font-normal" rows={3} required maxLength={1000} value={answer} onChange={e=>write(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><Button type="submit" color="primary" disabled={busy||!answer.trim()}>Send the answer</Button>{wrong&&<Button variant="ghost" onClick={()=>say(false)}>Go back</Button>}</div></form>;
}

const types='.txt,.pdf,.png,.jpg,.jpeg';
export function Question({work,run,reload}:{work:Work;run:string;reload:()=>Promise<void>}){
  const {act,busy,call,slug,site}=work,[t,show]=useState<Detail>(),[older,add]=useState<Message[]>([]),[page,turn]=useState(0),[body,write]=useState(''),[chosen,pick]=useState<PickedFile>(),[rest,tell]=useState(''),input=useRef<HTMLInputElement>(null),[round,next]=useState(0);
  const key=useRef<string>(crypto.randomUUID()),company=site.identityLabel||site.title;
  const take=(d:Detail)=>{show(d);add([]);turn(0);};
  const open=()=>act(async()=>take(await call<Detail>('ticket',{run,page:0})));
  // One key for one try. The same words that go out two times make one message.
  const send=(action:string,data:object,words:string)=>act(async()=>{take(await call<Detail>(action,{run,id:key.current,...data}));key.current=crypto.randomUUID();return words;});
  useEffect(()=>{void open();const look=()=>{void open();};addEventListener('focus',look);return ()=>removeEventListener('focus',look);},[run]);
  if(!t)return <main className="flex flex-1 flex-col gap-5 px-page"><BackTo href="#questions">All your questions</BackTo><News error={work.error} notice=""/>{work.error?<LinkButton href="#questions" color="primary" className="self-start">See all your questions</LinkButton>:<p className="m-0">We open your question…</p>}</main>;
  const over=closed(t),waits=t.questions.filter(q=>q.answer===null);
  const file=(id:string)=>'/api/support/'+slug+'/files/'+t.run+'/'+id,picture=(id:string)=>t.files.some(f=>f.id===id&&!f.quarantined)?file(id)+'?view':null;
  const lines:Line[]=[...(!t.more?[t.description?{id:'first',at:t.queued_at,mine:true,body:t.description,rich:picture}:{id:'first',at:t.queued_at,mine:true,body:own(t)}]:[]),...[...older,...t.messages].map(m=>({id:m.id,at:m.sent_at,mine:m.mine,body:m.body,rich:picture})),
    ...t.questions.flatMap(q=>[{id:q.id,at:q.asked_at,mine:false,body:q.question},...(q.answer===null?[]:[{id:q.id+'/a',at:q.asked_at,mine:true,body:q.answer}])])];
  // Array.sort keeps the order of equal times, so an answer stays after its question.
  lines.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  const say=()=>act(async()=>{
    if(chosen){take(await call<Detail>('attach',{run,file:await encodeFile(chosen)}));pick(undefined);if(input.current)input.current.value='';}
    if(body.trim()){take(await call<Detail>('message',{run,id:key.current,node:t.node,revision:t.revision,body}));key.current=crypto.randomUUID();write('');next(round+1);}
    return 'We have it.';
  });
  const room=!over&&t.files.length<10,talk=!over&&!!t.revision;
  // A picture in a message goes with the question as one of its files.
  const addPicture=async(f:File)=>{
    if(!room){void act(async()=>{throw Error('This question has ten files. It cannot take more.');});return null;}
    if(!f.size||f.size>10485760){void act(async()=>{throw Error('The picture can be up to 10 MB.');});return null;}
    const id=crypto.randomUUID();
    try{take(await call<Detail>('attach',{run,file:await encodeFile({file:f,id})}));return {id,name:f.name,url:file(id)+'?view'};}catch{return null;}
  };
  return <main className="flex flex-1 flex-col gap-6.5 px-page"><div className="flex flex-col gap-3"><BackTo href="#questions">All your questions</BackTo><PageTitle small lead={<>{t.topic}. Number {t.run.slice(0,8)}</>}>{t.subject}</PageTitle></div>
    <div className="grid items-start gap-x-12 gap-y-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]"><section aria-label="Messages" className="flex min-w-0 flex-col gap-4.5">
      {t.more&&<Button variant="link" color="primary" className="self-center" disabled={busy} onClick={()=>void act(async()=>{const d=await call<Detail>('ticket',{run,page:page+1});add([...d.messages,...older]);turn(page+1);show({...t,more:d.more});})}>Show older messages</Button>}
      <ol className="m-0 flex list-none flex-col gap-4.5 p-0">{lines.map(l=><Says key={l.id} l={l} company={company}/>)}</ol>
      {!over&&waits.map(q=><Reply key={q.id} q={q} busy={busy} send={(answer,verdict)=>void send('answer',{id:q.id,answer,verdict},'We have your answer.')}/>)}
      <News error={work.error} notice={work.notice}/>
      {(talk||room)&&<form className="m-0 flex flex-col gap-2 rounded-2xl border border-line bg-base-100 p-1.5" onSubmit={e=>{e.preventDefault();void say();}}>
        {chosen&&<div className="flex items-center gap-2 px-3 pt-2"><Paperclip size={17} className="flex-none text-primary" aria-hidden="true"/><span className="min-w-0 wrap-anywhere">{chosen.file.name}, {fileSize(chosen.file.size)}</span><Button size="sm" variant="ghost" className="btn-square" aria-label={'Take out '+chosen.file.name} onClick={()=>{pick(undefined);if(input.current)input.current.value='';}}><X size={17}/></Button></div>}
        {talk&&<RichEditor key={round} small label={<span className="sr-only">{'Write to '+company}</span>} placeholder={'Write to '+company} value={body} change={write} src={picture} addPicture={addPicture} disabled={busy}/>}
        <div className="flex items-end gap-1">{talk?<span className="min-w-0 flex-1"/>:<span className="min-w-0 flex-1 px-3 py-2.5 text-muted">You can write to us when somebody has your question.</span>}
          {room&&<><FileInput ref={input} className="sr-only" tabIndex={-1} aria-hidden="true" accept={types} onChange={e=>{const f=e.target.files?.[0];if(!f)return;if(!f.size||f.size>10485760){e.target.value='';return void act(async()=>{throw Error('The file can be up to 10 MB, and it cannot be empty.');});}pick({file:f,id:crypto.randomUUID()});}}/>
            <Button variant="ghost" className="btn-square" aria-label="Add a file" title="Text, PDF, PNG or JPEG. Up to 10 MB." disabled={busy} onClick={()=>input.current?.click()}><Paperclip size={20}/></Button></>}
          <Button type="submit" color="primary" disabled={busy||!chosen&&!body.trim()}>Send</Button></div></form>}
      {over&&<div className="flex flex-col gap-3"><Strip tone={t.state==='completed'?'primary':'warning'}>This question is closed.</Strip><RequestRating disabled={busy} value={t.rating} save={async input=>{const rating=await call<Rating>('rate',{run:t.run,...input});show({...t,rating});return rating;}}/>
        <Collapse><CollapseTitle>Do you still need help?</CollapseTitle><CollapseContent><form className="m-0 flex flex-col items-start gap-3 pt-1" onSubmit={e=>{e.preventDefault();void act(async()=>{const next=await call<{run:string}>('follow',{run:t.run,id:key.current,details:rest});key.current=crypto.randomUUID();tell('');await reload();goTo('question/'+next.run);});}}>
          <label className="m-0 flex w-full flex-col gap-2 font-semibold">What is still wrong?<Textarea className="w-full font-normal" rows={3} required maxLength={760} value={rest} onChange={e=>tell(e.target.value)}/></label><Button type="submit" color="primary" disabled={busy||!rest.trim()}>Ask again</Button></form></CollapseContent></Collapse></div>}</section>
    <aside aria-label="About this question" className="flex min-w-0 flex-col gap-4"><div className="rounded-box bg-base-100 p-panel"><Section title="What happens"/><div className="mt-2"><PathLines tall label="What happens" lines={happens(t,company)}/></div></div>
      {!over&&(t.closing?<p role="status" className="m-0 flex items-center gap-2 font-semibold text-primary"><CircleCheck size={20} className="flex-none" aria-hidden="true"/>You said that it is solved. We close it soon.</p>:!waits.some(q=>q.confirmation)&&<Button variant="outline" className="self-start bg-base-100" disabled={busy} onClick={()=>void send('solved',{},'Thank you. We close it soon.')}>It is solved, close it</Button>)}
      {t.files.length>0&&<div className="rounded-box bg-base-100 p-panel"><Section title="Files"/><ul className="m-0 mt-2 list-none p-0">{t.files.map(f=><li key={f.id} className="py-1.5">{f.quarantined?<span className="text-muted wrap-anywhere">{f.name}. We look at this file first.</span>:<a className="inline-flex items-center gap-2.5 wrap-anywhere" href={file(f.id)} download>{/\.(png|jpe?g)$/i.test(f.name)?<img src={file(f.id)+'?view'} alt="" loading="lazy" className="size-10 flex-none rounded-field border border-base-300 object-cover"/>:<Download size={17} className="flex-none" aria-hidden="true"/>}<span className="min-w-0">{f.name} <span className="text-muted">{fileSize(f.size)}</span></span></a>}</li>)}</ul></div>}
      {t.responses?.length>0&&<Collapse ghost><CollapseTitle><span className="inline-flex items-center gap-2 text-primary"><FileText size={18}/>What you told us</span></CollapseTitle><CollapseContent><SubmittedAnswers answers={t.responses}/></CollapseContent></Collapse>}
      {t.links.map(l=><Button key={l.run} variant="link" color="primary" className="justify-start px-0 text-left whitespace-normal" onClick={()=>goTo('question/'+l.run)}>See “{l.subject}”</Button>)}</aside></div></main>;
}
