import type {Names} from '../admin-page.ts';
import {Access} from './access.tsx';
import {AllRequests} from './all-requests.tsx';
import {Builder} from './builder.tsx';
import {Changes} from './changes.tsx';
import {useResource,type Person,type Workspace} from './common.tsx';
import {Connections} from './connections.tsx';
import {FileControls} from './file-controls.tsx';
import {NewWorkflow,Workflows} from './flows.tsx';
import type {Go} from './frame.tsx';
import {Identities} from './identities.tsx';
import {Places,Things} from './lookup.tsx';
import {People} from './people.tsx';
import {MailPage} from './mail.tsx';
import {Records} from './noun-records.tsx';
import {Teams} from './organization.tsx';
import {PortalPage} from './portal-settings.tsx';
import {QueueHealth} from './queue-health.tsx';
import {Safety} from './retention.tsx';
import {Schedules} from './schedules.tsx';
import {Services} from './services.tsx';
import {Emails} from './emails.tsx';
import {Settings} from './settings.tsx';
import {AuditLog} from './who-changed.tsx';
import {WorkflowTransfer} from './workflow-transfer.tsx';

type Props={base:string;view:string;query:string;go:Go;actor:string;w:Workspace;onDirty:(dirty:boolean)=>void};
const lookups={People,Places,Things};
// One page for each line of the menu, and one page for each line of Settings.
export function Admin({base,view,query,go,actor,w,onDirty}:Props){
  const Look=lookups[view as keyof typeof lookups];
  if(Look)return <Look base={base} role="designer" initial={query} go={go} canAsk={w.roles.includes('initiator')} lends={w.roles.includes('manager')}/>;
  switch(view){
    case 'Workflows':return <Workflows base={base} go={go}/>;
    case 'Build':return <Builder base={base} name={query} go={go} onDirty={onDirty}/>;
    case 'Changes':return <Changes base={base} name={query} go={go}/>;
    case 'New':return <NewWorkflow base={base} go={go}/>;
    case 'Import':return <WorkflowTransfer base={base} go={go}/>;
    case 'Access':return <Access base={base} start={query} go={go}/>;
    case 'History':return <AuditLog base={base} actor={actor} go={go}/>;
    case 'Requests':return <AllRequests base={base} start={query} go={go}/>;
    case 'Email':return <MailPage base={base} go={go}/>;
    case 'Deliveries':return <Connections base={base} go={go}/>;
    default:return <Setting base={base} area={query} go={go} w={w}/>;
  }
}
function Setting({base,area,go,w}:{base:string;area:string;go:Go;w:Workspace}){
  switch(area){
    case 'Access':return <Access base={base} start="" go={go}/>;
    case 'Emails':return <Emails base={base} go={go}/>;
    case 'Directory':return <Things base={base} role="designer" initial="" go={go} canAsk={false}/>;
    case 'Services':return <Services base={base} go={go}/>;
    case 'Automation':return <Schedules base={base} go={go}/>;
    case 'Safety':return <Safety base={base} go={go}/>;
    case 'Connections':return <Connections base={base} go={go}/>;
    case 'Files':return <FileControls base={base} go={go}/>;
    case 'Health':return <QueueHealth base={base} go={go}/>;
    case 'Teams':case 'Identities':case 'Records':case 'Portal':return <WithPeople base={base} area={area} go={go} title={w.title}/>;
    default:return <Settings base={base} title={w.title} manager={w.roles.includes('manager')} go={go}/>;
  }
}
function WithPeople({base,area,go,title}:{base:string;area:string;go:Go;title:string}){
  const people=(useResource<Names>(base+'admin-names').data?.people??[]) as Person[];
  return area==='Teams'?<Teams base={base} people={people} go={go}/>:area==='Identities'?<Identities base={base} people={people} go={go}/>:area==='Records'?<Records base={base} people={people} go={go}/>:<PortalPage base={base} title={title} people={people} go={go}/>;
}
