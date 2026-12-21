import {record,InvalidPublication,type Command} from './kernel.ts';
import {reservedSlugs} from './portal-address.ts';
import {countDraft} from './draft-activity.ts';
import {rateRequest} from './experience.ts';
import {staffed} from './service-routing.ts';
import {validate} from './definition.ts';
import {requestUpdates} from './request-updates.ts';

import {collectAnswers,parseQuestions,type Question} from './intake.ts';
import {maxFiles,parseFiles} from './attachments.ts';
import {fileRefs,plainRich} from './rich-text.ts';
export type SupportForm={topic:string;prompt:string;provider:string;team?:string;service?:string;includeService?:boolean;serviceCount?:number;questions?:Question[];off?:boolean};
export type Article={id:string;title:string;category:string;body:string;published:boolean};
export type BrandImage={name:string;id:string;data:string};
export type PortalContent={draftDays?:number|null;articles?:Article[];identityLabel?:string;footer?:string;logo?:BrandImage|null;
  domain?:string;challenge?:string;verified?:boolean};
export type PortalSettings=PortalContent&{slug:string;title:string;intro:string;accent:string;enabled:boolean;forms:SupportForm[];revision:number};
export type SupportInput=Record<string,unknown>;

function field(value:unknown,max:number){
  if(typeof value!=='string'||!value.trim()||value.length>max||value.includes('\0'))
    throw new InvalidPublication('Check all required fields and character limits.');
  return value.trim();
}
function id(value:unknown){
  if(typeof value!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value))
    throw new InvalidPublication('Invalid reference.');
  return value;
}

function questions(raw:unknown){
  if(raw===undefined)return {};
  try{
    const questions=parseQuestions(raw,false);
    if(questions.some(q=>q.prefill||!['text','date','choice'].includes(q.kind??'text')||['subject','details','context'].includes(q.id)))
      throw Error('Customer questions support text, choices and dates only.');
    return {questions};
  }catch(e){throw new InvalidPublication((e as Error).message);}
}

function content(input:SupportInput){
  const articles=input.articles??[];
  if(!Array.isArray(articles)||articles.length>30)throw new InvalidPublication('Use up to 30 articles.');
  const items=articles.map(a=>({id:id(a?.id),title:field(a?.title,120),category:field(a?.category,60),
    body:field(a?.body,6000),published:a?.published===true}));
  if(new Set(items.map(a=>a.id)).size!==items.length)throw new InvalidPublication('Duplicate article.');
  // The own address is not a setting. Its own commands change it (own-address.ts).
  let logo=null;
  if(input.logo){
    const image=parseFiles([input.logo])[0];
    if(!image.type.startsWith('image/')||image.bytes.length>256*1024)throw new InvalidPublication('Choose a PNG or JPEG up to 256 KiB.');
    logo={name:image.name,id:image.id,data:image.bytes.toString('base64'),type:image.type};
  }
  return [JSON.stringify(items),input.identityLabel?field(input.identityLabel,60):'',input.footer?field(input.footer,180):'',
    logo?JSON.stringify(logo):null];
}

