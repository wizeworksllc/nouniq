import {Button,ChatBubble,Tabs,TabsList,TabsPanel,TabsTab,Textarea} from '@wizeworks/silicaui-react';
import {Lock} from 'lucide-react';
import {useEffect,useState,type ReactNode} from 'react';
import {api,Feedback,useAction,useResource,type Task} from './common.tsx';
import {exact,Face} from './parts.tsx';
import {Moved,Pages,useMessages} from './request-updates.tsx';
import {encodeFile} from './files.tsx';
import {RichEditor,RichView} from './rich-text.tsx';

type Entry={seq:string;event:string;occurred_at:string;author:string;body:string|null;previous_owner:string|null;new_owner:string|null;reason:string|null};
type Line={id:string;at:string;name:string;face?:string|null;text?:string;body?:ReactNode;team?:boolean};

// What happened between the people who do the work. The person who asked never sees these lines.
function handed(e:Entry):Line{
  const line={id:'h'+e.seq,at:e.occurred_at,name:e.author,face:e.author,team:true};
  switch(e.event){
    case 'task.note_added':return {...line,body:e.body};
    case 'task.reassigned':return {...line,text:'gave this to '+(e.new_owner??'somebody'),body:e.reason};
    case 'task.team_changed':return {...line,text:'sent this to '+(e.new_owner??'another team'),body:e.body??e.reason};
    case 'task.claimed':return {...line,text:'took this'};
    case 'task.released':return {...line,text:'gave this back to the team'};
    default:return {...line,name:'NounIQ',face:null,text:'has facts from the monitor',body:e.body&&<a href={e.body} target="_blank" rel="noopener noreferrer">See what the monitor saw</a>};
  }
}
function Said({line:l}:{line:Line}){
  const head=<span className="flex flex-wrap items-baseline gap-x-2 text-sm"><strong className="font-semibold">{l.name}</strong>{l.text&&<span>{l.text}</span>}<time dateTime={l.at} title={new Date(l.at).toLocaleString()}>{exact(l.at)}</time>
    {l.team&&<span className="inline-flex items-center gap-1 self-center font-semibold text-note-content"><Lock size={14} aria-hidden="true"/>Team only</span>}</span>;
  return <li className="flex gap-3"><Face name={l.face} size="sm"/><ChatBubble color={l.team?'note':'shell'} className="min-w-0 max-w-none flex-1 rounded-tl-sm text-base-content">{head}{l.body&&<div className="whitespace-pre-wrap wrap-anywhere">{l.body}</div>}</ChatBubble></li>;
}
// The reply box has marks and pictures. A picture goes with the request as one of its files, so the customer can open it too.
type Writer='provider'|'manager';
const upper=(words:string)=>words.charAt(0).toUpperCase()+words.slice(1);
const picture=(base:string,run:string,role:Writer)=>(id:string)=>base+'files/'+run+'/'+role+'/'+id+'?view';
function ReplyBox({base,run,role,who,m}:{base:string;run:string;role:Writer;who:string;m:ReturnType<typeof useMessages>}){
  const [problem,setProblem]=useState(''),src=picture(base,run,role);
  const addPicture=async(file:File)=>{
    if(file.size>10*1024*1024){setProblem(file.name+' is bigger than 10 MB.');return null;}
    setProblem('');
    try{const id=crypto.randomUUID();await api(base+'files/add',{role,run,file:await encodeFile({id,file})});return {id,name:file.name,url:src(id)};}
    catch(e){setProblem(e instanceof Error?e.message:'We could not add the picture.');return null;}
  };
  return <form className="m-0 flex flex-col gap-2 px-1 pt-2" onSubmit={e=>{e.preventDefault();m.send();}}>
    <RichEditor key={m.round} label={<span className="sr-only">{'Write to '+who}</span>} placeholder={'Write to '+who} value={m.draft?.body??''} change={m.write} src={src} addPicture={addPicture} disabled={m.action.busy} small/>
    {problem&&<p role="alert" className="m-0 text-sm text-error">{problem}</p>}{m.changed&&<Moved m={m}/>}
    <div className="flex items-center justify-between gap-3 pl-1"><span className="text-sm text-muted">{upper(who)} sees this</span><Button type="submit" variant="outline" disabled={!m.ready}>Send</Button></div></form>;
}
const message=(base:string,run:string,role:Writer,who:string,me:string)=>(m:{id:string;sent_at:string;mine:boolean;name:string|null;body:string}):Line=>
  ({id:m.id,at:m.sent_at,name:m.mine?'You':m.name||who,face:m.mine?me:m.name||who,body:<RichView text={m.body} src={picture(base,run,role)}/>});

