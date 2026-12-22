import {Button,Input} from '@wizeworks/silicaui-react';
import {useAction,useResource,type Workspace} from './common.tsx';
import {signOut} from './frame.tsx';
import {field,Heading,Sheet} from './parts.tsx';

// The account of an agent has no pages for work (ADR-038). A person signs in here only to connect it.
export function AgentHome({w,setup}:{w:Workspace;setup:()=>void}){
  const address=useResource<{address:string}>('/api/workspaces/agent-address').data?.address,a=useAction();
  return <div className="flex max-w-160 flex-col items-start gap-6"><Heading big title="This is an agent account" lead={'It works for '+w.title+'. It gets its tickets through a connection, not on this page.'}/>
    <Sheet title="Connect the agent" id="connect-agent" className="w-full" lead="Give this address to the app of your agent, as a connector. Then sign in with this account.">
      <div className="flex flex-wrap items-end gap-3"><label className={field+' min-w-0 flex-[1_1_16rem]'}>The address<Input readOnly value={address??''} onFocus={e=>e.target.select()}/></label>
        <Button color="primary" disabled={!address||a.busy} onClick={()=>void a.act(async()=>{await navigator.clipboard.writeText(address!);return 'Copied.';})}>Copy it</Button></div>{a.notice}</Sheet>
    <p className="m-0 text-muted">The agent needs a manager. An administrator picks one in “Teams”. That manager reads everything that the agent wants to say.</p>
    <div className="flex flex-wrap gap-3"><Button variant="outline" onClick={setup}>Other workspace</Button><Button variant="ghost" color="primary" onClick={()=>void signOut()}>Sign out</Button></div></div>;
}
