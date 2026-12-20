import {InvalidPublication,record,type Command} from './kernel.ts';

export type AdvisoryEdit={
  id:string;revision:number;definition:string;kind:'guide'|'incident'|'maintenance';
  state:'published'|'resolved'|'withdrawn';title:string;body:string;starts_at:string|null;ends_at:string|null;
};
export type Reaction={id:string;revision:number;sequence:number;following:boolean;helpful:boolean|null};
type Current=AdvisoryEdit & {created_at:string;phase:string};
export type Notice=Current & Reaction & {unread:boolean};
export type Board={services:string[];rows:(Current & {
  followers:number;helpful:number;negative:number;history:(AdvisoryEdit & {created_at:string;name:string})[]
})[]};

const latest=`WITH latest AS (
 SELECT DISTINCT ON (id) * FROM kernel.service_advisories WHERE tenant=$1 ORDER BY id,revision DESC
), current_posts AS (
 SELECT *,CASE WHEN state<>'published' THEN state WHEN ends_at<=now() THEN 'ended'
   WHEN starts_at>now() THEN 'scheduled' WHEN kind='guide' THEN 'guide' ELSE 'active' END AS phase
 FROM latest
), responses AS (
 SELECT DISTINCT ON (id,actor) * FROM kernel.advisory_responses WHERE tenant=$1 ORDER BY id,actor,sequence DESC
) `;
const fields='p.id,p.revision,p.definition,p.kind,p.state,p.title,p.body,p.starts_at,p.ends_at,p.created_at,p.phase';

async function services({who,db}:Command){
  return (await db.query(`SELECT definition FROM kernel.service_directory s WHERE tenant=$1
    AND NOT (managed OR retired OR child_only) AND EXISTS(SELECT FROM kernel.versions v
      WHERE v.tenant=s.tenant AND v.definition=s.definition) ORDER BY definition`,[who.tenant])).rows.map(r=>String(r.definition));
}

export async function board(cmd:Command){
  const rows=(await cmd.db.query(latest+'SELECT '+fields+`,
    (SELECT count(*)::int FROM responses r WHERE r.id=p.id AND following) AS followers,
    (SELECT count(*)::int FROM responses r WHERE r.id=p.id AND r.revision=p.revision AND helpful) AS helpful,
    (SELECT count(*)::int FROM responses r WHERE r.id=p.id AND r.revision=p.revision AND NOT helpful) AS negative,
    (SELECT jsonb_agg(jsonb_build_object('revision',a.revision,'state',a.state,'kind',a.kind,'title',a.title,
      'body',a.body,'starts_at',a.starts_at,'ends_at',a.ends_at,'created_at',a.created_at,'name',u.name)
      ORDER BY a.revision DESC) FROM kernel.service_advisories a JOIN kernel.people u ON (u.tenant,u.actor)=(a.tenant,a.author)
      WHERE a.tenant=p.tenant AND a.id=p.id) AS history
    FROM current_posts p ORDER BY p.created_at DESC,p.id`,[cmd.who.tenant])).rows;
  return {services:await services(cmd),rows};
}

// What a worker may read: the posts of the services this person can use, with the feedback of the readers.
export type Guide=Current & {author:string;followers:number;helpful:number;negative:number};
export async function library({db,who}:Command,allowed:string[]):Promise<Guide[]>{
  return (await db.query(latest+'SELECT '+fields+`,u.name AS author,
    (SELECT count(*)::int FROM responses r WHERE r.id=p.id AND following) AS followers,
    (SELECT count(*)::int FROM responses r WHERE r.id=p.id AND r.revision=p.revision AND helpful) AS helpful,
    (SELECT count(*)::int FROM responses r WHERE r.id=p.id AND r.revision=p.revision AND NOT helpful) AS negative
    FROM current_posts p JOIN kernel.people u ON (u.tenant,u.actor)=(p.tenant,p.author)
    WHERE p.definition=ANY($2::text[]) AND p.phase NOT IN ('withdrawn','ended') AND (p.state<>'resolved' OR p.created_at>now()-interval '7 days')
    ORDER BY (p.kind='guide'),p.created_at DESC,p.id`,[who.tenant,allowed])).rows;
}

