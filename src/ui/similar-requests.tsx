import {Feedback,useResource} from './common.tsx';

export function SimilarRequests({base,subject='',context='',service=''}:{base:string;subject?:string;context?:string;service?:string}){
  const path=subject.trim().length>=3||context||service?base+'similar-requests?'+new URLSearchParams({subject,context,service}):null;
  const {data:matches,error}=useResource<{run:string;subject:string|null;definition:string}[]>(path,true);
  if(error)return <Feedback error={error}/>;
  if(!matches?.length)return null;
  return <section aria-label="Similar open requests"><h3>Your related open requests</h3>
    <p>Check the existing work before submitting. Each link opens in a new tab.</p><ul>{matches.map(r=>{
      const url=new URL('/workspace',location.origin);
      url.search=new URLSearchParams({workspace:new URLSearchParams(location.search).get('workspace')??'',role:'initiator',view:'My requests',request:r.run}).toString();
      return <li key={r.run}><a href={url.href} target="_blank" rel="noopener">{r.subject||r.definition}</a></li>;
    })}</ul></section>;
}
