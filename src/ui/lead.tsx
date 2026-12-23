import type {Workspace} from './common.tsx';
import {Cover} from './cover.tsx';
import {LoanReview} from './equipment.tsx';
import type {Frame} from './frame.tsx';
import {Guides} from './guides.tsx';
import {OneRequest} from './one-request.tsx';
import {OpenWork} from './open-work.tsx';
import {Plan} from './plan.tsx';
import {Ratings} from './ratings.tsx';
import {Same} from './same.tsx';
import {Stuck} from './stuck.tsx';
import {TimeGoes} from './time-goes.tsx';
import {YourTeam} from './your-team.tsx';

// One page for each line of the manager menu. An address with a request number opens that request.
export function Lead({base,view,query,section,name,w,go}:{base:string;view:string;query:string;section:string;name:string;w:Workspace;go:Frame['go']}){
  const directory=w.roles.includes('designer')?'designer':w.roles.includes('provider')?'provider':undefined;
  switch(view){
    case '':return query?<OneRequest key={query} base={base} run={query} stop={false} go={go} me={name}/>:<OpenWork base={base} me={name} go={go} start={section==='Recent outcomes'?'done':section==='System waits'?'system':''}/>;
    case 'Withdrawal review':if(query)return <OneRequest key={query} base={base} run={query} stop go={go} me={name}/>;break;
    case 'Same':return <Same key={query} base={base} query={query} go={go}/>;
    case 'Team':return <YourTeam base={base} w={w} section={section} go={go}/>;
    case 'Plan':return <Plan base={base} go={go}/>;
    case 'Reports':return <TimeGoes base={base} query={query} section={section} w={w} go={go}/>;
    case 'Ratings':return <Ratings base={base} open={section==='Experience'} go={go}/>;
    case 'Cover':return <Cover base={base} go={go}/>;
    case 'Loans':return <LoanReview base={base} all={directory?()=>go({role:directory,view:'Things'}):undefined}/>;
    case 'Guides':return <Guides base={base} initial={query} canWrite/>;
  }
  return <Stuck base={base} w={w} go={go}/>;
}
