import {DisplaySwitch,useCards} from './display.tsx';
import {Alert,Button,Card,CardActions,CardBody,EmptyState,SearchInput,NativeSelect,Table} from '@wizeworks/silicaui-react';
import {type LucideIcon} from 'lucide-react';
import {useState, type ReactNode} from 'react';
import {cut,Pages} from './table.tsx';

type Item = {
  id:string;
  name:string;
  icon:LucideIcon;
  detail?:ReactNode;
  value:ReactNode;
  actions:ReactNode;
  terms?:string;
  groups?:string[];
};
type Props = {
  title:string;
  label:string;
  column:string;
  searchLabel:string;
  rows?:Item[];
  empty:ReactNode;
  filter?:{name:string;all:string;options:string[]};
  search?:{value:string;change:(value:string)=>void};
  headingId?:string;
  showSwitch?:boolean;
  error?:string;
};

export function Collection({title,label,column,searchLabel,rows,empty,filter,search,headingId,error,showSwitch=true}:Props){
  const cards=useCards();
  const [term,setTerm]=useState(''),[group,setGroup]=useState(''),[at,turn]=useState(0);
  const query=search?.value??term;
  const update=(value:string)=>{(search?.change??setTerm)(value);turn(0);};
  const match=query.trim().toLocaleLowerCase();
  const visible=rows?.filter(row=>(!group||row.groups?.includes(group))&&
    (search||!match||[row.name,row.terms,...(row.groups??[])].join(' ').toLocaleLowerCase().includes(match)));
  const part=cut(visible??[],at,24);
  return <section className="collection" aria-label={title}>
    <div className="collection-bar">
      <div className="collection-title">
        <h2 id={headingId} tabIndex={-1}>{title}</h2>
        {visible&&<span className="collection-count" role="status" aria-atomic="true">
          {visible.length}<span className="sr-only"> results in {title}</span>
        </span>}
      </div>
      <div className="collection-controls">
        <SearchInput className="collection-search" aria-label={searchLabel} placeholder={searchLabel} value={query}
          maxLength={240} onValueChange={update} onKeyDown={e=>{if(e.key==='Escape')update('');}}/>
        {filter&&<NativeSelect className="collection-select" aria-label={filter.name} value={group} onChange={e=>{setGroup(e.target.value);turn(0);}}>
          <option value="">{filter.all}</option>{filter.options.map(g=><option key={g}>{g}</option>)}
        </NativeSelect>}
        {showSwitch&&<DisplaySwitch/>}
      </div>
    </div>
    {error?<Alert color="error" variant="soft">{error}</Alert>:
      !visible?<p role="status" className="collection-message">Loading {title.toLowerCase()}…</p>:
      visible.length===0?<EmptyState size="sm">{(match&&!search)||group?
        <>No matching results. <Button variant="link" color="primary" onClick={()=>{update('');setGroup('');}}>Clear filters</Button></>:empty}</EmptyState>:
      cards?<div className="record-grid">{part.rows.map(({id,name,icon:Icon,detail,value,actions})=>
        <Card key={id}><CardBody>
          <div className="collection-name"><span className="collection-icon"><Icon size={19} aria-hidden="true"/></span><h3>{name}</h3></div>
          {detail&&<div className="collection-detail">{detail}</div>}
          <dl><div><dt>{column}</dt><dd>{value}</dd></div></dl>
          <CardActions className="collection-actions">{actions}</CardActions>
        </CardBody></Card>)}</div>:
      <Table hover stack="2xl" aria-label={title} wrapperClassName="collection-wrap">
        <thead><tr><th scope="col">{label}</th><th scope="col">{column}</th><th scope="col">Actions</th></tr></thead>
        <tbody>{part.rows.map(({id,name,icon:Icon,detail,value,actions})=><tr key={id}>
          <td><div className="collection-name"><span className="collection-icon"><Icon size={19} aria-hidden="true"/></span>
            <div><h3>{name}</h3>{detail&&<div className="collection-detail">{detail}</div>}</div>
          </div></td>
          <td data-label={column}>{value}</td>
          <td><div className="collection-actions">{actions}</div></td>
        </tr>)}</tbody>
      </Table>}
    {!!visible?.length&&<Pages label={title} page={part.page} size={24} matched={visible.length} turn={turn}/>}
  </section>;
}
