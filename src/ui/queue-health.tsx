import {Button} from '@wizeworks/silicaui-react';
import {RefreshCw} from 'lucide-react';
import type {Queue} from '../queue-snapshot.ts';
import {Feedback,useResource} from './common.tsx';
import type {Destination,Go} from './frame.tsx';
import {numberWords,RowItem,Rows,Sheet,span,Tag,when} from './parts.tsx';
import {SettingPage} from './setting-page.tsx';

const at=(view:string,query?:string):Destination=>({role:'designer',view,query});
const parts:Record<string,[string,string,Destination]>={workflow:['Workflows','Moves a request to its next step',at('Requests')],timer:['Waits','Wakes a request up at the right time',at('Requests')],schedule:['Requests that start by themselves','Starts them on time',at('Administration','Automation')],deadline:['Time limits','Tells the managers when a job is late',at('Requests')],
  receipt:['Receipts','Asks the receipt service',at('Administration','Connections')],mail:['Email','Sends the emails',at('Email')],webhook:['Connected systems','Tells them what happened',at('Administration','Connections')],directory:['Microsoft accounts','Gives access',at('Administration','Identities')]};
// The parts of the app that work without people. A part that has nothing to do is fine.
export function QueueHealth({base,go}:{base:string;go:Go}){
  const {data,error,reload}=useResource<{queues:Queue[];observed_at:string;human_work:number;waiting_for_signal:number}>(base+'queue-health',15000),sick=(q?:Queue)=>!!q&&(q.blocked>0||q.expired_leases>0||(q.oldest_due_seconds??0)>300),bad=data?.queues.filter(sick)??[];
  return <SettingPage go={go} title={!data?'What works now':bad.length?numberWords(bad.length)+(bad.length===1?' part needs':' parts need')+' help.':'Everything works.'} lead={data&&'We looked at '+when(data.observed_at)+'. '+data.human_work+(data.human_work===1?' job is':' jobs are')+' with people now.'+(data.waiting_for_signal?' '+data.waiting_for_signal+' wait for a signal.':'')} actions={<Button variant="outline" onClick={()=>void reload()}><RefreshCw size={18}/>Look again</Button>}>
    <Feedback error={error}/>{data&&<Sheet label="Parts of the app"><Rows>{Object.entries(parts).map(([id,[title,detail,to]])=>{const q=data.queues.find(x=>x.queue===id);return <RowItem key={id} title={title} open={()=>go(to)}
      detail={!q?detail+'. Nothing to do now.':[detail+'.',q.outstanding+' on the list.',q.due&&q.due+' ready now'+(q.oldest_due_seconds?', the oldest for '+span(q.oldest_due_seconds/60):'')+'.',q.retries&&q.retries+' tried again.',q.paused&&q.paused+' paused.',q.expired_leases&&q.expired_leases+' started but did not finish.'].filter(Boolean).join(' ')}>
      <Tag tone={q?.blocked?'error':sick(q)?'warning':q?'primary':'neutral'}>{q?.blocked?q.blocked+' stopped':sick(q)?'Slow':q?'Works':'Nothing to do'}</Tag></RowItem>;})}</Rows></Sheet>}</SettingPage>;
}
