import type {PoolClient} from 'pg';
import {matchesCondition,matchesIntakeAnswer,type Definition,type Step} from './definition.ts';

// The path shows who had a request, who has it now and who is next.
// It never carries step instructions to a requester: those belong to the people who do the work.
export type PathStep={
  id:string;type:'start'|'approval'|'task'|'confirm'|'wait'|'related'|'check';
  state:'done'|'now'|'next'|'stopped';
  who:string|null;team:string|null;me:boolean;at:string|null;due:string|null;
  result:'yes'|'no'|'late'|null;text?:string;
};
export type PathRun={node:string;state:string;queued_at:string;answers:{id:string;value:string}[];graph:Definition};
export type PathTask={node:string;kind:string;assignee:string|null;assignee_name:string|null;team_name:string|null;due_at:string|null;
  instructions:string;shared:boolean};
export type PathEvent={node:string;event:string;occurred_at:string};
export type PathNames={people:Map<string,string>;teams:Map<string,string>};

const finished=new Set(['step.started','task.completed','approval.approved','delivery.confirmed','timer.resumed','signal.received',
  'children.completed','provisioning.confirmed','notification.queued','value.set']);
const refused:Record<string,'no'|'late'>={'approval.rejected':'no','approval.timed_out':'late','provisioning.unavailable':'no','children.declined':'no'};

function walk(run:PathRun){
  const nodes=new Map(run.graph.nodes.map(n=>[n.id,n]));
  const targets=new Set(run.graph.edges.map(e=>e.to));
  const steps:Step[]=[],seen=new Set<string>();
  let current=run.graph.nodes.find(n=>n.type==='start')??run.graph.nodes.find(n=>!targets.has(n.id));
  while(current&&!seen.has(current.id)){
    seen.add(current.id);
    const step:Step=current;
    const exits=run.graph.edges.filter(e=>e.from===step.id).map(e=>e.to);
    let next:string|undefined=exits[0];
    if(step.type==='condition')
      next=matchesCondition(step,run.answers)?step.matchTarget:exits.find(to=>to!==step.matchTarget)??exits[0];
    const skipped=step.type==='approval'&&matchesIntakeAnswer(step.bypassWhen,run.answers);
    if(!skipped&&!['condition','setValue','notify','end'].includes(step.type))steps.push(step);
    current=next===undefined?undefined:nodes.get(next);
  }
  return steps;
}

export function requestPath(run:PathRun,tasks:PathTask[],events:PathEvent[],names:PathNames,
  viewer:{actor:string;requester:{id:string;name:string};needs?:{id:string;name:string}|null;staff:boolean},confirmation?:{node:string;pending:boolean;confirmed_at:string|null}):PathStep[]{
  const open=run.state==='ready'||run.state==='waiting';
  const result:PathStep[]=[];
  for(const step of walk(run)){
    const task=tasks.find(t=>t.node===step.id);
    const done=events.findLast(e=>e.node===step.id&&finished.has(e.event));
    const no=events.findLast(e=>e.node===step.id&&refused[e.event]);
    const here=step.id===run.node;
    const state:PathStep['state']=no?'stopped':done?'done':here?(open?'now':'stopped'):'next';
    // Steps that a closed request never reached are not part of its story.
    if(!open&&state==='next')continue;
    let who:string|null=null,team:string|null=null,actor:string|null=null;
    if(step.type==='start'){actor=viewer.requester.id;who=viewer.requester.name;}
    else if(step.type==='humanTask'||step.type==='approval'){
      const shared=task?task.shared:step.type==='approval'&&(!!step.voting||step.assignment==='approvalGroup');
      if(task){actor=task.assignee;who=task.assignee_name;team=task.team_name;}
      else if(step.assignment==='team')team=names.teams.get(step.assignee)??null;
      else if(!step.assignment){actor=step.assignee;who=names.people.get(step.assignee)??null;}
      // A shared decision is made by a group. Naming one voter would expose who voted.
      if(shared&&!viewer.staff){actor=null;who=null;}
    }
    const confirming=step.type==='humanTask'&&!!step.requireConfirmation;
    const waiting=confirming&&here&&open&&!!confirmation?.pending&&confirmation.node===step.id;
    const type:PathStep['type']=step.type==='humanTask'?'task':step.type==='approval'?'approval':step.type==='start'?'start':
      step.type==='children'?'related':step.type==='delay'||step.type==='signal'?'wait':'check';
    result.push({id:step.id,type,state:waiting?'done':state,who,team,me:actor!==null&&actor===viewer.actor,
      at:step.type==='start'?events.find(e=>e.event==='run.started')?.occurred_at??run.queued_at:(no??done)?.occurred_at??null,
      due:state==='now'&&!waiting?task?.due_at??null:null,
      result:no?refused[no.event]:step.type==='approval'&&done?'yes':null,
      ...(viewer.staff&&(step.type==='humanTask'||step.type==='approval')?{text:task?.instructions??step.instructions}:{})});
    if(confirming&&(open||done))result.push({id:step.id+'/confirm',type:'confirm',state:waiting?'now':done?'done':'next',
      who:(viewer.needs??viewer.requester).name,team:null,me:viewer.requester.id===viewer.actor||viewer.needs?.id===viewer.actor,at:done?confirmation?.confirmed_at??done.occurred_at:null,due:null,result:null});
  }
  return result;
}

