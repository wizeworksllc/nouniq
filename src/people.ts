import type {Command} from './kernel.ts';
import {InvalidPublication,record} from './kernel.ts';
import type {PersonEntry} from './people-file.ts';

// Everybody at the company (ADR-039). A person without an account has an id that starts with "person:".
export const withoutAccount=(actor:string)=>actor.startsWith('person:');
export type PersonInput={id:string;revision:number;name:string;job:string|null;email:string|null;phone:string|null;team:string|null};
const source={definition:'People',revision:1};

export async function savePerson(cmd:Command,p:PersonInput){
  const {db,who}=cmd,args=[who.tenant,p.id];
  if(p.team&&!(await db.query('SELECT FROM kernel.teams WHERE tenant=$1 AND id=$2',[who.tenant,p.team])).rowCount)throw new InvalidPublication('Choose a team of this workspace.');
  if(p.email&&(await db.query('SELECT FROM kernel.people WHERE tenant=$1 AND email=$2 AND actor<>$3',[who.tenant,p.email,p.id])).rowCount)
    throw new InvalidPublication('Another person here has this email already.');
  const old=(await db.query<{name:string;revision:number}>('SELECT name,revision FROM kernel.people WHERE tenant=$1 AND actor=$2 FOR UPDATE',args)).rows[0];
  if(!old){
    if(p.revision!==0||!withoutAccount(p.id))throw new InvalidPublication('This person is not here anymore.');
    await db.query('INSERT INTO kernel.people(tenant,actor,name,job,email,phone,team) VALUES($1,$2,$3,$4,$5,$6,$7)',[...args,p.name,p.job,p.email,p.phone,p.team]);
    await record(cmd,source,'person.added',JSON.stringify({actor:p.id}));
    return {id:p.id};
  }
  if(old.revision!==p.revision)throw new InvalidPublication('Somebody else changed this person. Look at it again.');
  // The name of an account belongs to the person who signs in.
  await db.query('UPDATE kernel.people SET name=$3,job=$4,email=$5,phone=$6,team=$7,revision=revision+1 WHERE tenant=$1 AND actor=$2',
    [...args,withoutAccount(p.id)?p.name:old.name,p.job,p.email,p.phone,p.team]);
  await record(cmd,source,'person.updated',JSON.stringify({actor:p.id}));
  return {id:p.id};
}

export async function deletePerson(cmd:Command,id:string){
  const {db,who}=cmd,args=[who.tenant,id];
  if(!withoutAccount(id))throw new InvalidPublication('This person has an account. Take the access away in “Roles and access”.');
  const old=(await db.query<{email:string|null}>('SELECT email FROM kernel.people WHERE tenant=$1 AND actor=$2 FOR UPDATE',args)).rows[0];
  if(!old)return {deleted:false};
  if((await db.query('SELECT FROM kernel.directory_records WHERE tenant=$1 AND custodian=$2 LIMIT 1',args)).rowCount)throw new InvalidPublication('Things are only for this person now. Change that first.');
  // Work and loans must not lose the person that they are for (ADR-042).
  if((await db.query("SELECT FROM kernel.runs WHERE tenant=$1 AND requested_for=$2 AND state IN ('ready','waiting') LIMIT 1",args)).rowCount)throw new InvalidPublication('Requests for this person are still open. Finish or cancel them first.');
  if((await db.query('SELECT FROM kernel.equipment_loans WHERE tenant=$1 AND borrower=$2 LIMIT 1',args)).rowCount)throw new InvalidPublication('This person has or had things on loan. The history needs the name, so the person stays.');
  // The link in an email must not bring back somebody who is deleted.
  if(old.email)await db.query(`UPDATE kernel.invites SET revoked_at=now(),address='@'||split_part(address,'@',2)
    WHERE tenant=$1 AND address=$2 AND sent_at IS NOT NULL AND redeemed_at IS NULL AND revoked_at IS NULL`,[who.tenant,old.email]);
  await db.query('DELETE FROM kernel.reporting_lines WHERE tenant=$1 AND actor=$2',args);
  await db.query('DELETE FROM kernel.people WHERE tenant=$1 AND actor=$2',args);
  await record(cmd,source,'person.deleted',JSON.stringify({actor:id}));
  return {deleted:true};
}

// A file only adds. A person whose email is here already stays as they are.
export async function importPeople(cmd:Command,rows:PersonEntry[],id:()=>string){
  const {db,who}=cmd,teams=new Map((await db.query<{id:string;name:string}>('SELECT id,name FROM kernel.teams WHERE tenant=$1',[who.tenant])).rows.map(t=>[t.name.toLowerCase(),t.id]));
  const lost=rows.find(r=>r.team&&!teams.has(r.team.toLowerCase()));
  if(lost)throw new InvalidPublication('There is no team “'+lost.team+'”. Make the team first, or leave it empty.');
  let added=0;
  for(const r of rows){
    const done=await db.query(`INSERT INTO kernel.people(tenant,actor,name,job,email,phone,team) SELECT $1,$2,$3,$4,$5,$6,$7
      WHERE $5::text IS NOT NULL OR NOT EXISTS(SELECT FROM kernel.people p WHERE p.tenant=$1 AND lower(p.name)=lower($3) AND p.job IS NOT DISTINCT FROM $4) ON CONFLICT DO NOTHING`,
      [who.tenant,id(),r.name,r.job,r.email,r.phone,r.team?teams.get(r.team.toLowerCase()):null]);
    added+=done.rowCount??0;
  }
  if(added)await record(cmd,source,'person.imported',JSON.stringify({count:added}));
  return {added,skipped:rows.length-added};
}
