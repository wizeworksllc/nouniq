import {deadlineZones} from './definition.ts';
import {isCalendarDate} from './intake.ts';
export type Roster={zone:string;expires:Record<string,string>;off:string[];shifts:{weeks?:number;anchor?:string;days:number[];opens:string;closes:string}[]};
export function roster(input:unknown,skills:string[]):Roster{
  const r=input as Roster;
  const date=(v:unknown):v is string=>typeof v==='string'&&isCalendarDate(v)&&v>='1900-01-01';
  const clock=(v:unknown)=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  if(!r||!deadlineZones.some(z=>z===r.zone)||!r.expires||typeof r.expires!=='object'||Array.isArray(r.expires)||
    !Array.isArray(r.off)||r.off.length>100||!r.off.every(date)||!Array.isArray(r.shifts)||r.shifts.length>14||
    Object.entries(r.expires).some(([s,d])=>!skills.includes(s)||!date(d)))throw Error('Check credential dates, days off and time zone.');
  const shifts=r.shifts.map(s=>{
    if(!s||!clock(s.opens)||!clock(s.closes)||s.opens===s.closes||!Array.isArray(s.days)||s.days.length<1||s.days.length>7||
      !s.days.every(d=>Number.isInteger(d)&&d>=1&&d<=7))throw Error('Choose shift days and distinct opening and closing times.');
    const rotating=s.weeks!==undefined||s.anchor!==undefined;
    if(rotating&&(![2,3,4].includes(s.weeks??0)||!date(s.anchor)||new Date(s.anchor).getUTCDay()!==1))
      throw Error('Choose a first Monday and a rotation of two, three or four weeks.');
    return {...(rotating?{weeks:s.weeks,anchor:s.anchor}:{}),opens:s.opens,closes:s.closes,days:[...new Set(s.days)].sort()};
  });
  return {zone:r.zone,off:[...new Set(r.off)].sort(),expires:r.expires,shifts};
}
