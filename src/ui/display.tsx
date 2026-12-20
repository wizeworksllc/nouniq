import { Card, CardBody, Table, ToggleGroup, ToggleGroupItem } from '@wizeworks/silicaui-react';
import {tableLook} from './parts.tsx';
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
export function ReportData({columns,rows,caption}:{columns:string[];rows:ReportRow[];caption?:ReactNode}) {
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
