export const currentRoute={path:location.pathname+location.search};
// Older addresses named a part of one long page. Each part has its own page now, and the old address still opens it.
const parts:Record<string,string>={Approvals:'Stuck',Withdrawals:'Stuck','Assignment queue':'','System waits':'','Recent outcomes':'',Capacity:'Team','Team workload':'Team',Equipment:'Loans','Service updates':'Guides',Duplicates:'Same',
  Overview:'Reports','Service outcomes':'Reports','Step performance':'Reports',Replies:'Reports','Team activity':'Reports',Experience:'Ratings'};
export function viewOf(args:URLSearchParams){
  const view=args.get('view')??(args.get('role')&&args.get('role')!=='designer'?'':'Overview'),section=args.get('section')??'';
  if(args.get('role')==='designer'){
    // The old list of requests and the old editor had the names of other pages.
    if(view==='Workflows'&&args.get('q'))return 'Build';
    if(view==='History'&&(args.get('q')||args.get('trace')))return 'Requests';
  }
  return args.get('role')==='manager'&&['','Overview','Reports'].includes(view)&&!args.get('q')&&Object.hasOwn(parts,section)?parts[section]:view;
}
export const queryOf=(args:URLSearchParams)=>(args.get('role')==='designer'&&args.get('view')==='History'&&args.get('trace'))||(args.get('q')??'');
export function writeRoute(url:string|URL,replace=false){
  if(replace)history.replaceState(null,'',url);
  else history.pushState(null,'',url);
  currentRoute.path=location.pathname+location.search;
}
