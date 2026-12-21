import {Button,Input,Radio} from '@wizeworks/silicaui-react';
import {TriangleAlert} from 'lucide-react';
import {useState} from 'react';
import {domainOf,forEverybody,type EmailRules} from '../email-domains.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import type {Go} from './frame.tsx';
import {changed} from './give.tsx';
import {Face,field,RowItem,Rows,Sheet,Strip} from './parts.tsx';
import {row,SettingPage,wide} from './setting-page.tsx';

const people=(n:number|null)=>n===null?'':n===0?'Nobody yet.':n===1?'1 person.':n+' people.';
// Whose email fits (ADR-037). The list never takes access away. It says who can come in from now on.
export function Emails({base,go}:{base:string;go:Go}){
  const page=useResource<EmailRules>(base+'email-rules'),data=page.data,a=useAction();
  // Only the first address turns the list on, when we cannot put one in ourselves.
  const [first,wait]=useState(false),[text,write]=useState(''),[ask,setAsk]=useState('');
  const only=!!data?.on||first,names=data?.domains.map(d=>d.domain)??[];
  const save=(on:boolean,domains:string[],words:string)=>a.act(async()=>{
    if(!data)return;
    try{await api(base+'email-rules',{on,domains,revision:data.revision});}finally{await page.reload();}
    wait(false);write('');setAsk('');changed();return words;
  });
  const start=()=>{
    if(!data)return;
    const mine=data.mine&&!forEverybody(data.mine)?[data.mine]:[],list=names.length?names:mine;
    if(list.length)void save(true,list,'The list is on. It works for the next person.');else wait(true);
  };
  const add=(sure:boolean)=>{
    const domain=domainOf(text);
    if(!domain)return void a.act(async()=>{throw Error('Type the part after the @, like company.com.');});
    if(names.includes(domain))return void a.act(async()=>{write('');setAsk('');return '@'+domain+' is in the list already.';});
    if(forEverybody(domain)&&!sure)return setAsk(domain);
    void save(true,[...names,domain],'@'+domain+' fits now.');
  };
  const card=(on:boolean,title:string,detail:string,pick:()=>void)=><label className={'m-0 flex cursor-pointer items-start gap-3.5 rounded-2xl border-2 bg-base-100 px-5 py-4.5 font-normal '+(on?'border-primary':'border-base-300')}>
    <Radio name="who-fits" color="primary" className="mt-0.5 flex-none" checked={on} disabled={!data?.mail&&!on} onChange={pick}/><span className="min-w-0"><span className="block font-semibold">{title}</span><span className="block text-sm text-muted">{detail}</span></span></label>;
  return <SettingPage go={go} title="Whose email fits" lead="A person needs a code from you to come in. You can also say which email addresses fit."><Feedback error={page.error}/>{a.notice}
    {data&&<><div role="radiogroup" aria-label="Who can come in" className="grid gap-4 md:grid-cols-2">
        {card(!only,'Anybody with a code','Any email address works.',()=>data.on?void save(false,names,'Any email address works now. We keep your list.'):wait(false))}
        {card(only,'Only these addresses','The part after the @ must be in your list.',start)}</div>
      {!data.mail&&<p className="m-0 text-muted">NounIQ cannot send email here, so it cannot check an address.</p>}
      {only&&<div className="grid items-start gap-4 lg:grid-cols-2"><Sheet title="Your list" id="your-list">
          {data.domains.length>0&&<Rows>{data.domains.map(d=><RowItem key={d.domain} title={'@'+d.domain} detail={people(d.people)+(d.domain===data.mine?' Yours ends like this too.':'')}>
            {d.domain!==data.mine&&names.length>1&&<Button variant="outline" size="sm" disabled={a.busy} aria-label={'Take out @'+d.domain} onClick={()=>void save(true,names.filter(n=>n!==d.domain),'@'+d.domain+' does not fit anymore. The people who are in stay in.')}>Take it out</Button>}</RowItem>)}</Rows>}
          <form className={'m-0 '+row} onSubmit={e=>{e.preventDefault();add(false);}}><label className={field+wide}>{names.length?'Add one':'Add the first one'}<Input required maxLength={254} placeholder="@company.com" autoComplete="off" autoCapitalize="none" spellCheck={false} value={text} onChange={e=>{write(e.target.value);setAsk('');if(a.error||a.message)void a.act(async()=>{});}}/></label>
            {!ask&&<Button type="submit" color="primary" disabled={a.busy||!text.trim()}>Add it</Button>}</form>
          {ask&&<Strip icon={TriangleAlert} role="alert" actions={<><Button color="primary" onClick={()=>go({role:'designer',view:'Administration',query:'Access'})}>Make a code</Button><Button variant="outline" disabled={a.busy} onClick={()=>add(true)}>Add it anyway</Button></>}>
            <strong>Everybody can get an address at {ask}.</strong> With it in your list, the list stops nobody. Is it for one person? Make a code for that person.</Strip>}</Sheet>
        {data.on&&data.outside.total>0&&<Sheet title="Do not fit the list" id="do-not-fit" lead="They came in before, or with a code for one other address. They stay until you take the access away."><Rows>
          {data.outside.rows.map(p=><RowItem key={p.actor} shape={<Face name={p.name}/>} title={p.name} detail={'@'+p.domain+'. '+(p.invited?'You let this address in.':'Not in your list.')}>
            <Button variant="outline" size="sm" aria-label={'Open the page of '+p.name} onClick={()=>go({role:'designer',view:'People',query:p.actor})}>Open</Button></RowItem>)}</Rows>
          {data.outside.total>data.outside.rows.length&&<p className="m-0 text-sm text-muted">And {data.outside.total-data.outside.rows.length} more.</p>}</Sheet>}</div>}
      <p className="m-0 text-sm text-muted">This is only for people who work with you in NounIQ. Customers on your support page can use any address.</p></>}</SettingPage>;
}
