import {Table} from '@wizeworks/silicaui-react';
import {ArrowRight} from 'lucide-react';
import type {ReactNode} from 'react';
import type {Step} from '../definition.ts';
import sizes from '../pictures/sizes.json' with {type:'json'};
import {Pic,type Noun} from './parts.tsx';
import {sentence,StepShape,type Names} from './steps.tsx';

// The parts that the website pages share. The words on them follow docs/06-brand/SITE-COPY.md.
export function Title({children,lead,width='max-w-[15ch]',quiet='text-muted'}:{children:ReactNode;lead?:ReactNode;width?:string;quiet?:string}){
  return <><h1 className={'m-0 text-display font-bold text-balance '+width}>{children}</h1>{lead&&<p className={'mt-5 mb-0 max-w-[46ch] text-lead '+quiet}>{lead}</p>}</>;
}
export const Token=({children,who}:{children:ReactNode;who?:boolean})=><span className={'rounded-[.28em] box-decoration-clone px-[.28em] pt-[.02em] pb-[.06em] font-semibold '+(who?'bg-mist':'bg-note')}>{children}</span>;

type Size=keyof typeof sizes;
export type Screen=Exclude<Size,`${string}-phone`>;
const frame='block overflow-hidden rounded-box border border-base-300 bg-base-200';
// A picture of the real app, made by scripts/site-pictures.mjs. A phone gets the phone screen.
export function Shot({name,alt,className='',soon}:{name:Screen;alt:string;className?:string;soon?:boolean}){
  const [w,h]=sizes[name],[pw,ph]=sizes[(name+'-phone') as Size];
  return <picture className={frame+' '+className}><source media="(max-width: 40rem)" srcSet={'/pictures/'+name+'-phone.webp'} width={pw} height={ph}/>
    <img src={'/pictures/'+name+'.webp'} width={w} height={h} alt={alt} loading={soon?'eager':'lazy'} decoding="async" className="block h-auto w-full max-sm:max-h-150 max-sm:object-cover max-sm:object-top"/></picture>;
}
// The phone screen on every size, for a place beside the words.
export function PhoneShot({name,alt,className=''}:{name:Screen;alt:string;className?:string}){
  const [w,h]=sizes[(name+'-phone') as Size];
  return <img src={'/pictures/'+name+'-phone.webp'} width={w} height={h} alt={alt} loading="lazy" decoding="async" className={frame+' mx-auto h-auto w-full max-w-90 '+className}/>;
}

export const Part=({children,className='',id}:{children:ReactNode;className?:string;id?:string})=><section id={id} className={'px-page py-section '+className}>{children}</section>;
export const H2=({children,width='max-w-[20ch]'}:{children:ReactNode;width?:string})=><h2 className={'m-0 text-title text-balance '+width}>{children}</h2>;
export const Text=({children,className=''}:{children:ReactNode;className?:string})=><div className={'flex max-w-[62ch] flex-col gap-4 text-lg [&_p]:m-0 '+className}>{children}</div>;
// Words on one side, a picture on the other. The wider side is the picture when it is a wide screen.
export function Beside({title,children,picture,wide}:{title:string;children:ReactNode;picture:ReactNode;wide?:boolean}){
  return <div className={'grid items-center gap-x-20 gap-y-10 '+(wide?'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]':'lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]')}><div className="min-w-0"><H2>{title}</H2><Text className="pt-5">{children}</Text></div><div className="min-w-0">{picture}</div></div>;
}
// Exact facts. On a phone each row becomes a small list.
export function Facts({head,rows}:{head:string[];rows:ReactNode[][]}){
  return <Table stack="2xl" className="w-full [&_th]:text-base [&_tr]:border-base-300 @2xl:[&_:is(th,td)]:py-4 @2xl:[&_:is(th,td):first-child]:pl-0"><thead><tr>{head.map(h=><th key={h} scope="col" className="text-muted!">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=>j?<td key={j} data-label={head[j]} className={'align-top @max-2xl:mx-0! @max-2xl:basis-full'+(head.length<3?' @max-2xl:before:hidden':'')}>{c}</td>:<th key={j} scope="row" className="text-left align-top font-semibold @2xl:w-[28%]">{c}</th>)}</tr>)}</tbody></Table>;
}
// The words of a workflow, written by the same code as the builder.
export function Flow({steps,names,title,label}:{steps:Step[];names:Names;title:string;label:string}){
  return <ol aria-label={label} className="m-0 flex list-none flex-col p-0">{steps.map(s=><li key={s.id} className="flex items-start gap-4.5 border-t border-base-300 py-4.5 first:border-0"><StepShape step={s} title={title}/>
    <p className="m-0 max-w-[58ch] min-w-0 pt-1 text-lg leading-relaxed">{sentence(s,steps,names).map((p,i)=>typeof p==='string'?p:p.v&&<Token key={i} who={p.k==='who'}>{p.v}</Token>)}</p></li>)}</ol>;
}
// What people can ask for, with the picture that the app shows for it.
export const Asks=({rows,head}:{head:[string,string,string];rows:[string,string,string][]})=><Facts head={head} rows={rows.map(([name,asks,who])=>[<span key={name} className="flex items-center gap-3.5"><Pic text={name} size="sm"/>{name}</span>,asks,who])}/>;
export function Next({href,title,children}:{href:string;title:string;children:ReactNode}){
  return <section className="bg-sand px-page"><a href={href} className="group flex items-center gap-6 py-10 text-base-content no-underline md:py-14"><span className="min-w-0 flex-1"><span className="block text-title font-semibold">{title}</span><span className="block pt-2 text-lead text-muted">{children}</span></span><ArrowRight size={34} aria-hidden="true" className="flex-none motion-safe:transition-transform group-hover:translate-x-1.5"/></a></section>;
}

export type Linked={href:string;name:string;detail:string;noun:Noun};
// The parts of the product, in the order of one request. The menu, the front page and the product page use this list.
export const productPages:Linked[]=[
  {href:'/product/asking',name:'Asking',detail:'A search box that knows how people talk, and short forms.',noun:'person'},
  {href:'/product/work',name:'Doing the work',detail:'One list for each person and one queue for the team.',noun:'thing'},
  {href:'/product/decisions',name:'Yes or no',detail:'Managers decide, with deadlines, votes and cover for holidays.',noun:'process'},
  {href:'/product/workflows',name:'Workflows',detail:'Rules that read like sentences. You can try them before they run.',noun:'process'},
  {href:'/product/records',name:'Things and places',detail:'Who has which laptop, and everything that happened to it.',noun:'place'},
  {href:'/product/support-pages',name:'Support pages',detail:'Your customers ask and follow along without an account.',noun:'person'},
  {href:'/product/reports',name:'Where time goes',detail:'See what is stuck today and what is slow every month.',noun:'thing'},
  {href:'/product/connections',name:'Connections',detail:'Email, Microsoft groups, webhooks and a signed API.',noun:'process'}
];
export const teamPages:Linked[]=[
  {href:'/solutions/it',name:'IT',detail:'Laptops, app access and the Wi-Fi in the warehouse.',noun:'thing'},
  {href:'/solutions/people',name:'People team',detail:'First days, last days and letters for the bank.',noun:'person'},
  {href:'/solutions/facilities',name:'Facilities',detail:'Doors, taps, desks and rooms that are too cold.',noun:'place'},
  {href:'/solutions/customers',name:'Customer support',detail:'Questions about orders, invoices and broken products.',noun:'process'}
];
