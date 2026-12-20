import {createRoot} from 'react-dom/client';
import {Marketing} from './marketing.tsx';
import {Home,SiteFoot,SiteTop} from './site.tsx';
import {Finder,Portal} from './support-view.tsx';

const path=location.pathname.replace(/(.)\/$/,'$1');
// A company can use its own web address. Then the server says which support page this is.
const slug=document.querySelector<HTMLMetaElement>('meta[name="portal"]')?.content||(path.startsWith('/support/')?path.split('/')[2]:'');
// The old front page had questions at the end. They are guides now.
if(!slug&&path==='/'&&location.hash==='#questions')location.replace('/docs');
createRoot(document.getElementById('app')!).render(slug?<Portal slug={slug}/>:
  <div className="flex min-h-dvh flex-col [&>main]:flex-1"><SiteTop path={path}/>{path==='/'?<Home/>:path==='/support'?<Finder/>:<Marketing path={path}/>}<SiteFoot/></div>);
