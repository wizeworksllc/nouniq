import {setTimeout as sleep} from 'node:timers/promises';

// Each queue says "I am awake" when it starts a turn. One queue that is silent for five minutes hangs:
// the longest single call ends after two minutes, and a database that is away still gives a turn each 30 seconds.
export function pulse(limit=300000,now=Date.now){
  const last=new Map<string,number>();
  return {beat:(queue:string)=>void last.set(queue,now()),alive:()=>[...last.values()].every(at=>now()-at<limit)};
}

type PollOptions={
  list:()=>Promise<string[]>;step:(id:string)=>Promise<boolean>;stopping:()=>boolean;
  report:(id:string|null,error:unknown)=>void;
  activeRounds?:number;now?:()=>number;wait?:(milliseconds:number)=>Promise<void>;
};

export async function pollWorkspaces({list,step,stopping,report,activeRounds=1,now=Date.now,wait=sleep}:PollOptions){
  const failures=new Map<string,{attempts:number;retryAt:number}>();
  const backoff=(attempts:number)=>Math.min(30000,350*2**Math.min(attempts-1,7));
  let discoveryFailures=0;
  while(!stopping()){
    let tenants:string[];
    try{tenants=await list();discoveryFailures=0;}
    catch(error){
      report(null,error);
      if(!stopping())await wait(backoff(++discoveryFailures));
      continue;
    }
    const current=new Set(tenants);
    for(const id of failures.keys())if(!current.has(id))failures.delete(id);
    let eligible=Array.from(current).filter(id=>(failures.get(id)?.retryAt??0)<=now());
    let progressed=false;
    // Give every workspace one turn before draining additional database-local work.
    for(let round=0;round<activeRounds&&eligible.length&&!stopping();round++){
      const readyAgain:string[]=[];
      let index=0;
      async function visit(){
        while(!stopping()&&index<eligible.length){
          const id=eligible[index++];
          try{
            if(await step(id)){
              progressed=true;
              readyAgain.push(id);
            }
            failures.delete(id);
          }catch(error){
            report(id,error);
            const attempts=(failures.get(id)?.attempts??0)+1;
            failures.set(id,{attempts,retryAt:now()+backoff(attempts)});
          }
        }
      }
      await Promise.all(Array.from({length:Math.min(3,eligible.length)},visit));
      eligible=readyAgain;
    }
    if(!progressed&&!stopping())await wait(350);
  }
}
