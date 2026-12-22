import {createHash} from 'node:crypto';
import {InvalidPublication,record,type Command} from './kernel.ts';

export async function staffed(cmd:Command,team:string,skills:string[]=[]) {
  return !!(await cmd.db.query(`SELECT FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor)
    WHERE tm.tenant=$1 AND tm.team=$2 AND m.role='provider' AND kernel.current_skills(tm.skills,tm.staffing) @> $3::text[] LIMIT 1`,[cmd.who.tenant,team,skills])).rowCount;
}

export async function recoverQueue(cmd:Command,team:string){
  if(await staffed(cmd,team))return;
  const rows=await cmd.db.query(`UPDATE kernel.tasks t SET team=NULL,assignment_revision=assignment_revision+1
    FROM kernel.runs r WHERE (t.tenant,t.run)=(r.tenant,r.run) AND t.tenant=$1 AND t.team=$2
    AND cardinality(t.required_skills)=0 AND t.assignee IS NULL AND t.completed_by IS NULL AND t.cancelled_at IS NULL
    RETURNING t.run,t.node,r.definition,r.version AS revision`,[cmd.who.tenant,team]);
  for(const row of rows.rows)await record(cmd,row,'task.unrouted','No eligible provider on team '+team);
}

export async function checkQueues(cmd:Command,teams:{team:string;skills?:string[]}[]){
  for(const {team,skills} of teams)if(!await staffed(cmd,team,skills)){
    const name=(await cmd.db.query('SELECT name FROM kernel.teams WHERE tenant=$1 AND id=$2',[cmd.who.tenant,team])).rows[0]?.name;
    throw new InvalidPublication('Add an active provider to '+(name??'the selected team')+(skills?.length?' with skills '+skills.join(', '):'')+' or choose a different work queue.');
  }
}

export async function serviceReadiness({db,who}:Command){
  return (await db.query(`WITH RECURSIVE published AS (
      SELECT DISTINCT ON (definition) definition,version,graph FROM kernel.versions
      WHERE tenant=$1 ORDER BY definition,version DESC
    ), routes(root,definition,version,graph) AS (
      SELECT definition,definition,version,graph FROM published
      UNION
      SELECT routes.root,child.definition,child.version,child.graph FROM routes
      CROSS JOIN LATERAL jsonb_array_elements(routes.graph->'nodes') n
      CROSS JOIN LATERAL jsonb_array_elements(n->'workflows') call
      JOIN kernel.versions child ON child.tenant=$1 AND child.definition=call->>'definition'
        AND child.version=(call->>'version')::integer WHERE n->>'type'='children'
    ), steps AS (
      SELECT routes.root,n AS step FROM routes CROSS JOIN LATERAL jsonb_array_elements(routes.graph->'nodes') n
    )
    SELECT s.id,s.definition,s.retired,s.child_only,s.audience,s.hours,s.review_on::text,s.revision,s.targets,
    v.version,coalesce(owner.name,person.name,s.responsible) AS owner,
    array_remove(ARRAY[
      CASE WHEN owner.id IS NULL AND NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=s.tenant AND m.actor=s.responsible AND m.role='designer') THEN 'Choose an owner team or republish with a responsible administrator' END,
      CASE WHEN btrim(s.hours)='' THEN 'Set service hours' END,
      CASE WHEN s.review_on IS NULL THEN 'Schedule a review' WHEN s.review_on<=current_date THEN 'Review due' END,
      CASE WHEN EXISTS (SELECT FROM steps WHERE root=s.definition AND step->>'type'='humanTask' AND step->>'assignment'='team'
        AND NOT EXISTS(SELECT FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor)
         WHERE tm.tenant=s.tenant AND tm.team::text=step->>'assignee' AND m.role='provider' AND kernel.current_skills(tm.skills,tm.staffing) @> ARRAY(SELECT jsonb_array_elements_text(step->'requiredSkills')))) THEN 'Staff the work queue' END,
      CASE WHEN EXISTS(SELECT FROM steps WHERE root=s.definition AND step->>'assignment'='approvalGroup' AND
          (SELECT count(*) FROM kernel.approval_groups g JOIN kernel.memberships m USING(tenant)
            WHERE g.tenant=s.tenant AND g.id::text=step->>'assignee' AND m.role='manager' AND m.actor=ANY(g.members))
           < CASE step->>'voting' WHEN 'both' THEN 2 WHEN 'majority' THEN 3 WHEN 'unanimous' THEN 3 ELSE 1 END)
        THEN 'Staff the approval group' END,
      CASE WHEN EXISTS(SELECT FROM steps WHERE root=s.definition AND step->>'type' IN ('approval','humanTask','entraGroup')
        AND step->>'assignment' IS NULL AND NOT EXISTS(SELECT FROM kernel.memberships m WHERE m.tenant=s.tenant
          AND m.actor=coalesce(step->>'assignee',step->>'fallback') AND CASE step->>'type' WHEN 'approval' THEN m.role='manager' WHEN 'humanTask' THEN kernel.can_work(m.tenant,m.actor) ELSE m.role='provider' END))
        THEN 'Update an inactive assignee or manual fallback' END,
      CASE WHEN EXISTS(SELECT FROM steps WHERE root=s.definition AND step->>'type'='entraGroup')
        AND EXISTS(SELECT FROM kernel.workspaces w WHERE w.tenant=s.tenant AND w.directory_paused)
        THEN 'Directory dispatch is paused' END,
      CASE WHEN EXISTS(SELECT FROM steps WHERE root=s.definition AND step->>'assignment'='team' AND
        (SELECT max(coalesce(tm.work_slots,1)) FROM kernel.team_members tm JOIN kernel.memberships m USING(tenant,actor)
          WHERE tm.tenant=s.tenant AND tm.team::text=step->>'assignee' AND m.role='provider')=0)
        THEN 'All providers on a work queue have zero allocated slots' END,
      CASE WHEN EXISTS(SELECT FROM kernel.service_directory d WHERE d.tenant=s.tenant AND NOT d.retired AND NOT d.child_only AND d.id<>s.id
        AND regexp_replace(lower(s.definition),'[^a-z0-9]','','g')=regexp_replace(lower(d.definition),'[^a-z0-9]','','g')) THEN 'Similar service name' END
    ],NULL) AS issues
    FROM kernel.service_directory s LEFT JOIN published v ON v.definition=s.definition
    LEFT JOIN kernel.teams owner ON owner.tenant=s.tenant AND owner.id::text=(SELECT n->>'ownerTeam' FROM jsonb_array_elements(v.graph->'nodes') n WHERE n->>'type'='start')
    LEFT JOIN kernel.people person ON person.tenant=s.tenant AND person.actor=s.responsible
    WHERE s.tenant=$1 AND NOT s.managed ORDER BY s.definition`,[who.tenant])).rows;
}

