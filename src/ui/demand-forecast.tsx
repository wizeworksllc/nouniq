import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,Fieldset,FieldsetLegend,Input,NativeSelect,Badge} from '@wizeworks/silicaui-react';
import {CalendarDays,ClipboardList,Users,Layers} from 'lucide-react';
import {useState} from 'react';
import {deadlineZones} from '../definition.ts';
import {baseline,project,type DemandSeries,type Scenario} from '../forecast.ts';
import {Feedback,useResource} from './common.tsx';
import {ReportData} from './display.tsx';
import {SavedViews} from './saved-views.tsx';
import {Metrics,VolumeChart} from './dashboards.tsx';

type Team={id:string;name:string};
const num=(n:number)=>n>0&&n<0.05?'<0.1':n.toLocaleString(undefined,{maximumFractionDigits:1});
const presets={minutes:'60',productive:'80',growth:'0',extra:'0'};

export function DemandForecast({base,teams}:{base:string;teams:Team[]}){
  const [selected,select]=useState(''),[open,toggle]=useState(false);
  const team=teams.find(t=>t.id===selected)??teams[0];
  return <Collapse onToggle={e=>toggle(e.currentTarget.open)}><CollapseTitle>Workforce demand forecast</CollapseTitle>
    <CollapseContent>
      <p>Compare expected team arrivals with scheduled working hours. Try a different workload or handling time without changing assignments.</p>
      <label>Forecast team<NativeSelect aria-label="Forecast team" value={team.id} onChange={e=>select(e.target.value)}>
        {teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
      </NativeSelect></label>
      {open&&<Planner key={team.id} base={base} team={team}/>}
    </CollapseContent>
  </Collapse>;
}

function Planner({base,team}:{base:string;team:Team}){
  const [zone,setZone]=useState('UTC'),[days,horizon]=useState('14'),[weeks,period]=useState('8');
  const [tags,match]=useState<string[]>([]),[query,load]=useState('');
  const roster=useResource<string[]>(base+'team-capacity/skills?team='+team.id);
  const skills=roster.data??[];
  const params=new URLSearchParams({team:team.id,zone,weeks,days});
  tags.forEach(t=>params.append('skill',t));
  const id=params.toString();
  const {data,error,updating,reload}=useResource<DemandSeries>(query===id?base+'team-capacity/forecast?'+query:null);
  return <>
    <div className="triage-controls">
      <label>Forecast time zone<NativeSelect aria-label="Forecast time zone" value={zone} onChange={e=>setZone(e.target.value)}>
        {deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label>
      <label>History<NativeSelect aria-label="Forecast history" value={weeks} onChange={e=>period(e.target.value)}>
        {[4,8,12].map(n=><option value={n} key={n}>{n} weeks</option>)}</NativeSelect></label>
      <label>Forecast period<NativeSelect aria-label="Forecast period" value={days} onChange={e=>horizon(e.target.value)}>
        {[7,14,28,90].map(n=><option key={n} value={n}>{n} days</option>)}</NativeSelect></label>
    </div>
    {!!skills.length&&<Fieldset><FieldsetLegend>Skill demand</FieldsetLegend>
      <small>Include tasks requiring every selected skill and providers qualified for those skills. Leave clear for the whole team.</small>
      <div className="buttons">{skills.map(s=><label key={s}>
        <Checkbox aria-label={'Forecast skill '+s} disabled={!tags.includes(s)&&tags.length>=16} checked={tags.includes(s)}
          onChange={e=>match(e.target.checked?[...tags,s]:tags.filter(t=>t!==s))}/>{s}</label>)}</div></Fieldset>}
    <Button color="primary" disabled={id===query&&updating} onClick={()=>id===query?void reload():load(id)}>
      {id!==query?'Generate forecast':updating?'Calculating forecast':'Refresh forecast'}</Button>
    <Feedback error={error||roster.error}/>
    {id===query&&!error&&data&&<Results base={base} series={data} zone={zone} team={team.name} key={id}/>}
  </>;
}

type Projection=ReturnType<typeof project>;
function exportPlan(plan:Projection,options:Scenario,zone:string){
  const lines=['Date,Time zone,Matching weekdays,Historical mean,Expected arrivals,Providers,Hours,Task capacity,Closing backlog,Extra hours to clear,Minutes per task,Productivity percent,Arrival change percent,Extra tasks per day,Include current work,Shared providers,Hours reserved for other teams',
    ...plan.rows.map(r=>[r.day,zone,r.samples,r.expected.toFixed(2),r.arrivals.toFixed(2),r.providers,Number(r.hours.toFixed(4)),r.capacity.toFixed(2),r.backlog.toFixed(2),
      r.additionalHours.toFixed(2),options.minutes,options.productive,options.growth,options.extra,options.includeBacklog,r.shared??0,(r.reserved??0).toFixed(4)].join(','))];
  const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='team-demand-'+plan.rows[0].day+'.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function Results({series,zone,team,base}:{base:string;series:DemandSeries;zone:string;team:string}){
  const [input,edit]=useState(presets),[include,carry]=useState(true),[only,filter]=useState(false),[page,go]=useState(0);
  const options={minutes:+input.minutes,productive:+input.productive,growth:+input.growth,extra:+input.extra,includeBacklog:include};
  function setting(key:keyof typeof input,label:string,min:number,max:number){
    return <label>{label}<Input type="number" min={min} max={max} value={input[key]}
      onChange={e=>{edit({...input,[key]:e.target.value});go(0);}}/></label>;
  }
  let plan:Projection|undefined;
  try{if(Object.values(input).every(v=>v!==''))plan=project(series,options);}catch{ /* Show the allowed ranges next to the inputs. */ }
  const original=project(series,baseline);
  const rows=plan?.rows.filter(r=>!only||r.backlog>0)??[];
  const index=Math.max(0,Math.min(page,Math.ceil(rows.length/14)-1));
  return <section aria-label="Demand projection">
    <h3>{team} / {original.rows[0].day} to {original.rows.at(-1)?.day}</h3>
    <p>{original.historical} arrivals in {series.history.length} complete days. Open tasks / {series.backlog}, including {series.unassigned} unassigned.</p>
    {(!original.historical||series.history.length<28)&&<p role="status">{!original.historical?'No observed arrivals. The baseline includes only current open work.':'Limited history. Treat weekday estimates as provisional.'} Use extra tasks to model new demand.</p>}
    {series.effort&&<Collapse ghost><CollapseTitle>Recorded handling time / {series.effort.measured} of {series.effort.completed} tasks</CollapseTitle>
      <CollapseContent>
        <p>Active minutes recorded by this team for tasks completed during the history period. Multiple entries on the same task count together. Missing time is excluded from the average.</p>
        {series.effort.measured<10&&<p>Limited sample. Review effort before applying it to the forecast.</p>}
        {series.effort.measured>0?<><p>Mean / {series.effort.average} min · Median / {series.effort.median} min · 90th percentile / {series.effort.p90} min</p>
          <div className="buttons">{([['average','mean'],['median','median'],['p90','90th percentile']] as const).map(([key,label])=>{
            const value=series.effort?.[key];
            return value&&value<=1440?<Button key={key} variant="outline" onClick={()=>{edit({...input,minutes:String(value)});go(0);}}>Use {label}</Button>:null;
          })}</div><small>Only values within the scenario range of 1 to 1,440 minutes can be applied.</small></>:<p>Providers can record active minutes under Handling time in My work.</p>}
      </CollapseContent></Collapse>}
    <Fieldset><FieldsetLegend>Scenario assumptions</FieldsetLegend>
      <div className="triage-controls">{setting('minutes','Minutes per task',1,1440)}{setting('productive','Productive time (%)',1,100)}
        {setting('growth','Arrival change (%)',-100,500)}{setting('extra','Extra tasks per day',0,10000)}</div>
      <label><Checkbox checked={include} onChange={e=>{carry(e.target.checked);go(0);}}/>Include current open work</label>
      <Button variant="link" onClick={()=>{edit(presets);carry(true);go(0);filter(false);}}>Reset assumptions</Button>
    </Fieldset>
    <SavedViews base={base} role="forecast" filters={{...input,include:String(include)}} apply={v=>{
      edit({minutes:v.minutes,productive:v.productive,growth:v.growth,extra:v.extra});carry(v.include==='true');go(0);filter(false);
    }}/>
    {!plan?<p role="alert">Use 1 to 1,440 minutes, 1 to 100% productive time, -100 to 500% arrival change and 0 to 10,000 extra tasks per day.</p>:<>
      <Metrics items={[{label:'Expected arrivals',value:num(plan.total),icon:ClipboardList},{label:'Task capacity',value:num(plan.capacity),icon:Users},
        {label:'Days with backlog',value:plan.gaps,icon:CalendarDays},{label:'Ending backlog',value:num(plan.ending),icon:Layers}]}/>
      {plan.reserved>0&&<p role="status">{num(plan.reserved)} hours reserved for other teams across {plan.rows.filter(r=>r.shared).length} days. Overlapping shifts share a provider equally. Daily limits apply across all their teams.</p>}
      <div className="data-panel">
        <h4>Daily demand and capacity</h4>
        <VolumeChart labels={['New tasks','Task capacity']} description={num(plan.total)+' forecast arrivals, '+num(plan.capacity)+' task capacity over '+plan.rows.length+' days'}
          days={plan.rows.map(r=>({day:r.day,created:r.arrivals,completed:r.capacity}))}/>
      </div>
      <p>Baseline ending backlog / {num(original.ending)} tasks. Current scenario / {num(plan.ending)} tasks.</p>
      <Collapse ghost><CollapseTitle>How the forecast works</CollapseTitle><CollapseContent>
        <p>Each forecast day uses the average of matching weekdays through yesterday in {zone}, including zero arrivals. If no matching weekday exists, it uses the available daily average. Transfers into the team count. Claims and releases do not.</p>
        <p>Live open work carries into tomorrow as whole tasks. Unfinished work rolls forward. Unused daily capacity expires. Fractional tasks are averages.</p>
        <p>Shift boundaries, days off and credential dates determine available minutes. Only positive team slots count. A zero shared task limit pauses capacity. Simultaneous shifts split time equally. Each provider's daily budget (eight hours by default) is distributed proportionally across active time. Parallel slots do not multiply hours. Skill forecasts may overlap.</p>
        <p>Extra hours show how many more scheduled hours would clear the backlog on that date. Baseline assumes 60 minutes per task and 80% productive time.</p>
        <p>{plan.error===null?'Three weeks of history are needed to check prediction error.':'Mean absolute error over the last seven complete days / '+num(plan.error)+' tasks per day. The comparison uses only earlier days.'}</p>
        <small>Calculated {new Date(series.asOf).toLocaleString()}</small>
      </CollapseContent></Collapse>
      <div className="buttons">
        <label><Checkbox checked={only} onChange={e=>{filter(e.target.checked);go(0);}}/>Only days with backlog</label>
        <Button variant="outline" onClick={()=>exportPlan(plan!,options,zone)}>Download forecast CSV</Button>
      </div>
      {!rows.length?<p>No projected backlog.</p>:<div className="report-table" tabIndex={0} role="region" aria-label="Daily forecast">
        <ReportData columns={['Date','Arrivals','Providers','Hours','Other teams (h)','Task capacity','Closing backlog','Extra hours']}
          rows={rows.slice(14*index,14*index+14).map(r=>({key:r.day,cells:[r.day,num(r.arrivals),r.providers,num(r.hours),num(r.reserved??0),num(r.capacity),
            r.backlog>0?<Badge color="warning">{num(r.backlog)}</Badge>:'0',num(r.additionalHours)]}))}/>
      </div>}
      {rows.length>14&&<nav aria-label="Forecast pages">
        <Button disabled={!index} onClick={()=>go(index-1)}>Previous dates</Button>
        <span> {index+1} of {Math.ceil(rows.length/14)} </span>
        <Button disabled={(index+1)*14>=rows.length} onClick={()=>go(index+1)}>Next dates</Button>
      </nav>}
    </>}
  </section>;
}