// Only explicit, version-pinned human services can accept outside input.
// Keep internal service and team identifiers out of the public portal projection.
export async function portalServices(cmd:Command){
  const result=await cmd.db.query(`SELECT s.id,s.definition,v.version,v.graph FROM kernel.service_directory s
    JOIN LATERAL (SELECT version,graph FROM kernel.versions WHERE tenant=s.tenant AND definition=s.definition ORDER BY version DESC LIMIT 1) v ON true
    WHERE s.tenant=$1 AND NOT s.retired AND NOT s.managed AND NOT s.child_only AND s.audience IS NULL ORDER BY s.definition`,[cmd.who.tenant]);
  return result.rows.flatMap(row=>{
    const graph=validate(row.graph),start=graph.nodes.get(graph.start);
    if(start?.type!=='start'||!start.questions||start.questions.length<2||
      start.questions.some(q=>q.prefill||!['text','choice','date'].includes(q.kind??'text'))||
      start.questions.slice(0,2).some(q=>q.providerOnly||q.when||q.kind&&q.kind!=='text'))return [];
    const rest=start.questions.slice(2);
    if(rest.some(q=>q.when&&!rest.some(p=>p.id===q.when!.question)))return [];
    const extra=rest.map((q,i)=>({...q,id:'intake_'+i,...(q.when?{when:{...q.when,
      question:'intake_'+rest.findIndex(p=>p.id===q.when!.question)}}:{})}));
    const nodes=[...graph.nodes.values()];
    if(!nodes.some(n=>n.type==='humanTask')||nodes.some(n=>!['start','humanTask','end'].includes(n.type)))return [];
    return [{key:row.id+'/'+row.version,definition:String(row.definition),version:Number(row.version),
      extra,fields:start.questions.map(q=>q.id),labels:start.questions.map(q=>q.label)}];
  });
}
export type PortalService=Awaited<ReturnType<typeof portalServices>>[number];

export async function configurePortal(cmd:Command,input?:SupportInput){
  const {db,who:{tenant}}=cmd;
  if(input){
    const {enabled,slug,accent,revision}=input;
    if(typeof enabled!=='boolean'||typeof slug!=='string'||!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)||
       typeof revision!=='number'||!Number.isSafeInteger(revision)||revision<0||
       typeof accent!=='string'||!['teal','plum','slate'].includes(accent)||
       !Array.isArray(input.forms)||input.forms.length<1||input.forms.length>8)
      throw new InvalidPublication('Check the portal address, theme and support forms.');
    // A new page cannot take a name that the support zone uses for itself.
    if(revision===0&&reservedSlugs.includes(slug))throw new InvalidPublication('This name is not free. Choose another name.');
    const forms:SupportForm[]=input.forms.map(f=>({topic:field(f?.topic,48),prompt:field(f?.prompt,160),
      ...questions(f?.questions),...(f?.team?{team:id(f.team)}:{}),...(f?.service?{service:field(f.service,65),includeService:f.includeService===true}:{}),provider:f?.provider===''?'':field(f?.provider,128),...(f?.off===true?{off:true}:{})}));
    if(enabled&&forms.every(f=>f.off))throw new InvalidPublication('Keep at least one topic on.');
    if(new Set(forms.map(f=>f.topic.toLowerCase())).size!==forms.length)
      throw new InvalidPublication('Give each form a unique topic.');
    // A topic that is off stays in the settings. Customers cannot see it or use it.
    const live=(f:SupportForm)=>enabled&&!f.off;
    for(const f of forms){
      if([f.provider,f.team,f.service].filter(Boolean).length>1)throw new InvalidPublication('Choose one route per topic.');
      if(live(f)&&f.team&&!await staffed(cmd,f.team))throw new InvalidPublication('Choose a team with an active provider.');
      if(f.service){
        const service=(await portalServices(cmd)).find(s=>s.key===f.service);
        if(live(f)&&!service)throw new InvalidPublication('Choose a current human service with two initial text questions.');
        if(live(f)&&service?.extra.length&&!f.includeService)throw new InvalidPublication('Review and approve the extra public questions for '+f.topic+'.');
        if(service?.extra.length&&f.includeService){
          f.serviceCount=service.extra.length;
          f.questions=questions([...(f.questions??[]),...service.extra]).questions;
        }
      }
    }
    for(const f of forms)if(live(f)&&f.provider&&!(await db.query(
      "SELECT FROM kernel.memberships WHERE tenant=$1 AND actor=$2 AND role='provider'",[tenant,f.provider])).rowCount)
      throw new InvalidPublication('Select an active provider or manager triage.');
    const extra=content(input);
    const days=input.draftDays;
    if(days!=null&&(typeof days!=='number'||![7,30,90,180,365].includes(days)))
      throw new InvalidPublication('Choose a supported draft lifetime.');
    const args=[tenant,slug,enabled,field(input.title,80),field(input.intro,240),accent,JSON.stringify(forms)];
    const changed=revision===0?await db.query(`INSERT INTO kernel.support_portals(tenant,slug,enabled,title,intro,accent,forms,revision)
      VALUES($1,$2,$3,$4,$5,$6,$7,1) ON CONFLICT DO NOTHING`,args):
      await db.query(`UPDATE kernel.support_portals SET enabled=$3,title=$4,intro=$5,accent=$6,forms=$7,revision=revision+1
       WHERE tenant=$1 AND slug=$2 AND revision=$8`,[...args,revision]);
    if(!changed.rowCount)throw new InvalidPublication(revision?'Portal settings changed. Reload before editing.':'That portal address is unavailable.');
    await db.query(`UPDATE kernel.support_portals SET articles=$2,identity_label=$3,footer=$4,logo=$5,
      draft_days=CASE WHEN $7 THEN $6 ELSE draft_days END WHERE tenant=$1`,[tenant,...extra,days??null,days!==undefined]);
    await record(cmd,{definition:'Support portal',revision:revision+1},enabled?'portal.published':'portal.disabled','settings');
  }
  const saved=(await db.query<PortalSettings>('SELECT slug,enabled,title,intro,accent,forms,revision,draft_days AS "draftDays",articles,identity_label AS "identityLabel",footer,logo,domain,verified FROM kernel.support_portals WHERE tenant=$1',[tenant])).rows[0]??null;
  if(saved)for(const form of saved.forms)if(form.serviceCount){
    form.questions=form.questions?.slice(0,-form.serviceCount);
    delete form.serviceCount;
  }
  return saved;
}

