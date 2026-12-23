import {InvalidAnswers} from './intake.ts';
import type {Kernel} from './kernel.ts';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// Everything that the page behind an email link can ask for.
export async function serveRequestLink(action:string,data:Record<string,unknown>,kernel:Kernel){
  const {key,node,id,answer,verdict,mail}=data;
  if(typeof key!=='string'||!/^[\w-]{20,64}$/.test(key))throw Error('Run unavailable');
  if(action==='open')return kernel.openRequestLink(key);
  if(action==='mail'&&typeof mail==='boolean')return kernel.requestLinkMail(key,mail);
  if(action==='answer'){
    if(typeof node!=='string'||typeof id!=='string'||!uuid.test(id)||typeof answer!=='string'||verdict!==undefined&&verdict!=='confirmed'&&verdict!=='needs_work')throw new InvalidAnswers('Check your answer.');
    return kernel.answerRequestLink(key,node,id,answer,verdict);
  }
  return null;
}