// Fill blanks only. Never infer a new owner from the person running the repair.
export async function catalogDefaults(cmd:Command,expected?:string){
  const {db,who}=cmd;
  const {rows}=await db.query(`SELECT s.id,s.revision,s.definition,v.version,
      CASE WHEN btrim(s.hours)='' THEN 'Intake anytime. Fulfillment by arrangement.' END AS hours,
      CASE WHEN s.review_on IS NULL THEN (current_date+90)::text END AS review,
      CASE WHEN s.responsible IS NULL AND NOT EXISTS(SELECT FROM jsonb_array_elements(v.graph->'nodes') n
          WHERE n->>'type'='start' AND nullif(n->>'ownerTeam','') IS NOT NULL)
        THEN (SELECT e.actor FROM kernel.events e JOIN kernel.memberships m ON (m.tenant,m.actor)=(e.tenant,e.actor)
          WHERE e.tenant=s.tenant AND e.definition=s.definition AND e.revision=v.version AND e.event='version.published'
            AND m.role='designer' ORDER BY e.seq LIMIT 1) END AS publisher
    FROM kernel.service_directory s JOIN LATERAL (SELECT version,graph FROM kernel.versions
      WHERE tenant=s.tenant AND definition=s.definition ORDER BY version DESC LIMIT 1) v ON true
    WHERE s.tenant=$1 AND NOT s.retired AND NOT s.managed AND NOT s.child_only
    ORDER BY s.id`+(expected!==undefined?' FOR UPDATE OF s':''),[who.tenant]);
  const changes=rows.filter(r=>r.publisher||r.hours||r.review);
  const token=createHash('sha256').update(JSON.stringify([who.tenant,changes])).digest('hex');
  if(expected!==undefined){
    if(token!==expected)throw new InvalidPublication('Service policies changed. Preview the defaults again.');
    for(const row of changes){
      const updated=await db.query(`UPDATE kernel.service_directory SET revision=revision+1,
        responsible=coalesce(responsible,$4),hours=coalesce($5,hours),review_on=coalesce(review_on,$6::date)
        WHERE tenant=$1 AND id=$2 AND revision=$3 RETURNING definition,revision`,
        [who.tenant,row.id,row.revision,row.publisher,row.hours,row.review]);
      if(!updated.rowCount)throw new InvalidPublication('Service policy changed. Preview again.');
      await record(cmd,updated.rows[0],'service.defaults_applied',JSON.stringify({version:row.version,owner:!!row.publisher,hours:row.hours,review:row.review}));
    }
  }
  return {token,changes:changes.map(r=>({name:r.definition,version:r.version,owner:!!r.publisher,hours:r.hours,review:r.review}))};
}
