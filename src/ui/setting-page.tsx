import {Button} from '@wizeworks/silicaui-react';
import type {ReactNode} from 'react';
import type {Go} from './frame.tsx';
import {BackLink} from './parts.tsx';
import {ListTitle} from './table.tsx';

// One page below Settings: the way back, the title, and one sentence that says what the page is for.
export function SettingPage({title,lead,actions,children,go}:{title:ReactNode;lead?:ReactNode;actions?:ReactNode;children:ReactNode;go:Go}){
  return <div className="flex flex-col gap-4"><BackLink onClick={()=>go({role:'designer',view:'Administration'})}>Settings</BackLink><div><ListTitle title={title}>{actions}</ListTitle>{lead&&<p className="m-0 mt-1 max-w-prose text-muted">{lead}</p>}</div>{children}</div>;
}
export function Turns({page,more,turn,label='More of this list',newer='Newer',older='Older',disabled}:{page:number;more?:boolean;turn:(page:number)=>void;label?:string;newer?:string;older?:string;disabled?:boolean}){
  if(!page&&!more)return null;
  return <nav aria-label={label} className="flex flex-wrap gap-2"><Button variant="outline" disabled={disabled||!page} onClick={()=>turn(page-1)}>{newer}</Button><Button variant="outline" disabled={disabled||!more} onClick={()=>turn(page+1)}>{older}</Button></nav>;
}
// A row in a form: fields next to each other, and below each other when there is no room.
export const row='flex flex-wrap items-end gap-3',wide=' min-w-0 flex-[1_1_14rem]';
