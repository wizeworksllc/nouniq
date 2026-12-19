import {randomUUID} from 'node:crypto';
import {record,InvalidPublication,type Command} from './kernel.ts';
import type {Question} from './intake.ts';

// Finds open requests that probably ask for the same fix. It only points at them. A manager decides.
export type AlikeItem={run:string;definition:string;person:string;words:string[];records:string[];primary?:boolean};
export type AlikeGroup={runs:string[];words:string[];people:number};
const small=new Set(('a an and are as at be been but by can cannot could do does done for from get gets got had has have help here how i if in into is it its just like make me more my need needs new no not now of off on one or our out over please '+
  'request since so some somebody somehow something still such than that the their them then there these they thing this those to too two up us very want was we were what when where which while who why will with work working would you your').split(' '));
export function plainWords(text:string):string[]{
  const found=text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu)??[];
  return [...new Set(found.map(w=>w.replace(/['’]s$/,'').replace(/(?<=\p{L}{2}[^s])s$/u,'')).filter(w=>w.length>2&&!small.has(w)&&!/^\d+$/.test(w)))];
}
const common=(a:string[],b:string[])=>a.filter(x=>b.includes(x));
function alike(a:AlikeItem,b:AlikeItem){
  const same=common(a.words,b.words).length,place=common(a.records,b.records).length>0;
  return a.definition===b.definition&&same>=(place?1:2)&&same/Math.max(1,Math.min(a.words.length,b.words.length))>=(place?.25:.3);
}
// The first item leads its group, so every other one must look like the first. A chain of near matches does not join.
export function groupAlike(items:AlikeItem[],settled:string[][]=[]):AlikeGroup[]{
  const taken=new Set<string>(),groups:AlikeGroup[]=[];
  for(const first of [...items].sort((a,b)=>+!!b.primary-+!!a.primary)){
    if(taken.has(first.run))continue;
    const rest=items.filter(i=>i.run!==first.run&&!taken.has(i.run)&&!i.primary&&alike(first,i)&&!settled.some(s=>s.includes(first.run)&&s.includes(i.run))).slice(0,9);
    const people=new Set([first,...rest].map(i=>i.person)).size;
    if(!rest.length||people<2)continue;
    for(const i of [first,...rest])taken.add(i.run);
    groups.push({runs:[first.run,...rest.map(i=>i.run)],people,words:rest.reduce((w,i)=>common(w,i.words),first.words).slice(0,6)});
  }
  return groups;
}
const dismissed='request.look_alike_dismissed',period="interval '14 days'";
export async function findAlike({db,who}:Command){
  // A yes or no is about one person, so a workflow with a decision never joins.
  const rows=(await db.query(`SELECT r.run,r.definition,r.subject,r.started_by,r.answers,coalesce(asker.name,'A customer') AS requester,r.queued_at,r.request_type,
      coalesce((SELECT n->'questions' FROM jsonb_array_elements(v.graph->'nodes') n WHERE n->>'type'='start' LIMIT 1),'[]') AS questions,
      EXISTS(SELECT FROM kernel.duplicate_decisions l WHERE l.tenant=r.tenant AND l.primary_run=r.run AND NOT EXISTS(
        SELECT FROM kernel.duplicate_decisions n WHERE (n.tenant,n.run)=(l.tenant,l.run) AND n.revision>l.revision)) AS primary
    FROM kernel.runs r JOIN kernel.versions v USING(tenant,definition,version) LEFT JOIN kernel.people asker ON (asker.tenant,asker.actor)=(r.tenant,r.started_by)
    WHERE r.tenant=$1 AND r.parent IS NULL AND r.state IN ('ready','waiting') AND EXISTS(SELECT FROM kernel.events e WHERE e.tenant=r.tenant AND e.run=r.run AND e.event='run.started' AND e.occurred_at>now()-${period})
      AND NOT v.graph->'nodes' @> '[{"type":"approval"}]' AND NOT EXISTS(SELECT FROM kernel.withdrawal_followups f WHERE (f.tenant,f.run)=(r.tenant,r.run))
      AND (SELECT l.primary_run FROM kernel.duplicate_decisions l WHERE l.tenant=r.tenant AND l.run=r.run ORDER BY revision DESC LIMIT 1) IS NULL
    ORDER BY r.queued_at,r.run LIMIT 300`,[who.tenant])).rows;
  const items:AlikeItem[]=rows.map(r=>{
    const questions=r.questions as Question[],answers=(r.answers??[]) as {id:string;value:string;providerOnly?:boolean}[];
    const kind=(id:string)=>questions.find(q=>q.id===id)?.kind;
    const text=answers.filter(a=>!a.providerOnly&&!['choice','date','asset','place','custom'].includes(kind(a.id)??'')&&!/^[0-9a-f-]{36}$/.test(a.value)).map(a=>a.value);
    const usual=plainWords(r.definition);
    return {run:r.run,definition:r.definition,person:r.started_by,primary:r.primary,words:plainWords([r.subject??'',...text].join(' ')).filter(w=>!usual.includes(w)),
      records:answers.filter(a=>!a.providerOnly&&/^[0-9a-f-]{36}$/.test(a.value)).map(a=>a.value)};
  });
  const settled=(await db.query(`SELECT cause::jsonb->'runs' AS runs FROM kernel.events WHERE tenant=$1 AND event='${dismissed}' AND run IS NULL AND occurred_at>now()-interval '30 days'`,[who.tenant])).rows.map(r=>r.runs as string[]);
  const about=new Map(rows.map(r=>[r.run,r]));
  return groupAlike(items,settled).map(g=>({people:g.people,words:g.words,requests:g.runs.map(run=>{
    const r=about.get(run)!;return {run,title:(r.subject??r.definition) as string,definition:r.definition as string,request_type:r.request_type as string|null,requester:r.requester as string,asked:r.queued_at as string};
  })}));
}
export async function dismissAlike(cmd:Command,runs:string[]){
  if(new Set(runs).size!==runs.length||runs.length<2||runs.length>10)throw new InvalidPublication('Choose 2 to 10 different requests.');
  const {db,who}=cmd;
  if((await db.query("SELECT count(*)::int AS n FROM kernel.runs WHERE tenant=$1 AND run=ANY($2::uuid[])",[who.tenant,runs])).rows[0].n!==runs.length)throw Error('Run unavailable');
  await record(cmd,{definition:'Look-alike requests',revision:1},dismissed,JSON.stringify({id:randomUUID(),runs:[...runs].sort()}));
  return {dismissed:true};
}
