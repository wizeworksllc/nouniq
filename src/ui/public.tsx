import {createRoot} from 'react-dom/client';
import {sitePages} from '../company.ts';
import {Marketing} from './marketing.tsx';
import {SiteFoot} from './foot.tsx';
import {Missing,rulePages} from './rules.tsx';
import {Home,SiteTop} from './site.tsx';
import {LinkedRequestPage} from './linked-request.tsx';
import {Finder,Portal} from './support-view.tsx';

const path=location.pathname.replace(/(.)\/$/,'$1');
// A company can use its own web address. Then the server says which support page this is.
const slug=document.querySelector<HTMLMetaElement>('meta[name="portal"]')?.content||(path.startsWith('/support/')?path.split('/')[2]:'');
// The old front page had questions at the end. They are guides now.
if(!slug&&path==='/'&&location.hash==='#questions')location.replace('/docs');
const Rule=Object.hasOwn(rulePages,path)?rulePages[path]:undefined;
createRoot(document.getElementById('app')!).render(slug?<Portal slug={slug}/>:path==='/request'?<LinkedRequestPage/>:
  <div className="flex min-h-dvh flex-col [&>main]:flex-1"><SiteTop path={path}/>{path==='/'?<Home/>:path==='/support'?<Finder/>:Rule?<Rule/>:Object.hasOwn(sitePages,path)?<Marketing path={path}/>:<Missing/>}<SiteFoot/></div>);
