import {record,InvalidPublication,type Command} from './kernel.ts';
import {fileRefs} from './rich-text.ts';

export type UpdatePost={node:string;revision:number;id:string;body:string};
export async function requestUpdates(cmd:Command,run:string,page:number,post?:UpdatePost){
  const {who,role,db}=cmd;
  const scope=[who.tenant,run];
  const requester=role==='initiator',lead=role==='manager';
  const request=(await db.query(`SELECT definition,version,started_by,requested_for,node,state FROM kernel.runs
    WHERE tenant=$1 AND run=$2 AND NOT EXISTS(SELECT FROM kernel.withdrawal_followups WHERE tenant=$1 AND run=$2)
    `,scope)).rows[0];
  // A team lead reads and writes in the conversation of a customer question, also when somebody else has the job.
  // What an employee writes stays with the person who does the job.
  if(!request||requester&&request.started_by!==who.actor&&request.requested_for!==who.actor||lead&&!request.started_by.startsWith('portal:'))throw Error('Run unavailable');
  const task=request.state==='waiting'?(await db.query(`SELECT assignee,assignment_revision FROM kernel.tasks
    WHERE tenant=$1 AND run=$2 AND node=$3 AND kind='humanTask'`+(lead?'':' AND assignee IS NOT NULL')+`
    AND completed_by IS NULL AND cancelled_at IS NULL `+(post?'FOR UPDATE':'FOR SHARE'),[...scope,request.node])).rows[0]:null;
  if(role==='provider'&&task?.assignee!==who.actor)throw Error('Task unavailable');
  if(post){
    const body=post.body.trim();
    if(!body||post.body.length>20000||body.includes('\0'))throw new InvalidPublication('Write a message of up to 20,000 characters.');
    // A picture in the words must be a file of this request.
    const pictures=fileRefs(body);
    if(pictures.length&&(await db.query('SELECT count(*)::int AS n FROM kernel.attachments WHERE tenant=$1 AND run=$2 AND id=ANY($3::uuid[]) AND NOT quarantined',[...scope,pictures])).rows[0].n!==new Set(pictures).size)
      throw new InvalidPublication('A picture in your message is not with this request. Add it again.');
    const prior=(await db.query('SELECT * FROM kernel.request_updates WHERE tenant=$1 AND run=$2 AND id=$3',[...scope,post.id])).rows[0];
    if(prior){
      if(prior.author!==who.actor||prior.role!==role||prior.node!==post.node||prior.body!==body||prior.assignment_revision!==post.revision)
        throw new InvalidPublication('That message has already been sent with different details.');
    }else{
      if(!task||request.node!==post.node||task.assignment_revision!==post.revision)
        throw new InvalidPublication('The assignment changed. Reload the conversation and check who will receive your message.');
      await db.query(`INSERT INTO kernel.request_updates(tenant,run,node,id,author,role,assignment_revision,body)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[...scope,post.node,post.id,who.actor,role,post.revision,body]);
      await record(cmd,{definition:request.definition,revision:request.version,run,node:post.node},
        requester?'requester.message':'provider.message',post.id);
    }
  }
  const updates=(await db.query(`SELECT u.id,u.role,u.sent_at,u.body,p.name,u.author=$3 AS mine
    FROM kernel.request_updates u LEFT JOIN kernel.people p ON (p.tenant,p.actor)=(u.tenant,u.author)
    WHERE u.tenant=$1 AND u.run=$2 ORDER BY u.sent_at DESC,u.id DESC LIMIT 11 OFFSET $4`,[...scope,who.actor,page*10])).rows;
  return {rows:updates.slice(0,10).reverse(),more:updates.length>10,
    target:task?{node:request.node,revision:task.assignment_revision}:null};
}

// A manager sends the message of an agent. The person who asked sees the name of the agent, and the history has both.
export async function postForAgent(cmd:Command,d:{agent:string;run:string;node:string;revision:number;id:string;words:string}){
  const {who,db}=cmd,request=(await db.query('SELECT definition,version FROM kernel.runs WHERE tenant=$1 AND run=$2',[who.tenant,d.run])).rows[0];
  await db.query(`INSERT INTO kernel.request_updates(tenant,run,node,id,author,role,assignment_revision,body)
    VALUES($1,$2,$3,$4,$5,'provider',$6,$7)`,[who.tenant,d.run,d.node,d.id,d.agent,d.revision,d.words]);
  await record(cmd,{definition:request.definition,revision:request.version,run:d.run,node:d.node},'provider.message',d.id);
}