async function readNames(db:PoolClient,tenant:string,graphs:Definition[]):Promise<PathNames>{
  const ids=[...new Set(graphs.flatMap(g=>g.nodes.flatMap(n=>'assignee' in n&&n.assignee?[n.assignee]:[])))];
  const people=await db.query('SELECT actor,name FROM kernel.people WHERE tenant=$1 AND actor=ANY($2::text[])',[tenant,ids]);
  const teams=await db.query('SELECT id::text,name FROM kernel.teams WHERE tenant=$1 AND id::text=ANY($2::text[])',[tenant,ids]);
  return {people:new Map(people.rows.map(p=>[p.actor,p.name])),teams:new Map(teams.rows.map(t=>[t.id,t.name]))};
}
// What will happen if this draft is sent with the answers it has now.
export async function draftPath(db:PoolClient,tenant:string,actor:string,id:string):Promise<PathStep[]>{
  const draft=(await db.query(`SELECT d.answers,v.graph,p.name,d.requested_for,o.name AS needs FROM kernel.intake_drafts d JOIN kernel.versions v USING(tenant,definition,version)
    LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(d.tenant,d.actor) LEFT JOIN kernel.people o ON (o.tenant,o.actor)=(d.tenant,d.requested_for) WHERE d.tenant=$1 AND d.actor=$2 AND d.id=$3`,[tenant,actor,id])).rows[0];
  if(!draft)return [];
  const answers=Object.entries(draft.answers as Record<string,string>).map(([key,value])=>({id:key,value}));
  return requestPath({node:'',state:'ready',queued_at:'',answers,graph:draft.graph},[],[],await readNames(db,tenant,[draft.graph]),
    {actor,requester:{id:actor,name:draft.name??'You'},needs:draft.requested_for?{id:draft.requested_for,name:draft.needs}:null,staff:false}).filter(s=>s.type!=='start');
}

const pathEvents=['run.started',...finished,...Object.keys(refused)];
export async function readPaths(db:PoolClient,tenant:string,runs:string[],actor:string,staff:boolean){
  const paths=new Map<string,PathStep[]>();
  if(!runs.length)return paths;
  const args=[tenant,runs];
  const requests=(await db.query(`SELECT r.run,r.node,r.state,r.queued_at,r.answers,r.started_by,r.requested_for,o.name AS needs,v.graph,
    CASE WHEN r.started_by LIKE 'portal:%' THEN 'A customer' ELSE p.name END AS requester
    FROM kernel.runs r JOIN kernel.versions v USING(tenant,definition,version)
    LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(r.tenant,r.started_by) LEFT JOIN kernel.people o ON (o.tenant,o.actor)=(r.tenant,r.requested_for) WHERE r.tenant=$1 AND r.run=ANY($2::uuid[])`,args)).rows;
  const tasks=(await db.query(`SELECT t.run,t.node,t.kind,t.assignee,p.name AS assignee_name,team.name AS team_name,t.due_at,t.instructions,
    t.voting IS NOT NULL OR t.approval_group IS NOT NULL AS shared FROM kernel.tasks t
    LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(t.tenant,t.assignee) LEFT JOIN kernel.teams team ON (team.tenant,team.id)=(t.tenant,t.team)
    WHERE t.tenant=$1 AND t.run=ANY($2::uuid[])`,args)).rows;
  const events=(await db.query(`SELECT run,node,event,occurred_at FROM kernel.events
    WHERE tenant=$1 AND run=ANY($2::uuid[]) AND event=ANY($3::text[]) ORDER BY seq`,[...args,pathEvents])).rows;
  const confirmations=(await db.query(`SELECT DISTINCT ON (run,node) run,node,answer IS NULL AS pending,
    CASE WHEN verdict='confirmed' THEN answered_at END AS confirmed_at FROM kernel.clarifications
    WHERE tenant=$1 AND run=ANY($2::uuid[]) AND confirmation AND withdrawn_at IS NULL ORDER BY run,node,asked_at DESC,id DESC`,args)).rows;
  const names=await readNames(db,tenant,requests.map(r=>r.graph));
  for(const run of requests)paths.set(run.run,requestPath(run,tasks.filter(t=>t.run===run.run),events.filter(e=>e.run===run.run),names,
    {actor,requester:{id:run.started_by,name:run.requester??'Somebody'},needs:run.requested_for?{id:run.requested_for,name:run.needs}:null,staff},confirmations.find(c=>c.run===run.run)));
  return paths;
}