type BoxProps={label:string;hint:string;value:string;write:(v:string)=>void;send:()=>void;ready:boolean;busy:boolean;max:number;children?:ReactNode;action?:string};
function Box({label,hint,value,write,send,ready,busy,max,children,action='Send'}:BoxProps){
  return <form className="m-0 flex flex-col gap-2" onSubmit={e=>{e.preventDefault();send();}}>
    <Textarea aria-label={label} placeholder={label} rows={2} maxLength={max} disabled={busy} value={value} onChange={e=>write(e.target.value)} className="bare w-full border-0 bg-transparent px-3"/>
    {children&&<div className="px-3">{children}</div>}
    <div className="flex items-center justify-between gap-3 pl-3"><span className="text-sm text-muted">{hint}</span><Button type="submit" variant="outline" disabled={!ready||busy}>{action}</Button></div></form>;
}

// Each tab keeps its own words, so a note for the team can never go to the person who asked.
export function TaskTalk({base,task:t,who,me,reload}:{base:string;task:Task;who:string;me:string;reload:()=>Promise<void>}){
  const open=!t.reconciliation,asking=open&&!t.clarifications.some(c=>c.answer===null&&!c.withdrawn_at);
  const [tab,setTab]=useState(open?'reply':'note'),now=tab==='ask'&&!asking?'reply':tab;
  const mail=useMessages(base,t.run,'provider'),journal=useResource<Entry[]>(base+'handoff/provider/'+t.run,15000);
  const note=useDraft(t.assignment_revision),ask=useDraft(t.assignment_revision);
  const sendNote=()=>void note.action.act(async()=>{
    await api(base+'handoff/note',{role:'provider',run:t.run,node:t.node,revision:note.revision,id:note.id,body:note.body});
    note.clear();await journal.reload();return 'Saved for the team.';
  });
  const sendAsk=()=>void ask.action.act(async()=>{
    await api(base+'ask',{run:t.run,node:t.node,id:ask.id,question:ask.body,confirmation:false,revision:ask.revision});
    ask.clear();setTab('reply');await reload();return 'Sent. The job waits for the answer.';
  });
  const lines:Line[]=[...(mail.data?.rows??[]).map(message(base,t.run,'provider',who,me)),...(journal.data??[]).map(handed)];
  for(const c of t.clarifications){
    const asked=c.asked_at??t.queued_at;
    lines.push({id:c.id,at:asked,name:'You',face:me,text:c.withdrawn_at?'asked, but do not need the answer now':c.confirmation?'asked if it works':'asked',body:c.question});
    if(c.answer!==null)lines.push({id:c.id+'/a',at:c.answered_at??asked,name:t.requester??who,face:t.requester,text:c.verdict==='confirmed'?'said it works':c.verdict==='needs_work'?'said something is wrong':'answered',body:c.answer});
  }
  lines.sort((a,b)=>b.at.localeCompare(a.at));
  const said=[mail.draft?'':mail.action.message,note.action.message,ask.action.message].find(Boolean)??'';
  return <section className="m-0 flex flex-col gap-4" aria-label="Messages and notes">
    <div className="one-ring rounded-2xl border border-line bg-base-100 p-2 pt-0 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-warning">
      <Tabs value={now} onValueChange={v=>setTab(String(v))}><TabsList aria-label="What do you write?">
        {open&&<TabsTab value="reply">Reply<span className="max-md:hidden"> to {who}</span></TabsTab>}{asking&&<TabsTab value="ask">Ask and wait</TabsTab>}
        <TabsTab value="note"><span className="inline-flex items-center gap-2"><Lock size={16} aria-hidden="true"/>Team note</span></TabsTab></TabsList>
        <TabsPanel value={now} className="pt-1">{now==='reply'?mail.target||mail.draft?<ReplyBox base={base} run={t.run} role="provider" who={who} m={mail}/>:
            <p className="m-0 p-3 text-muted">You cannot write to {who} here.</p>:
          now==='ask'?<Box label={'What must '+who+' tell you?'} hint="The job waits for the answer" max={500} value={ask.body} write={ask.write} send={sendAsk} ready={ask.ready} busy={ask.action.busy} action="Ask">{ask.moved}</Box>:
          <Box label="Write a note for your team" hint={upper(who)+' does not see this'} max={1000} value={note.body} write={note.write} send={sendNote} ready={note.ready} busy={note.action.busy} action="Save the note">{note.moved}</Box>}</TabsPanel></Tabs></div>
    <span role="status" className="sr-only">{said}</span><Feedback error={mail.action.error||note.action.error||ask.action.error||mail.list.error||journal.error}/>
    {lines.length>0&&<ol className="m-0 flex list-none flex-col gap-4 p-0" aria-label="What happened">{lines.map(l=><Said key={l.id} line={l}/>)}</ol>}<Pages m={mail}/></section>;
}
// A draft remembers for which turn it was written. When the job moves, the person must look again before it goes out.
function useDraft(current:number){
  const [body,setBody]=useState(''),[id,setId]=useState(()=>crypto.randomUUID()),[revision,setRevision]=useState(current),action=useAction();
  const changed=!!body&&revision!==current;
  const write=(text:string)=>{if(!body)setRevision(current);setBody(text);setId(crypto.randomUUID());};
  return {body,id,revision,action,write,clear:()=>write(''),ready:!!body.trim()&&!changed,
    moved:changed&&<p role="alert" className="m-0">This job changed while you wrote. Read it again. <Button type="button" variant="link" onClick={()=>setRevision(current)}>Keep my words</Button></p>};
}
// A team lead reads the whole conversation of a customer question and can write in it, also when somebody else has the job.
// Notes for the team stay in their own tab, so they never go to the customer.
export function LeadTalk({base,run,node,revision,who,me,open}:{base:string;run:string;node?:string;revision?:number;who:string;me:string;open:boolean}){
  const mail=useMessages(base,run,'manager'),journal=useResource<Entry[]>(base+'handoff/manager/'+run,15000),note=useDraft(revision??0);
  const [tab,setTab]=useState(open?'reply':'note'),reply=open&&!!(mail.target||mail.draft),now=reply?tab:'note',reload=journal.reload;
  useEffect(()=>{if(revision)void reload();},[revision,reload]);
  const sendNote=()=>void note.action.act(async()=>{
    await api(base+'handoff/note',{role:'manager',run,node,revision:note.revision,id:note.id,body:note.body});note.clear();await journal.reload();return 'Saved for the team.';});
  const lines:Line[]=[...(mail.data?.rows??[]).map(message(base,run,'manager',who,me)),...(journal.data??[]).map(handed)].sort((a,b)=>b.at.localeCompare(a.at));
  const status=[mail.draft?'':mail.action.message,note.action.message].find(Boolean)??'',writes=reply||!!node&&revision!==undefined;
  return <section className="m-0 flex flex-col gap-4" aria-label="Messages and notes">
    {writes&&<div className="one-ring rounded-2xl border border-line bg-base-100 p-2 pt-0 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-warning">
      <Tabs value={now} onValueChange={v=>setTab(String(v))}><TabsList aria-label="What do you write?">
        {reply&&<TabsTab value="reply">Reply<span className="max-md:hidden"> to {who}</span></TabsTab>}
        <TabsTab value="note"><span className="inline-flex items-center gap-2"><Lock size={16} aria-hidden="true"/>Team note</span></TabsTab></TabsList>
        <TabsPanel value={now} className="pt-1">{now==='reply'?<ReplyBox base={base} run={run} role="manager" who={who} m={mail}/>:
          <Box label="Write a note for your team" hint={upper(who)+' does not see this'} max={1000} value={note.body} write={note.write} send={sendNote} ready={note.ready} busy={note.action.busy} action="Save the note">{note.moved}</Box>}</TabsPanel></Tabs></div>}
    <span role="status" className="sr-only">{status}</span>{note.action.notice}<Feedback error={mail.action.error||note.action.error||mail.list.error||journal.error}/>
    {mail.data&&journal.data&&!lines.length&&<p className="m-0 text-muted">No messages or notes yet.</p>}
    {lines.length>0&&<ol className="m-0 flex list-none flex-col gap-4 p-0" aria-label="What happened">{lines.map(l=><Said key={l.id} line={l}/>)}</ol>}<Pages m={mail}/></section>;
}
// The manager reads the same notes and can add one. A request without an open job has no new notes.
export function TeamNotes({base,run,node,revision}:{base:string;run:string;node?:string;revision?:number}){
  const journal=useResource<Entry[]>(base+'handoff/manager/'+run,15000),note=useDraft(revision??0),lines=[...(journal.data??[])].reverse().map(handed),reload=journal.reload;
  // When the job moves, its newest note shows at once.
  useEffect(()=>{if(revision)void reload();},[revision,reload]);
  const send=()=>void note.action.act(async()=>{
    await api(base+'handoff/note',{role:'manager',run,node,revision:note.revision,id:note.id,body:note.body});note.clear();await journal.reload();return 'Saved for the team.';});
  return <>{node&&revision!==undefined&&<div className="rounded-2xl border border-line bg-base-100 p-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-warning">
      <Box label="Write a note for your team" hint="The person who asked does not see this" max={1000} value={note.body} write={note.write} send={send} ready={note.ready} busy={note.action.busy} action="Save the note">{note.moved}</Box></div>}
    {note.action.notice}<Feedback error={journal.error}/>{journal.data&&!lines.length&&<p className="m-0 text-muted">No notes yet.</p>}
    {lines.length>0&&<ol className="m-0 flex list-none flex-col gap-4 p-0" aria-label="Notes of the team">{lines.map(l=><Said key={l.id} line={l}/>)}</ol>}</>;
}
