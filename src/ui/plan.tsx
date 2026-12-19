import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,Input,NativeSelect} from '@wizeworks/silicaui-react';
import {Download} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import {deadlineZones} from '../definition.ts';
import {project,type DemandSeries,type Scenario} from '../forecast.ts';
import type {TeamLoad} from '../team-load.ts';
import {LineChart} from './charts.tsx';
import {api,Feedback,useAction,useResource} from './common.tsx';
import {ReportData} from './display.tsx';
import type {Frame} from './frame.tsx';
import {BackLink,Heading,Legend,Sheet,span,Strip} from './parts.tsx';
import {SavedViews} from './saved-views.tsx';
import {homeZone,PickTeam,Skills} from './team-tools.tsx';

const num=(n:number)=>n>0&&n<.05?'less than 0.1':n.toLocaleString(undefined,{maximumFractionDigits:1});
const hours=(n:number)=>num(n)+(num(n)==='1'?' hour':' hours');
const dayOf=(day:string)=>new Date(day+'T00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'});
type Projection=ReturnType<typeof project>;
function download(plan:Projection,options:Scenario,zone:string){
  const lines=['Date,Time zone,Matching weekdays,Historical mean,Expected arrivals,Providers,Hours,Task capacity,Closing backlog,Extra hours to clear,Minutes per task,Productivity percent,Arrival change percent,Extra tasks per day,Include current work,Shared providers,Hours reserved for other teams',
    ...plan.rows.map(r=>[r.day,zone,r.samples,r.expected.toFixed(2),r.arrivals.toFixed(2),r.providers,Number(r.hours.toFixed(4)),r.capacity.toFixed(2),r.backlog.toFixed(2),
      r.additionalHours.toFixed(2),options.minutes,options.productive,options.growth,options.extra,options.includeBacklog,r.shared??0,(r.reserved??0).toFixed(4)].join(','))];
  const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download='team-demand-'+plan.rows[0].day+'.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
// Work in hours for each week: what the team can do, and what is still left when the week ends.
export function weeksOf(plan:Projection,options:Scenario,start:number){
  const one=options.minutes*100/60/options.productive;let left=start;
  return Array.from({length:Math.ceil(plan.rows.length/7)},(_,i)=>{const days=plan.rows.slice(i*7,i*7+7),last=days[days.length-1],work=left+days.reduce((n,d)=>n+d.arrivals,0);left=last.backlog;return {day:days[0].day,fits:Math.max(0,work-last.backlog)*one,over:last.backlog*one};});
}
export function Plan({base,go}:{base:string;go:Frame['go']}){
  const teams=useResource<TeamLoad>(base+'team-load'),[picked,pick]=useState(''),[zone,setZone]=useState(homeZone),[days,setDays]=useState('28'),[past,setPast]=useState('12'),[tags,match]=useState<string[]>([]);
  const team=teams.data?.teams.find(t=>t.id===picked)??teams.data?.teams[0],skills=useResource<string[]>(team?base+'team-capacity/skills?team='+team.id:null),params=new URLSearchParams({team:team?.id??'',zone,weeks:past,days});tags.forEach(t=>params.append('skill',t));
  const {data,error}=useResource<DemandSeries>(team?base+'team-capacity/forecast?'+params:null,false,base),back=<BackLink onClick={()=>go({role:'manager',view:'Team'})}>Your team</BackLink>;
  const choices=<Collapse ghost><CollapseTitle>Which work we look at</CollapseTitle><CollapseContent><div className="flex flex-col gap-4"><div className="grid gap-3 sm:grid-cols-3"><label className="m-0">Look back<NativeSelect value={past} onChange={e=>setPast(e.target.value)}>{[4,8,12].map(n=><option key={n} value={n}>{n} weeks</option>)}</NativeSelect></label>
      <label className="m-0">Look ahead<NativeSelect value={days} onChange={e=>setDays(e.target.value)}>{[[7,'1 week'],[14,'2 weeks'],[28,'4 weeks'],[90,'3 months']].map(([n,name])=><option key={n} value={n}>{name}</option>)}</NativeSelect></label>
      <label className="m-0">Where the day starts<NativeSelect value={zone} onChange={e=>setZone(e.target.value)}>{deadlineZones.map(z=><option key={z}>{z}</option>)}</NativeSelect></label></div>
    <Skills legend="Only work that needs" hint="Then we count only the people who know all of these." all={skills.data??[]} picked={tags} change={match}/></div></CollapseContent></Collapse>;
  const choose=teams.data&&<PickTeam teams={teams.data.teams} value={team?.id??''} change={id=>{pick(id);match([]);}}/>;
  if(teams.data&&!team)return <div className="flex flex-col gap-stack">{back}<Heading title="You have no team yet." lead="First an administrator makes a team. Then we can plan."/></div>;
  return <div className="flex flex-col gap-stack">{back}{data&&team?<Results key={team.id} base={base} series={data} zone={zone} past={past} choose={choose} choices={choices}/>:<Heading title="The plan">{choose}</Heading>}<Feedback error={teams.error||error||skills.error}/></div>;
}
function Field({label,hint,children}:{label:string;hint:ReactNode;children:ReactNode}){
  return <label className="m-0 flex items-center gap-3 rounded-2xl bg-base-200 px-4 py-3"><span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className="block text-sm font-normal text-muted">{hint}</span></span>{children}</label>;
}
function Results({base,series,zone,past,choose,choices}:{base:string;series:DemandSeries;zone:string;past:string;choose:ReactNode;choices:ReactNode}){
  const effort=series.effort,measured=effort?.median&&effort.median<=1440?Math.max(1,effort.median):undefined,start={minutes:String(measured??60),productive:'80',growth:'0',extra:'0'};
  const [input,edit]=useState(start),[include,carry]=useState(true),[only,filter]=useState(false),[page,turn]=useState(0),[key,setKey]=useState(()=>crypto.randomUUID()),a=useAction();
  const options={minutes:+input.minutes,productive:+input.productive,growth:+input.growth,extra:+input.extra,includeBacklog:include},touched=!include||Object.entries(start).some(([k,v])=>input[k as keyof typeof input]!==v);
  let plan:Projection|undefined;try{if(Object.values(input).every(v=>v!==''))plan=project(series,options);}catch{/* The fields show which numbers are allowed. */}
  const weeks=plan?weeksOf(plan,options,include?series.backlog:0):[],bad=weeks.filter(w=>w.over>=.05),last=weeks.findLastIndex(w=>w.over>=.05),fine=weeks[last+1],top=Math.max(...weeks.map(w=>w.fits+w.over),1),end=weeks[weeks.length-1]?.over??0,known=series.history.some(d=>d.arrivals>0),blind=series.future.every(d=>!d.hours&&!d.reserved);
  const title=!plan?'Check the numbers.':blind?'We do not know the hours of your team.':!known&&!series.backlog?'We cannot guess yet.':!bad.length?'All the work fits.':bad.length===weeks.length&&weeks.length>1?'The work does not fit.':bad.length===1?'The week of '+dayOf(bad[0].day)+' does not fit.':bad.length+' weeks do not fit.';
  const lead=!plan?undefined:blind?'First an administrator sets how many jobs each person can have. Then we can plan.':!known&&!series.backlog?'We need a few weeks of work first. You can still try your own numbers.':bad.length?'There is more work than hours.'+(fine?' From '+dayOf(fine.day)+' you are fine again.':''):'Your team has enough hours for the next '+(weeks.length===1?'week.':weeks.length+' weeks.');
  const number=(name:keyof typeof input,label:string,hint:ReactNode,min:number,max:number)=><Field label={label} hint={hint}><Input type="number" required className="w-24 flex-none text-right" aria-label={label} min={min} max={max} value={input[name]} onChange={e=>{edit({...input,[name]:e.target.value});turn(0);}}/></Field>;
  const daily=plan?.rows.filter(r=>!only||r.backlog>0)??[],pages=Math.ceil(daily.length/14),at=Math.min(page,Math.max(0,pages-1)),filters={...input,include:String(include)};
  return <><Heading title={title} lead={lead}>{choose}</Heading>
    <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]"><Sheet title="Hours each week" id="hours-week" className="h-full" actions={<Legend items={[['bg-primary','Work that fits'],['bg-warning','Work that does not fit']]}/>}>
        {plan?<ul className="m-0 flex list-none flex-col gap-5 p-0 pt-2">{weeks.map(w=><li key={w.day} className="flex items-center gap-3"><span className="w-14 flex-none">{dayOf(w.day)}</span><span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1"><span aria-hidden="true" className="flex h-5.5 gap-0.5" style={{width:'max(.25rem,'+66*(w.fits+w.over)/top+'%)'}}>
            {w.fits>0&&<span className={'min-w-1 bg-primary '+(w.over<.05?'rounded-r-sm':'')} style={{flex:w.fits}}/>}{w.over>=.05&&<span className="min-w-1 rounded-r-sm bg-warning" style={{flex:w.over}}/>}</span><span>{blind?hours(w.over+w.fits)+' of work':w.over>=.05?hours(w.over)+' too much':hours(w.fits)+', fits'}</span></span></li>)}</ul>:
          <p role="alert" className="m-0">Use 1 to 1,440 minutes, 1 to 100 percent, -100 to 500 percent, and 0 to 10,000 extra jobs.</p>}</Sheet>
      <Sheet title="What if" id="what-if" className="h-full" actions={touched&&<Button variant="ghost" size="sm" color="primary" onClick={()=>{edit(start);carry(true);filter(false);}}>Start again</Button>}><div className="flex flex-col gap-3">
        {number('growth','More or less new work','In percent. 10 is a little more.',-100,500)}{number('extra','Extra jobs each day','A move, or new people',0,10000)}
        {number('minutes','Minutes for one job',measured?'Your team wrote down '+span(measured)+' for a normal job':'Our guess. Nobody wrote it down yet.',1,1440)}{number('productive','Time for jobs','In percent of each shift',1,100)}
        <Field label="Count the work that waits now" hint={series.backlog===1?'One open job':series.backlog+' open jobs, '+series.unassigned+' without a person'}><Checkbox color="primary" checked={include} onChange={e=>{carry(e.target.checked);turn(0);}}/></Field></div></Sheet></div>
    {plan&&<Strip tone={end>=.05?'warning':'primary'} role="status" actions={<><Button color="primary" disabled={a.busy} onClick={()=>void a.act(async()=>{const name='Plan of '+new Date().toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});await api(base+'views/forecast',{id:key,revision:0,name,filters});setKey(crypto.randomUUID());return 'Saved as “'+name+'”.';})}>Save this plan</Button><Button color="paper" onClick={()=>download(plan!,options,zone)}><Download size={18}/>Download it</Button></>}><p className="m-0 text-ask font-semibold">{blind?hours(end)+' of work wait.':end>=.05?hours(end)+' still do not fit.':'Nothing is left over.'}</p></Strip>}{a.notice}
    <p className="m-0 text-muted">How we guess: the last {past} weeks with {series.history.reduce((n,d)=>n+d.arrivals,0)} new jobs, the shifts of your team, and {measured?'the time that your team wrote down':'one hour for each job'}. Days off are already out.{plan?.reserved?' '+hours(plan.reserved)+' belong to other teams, because some people work in two.':''}{series.history.length<28||!known?' The guess gets better with more weeks.':''}</p>
    <div className="flex flex-col gap-1">{choices}<SavedViews base={base} role="forecast" filters={filters} apply={v=>{edit({minutes:v.minutes,productive:v.productive,growth:v.growth,extra:v.extra});carry(v.include==='true');turn(0);}}/>
      {!!effort?.measured&&<Collapse ghost><CollapseTitle>How long a job takes, {effort.measured} of {effort.completed} jobs have a time</CollapseTitle><CollapseContent><div className="flex flex-wrap items-center gap-2.5">{([['median','Half of them in'],['average','On average'],['p90','Nine of ten in']] as const).map(([k,label])=>{const v=effort[k];return v&&v<=1440&&v>=1?<Button key={k} variant="outline" onClick={()=>edit({...input,minutes:String(v)})}>{label} {span(v)}</Button>:null;})}{effort.measured<10&&<span className="text-muted">These are only a few jobs.</span>}</div></CollapseContent></Collapse>}
      {plan&&<Collapse ghost><CollapseTitle>Every day</CollapseTitle><CollapseContent><div className="flex flex-col gap-4"><LineChart days={plan.rows.map(r=>({day:r.day,first:r.arrivals,second:r.capacity}))} labels={['New jobs','Jobs the team can do']} summary={num(plan.total)+' new jobs and room for '+num(plan.capacity)+' jobs in '+plan.rows.length+' days'}/>
        <label className="m-0 inline-flex items-center gap-2"><Checkbox color="primary" checked={only} onChange={e=>{filter(e.target.checked);turn(0);}}/>Only days when work stays open</label>
        {daily.length?<ReportData columns={['Day','New jobs','People','Hours','Hours for other teams','Jobs they can do','Still open','Extra hours we need']} rows={daily.slice(14*at,14*at+14).map(r=>({key:r.day,cells:[dayOf(r.day),num(r.arrivals),r.providers,num(r.hours),num(r.reserved??0),num(r.capacity),num(r.backlog),num(r.additionalHours)]}))}/>:<p className="m-0">No work stays open.</p>}
        {pages>1&&<nav aria-label="More days" className="flex gap-2"><Button variant="outline" disabled={!at} onClick={()=>turn(at-1)}>Back</Button><Button variant="outline" disabled={at+1>=pages} onClick={()=>turn(at+1)}>More</Button></nav>}</div></CollapseContent></Collapse>}
      <Collapse ghost><CollapseTitle>How the guess works</CollapseTitle><CollapseContent><div className="flex max-w-prose flex-col gap-2"><p className="m-0">A Monday gets the average of the Mondays before it. Each other day works the same way.</p><p className="m-0">Work that nobody finishes goes on to the next day. Hours that nobody uses are gone.</p><p className="m-0">We count shifts, days off and skills. A person in two teams gives half of the time to each one.</p>
        <p className="m-0">{plan?.error==null?'After three weeks we can check how good the guess is.':'In the last seven days the guess was wrong by '+num(plan.error)+' jobs a day.'}</p><p className="m-0 text-sm text-muted">Counted {new Date(series.asOf).toLocaleString()}</p></div></CollapseContent></Collapse></div></>;
}
