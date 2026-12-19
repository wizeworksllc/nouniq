import { Button, Collapse, CollapseContent, CollapseTitle, NativeSelect, Progress, Table } from '@wizeworks/silicaui-react';
import { useState, type ReactNode } from 'react';
import { Activity, ArrowRight, ClipboardList, Play, Check, Box, CheckCheck, CircleGauge, Clock3, FileText, Laptop, Layers3, Package, Users, Wrench, type LucideIcon } from 'lucide-react';
import { Feedback, time, useResource } from './common.tsx';

export function serviceIcon(name:string):LucideIcon {
  if (/software|access|app/i.test(name)) return Laptop;
  if (/repair|issue|facility|facilities/i.test(name)) return Wrench;
  if (/onboard|employee|people/i.test(name)) return Users;
  if (/equipment|pickup|hardware/i.test(name)) return Package;
  if (/receipt|request/i.test(name)) return FileText;
  return Box;
}
export function greeting(name:string) {
  const hour=new Date().getHours();
  return 'Good '+(hour<12?'morning':hour<18?'afternoon':'evening')+', '+name.trim().split(/\s+/)[0];
}
export function Metrics({items,filter}:{filter?:(label:string)=>void;items:{label:string;value:string|number;icon:LucideIcon}[]}) {
  return <div className="metrics">{items.map(({label,value,icon:Icon},i)=><div key={label} className={'metric tone-'+i}>
    <span className="icon-tile" aria-hidden="true"><Icon/></span><dl><dt>{label}</dt><dd>{value}</dd></dl>
    {filter&&<Button variant="ghost" className="metric-action" aria-label={'Filter tasks · '+label+' ('+value+')'} onClick={()=>filter(label)}><ArrowRight size={16} aria-hidden="true"/></Button>}
  </div>)}</div>;
}
type Day={day:string;created:number;completed:number;processing:number};
type ServiceVolume={definition:string;total:number;open:number};
type Insight={daily:Day[];services:ServiceVolume[];averageSeconds:number|null;summary:{processing:number;weekly:number;due:number}};
function date(value:string) {
  return new Date(value+'T00:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
}
export function VolumeChart({days,labels,description}:{days:{day:string;created:number;completed:number}[];labels:[string,string];description?:string}){
  const max=Math.max(2,...days.map(d=>Math.max(d.created,d.completed)));
  const ceiling=Math.ceil(max/2)*2;
  const points=(field:'created'|'completed')=>days.map((d,i)=>[29+524*i/(days.length-1),120-94*d[field]/ceiling].join(',')).join(' ');
  return <>
    <div className="legend"><span>{labels[0]}</span><span>{labels[1]}</span></div>
    <svg className="activity-chart" viewBox="0 0 570 148" role="img" aria-label={description??(days.reduce((n,d)=>n+d.created,0)+' submitted, '+days.reduce((n,d)=>n+d.completed,0)+' completed over '+days.length+' days')}>
      {[0,1,2].map(i=><g key={i}><line x1="29" x2="553" y1={120-i*47} y2={120-i*47}/><text x="4" y={124-i*47}>{new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(i*ceiling/2)}</text></g>)}
      <polygon className="volume-fill" points={'29,120 '+points('created')+' 553,120'}/>
      <polyline className="series-created" points={points('created')}/><polyline className="series-completed" points={points('completed')}/>
      <text x="29" y="144">{date(days[0].day)}</text><text x="553" y="144" textAnchor="end">{date(days[days.length-1].day)}</text>
    </svg>
  </>;
}
function ActivityChart({days}:{days:Day[]}) {
  return <section className="data-panel"><div className="panel-title"><h2>Request activity</h2><Activity size={18} aria-hidden="true"/></div>
    <VolumeChart days={days} labels={['Submitted','Completed']}/>
    <Collapse ghost className="data-values"><CollapseTitle>Daily totals</CollapseTitle><CollapseContent><div className="chart-table"><Table size="sm" hover><thead><tr><th>Date (UTC)</th><th>Submitted</th><th>Completed</th></tr></thead>
      <tbody>{days.map(d=><tr key={d.day}><th scope="row">{date(d.day)}</th><td>{d.created}</td><td>{d.completed}</td></tr>)}</tbody></Table></div></CollapseContent></Collapse>
  </section>;
}
const series=[
  {field:'created',label:'Submitted'},{field:'processing',label:'Entered work'},{field:'completed',label:'Completed'},
] as const;
function HomeActivity({days,period,change}:{days:Day[];period:number;change:(n:number)=>void}) {
  const high=Math.max(4,...days.flatMap(d=>series.map(s=>d[s.field])));
  const top=Math.ceil(high/4)*4;
  const x=(i:number)=>28+440*i/(days.length-1);
  const y=(n:number)=>165-147*n/top;
  function path(field:typeof series[number]['field']) {
    return days.reduce((line,d,i)=>{
      if(i===0) return 'M '+x(i)+' '+y(d[field]);
      const midpoint=(x(i-1)+x(i))/2;
      return line+' C '+midpoint+' '+y(days[i-1][field])+' '+midpoint+' '+y(d[field])+' '+x(i)+' '+y(d[field]);
    },'');
  }
  const ticks=new Set(Array.from({length:7},(_,i)=>Math.round(i*(days.length-1)/6)));
  return <section className="data-panel activity-panel"><div className="panel-title"><h2>Request Activity</h2>
    <NativeSelect aria-label="Reporting period" value={period} onChange={e=>change(Number(e.target.value))}>{[7,14,30,90].map(n=><option key={n} value={n}>Last {n} Days</option>)}</NativeSelect></div>
    <div className="activity-body"><svg viewBox="0 0 485 187" className="home-plot" role="img" aria-label={days.reduce((n,d)=>n+d.created,0)+' submitted, '+days.reduce((n,d)=>n+d.completed,0)+' completed over '+days.length+' days'}>
      <defs>{series.map(s=><linearGradient key={s.field} id={'volume-'+s.field} x2="0" y2="1"><stop stopColor={'var(--plot-'+s.field+')'} stopOpacity=".27"/><stop offset="1" stopColor={'var(--plot-'+s.field+')'} stopOpacity=".03"/></linearGradient>)}</defs>
      {[0,1,2,3,4].map(i=><g key={i}><line x1="28" x2="468" y1={y(i*top/4)} y2={y(i*top/4)}/><text x="21" y={y(i*top/4)+4} textAnchor="end">{i*top/4}</text></g>)}
      {series.map(s=><path key={s.field} d={path(s.field)+' L 468 165 L 28 165 Z'} fill={'url(#volume-'+s.field+')'}/>)}
      {series.map(s=><path key={s.field} d={path(s.field)} stroke={'var(--plot-'+s.field+')'} fill="none" strokeWidth="2"/>)}
      {[...ticks].map(i=><text key={i} x={x(i)} y="182" textAnchor={i===0?'start':i===days.length-1?'end':'middle'}>{date(days[i].day)}</text>)}</svg>
      <ul className="plot-legend">{series.map(s=><li key={s.field}><i style={{background:'var(--plot-'+s.field+')'}}/>{s.label}<b>{days.reduce((n,d)=>n+d[s.field],0)}</b></li>)}</ul></div>
      <Collapse ghost className="data-values"><CollapseTitle>Daily totals</CollapseTitle><CollapseContent><div className="chart-table"><Table size="sm" hover><thead><tr><th>Date (UTC)</th>{series.map(s=><th key={s.field}>{s.label}</th>)}</tr></thead>
        <tbody>{days.map(d=><tr key={d.day}><th>{date(d.day)}</th>{series.map(s=><td key={s.field}>{d[s.field]}</td>)}</tr>)}</tbody></Table></div></CollapseContent></Collapse></section>;
}
function ServiceMix({services,days}:{services:ServiceVolume[];days:number}) {
  const total=services.reduce((n,s)=>n+s.total,0);
  const groups=services.slice(0,4).map(s=>({name:s.definition,count:s.total}));
  if (services.length>4) groups.push({name:'Other services',count:services.slice(4).reduce((n,s)=>n+s.total,0)});
  let offset=0;
  return <section className="data-panel"><div className="panel-title"><h2>Requests by service</h2><small>Last {days} days</small></div>
    <div className="mix"><div className="donut"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="40" className="ring-base"/>
      {groups.map((g,i)=>{const part=100*g.count/total;const start=offset;offset+=part;return <circle key={i} cx="50" cy="50" r="40" pathLength="100"
        className={'ring ring-'+i} strokeDasharray={part+' '+(100-part)} strokeDashoffset={-start} transform="rotate(-90 50 50)"/>;})}</svg>
      <div><strong>{total}</strong><small>{total===1?'request':'requests'}</small></div></div>
      {groups.length ? <ul>{groups.map((g,i)=><li key={i}><i className={'key key-'+i}/><span>{g.name}</span><strong>{g.count}</strong></li>)}</ul> : <p>Submitted requests will appear here.</p>}
    </div>
  </section>;
}
export function Insights({base,role,children,openHistory}:{base:string;role:'designer'|'manager';children?:ReactNode;openHistory?:(filter:string)=>void}) {
  const [days,setDays]=useState(14);
  const {data,error}=useResource<Insight>(base+'insights/'+role+'?days='+days,true);
  const seconds=data?.averageSeconds;
  const elapsed=seconds==null?'—':seconds<60?Math.round(seconds)+' sec':seconds<3600?Math.round(seconds/60)+' min':seconds<86400?(seconds/3600).toFixed(1)+' hr':(seconds/86400).toFixed(1)+' days';
  if(role==='designer'){
    const cards=[
      {label:'Open Requests',icon:ClipboardList,value:data?.services.reduce((n,s)=>n+s.open,0),detail:'Across this workspace'},
      {label:'In Progress',icon:Play,value:data?.summary.processing,detail:data?data.summary.due+' tasks due today (UTC)':'Current work'},
      {label:'Completed This Week',icon:Check,value:data?.summary.weekly,detail:'Since Monday (UTC)'},
      {label:'Avg. Time to Resolve',icon:Clock3,value:elapsed,detail:'Last '+days+' days'},
    ];
    return <><div className="home-kpis">{cards.map(({label,icon:Icon,value,detail},i)=><div key={label} className={'home-kpi kpi-'+i}>
      <span className="kpi-symbol"><Icon size={27}/></span><div><strong>{value??'—'}</strong><h2>{label}</h2><small>{detail}</small></div>
      <Button variant="ghost" className="kpi-link" onClick={()=>openHistory?.(['open','processing','week','period-'+days][i])} aria-label={'View execution history for '+label}><ArrowRight size={16}/></Button></div>)}</div>
      <Feedback error={error}/><div className="home-grid">{data?<HomeActivity days={data.daily} period={days} change={setDays}/>:<section className="data-panel"><h2>Request Activity</h2><p>Loading activity…</p></section>}{children}</div></>;
  }
  return <div className="analytics">
    <div className="period"><label>Reporting period<NativeSelect value={days} onChange={e=>setDays(Number(e.target.value))}>
      {[7,14,30,90].map(n=><option key={n} value={n}>Last {n} days</option>)}</NativeSelect></label></div>
    <Metrics items={[
      {label:'Open work now',icon:Layers3,value:data?.services.reduce((n,s)=>n+s.open,0)??'—'},
      {label:'Submitted in period',icon:CircleGauge,value:data?.daily.reduce((n,d)=>n+d.created,0)??'—'},
      {label:'Completed in period',icon:CheckCheck,value:data?.daily.reduce((n,d)=>n+d.completed,0)??'—'},
      {label:'Avg. completion time',icon:Clock3,value:elapsed},
    ]}/>
    <Feedback error={error}/>{data && <div className="chart-grid"><ActivityChart days={data.daily}/>{children ?? <ServiceMix services={data.services.filter(s=>s.total>0)} days={data.daily.length}/>}</div>}
  </div>;
}

export type WorkloadOwner={id:string;name:string;count:number};
export type WorkloadWait={name:string;service:string;count:number;since:string};
export function Workload({workload,oldest,drill}:{workload:WorkloadOwner[];oldest:WorkloadWait[];drill:(owner:string,service:string)=>void}) {
  return <div className="chart-grid team-insights"><section className="data-panel"><div className="panel-title"><h2>Team workload</h2><small>Open assignments</small></div>
    {!workload.length && <p>No open assignments.</p>}
    {workload.slice(0,6).map(p=><div className="workload-bar" key={p.id}><Button variant="link" color="primary"
      aria-label={'Show assignments for '+p.name} onClick={()=>drill(p.id,'')}>{p.name}</Button>
      <Progress size="sm" color="primary" aria-label={p.name+' assignments'} max={workload[0].count} value={p.count}/><strong>{p.count}</strong></div>)}
    </section><section className="data-panel"><div className="panel-title"><h2>Longest waits</h2><small>Current steps</small></div>
    {!oldest.length && <p>No open steps with a recorded start time.</p>}
    {oldest.slice(0,4).map((s,i)=><div className="wait-row" key={i}><div><Button variant="link" color="primary"
      aria-label={'Show assignments for service '+s.service} onClick={()=>drill('',s.service)}>{s.service}</Button>
      <small>{s.name}</small><small>Oldest opened {time(s.since)}</small></div><span>{s.count} waiting</span></div>)}
    </section></div>;
}
