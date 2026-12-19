import type {PoolClient} from 'pg';
import type {Identity} from './kernel.ts';
import {InvalidAnswers,isCalendarDate} from './intake.ts';

export type NounField={key:string;label:string;kind:'text'|'date'|'relation';required:boolean;restricted?:boolean;target?:'asset'|'place'|'custom'};
type Context={db:PoolClient;who:Identity};
export type NounInput={id:string;revision:number;type:string;version:number;reference:string;title:string;custodian:string|null;archived:boolean;values:unknown};
function dictionary(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
function fail(message:string):never{throw new InvalidAnswers(message);}
function validText(value:unknown,max:number):value is string{return typeof value==='string'&&!!value.trim()&&value.length<=max&&!value.includes('\0');}
export function nounFields(data:unknown):NounField[]{
  if(!Array.isArray(data)||data.length>16)fail('Use up to sixteen record fields.');
  const keys=new Set<string>();
  return data.map(field=>{
    if(!dictionary(field)||Object.keys(field).some(k=>!['key','label','kind','required','target','restricted'].includes(k))||
       typeof field.key!=='string'||!/^f[1-9][0-9]{0,7}$/.test(field.key)||keys.has(field.key)||
       !validText(field.label,100)||typeof field.required!=='boolean'||field.restricted!==undefined&&typeof field.restricted!=='boolean')fail('Give each field a unique key, label and requirement.');
    keys.add(field.key);
    const {key,kind,required,target}=field,label=field.label.trim();
    const privacy=field.restricted===true?{restricted:true}:{};
    if(kind==='relation'){
      if(target!=='asset'&&target!=='place'&&target!=='custom')fail('Choose the related record category.');
      return {key,kind,required,label,target,...privacy};
    }
    if(kind!=='text'&&kind!=='date'||target!==undefined)fail('Choose a supported field type.');
    return {key,kind,required,label,...privacy};
  });
}

export async function saveType({db,who}:Context,id:string,revision:number,title:string,input:unknown){
  const fields=nounFields(input);
  if(!validText(title,100))fail('Give the record type a name of up to 100 characters.');
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,97))',[who.tenant]);
  const previous=(await db.query(`SELECT t.revision,s.fields FROM kernel.noun_types t JOIN kernel.noun_schemas s
    ON (s.tenant,s.type_id,s.version)=(t.tenant,t.id,t.revision) WHERE t.tenant=$1 AND t.id=$2 FOR UPDATE OF t`,[who.tenant,id])).rows[0];
  if((previous?.revision??0)!==revision)fail('The record type changed. Reload its current version.');
  if((await db.query('SELECT FROM kernel.noun_types WHERE tenant=$1 AND lower(title)=lower($2) AND id<>$3',[who.tenant,title.trim(),id])).rowCount)
    fail('Choose a different record type name.');
  if(previous){
    const old:NounField[]=previous.fields;
    for(const field of old){
      const next=fields.find(f=>f.key===field.key);
      if(field.restricted&&!next?.restricted)fail('Administrator-only fields cannot be made public by a schema edit.');
      if(!next||next.kind!==field.kind||next.target!==field.target||next.required&&!field.required)
        fail('Keep existing fields and their types. Optional fields must remain optional.');
    }
    if(fields.some(f=>f.required&&!old.some(o=>o.key===f.key)))fail('New fields on an existing type must be optional.');
    await db.query('UPDATE kernel.noun_types SET revision=revision+1,title=$3 WHERE tenant=$1 AND id=$2',[who.tenant,id,title.trim()]);
  }else await db.query('INSERT INTO kernel.noun_types VALUES($1,$2,$3,1)',[who.tenant,id,title.trim()]);
  await db.query('INSERT INTO kernel.noun_schemas VALUES($1,$2,$3,$4,$5)',[who.tenant,id,revision+1,title.trim(),JSON.stringify(fields)]);
  return {id,revision:revision+1};
}

