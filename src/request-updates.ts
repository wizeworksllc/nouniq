import {record,InvalidPublication,type Command} from './kernel.ts';

export type UpdatePost={node:string;revision:number;id:string;body:string};
export async function requestUpdates(cmd:Command,run:string,page:number,post?:UpdatePost){
  const {who,role,db}=cmd;
  const scope=[who.tenant,run];
  const requester=role==='initiator';
  const request=(await db.query(`SELECT definition,version,started_by,node,state FROM kernel.runs
    WHERE tenant=$1 AND run=$2 AND NOT EXISTS(SELECT FROM kernel.withdrawal_followups WHERE tenant=$1 AND run=$2)
    `,scope)).rows[0];
  if(!request||requester&&request.started_by!==who.actor)throw Error('Run unavailable');
  const task=request.state==='waiting'?(await db.query(`SELECT assignee,assignment_revision FROM kernel.tasks
    WHERE tenant=$1 AND run=$2 AND node=$3 AND kind='humanTask' AND assignee IS NOT NULL
    AND completed_by IS NULL AND cancelled_at IS NULL `+(post?'FOR UPDATE':'FOR SHARE'),[...scope,request.node])).rows[0]:null;
  if(!requester&&task?.assignee!==who.actor)throw Error('Task unavailable');
  if(post){
    const body=post.body.trim();
    if(!body||post.body.length>1000||body.includes('\0'))throw new InvalidPublication('Write a message of up to 1,000 characters.');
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
