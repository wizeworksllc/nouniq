import test from 'node:test';
import assert from 'node:assert/strict';
import {pollWorkspaces,pulse} from '../src/worker-poll.ts';

test('a failed tenant backs off independently, discovery recovers, and concurrent work drains at shutdown',async()=>{
  let tick=0,round=0,active=0,max=0,stop=false;
  const visited=new Map<string,number[]>(),errors:(string|null)[]=[];
  await pollWorkspaces({
    list:async()=>{if(++round===1)throw Error('temporary discovery failure');return ['one','two','three','four'];},
    step:async id=>{
      max=Math.max(max,++active);
      visited.set(id,[...visited.get(id)??[],tick]);
      await Promise.resolve();active--;
      if(id==='one' && visited.get(id)!.length<3)throw Error('temporary tenant failure');
      return false;
    },
    stopping:()=>stop,now:()=>tick,wait:async ms=>{tick+=ms;if(tick>=2100)stop=true;},
    report:id=>errors.push(id)
  });
  assert.equal(active,0);assert.equal(max,3);
  assert.deepEqual(errors,[null,'one','one']);
  assert.deepEqual(visited.get('one'),[350,700,1400,1750]);
  assert.deepEqual(visited.get('four'),[350,700,1050,1400,1750]);
});

test('each workspace gets a first turn and busy database queues drain without rescanning idle tenants',async()=>{
  let scans=0;
  const order:string[]=[];
  await pollWorkspaces({
    list:async()=>{scans++;return ['busy','quiet','also busy','last'];},
    step:async id=>{order.push(id);return id==='busy'||id==='also busy';},
    activeRounds:3,stopping:()=>scans>=2,report:()=>assert.fail('unexpected polling error'),
  });
  assert.deepEqual(order.slice(0,4),['busy','quiet','also busy','last']);
  assert.deepEqual(order.slice(4),['busy','also busy','busy','also busy']);
});

test('the worker is awake until one queue is silent for too long',()=>{
  let at=0;const heart=pulse(1000,()=>at);
  assert.equal(heart.alive(),true);
  heart.beat('mail');heart.beat('workflow');at=900;heart.beat('mail');
  assert.equal(heart.alive(),true);
  at=1000;assert.equal(heart.alive(),false);
  heart.beat('workflow');assert.equal(heart.alive(),true);
});