type Submit=(key:string,subject:string,details:string,files:unknown,service?:PortalService,values?:Record<string,string>)=>Promise<{run:string}>;
type Answer=(run:string,node:string,id:string,answer:string,verdict?:'confirmed'|'needs_work')=>Promise<boolean>;
export async function supportCommand(cmd:Command,action:string,input:SupportInput,submit:Submit,answer:Answer,attach:(run:string,file:unknown)=>Promise<boolean>,follow:(run:string,key:string,details:string)=>Promise<{run:string}>,solved:(run:string,id:string)=>Promise<void>){
  const {db,who:{tenant,actor}}=cmd;
  const config=(await db.query<PortalSettings>('SELECT revision,forms,draft_days AS "draftDays" FROM kernel.support_portals WHERE tenant=$1 AND enabled FOR SHARE',[tenant])).rows[0];
  if(!config||!actor.startsWith('portal:'))throw Error('Access denied');
  config.forms=config.forms.filter(f=>!f.off);
  if(action==='drafts')return (await db.query(`SELECT id,topic,subject,details,responses,revision,form_revision,updated_at,expires_at
    FROM kernel.support_drafts WHERE tenant=$1 AND actor=$2 AND (expires_at IS NULL OR expires_at>statement_timestamp()) ORDER BY updated_at DESC,id`,[tenant,actor])).rows;
  if(action==='upload'||action==='uploads'||action==='drop-upload'){
    const draft=id(input.draft);
    if(action==='upload'){
      const [file]=parseFiles([input.file]);
      const n=(await db.query('SELECT count(*) FILTER(WHERE draft=$3)::int AS here,count(*)::int AS all FROM kernel.support_uploads WHERE tenant=$1 AND actor=$2',[tenant,actor,draft])).rows[0];
      if(n.here>=maxFiles)throw new InvalidPublication('You can add up to ten files to one question.');
      if(n.all>=50)throw new InvalidPublication('You have many files that are not sent. Send a question, or take some files out first.');
      const saved=await db.query(`INSERT INTO kernel.support_uploads(tenant,actor,draft,id,name,content_type,bytes) VALUES($1,$2,$3,$4,$5,$6,$7)
        ON CONFLICT DO NOTHING`,[tenant,actor,draft,file.id,file.name,file.type,file.bytes]);
      if(!saved.rowCount)throw new InvalidPublication('This file is already added.');
    }
    if(action==='drop-upload')await db.query('DELETE FROM kernel.support_uploads WHERE tenant=$1 AND actor=$2 AND draft=$3 AND id=$4',[tenant,actor,draft,id(input.id)]);
    return (await db.query(`SELECT id,name,content_type AS type,octet_length(bytes) AS size FROM kernel.support_uploads
      WHERE tenant=$1 AND actor=$2 AND draft=$3 ORDER BY added_at,id`,[tenant,actor,draft])).rows;
  }
  if(action==='save-draft'||action==='discard-draft'){
    const key=id(input.id),rev=input.draftRevision;
    if(typeof rev!=='number'||!Number.isSafeInteger(rev)||rev<0)throw new InvalidPublication('Check the draft revision.');
    const changed='This draft changed or is no longer available. Reload My tickets.';
    if(action==='discard-draft'){
      const discarded=await db.query('DELETE FROM kernel.support_drafts WHERE tenant=$1 AND actor=$2 AND id=$3 AND revision=$4',[tenant,actor,key,rev]);
      if(!discarded.rowCount)throw new InvalidPublication(changed);
      await db.query('DELETE FROM kernel.support_uploads WHERE tenant=$1 AND actor=$2 AND draft=$3',[tenant,actor,key]);
      await countDraft(db,tenant,'Portal','discarded');
      return {discarded:true};
    }
    const form=config.forms.find(f=>f.topic===input.topic);
    if(!form||config.revision!==input.revision)throw new InvalidPublication('The portal changed. Refresh before saving.');
    if(input.files!==undefined)throw new InvalidPublication('Attach files when submitting the ticket.');
    const draftText=(v:unknown,max:number)=>v===undefined||v===''?'':field(v,max);
    const subject=draftText(input.subject,120),details=draftText(input.details,20000);
    const answers=collectAnswers(form.questions??[],input.responses??{},true);
    if(!subject&&!details&&!answers.length)throw new InvalidPublication('Enter something to save first.');
    if(!rev)await db.query('DELETE FROM kernel.support_drafts WHERE tenant=$1 AND actor=$2 AND topic=$3 AND expires_at<=statement_timestamp()',[tenant,actor,form.topic]);
    const args=[tenant,actor,key,form.topic,config.revision,subject,details,JSON.stringify(Object.fromEntries(answers.map(a=>[a.id,a.value]))),config.draftDays];
    const saved=rev===0?await db.query(`INSERT INTO kernel.support_drafts(tenant,actor,id,topic,form_revision,subject,details,responses,revision,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,1,now()+$9::int*interval '24 hours') ON CONFLICT DO NOTHING RETURNING revision`,args):
      await db.query(`UPDATE kernel.support_drafts SET subject=$6,details=$7,responses=$8,revision=revision+1,updated_at=now(),expires_at=now()+$9::int*interval '24 hours'
        WHERE tenant=$1 AND actor=$2 AND id=$3 AND topic=$4 AND form_revision=$5 AND revision=$10
          AND (expires_at IS NULL OR expires_at>statement_timestamp()) RETURNING revision`,[...args,rev]);
    if(!saved.rowCount)throw new InvalidPublication(rev?changed:'You already have a draft for this topic. Resume it from My tickets.');
    if(!rev)await countDraft(db,tenant,'Portal','created');
    return saved.rows[0];
  }
  if(action==='submit'){
    const form=config.forms.find(f=>f.topic===input.topic);
    if(!form||input.revision!==config.revision)throw new InvalidPublication('The form has changed. Refresh the portal.');
    const subject=field(input.subject,120),details=field(input.details,20000),key=id(input.id);
    const ids=input.files??[];
    if(!Array.isArray(ids)||ids.length>maxFiles||new Set(ids).size!==ids.length)throw new InvalidPublication('Choose up to ten files.');
    ids.forEach(id);
    if(fileRefs(details).some(f=>!ids.includes(f)))throw new InvalidPublication('A picture in your text is not in your files. Add it again.');
    // A second try of the same question finds its files with the first one. The start checks that both tries are the same.
    const sent=(await db.query('SELECT run FROM kernel.runs WHERE tenant=$1 AND started_by=$2 AND command=$3',[tenant,actor,'@general/'+key])).rows[0];
    const staged=(await db.query<{id:string;name:string;bytes:Buffer}>(sent?`SELECT id,name,bytes FROM kernel.attachments WHERE tenant=$1 AND run=$2 AND at_intake AND id=ANY($3::uuid[])`:
      `SELECT id,name,bytes FROM kernel.support_uploads WHERE tenant=$1 AND actor=$2 AND draft=$3 AND id=ANY($4::uuid[])`,sent?[tenant,sent.run,ids]:[tenant,actor,key,ids])).rows;
    if(staged.length!==ids.length)throw new InvalidPublication('A file is gone. Add it again.');
    const files=ids.map(f=>staged.find(x=>x.id===f)!).map(f=>({id:f.id,name:f.name,data:f.bytes.toString('base64')}));
    // The request keeps the words without marks. It holds 1,000 letters, so a long text is cut there.
    const start='Support / '+form.topic+'\n'+form.prompt+'\n',room=1000-start.length,plain=plainRich(details)||'(Pictures only)';
    const short=plain.length>room?plain.slice(0,room-1).trimEnd()+'…':plain;
    const responses=collectAnswers(form.questions??[],input.responses??{});
    const service=form.service?(await portalServices(cmd)).find(s=>s.key===form.service):undefined;
    if(form.service&&!service)throw new InvalidPublication('This service has changed. Contact the support team to update this form.');
    if((service?.extra.length??0)!==(form.serviceCount??0))throw new InvalidPublication('The service questions have changed. Refresh this form.');
    const extra=responses.filter(a=>service?.extra.some(q=>q.id===a.id));
    const values=Object.fromEntries(extra.map(a=>[service!.fields[2+service!.extra.findIndex(q=>q.id===a.id)],a.value]));
    if(input.draftRevision===undefined&&(await db.query('SELECT FROM kernel.support_drafts WHERE tenant=$1 AND actor=$2 AND id=$3',[tenant,actor,key])).rowCount)
      throw new InvalidPublication('Resume the saved draft before submitting.');
    const {run}=await submit(key,subject,start+short,files,service,values);
    const args=[tenant,run,form.topic,form.provider||null,config.revision,JSON.stringify(responses.filter(a=>!extra.includes(a))),form.team??null,JSON.stringify(extra),details];
    const saved=await db.query(`INSERT INTO kernel.support_tickets(tenant,run,topic,provider,revision,responses,team,service_answers,description)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,args);
    await db.query('DELETE FROM kernel.support_uploads WHERE tenant=$1 AND actor=$2 AND draft=$3',[tenant,actor,key]);
    if(!saved.rowCount&&!(await db.query('SELECT FROM kernel.support_tickets WHERE tenant=$1 AND run=$2 AND responses=$3::jsonb AND service_answers=$4::jsonb AND description IS NOT DISTINCT FROM $5',
      [tenant,run,args[5],args[7],details])).rowCount)throw Error('Start key conflicts with prior input');
    if(saved.rowCount&&input.draftRevision!==undefined){
      if(!Number.isSafeInteger(input.draftRevision))throw new InvalidPublication('Invalid draft revision.');
      const consumed=await db.query(`DELETE FROM kernel.support_drafts WHERE tenant=$1 AND actor=$2 AND id=$3 AND topic=$4
        AND form_revision=$5 AND revision=$6 AND (expires_at IS NULL OR expires_at>statement_timestamp())`,[tenant,actor,id(input.id),form.topic,config.revision,input.draftRevision]);
      if(!consumed.rowCount)throw new InvalidPublication('The draft changed. Reload My tickets before submitting.');
      await countDraft(db,tenant,'Portal','submitted');
    }
    return {run};
  }
  if(action==='tickets'){
    return (await db.query(`SELECT r.run,r.subject,s.topic,r.state,r.closure_kind,r.queued_at,
      EXISTS(SELECT FROM kernel.clarifications c WHERE c.tenant=r.tenant AND c.run=r.run AND c.answer IS NULL AND c.withdrawn_at IS NULL) AS respond
      FROM kernel.support_tickets s JOIN kernel.runs r USING(tenant,run)
      WHERE r.tenant=$1 AND r.started_by=$2 ORDER BY r.queued_at DESC,r.run`,[tenant,actor])).rows;
  }
  const run=id(input.run);
  const ticket=(await db.query(`SELECT r.run,r.subject,s.topic,r.state,r.closure_kind,r.queued_at,r.node,
    (SELECT jsonb_build_object('revision',revision,'satisfaction',satisfaction,'ease',ease) FROM kernel.request_ratings
      WHERE tenant=$1 AND run=$2) AS rating,s.responses||s.service_answers AS responses,r.answers->1->>'value' AS details,s.description
    FROM kernel.support_tickets s JOIN kernel.runs r USING(tenant,run)
    WHERE r.tenant=$1 AND r.run=$2 AND r.started_by=$3`,[tenant,run,actor])).rows[0];
  if(!ticket)throw Error('Run unavailable');
  if(action==='rate')return rateRequest(cmd,run,input);
  if(action==='follow')return follow(run,id(input.id),field(input.details,760));
  // The customer cannot close it alone. A manager sees this and closes it, like for a person in the company.
  if(action==='solved')await solved(run,id(input.id));
  if(action==='attach')await attach(run,input.file);
  if(action==='answer'){
    const {verdict}=input;
    if(verdict!==undefined&&verdict!=='confirmed'&&verdict!=='needs_work')throw new InvalidPublication('Choose a resolution.');
    await answer(run,ticket.node,id(input.id),field(input.answer,1000),verdict);
  }
  const page=Number(input.page??0);
  if(!Number.isSafeInteger(page)||page<0||page>100000)throw new InvalidPublication('Invalid conversation page.');
  const {rows,target,more}=await requestUpdates(cmd,run,page,action==='message'?{
    id:id(input.id),node:typeof input.node==='string'?input.node:'fulfill',revision:Number(input.revision),body:field(input.body,20000)}:undefined);
  const questions=(await db.query(`SELECT id,question,answer,confirmation,verdict,asked_at FROM kernel.clarifications
    WHERE tenant=$1 AND run=$2 AND withdrawn_at IS NULL ORDER BY asked_at DESC`,[tenant,run])).rows;
  const files=(await db.query('SELECT id,name,quarantined,octet_length(bytes) AS size FROM kernel.attachments WHERE tenant=$1 AND run=$2 ORDER BY added_at,id',[tenant,run])).rows;
  const {node,...summary}=ticket;
  const links=(await db.query(`SELECT run,subject FROM kernel.runs JOIN kernel.support_tickets USING(tenant,run)
    WHERE tenant=$1 AND started_by=$2 AND (previous_request=$3 OR run=(SELECT previous_request FROM kernel.runs WHERE tenant=$1 AND run=$3))`,
    [tenant,actor,run])).rows;
  const closing=!!(await db.query("SELECT FROM kernel.withdrawals WHERE tenant=$1 AND run=$2 AND state='pending'",[tenant,run])).rowCount;
  return {...summary,closing,links,node:target?.node,files,questions,messages:rows.map(({mine,body,sent_at,id})=>({mine,body,sent_at,id})),more,revision:target?.revision};
}
