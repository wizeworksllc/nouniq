import { Card, CardBody, SearchInput, Table, ToggleGroup, ToggleGroupItem } from '@wizeworks/silicaui-react';
import {tableLook} from './parts.tsx';
import {cut,Pages} from './table.tsx';
import { LayoutGrid, Table2 } from 'lucide-react';
import { createContext, useContext, useState, type ReactNode } from 'react';

type Layout = 'table'|'cards';
const Preference=createContext<{layout:Layout;select:(value:Layout)=>void}|null>(null);

function read(key:string):Layout {
  try {return localStorage.getItem(key)==='cards'?'cards':'table';}
  catch {return 'table';}
}

export function DisplayProvider({scope,children}:{scope:string[];children:ReactNode}) {
  const key='nouniq.view.'+JSON.stringify(scope);
  const [choices,setChoices]=useState<Record<string,Layout>>({});
  function select(layout:Layout){
    setChoices(previous=>({...previous,[key]:layout}));
    try {localStorage.setItem(key,layout);} catch { /* Storage blocked. Keep the in-memory choice. */ }
  }
  return <Preference.Provider value={{layout:choices[key]??read(key),select}}>{children}</Preference.Provider>;
}

export function useCards(){return useContext(Preference)?.layout==='cards';}

export function DisplaySwitch(){
  const view=useContext(Preference);
  if(!view)return null;
  return <ToggleGroup size="sm" color="primary" aria-label="Display format" value={[view.layout]}
    onValueChange={([value])=>{if(value==='cards'||value==='table')view.select(value);}}>
    <ToggleGroupItem value="table"><Table2 size={16} aria-hidden="true"/>Table</ToggleGroupItem>
    <ToggleGroupItem value="cards"><LayoutGrid size={16} aria-hidden="true"/>Cards</ToggleGroupItem>
  </ToggleGroup>;
}

type ReportRow={key:string;cells:ReactNode[]};
const wordsOf=(cell:ReactNode)=>typeof cell==='string'||typeof cell==='number'?String(cell):'';
// A long table of numbers gets a search and pages. A short one stays a plain table of facts.
export function ReportData({columns,rows:all,caption}:{columns:string[];rows:ReportRow[];caption?:ReactNode}) {
  const [term,setTerm]=useState(''),[at,turn]=useState(0),find=term.trim().toLowerCase(),long=all.length>12;
  const fit=long&&find?all.filter(r=>r.cells.map(wordsOf).join(' ').toLowerCase().includes(find)):all,part=long?cut(fit,at,12):{page:0,rows:all};
  const body=<ReportRows columns={columns} rows={part.rows} caption={caption}/>;
  return long?<div className="flex flex-col gap-3"><SearchInput className="w-full sm:w-80" maxLength={100} aria-label={'Search by '+columns[0].toLowerCase()} placeholder={'Search by '+columns[0].toLowerCase()} value={term} onValueChange={v=>{setTerm(v);turn(0);}}/>
    {fit.length?body:<p role="status" className="m-0 text-muted">Nothing matches.</p>}<Pages label={columns[0]} page={part.page} size={12} matched={fit.length} turn={turn}/></div>:body;
}
function ReportRows({columns,rows,caption}:{columns:string[];rows:ReportRow[];caption?:ReactNode}) {
  const cards=useCards();
  if(cards)return <>
    {caption&&<p className="report-caption">{caption}</p>}
    <div className="record-grid">{rows.map(({key,cells})=><Card key={key}><CardBody>
      <h3>{cells[0]}</h3>
      <dl>{cells.slice(1).map((cell,index)=><div key={index}><dt>{columns[index+1]}</dt><dd>{cell}</dd></div>)}</dl>
    </CardBody></Card>)}</div>
  </>;
  return <Table size="sm" stack="2xl" className={tableLook}>
    {caption&&<caption>{caption}</caption>}
    <thead><tr>{columns.map((column,i)=><th key={i} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map(({key,cells})=><tr key={key}><th scope="row">{cells[0]}</th>
      {cells.slice(1).map((cell,i)=><td key={i} data-label={columns[i+1]}>{cell}</td>)}
    </tr>)}</tbody>
  </Table>;
}
// A table of numbers with its name and one line that says what the numbers mean.
export function Numbers({title,lead,children}:{title:string;lead?:ReactNode;children:ReactNode}){
  return <section aria-label={title} className="m-0 flex flex-col gap-2.5"><h3 className="m-0 text-ask font-semibold">{title}</h3>{lead&&<p className="m-0 text-muted">{lead}</p>}{children}</section>;
}
