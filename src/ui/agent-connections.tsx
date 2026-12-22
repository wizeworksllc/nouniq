import {Button} from '@wizeworks/silicaui-react';
import type {Connection} from '../agent-oauth.ts';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {Face,RowItem,Rows,Sheet,sinceDay} from './parts.tsx';

// Which apps work as an agent now. An administrator can end each one (ADR-038).
export function AgentConnections({base,names}:{base:string;names:(actor:string)=>string}){
  const list=useResource<{address:string;rows:Connection[]}>(base+'agent-connections',30000,base),a=useAction(),rows=list.data?.rows??[];
  return <Sheet title="Connected agents" id="agent-connections" lead={'An agent signs in at '+(list.data?.address??'its own address')+'. Give it a manager in “Teams” before it gets work.'}><Feedback error={list.error}/>
    {list.data&&!rows.length&&<p className="m-0 text-muted">No agent is connected now.</p>}
    <Rows>{rows.map(c=><RowItem key={c.id} shape={<Face name={names(c.actor)}/>} title={names(c.actor)} detail={'With '+c.name+'. '+(c.usedAt?'Last here '+sinceDay(c.usedAt)+'.':'Not used yet.')}>
      <Button variant="outline" size="sm" disabled={a.busy} aria-label={'Stop '+c.name+' for '+names(c.actor)} onClick={()=>void a.act(async()=>{await api(base+'agent-connections/end',{id:c.id});await list.reload();return 'This connection does not work anymore.';})}>Stop it</Button></RowItem>)}</Rows>{a.notice}</Sheet>;
}