export async function notices({db,who}:Command,allowed:string[]){
  return (await db.query(latest+'SELECT '+fields+`,
    coalesce(r.sequence,0) AS sequence,coalesce(r.following,false) AS following,
    coalesce(r.following AND r.revision<p.revision,false) AS unread,
    CASE WHEN r.revision=p.revision THEN r.helpful END AS helpful
    FROM current_posts p LEFT JOIN responses r ON p.id=r.id AND r.actor=$2
    WHERE p.definition=ANY($3::text[]) AND p.phase NOT IN ('withdrawn','ended')
      AND (p.state<>'resolved' OR p.created_at>now()-interval '7 days')
    ORDER BY unread DESC,following DESC,(p.kind='guide'),p.created_at DESC,p.id`,
    [who.tenant,who.actor,allowed])).rows;
}

function validDate(s:string|null){
  return typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
}
const changed=()=>new InvalidPublication('This update has changed. Refresh before trying again.');
export async function publishNotice(cmd:Command,edit:AdvisoryEdit){
  const {who,db}=cmd,{id,revision,definition,kind,state,starts_at,ends_at}=edit;
  const title=edit.title.trim(),body=edit.body.trim();
  if(!['incident','guide','maintenance'].includes(kind)||!['published','resolved','withdrawn'].includes(state)||
    !title||title.length>120||!body||body.length>2000||kind==='guide'&&state==='resolved')
    throw new InvalidPublication('Check the update type, title and guidance.');
  if(kind==='maintenance'?(!validDate(starts_at)||!validDate(ends_at)||Date.parse(starts_at!)>=Date.parse(ends_at!)):starts_at!==null||ends_at!==null)
    throw new InvalidPublication('Set a start and a later end for maintenance only.');
  const prev=(await db.query('SELECT * FROM kernel.service_advisories WHERE tenant=$1 AND id=$2 ORDER BY revision DESC LIMIT 1',[who.tenant,id])).rows[0];
  if(prev?.revision===revision+1&&prev.author===who.actor&&prev.state===state&&prev.definition===definition&&prev.kind===kind&&
    prev.title===title&&prev.body===body&&(prev.starts_at?.toISOString()??null)===starts_at&&(prev.ends_at?.toISOString()??null)===ends_at)
    return {id,revision:prev.revision};
  if((prev?.revision??0)!==revision||prev&&(prev.definition!==definition||prev.kind!==kind||prev.state==='withdrawn')||
     !prev&&state!=='published')throw changed();
  if(state==='published'&&!(await services(cmd)).includes(definition))throw new InvalidPublication('Choose an available published service.');
  if(state==='published'&&ends_at&&Date.parse(ends_at)<=Date.now())throw new InvalidPublication('Choose a future end for maintenance.');
  await db.query(`INSERT INTO kernel.service_advisories(tenant,id,revision,definition,kind,state,title,body,starts_at,ends_at,author)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[who.tenant,id,revision+1,definition,kind,state,title,body,starts_at,ends_at,who.actor]);
  await record(cmd,{definition,revision:revision+1},'service.update_'+state,id);
  return {id,revision:revision+1};
}

export async function respond(cmd:Command,allowed:string[],input:Reaction){
  const {db,who}=cmd,{id,revision,sequence,following,helpful}=input;
  const post=(await notices(cmd,allowed)).find(p=>p.id===id);
  if(!post||post.revision!==revision)throw changed();
  if(post.sequence===sequence+1&&post.following===following&&post.helpful===helpful)return {sequence:post.sequence};
  if(post.sequence!==sequence||typeof following!=='boolean'||helpful!==null&&typeof helpful!=='boolean')throw changed();
  await db.query(`INSERT INTO kernel.advisory_responses(tenant,id,actor,sequence,revision,following,helpful)
    VALUES($1,$2,$3,$4,$5,$6,$7)`,[who.tenant,id,who.actor,sequence+1,revision,following,helpful]);
  await record(cmd,{definition:post.definition,revision},'service.update_response',id);
  return {sequence:sequence+1};
}
