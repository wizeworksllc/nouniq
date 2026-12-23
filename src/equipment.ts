import type {PoolClient} from 'pg';
import {pageOf} from './page-of.ts';
import {isCalendarDate} from './intake.ts';
import {InvalidPublication,record as audit,type Command,type Identity} from './kernel.ts';

export type EquipmentAction={action:'issue'|'return';asset:string;loan:string;due?:string};
export async function taskEquipment(db:PoolClient,who:Identity,run:string,node:string,change?:EquipmentAction){
  const task=(await db.query(`SELECT r.definition,r.version,coalesce(r.requested_for,r.started_by) AS needs,r.request_type,
    (SELECT a->>'value' FROM jsonb_array_elements(r.answers) a WHERE a->>'id'='context') AS context,
    coalesce(f.node,er.loan::text) AS recovery_loan FROM kernel.tasks t JOIN kernel.runs r USING(tenant,run)
    LEFT JOIN kernel.equipment_returns er ON (er.tenant,er.run)=(r.tenant,r.run)
    LEFT JOIN kernel.withdrawal_followups f ON (f.tenant,f.run)=(r.tenant,r.run) AND f.kind='equipment loan'
    WHERE t.tenant=$1 AND t.run=$2 AND t.node=$3 AND t.assignee=$4 AND t.kind='humanTask'
    AND t.completed_by IS NULL AND t.cancelled_at IS NULL AND (r.request_type='asset' OR f.run IS NOT NULL)`+
    (change?' FOR UPDATE OF r,t':''),[who.tenant,run,node,who.actor])).rows[0];
  if(!task)throw Error('Task unavailable');
  const eligible=` FROM kernel.directory_records d LEFT JOIN kernel.equipment_loans l ON (l.tenant,l.asset)=(d.tenant,d.id) AND l.returned_at IS NULL
    WHERE d.tenant=$1 AND d.kind='asset' AND CASE WHEN $4::text IS NOT NULL THEN l.id::text=$4
      ELSE (nullif($3,'') IS NULL OR d.id::text=$3) AND
        ((l.id IS NULL AND NOT d.archived AND (d.custodian IS NULL OR d.custodian=$2)) OR l.borrower=$2) END`;
  const args=[who.tenant,task.needs,task.context,task.recovery_loan];
  if(!change){
    const rows=(await db.query('SELECT d.id,d.reference,d.title,l.id AS loan'+eligible+' ORDER BY d.reference,d.id',args)).rows;
    return {rows,changed:false,task};
  }
  // Both asset operations lock the inventory record before inspecting current custody.
  const record=await db.query("SELECT FROM kernel.directory_records WHERE tenant=$1 AND id=$2 AND kind='asset' FOR UPDATE",[who.tenant,change.asset]);
  if(!record.rowCount)throw new InvalidPublication('Equipment unavailable.');
  const prior=(await db.query('SELECT *,initial_due::text AS original FROM kernel.equipment_loans WHERE tenant=$1 AND id=$2 FOR UPDATE',[who.tenant,change.loan])).rows[0];
  if(prior&&change.action==='issue'){
    if(prior.asset===change.asset&&prior.issue_run===run&&prior.issue_node===node&&prior.issued_by===who.actor&&prior.original===(change.due??null))return {rows:[],changed:false,task};
    throw new InvalidPublication('This equipment issue was already recorded with different details.');
  }
  if(prior?.returned_at&&change.action==='return'){
    if(prior.asset===change.asset&&prior.return_run===run&&prior.return_node===node&&prior.returned_by===who.actor)return {rows:[],changed:false,task};
    throw new InvalidPublication('Equipment has already been returned.');
  }
  const option=(await db.query('SELECT l.id AS loan'+eligible+' AND d.id=$5',[...args,change.asset])).rows[0];
  if(!option)throw new InvalidPublication('Equipment unavailable for this request. Refresh the equipment list.');
  if(change.action==='issue'){
    if(task.recovery_loan||option.loan)throw new InvalidPublication('Equipment already issued. Refresh the equipment list.');
    if(change.due!==undefined)checkDate(change.due);
    await db.query(`INSERT INTO kernel.equipment_loans(tenant,id,asset,borrower,issue_run,issue_node,issued_by,initial_due) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,
      [who.tenant,change.loan,change.asset,task.needs,run,node,who.actor,change.due??null]);
  }else{
    if(option.loan!==change.loan)throw new InvalidPublication('The equipment assignment changed. Refresh the equipment list.');
    await db.query(`UPDATE kernel.equipment_loans SET return_run=$3,return_node=$4,returned_by=$5,returned_at=clock_timestamp()
      WHERE tenant=$1 AND id=$2 AND returned_at IS NULL`,[who.tenant,change.loan,run,node,who.actor]);
  }
  return {rows:[],changed:true,task};
}

function checkDate(day:string){
  if(typeof day!=='string'||!isCalendarDate(day)||day<new Date().toISOString().slice(0,10))
    throw new InvalidPublication('Choose today or a future date in UTC.');
}

export const loanJoin=` LEFT JOIN LATERAL (SELECT * FROM kernel.equipment_terms et
  WHERE et.tenant=l.tenant AND et.loan=l.id ORDER BY revision DESC LIMIT 1) terms ON true `;
export const loanFields=`coalesce(terms.revision,0) AS revision,coalesce(terms.due,l.initial_due)::text AS due,
  CASE WHEN l.returned_at IS NULL THEN terms.requested::text END AS requested,terms.action AS last_action,
  (now() AT TIME ZONE 'UTC')::date::text AS today`;
export type TermAction='schedule'|'extend'|'withdraw'|'approve'|'decline';
export type TermChange={loan:string;revision:number;action:TermAction;day?:string};

export async function updateTerms(cmd:Command,input:TermChange){
  const {db,who}=cmd,{action,loan,revision,day}=input;
  const row=(await db.query(`SELECT l.borrower,l.issue_run,l.issue_node,l.returned_at FROM kernel.equipment_loans l
    WHERE l.tenant=$1 AND l.id=$2 FOR UPDATE`,[who.tenant,loan])).rows[0];
  const borrower=action==='extend'||action==='withdraw';
  if(!row||row.returned_at||borrower!==(row.borrower===who.actor))
    throw new InvalidPublication('This loan is unavailable for that action.');
  const current=(await db.query(`SELECT `+loanFields+`,terms.actor,
    EXISTS(SELECT FROM kernel.equipment_returns er JOIN kernel.runs r USING(tenant,run)
      WHERE (er.tenant,er.loan)=(l.tenant,l.id) AND r.state IN ('ready','waiting')) AS "returning"
    FROM kernel.equipment_loans l`+loanJoin+`WHERE l.tenant=$1 AND l.id=$2`,[who.tenant,loan])).rows[0];
  if(current.revision===revision+1&&current.actor===who.actor&&current.last_action===action&&
    (action==='schedule'?current.due===day:action==='extend'?current.requested===day:day===undefined))return {revision:current.revision};
  if(current.revision!==revision||current.returning)throw new InvalidPublication('The loan changed or a return is in progress. Refresh before continuing.');
  let due:string=current.due,requested:string|null=null;
  if(action==='schedule'||action==='extend'){
    if(!day)throw new InvalidPublication('Choose a return date.');
    checkDate(day);
    if(action==='schedule'&&!due)due=day;
    else if(action==='extend'&&due&&!current.requested&&day>due)requested=day;
    else throw new InvalidPublication('Check the current due date and request a later date.');
  }else{
    if(!current.requested||day!==undefined||!['approve','decline','withdraw'].includes(action))
      throw new InvalidPublication('There is no matching extension request.');
    if(action==='approve'){checkDate(current.requested);due=current.requested;}
  }
  await db.query(`INSERT INTO kernel.equipment_terms(tenant,loan,revision,action,actor,due,requested)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[who.tenant,loan,revision+1,action,who.actor,due,requested]);
  const {definition,version}=(await db.query('SELECT definition,version FROM kernel.runs WHERE tenant=$1 AND run=$2',[who.tenant,row.issue_run])).rows[0];
  await audit(cmd,{definition,revision:version,run:row.issue_run,node:row.issue_node},'equipment.terms_'+action,JSON.stringify({loan,revision:revision+1,due,requested}));
  return {revision:revision+1};
}

export async function reviewLoans({db,who}:Command,filter:string,term:string,page:number){
  if(!['all','overdue','week','pending','unset','returning'].includes(filter)||term.length>100||
     !Number.isInteger(page)||page<0||page>100000)throw new InvalidPublication('Check the loan filters.');
  const {rows}=await db.query(`WITH loans AS (
    SELECT l.id AS loan,d.title,d.reference,p.name AS borrower,l.issued_at,l.borrower=$2 AS own,`+loanFields+`,
      EXISTS(SELECT FROM kernel.equipment_returns er JOIN kernel.runs r USING(tenant,run)
        WHERE (er.tenant,er.loan)=(l.tenant,l.id) AND r.state IN ('ready','waiting')) AS "returning"
    FROM kernel.equipment_loans l JOIN kernel.directory_records d ON (d.tenant,d.id)=(l.tenant,l.asset)
    JOIN kernel.people p ON (p.tenant,p.actor)=(l.tenant,l.borrower)`+loanJoin+`
    WHERE l.tenant=$1 AND l.returned_at IS NULL AND strpos(lower(concat_ws(' ',d.title,d.reference,p.name)),lower($3))>0
  ),picked AS MATERIALIZED (SELECT * FROM loans WHERE CASE $4
    WHEN 'overdue' THEN due<today WHEN 'pending' THEN requested IS NOT NULL AND NOT "returning"
    WHEN 'week' THEN due::date BETWEEN today::date AND today::date+6 WHEN 'unset' THEN due IS NULL
    WHEN 'returning' THEN "returning" ELSE true END),
    n AS (SELECT count(*)::int AS matched,least($5::int,greatest(0,(count(*)::int-1)/20)) AS page FROM picked)
    SELECT n.matched,n.page,p.* FROM n LEFT JOIN picked p ON true
    ORDER BY (requested IS NOT NULL AND NOT "returning") DESC,due NULLS LAST,issued_at,loan LIMIT 20 OFFSET (SELECT page*20 FROM n)`,
    [who.tenant,who.actor,term,filter,page]);
  return pageOf(rows,r=>r.loan);
}
