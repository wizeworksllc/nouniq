import type {ExperienceRow} from './experience.ts';

// Spreadsheet readers can treat a service name as a formula even inside CSV quotes.
function cell(text:string){
  const safe=/^[\s\u0000-\u001f]*[=+@-]/.test(text)?"'"+text:text;
  return '"'+safe.replaceAll('"','""')+'"';
}
export function experienceCSV(rows:ExperienceRow[],days:number){
  const heading='UTC days,Channel,Service,Opened,Responded,Median seconds,P90 seconds,Open without response,Closed,Followed up,Rework,Ratings,Satisfied percent,Ease out of five';
  return [heading,...rows.map(r=>[days,cell(r.channel),cell(r.service),r.total,r.responded,r.median,r.p90,
    r.open_unanswered,r.closed,r.followed,r.rework,r.responses,r.satisfied,r.ease].join(','))].join('\r\n');
}