export async function saveNoun({db,who}:Context,input:NounInput){
  const {id,revision,type,version,reference,title,custodian,archived}=input;
  if(!validText(reference,100)||!validText(title,160)||!dictionary(input.values))fail('Supply a reference, name and record values.');
  const schema=(await db.query(`SELECT s.fields FROM kernel.noun_types t JOIN kernel.noun_schemas s ON
    (s.tenant,s.type_id,s.version)=(t.tenant,t.id,t.revision) WHERE t.tenant=$1 AND t.id=$2 AND t.revision=$3 FOR SHARE OF t`,[who.tenant,type,version])).rows[0];
  if(!schema)fail('The record type changed. Reload its current version.');
  const fields:NounField[]=schema.fields,values=input.values,properties:Record<string,string>={},links:{field:string;id:string}[]=[];
  if(Object.keys(values).some(key=>!fields.some(f=>f.key===key)))fail('A field does not belong to this record type.');
  if(custodian && !(await db.query("SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='initiator'",[who.tenant,custodian])).rowCount)
    fail('Choose an active workspace requester.');
  for(const field of fields){
    const raw=values[field.key];
    if(raw===undefined||raw===''){if(field.required)fail('Complete '+field.label+'.');continue;}
    if(!validText(raw,500))fail('Use up to 500 characters for '+field.label+'.');
    const value=raw.trim();
    if(field.kind==='date'&&!isCalendarDate(value))fail('Choose a valid date for '+field.label+'.');
    if(field.kind==='relation'){
      const target=(await db.query('SELECT id FROM kernel.directory_records WHERE tenant=$1 AND id::text=$2 AND kind=$3 AND (NOT archived OR EXISTS(SELECT FROM kernel.noun_relations WHERE tenant=$1 AND id=$4 AND field=$5 AND related::text=$2)) FOR SHARE',[who.tenant,value,field.target,id,field.key])).rows[0];
      if(!target||target.id===id)fail('Choose an available related record for '+field.label+'.');
      links.push({field:field.key,id:target.id});
    }else properties[field.key]=value;
  }
  const args=[who.tenant,id,reference.trim(),title.trim(),custodian,archived];
  const result=revision===0?await db.query(`INSERT INTO kernel.directory_records(tenant,id,kind,reference,title,custodian,archived,created_by)
    VALUES($1,$2,'custom',$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING revision`,[...args,who.actor]):
    await db.query(`UPDATE kernel.directory_records SET title=$4,custodian=$5,archived=$6,revision=revision+1
      WHERE tenant=$1 AND id=$2 AND reference=$3 AND revision=$7 AND kind='custom' AND EXISTS
      (SELECT FROM kernel.noun_items i WHERE i.tenant=$1 AND i.id=$2 AND i.type_id=$8) RETURNING revision`,[...args,revision,type]);
  if(!result.rowCount)fail('The record changed or its reference is already in use.');
  await db.query(`INSERT INTO kernel.noun_items VALUES($1,$2,$3,$4,$5) ON CONFLICT(tenant,id) DO UPDATE
    SET version=excluded.version,properties=excluded.properties`,[who.tenant,id,type,version,JSON.stringify(properties)]);
  await db.query('DELETE FROM kernel.noun_relations WHERE tenant=$1 AND id=$2',[who.tenant,id]);
  for(const link of links)await db.query('INSERT INTO kernel.noun_relations VALUES($1,$2,$3,$4)',[who.tenant,id,link.field,link.id]);
  return {id,revision:result.rows[0].revision};
}

export async function readNoun({db,who}:Context,role:'initiator'|'designer',id:string){
  const item=(await db.query(`SELECT r.id,r.reference,r.title,r.revision,r.archived,i.type_id AS type,i.version,i.properties,s.title AS type_title,s.fields
    FROM kernel.directory_records r JOIN kernel.noun_items i USING(tenant,id) JOIN kernel.noun_schemas s
    ON (s.tenant,s.type_id,s.version)=(i.tenant,i.type_id,i.version) WHERE r.tenant=$1 AND r.id=$2
    AND ($3='designer' OR NOT r.archived AND (r.custodian IS NULL OR r.custodian=$4)) FOR SHARE OF r`,[who.tenant,id,role,who.actor])).rows[0];
  if(!item)throw new Error('Workspace record unavailable');
  const links=(await db.query(`SELECT l.field,r.id,r.reference,r.title,r.archived FROM kernel.noun_relations l
    JOIN kernel.directory_records r ON (r.tenant,r.id)=(l.tenant,l.related) WHERE l.tenant=$1 AND l.id=$2
    AND ($3='designer' OR NOT r.archived AND (r.custodian IS NULL OR r.custodian=$4))`,[who.tenant,id,role,who.actor])).rows;
  if(role==='designer')return {...item,links};
  // Apply the latest disclosure rules even to records pinned to an older schema.
  const current=await db.query<{fields:NounField[]}>(`SELECT s.fields FROM kernel.noun_types t JOIN kernel.noun_schemas s
    ON (s.tenant,s.type_id,s.version)=(t.tenant,t.id,t.revision) WHERE t.tenant=$1 AND t.id=$2`,[who.tenant,item.type]);
  const visible=new Set((current.rows[0]?.fields??[]).filter(f=>!f.restricted).map(f=>f.key));
  return {...item,fields:item.fields.filter((f:NounField)=>visible.has(f.key)),
    properties:Object.fromEntries(Object.entries(item.properties).filter(([key])=>visible.has(key))),
    links:links.filter(link=>visible.has(link.field))};
}
