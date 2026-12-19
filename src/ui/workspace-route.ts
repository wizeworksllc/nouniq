export const currentRoute={path:location.pathname+location.search};
export function writeRoute(url:string|URL,replace=false){
  if(replace)history.replaceState(null,'',url);
  else history.pushState(null,'',url);
  currentRoute.path=location.pathname+location.search;
}
