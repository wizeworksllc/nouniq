// Demand is new team work. Filling or re-opening a slot is not another arrival.
export type HistoryDay={day:string;arrivals:number};
export type FutureDay={day:string;hours:number;providers:number;shared?:number;reserved?:number};
export type EffortSummary={completed:number;measured:number;average:number|null;median:number|null;p90:number|null};
export type DemandSeries={effort?:EffortSummary;history:HistoryDay[];future:FutureDay[];backlog:number;unassigned:number;asOf:string};
export type Scenario={minutes:number;productive:number;growth:number;extra:number;includeBacklog:boolean};
export const baseline:Scenario={minutes:60,productive:80,growth:0,extra:0,includeBacklog:true};
const weekday=(day:string)=>new Date(day).getUTCDay();
const mean=(numbers:number[])=>numbers.length?numbers.reduce((sum,value)=>sum+value,0)/numbers.length:0;
function estimate(history:HistoryDay[],day:string){
  const matches=history.filter(d=>weekday(d.day)===weekday(day));
  return {samples:matches.length,expected:mean((matches.length?matches:history).map(d=>d.arrivals))};
}

export function project(series:DemandSeries,scenario:Scenario){
  const {history,future}=series;
  const {minutes,productive,growth,extra,includeBacklog}=scenario;
  if(![minutes,productive,growth,extra].every(Number.isFinite)||minutes<1||minutes>1440||
    productive<1||productive>100||growth< -100||growth>500||extra<0||extra>10000)
    throw Error('Check the effort, productivity and demand assumptions.');
  let pending=includeBacklog?series.backlog:0;
  const rows=future.map(d=>{
    const {expected,samples}=estimate(history,d.day);
    const arrivals=expected*(1+growth/100)+extra;
    const capacity=d.hours*60*productive/100/minutes;
    const workload=pending+arrivals;
    pending=Math.max(0,workload-capacity);
    if(pending<1e-8)pending=0;
    return {...d,samples,expected,arrivals,capacity,backlog:pending,additionalHours:pending*minutes*100/60/productive};
  });
  // Reserve the last seven complete days for a comparable out-of-sample check.
  const prior=history.slice(0,-7);
  const error=prior.length<14?null:mean(history.slice(-7).map(d=>Math.abs(d.arrivals-estimate(prior,d.day).expected)));
  return {rows,error,reserved:rows.reduce((sum,d)=>sum+(d.reserved??0),0),historical:history.reduce((n,d)=>n+d.arrivals,0),
    total:rows.reduce((n,d)=>n+d.arrivals,0),capacity:rows.reduce((n,d)=>n+d.capacity,0),
    gaps:rows.filter(d=>d.backlog>0).length,ending:pending};
}
