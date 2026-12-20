import {historyFilters} from './execution-filter.ts';
import {InvalidPublication,record,type Command} from './kernel.ts';

const fields:Record<string,Record<string,number|string[]>>={
  initiator:{status:['All requests','Open requests','Closed requests','Waiting for me','Failed fulfillment','Closed without reply','Withdrawn requests'],term:256},
  provider:{filter:['All work','Due today','Overdue','Awaiting reply','High or urgent'],order:['Do first','Highest priority','Due soonest','Oldest step','Service name'],term:256,service:100},
  forecast:{minutes:8,productive:8,growth:8,extra:8,include:['true','false']},
  manager:{owner:256,service:100,state:['','approval','reply','escalated','stuck','nobody','system','done'],term:256,approvalTerm:256,systemTerm:256},
  designer:{filter:Object.keys(historyFilters)}
};
export type ViewRole='forecast'|'initiator'|'provider'|'manager'|'designer';
export type ViewEdit={id:string;revision:number;name:string;filters:unknown}|{id:string;revision:number;remove:true};
export type SavedView={id:string;revision:number;name:string;filters:Record<string,string>};

function validated(role:ViewRole,input:unknown){
  const allowed=fields[role];
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==Object.keys(allowed).length)
    throw new InvalidPublication('Check the filters for this view.');
  const result:Record<string,string>={};
  for(const [key,rule] of Object.entries(allowed)){
    const value=(input as Record<string,unknown>)[key];
    if(typeof value!=='string'||value.includes('\0')||(typeof rule==='number'?value.length>rule:!rule.includes(value)))
      throw new InvalidPublication('Check the filters for this view.');
    result[key]=value;
  }
  if(role==='forecast'){
    for(const [key,min,max] of [['minutes',1,1440],['productive',1,100],['growth',-100,500],['extra',0,10000]] as const){
      const n=Number(result[key]);
      if(!result[key].trim()||!Number.isFinite(n)||n<min||n>max)
        throw new InvalidPublication('Check forecast assumptions.');
      result[key]=String(n);
    }
  }
  return result;
}

export async function savedViews(cmd:Command,role:ViewRole,edit?:ViewEdit){
  const {db,who}=cmd,scope=[who.tenant,who.actor,role];
  if(edit){
    const removing='remove' in edit;
    const name=removing?null:edit.name.trim(),filters=removing?null:validated(role,edit.filters);
    if(!removing&&(!name||name.length>60||name.includes('\0')))throw new InvalidPublication('Give this view a short name.');
    // Serialize the name and quota checks across tabs for this actor and list.
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,103))',[JSON.stringify(scope)]);
    const args=[...scope,edit.id,name,filters];
    const prior=(await db.query(`SELECT revision,name IS NOT DISTINCT FROM $5 AND filters IS NOT DISTINCT FROM $6 AS same,
      name IS NULL AS removed FROM kernel.saved_views WHERE tenant=$1 AND actor=$2 AND role=$3 AND id=$4`,args)).rows[0];
    if(!(prior?.same&&prior.revision===edit.revision+1)){
      if((prior?.revision??0)!==edit.revision||prior?.removed||(!prior&&removing))
        throw new InvalidPublication('This view changed. Reload saved views and try again.');
      if(!removing){
        const check=(await db.query(`SELECT count(*)::int AS total,bool_or(lower(name)=lower($4) AND id<>$5) AS duplicate
          FROM kernel.saved_views WHERE tenant=$1 AND actor=$2 AND role=$3 AND name IS NOT NULL`,[...scope,name,edit.id])).rows[0];
        if(check.duplicate)throw new InvalidPublication('Choose a different name for this view.');
        if(!prior&&check.total>=30)throw new InvalidPublication('Remove a saved view before adding another. Each list supports 30.');
      }
      if(prior)await db.query(`UPDATE kernel.saved_views SET name=$5,filters=$6,revision=revision+1
        WHERE tenant=$1 AND actor=$2 AND role=$3 AND id=$4`,args);
      else await db.query(`INSERT INTO kernel.saved_views(tenant,actor,role,id,name,filters,revision)
        VALUES($1,$2,$3,$4,$5,$6,1)`,args);
      await record(cmd,{definition:'Saved views',revision:edit.revision+1,node:edit.id},
        removing?'view.removed':prior?'view.updated':'view.created',role);
    }
  }
  return (await db.query<SavedView>(`SELECT id,revision,name,filters FROM kernel.saved_views
    WHERE tenant=$1 AND actor=$2 AND role=$3 AND name IS NOT NULL ORDER BY lower(name),id`,scope)).rows;
}
