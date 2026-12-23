import {Button,Card,Drawer,DrawerContent,DrawerTitle,NativeSelect,Pagination,SearchInput,Status,Table} from '@wizeworks/silicaui-react';
import {ArrowDown,ArrowUp,X} from 'lucide-react';
import {useEffect,useState,type ReactNode} from 'react';
import {writeRoute} from './workspace-route.ts';

// The parts of a page with a table, as docs/03-experience/PAGE-STANDARDS.md says.

// The address keeps the search, the filters, the page and the open panel. A link or a reload shows the same page.
export function useAddress<T extends Record<string,string>>(start:T){
  const [now,set]=useState<T>(()=>{const from=new URLSearchParams(location.search);return Object.fromEntries(Object.entries(start).map(([k,v])=>[k,from.get(k)??v])) as T;});
  // Back closes a panel, so a panel is a new step. A filter is not.
  const change=(patch:Partial<T>,step=false)=>{
    const next={...now,...patch},url=new URL(location.href);
    for(const [k,v] of Object.entries(next))if(v===start[k])url.searchParams.delete(k);else url.searchParams.set(k,v);
    writeRoute(url,!step);set(next);
  };
  return [now,change] as const;
}
// The title is the name in the menu. The number says how many.
export function ListTitle({title,count,note,children,id}:{title:ReactNode;count?:number;note?:ReactNode;children?:ReactNode;id?:string}){
  return <header className="flex flex-wrap items-center gap-x-4 gap-y-3"><div className="flex min-w-0 flex-[1_1_14rem] flex-wrap items-baseline gap-x-3"><h1 id={id} tabIndex={-1} className="m-0 text-sheet font-bold outline-none">{title}</h1>
    {count!==undefined&&<span className="text-ask text-muted">{count.toLocaleString()}</span>}{note&&<span className="text-muted">{note}</span>}</div>{children&&<div className="flex flex-wrap items-center gap-2">{children}</div>}</header>;
}
export function Filter({name,value,change,options,all='All'}:{name:string;value:string;change:(value:string)=>void;options:readonly (readonly [string,string])[];all?:string}){
  return <NativeSelect className="field-sizing-content w-auto max-w-full font-semibold" aria-label={name} value={value} onChange={e=>change(e.target.value)}><option value="">{name}: {all}</option>{options.map(([v,label])=><option key={v} value={v}>{name}: {label}</option>)}</NativeSelect>;
}
const look='[&_:is(th,td)]:text-base [&_thead]:bg-shell [&_thead_th]:text-sm [&_thead_th]:font-semibold [&_thead_th]:whitespace-nowrap [&_tr]:border-base-300 @2xl:[&_:is(th,td)]:py-2 @2xl:[&_:is(th,td)]:align-middle @2xl:[&_:is(th,td):first-child]:pl-4 @2xl:[&_:is(th,td):last-child]:pr-4 [&_tbody_th]:text-left';
// Rows with their own buttons and forms come without a head.
// Search and filters above the rows, the count and the pages below. The footer stays when there is one page, so the table does not jump.
export function TableBox({label,find,term,search,filters,filtered,clear,head,children,page,size,matched,turn,empty,loading}:{label:string;find:string;term:string;search:(term:string)=>void;filters?:ReactNode;filtered:boolean;clear:()=>void;
  head?:ReactNode;children:ReactNode;page:number;size:number;matched?:number;turn:(page:number)=>void;empty:ReactNode;loading?:boolean}){
  const n=matched??0;
  return <Card role="region" aria-label={label} aria-busy={loading||undefined} className="overflow-hidden max-md:-mx-page max-md:rounded-none max-md:border-x-0">
    <div role="search" className="flex flex-wrap items-center gap-2 p-3 md:px-4"><SearchInput className="w-full sm:w-80" maxLength={100} aria-label={find} placeholder={find} value={term} onValueChange={search}/>{filters}
      {(filtered||term)&&<Button variant="ghost" color="primary" onClick={clear}>Clear filters</Button>}</div>
    {matched===undefined?<p role="status" className="m-0 px-4 py-8 text-muted">One moment…</p>:!n?<div role="status" className="flex flex-col items-start gap-2 border-t border-base-300 px-4 py-8">{filtered||term?<p className="m-0 text-muted">Nothing matches.</p>:empty}</div>:
      !head?<div className="border-t border-base-300 px-4 py-1">{children}</div>:<Table stack="2xl" className={look}><thead><tr>{head}</tr></thead><tbody>{children}</tbody></Table>}
    <div className="border-t border-base-300 px-4 py-2"><Pages label={label} page={page} size={size} matched={n} turn={turn}/></div></Card>;
}
// The count on the left and the pages on the right, below each table.
export function Pages({label,page,size,matched:n,turn}:{label:string;page:number;size:number;matched:number;turn:(page:number)=>void}){
  return <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-2"><span role="status" className="text-sm">{n?(page*size+1).toLocaleString()+'–'+Math.min(n,(page+1)*size).toLocaleString()+' of '+n.toLocaleString():'0 of 0'}</span>
    <Pagination color="neutral" aria-label={'Pages of '+label.toLowerCase()} page={page+1} count={Math.max(1,Math.ceil(n/size))} onValueChange={p=>turn(p-1)}/></div>;
}
// A page of a list that is already here in full.
export function cut<T>(rows:T[],asked:number,size:number){const page=Math.min(asked,Math.max(0,Math.ceil(rows.length/size)-1));return {page,rows:rows.slice(page*size,(page+1)*size)};}
// The arrow says how the table is sorted.
export function Sorted({children,down=false}:{children:ReactNode;down?:boolean}){
  const Arrow=down?ArrowDown:ArrowUp;
  return <span className="inline-flex items-center gap-1">{children}<Arrow size={14} aria-hidden="true"/></span>;
}
export function State({tone,children}:{tone:'on'|'wait'|'off'|'bad';children:ReactNode}){
  return <span className="inline-flex items-center gap-2 whitespace-nowrap"><Status color={({on:'primary',wait:'warning',off:'line',bad:'error'} as const)[tone]} aria-hidden="true"/>{children}</span>;
}
// Room for the panel next to the list, so the list stays in use. A phone shows only the panel.
export const besidePanel='xl:mr-[calc(var(--spacing-side)-clamp(1rem,4vw,3.5rem)+1.5rem)]';
export function SidePanel({title,open,close,dirty=false,children,footer}:{title:string;open:boolean;close:()=>void;dirty?:boolean;children:ReactNode;footer?:ReactNode}){
  const leave=()=>{if(!dirty||window.confirm('Close this and lose your changes?'))close();};
  useEffect(()=>{
    if(!open||!dirty)return;
    const stay=(e:BeforeUnloadEvent)=>e.preventDefault();
    addEventListener('beforeunload',stay);return ()=>removeEventListener('beforeunload',stay);
  },[open,dirty]);
  return <Drawer open={open} modal={false} disablePointerDismissal onOpenChange={next=>{if(!next)leave();}}><DrawerContent side="right" backdropClassName="hidden" className="flex w-full max-w-none flex-col gap-0 border-l border-base-300 p-0 shadow-none sm:w-side">
    <div className="flex items-center justify-between gap-3 border-b border-base-300 px-5 py-3"><DrawerTitle className="m-0 text-section">{title}</DrawerTitle><Button variant="ghost" className="btn-square" aria-label="Close" onClick={leave}><X size={20}/></Button></div>
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">{children}</div>{footer&&<div className="flex flex-wrap items-center gap-2 border-t border-base-300 px-5 py-3">{footer}</div>}</DrawerContent></Drawer>;
}
