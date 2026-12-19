import {createPrivateKey,createPublicKey,sign,verify} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {readTransferFile,type WorkflowPackage,type SignedWorkflowFile} from './workflow-package.ts';

type Policy={requireSigned?:boolean;signer?:{id:string;privateKey:string};trusted?:{issuer:string;id:string;publicKey:string}[]};
type WorkspacePolicy=Record<string,Policy>;
async function policyFor(tenant:string):Promise<Policy>{
  const path=process.env.NOUNIQ_PACKAGE_TRUST;
  if(!path)return {};
  try{
    const settings:WorkspacePolicy=JSON.parse(await readFile(path,'utf8'));
    if(!settings||Array.isArray(settings)||typeof settings!=='object')throw Error();
    if(!Object.hasOwn(settings,tenant))return {};
    const policy=settings[tenant];
    if(!policy||typeof policy!=='object'||Array.isArray(policy)||Object.keys(policy).some(k=>!['requireSigned','signer','trusted'].includes(k))||
      (policy.requireSigned!==undefined&&typeof policy.requireSigned!=='boolean')||
      (policy.trusted!==undefined&&(!Array.isArray(policy.trusted)||policy.trusted.some(k=>!k||typeof k.issuer!=='string'||typeof k.id!=='string'||typeof k.publicKey!=='string')))||
      (policy.signer!==undefined&&(!policy.signer||typeof policy.signer.id!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(policy.signer.id)||typeof policy.signer.privateKey!=='string')))throw Error();
    return policy;
  }catch{throw Error('Check the workflow signing policy for this workspace.');}
}
function message(file:Pick<SignedWorkflowFile,'format'|'issuer'|'keyId'|'content'>){
  return Buffer.from(JSON.stringify([file.format,file.issuer,file.keyId,file.content]));
}
export async function signWorkflow(tenant:string,workflow:WorkflowPackage):Promise<WorkflowPackage|SignedWorkflowFile>{
  const {signer}=await policyFor(tenant);
  if(!signer)return workflow;
  const envelope={format:'nouniq.signed-workflow.v1' as const,issuer:tenant,keyId:signer.id,content:JSON.stringify(workflow)};
  let signature:string;
  try{
    const key=createPrivateKey(signer.privateKey);
    if(key.asymmetricKeyType!=='ed25519')throw Error();
    signature=sign(null,message(envelope),key).toString('base64url');
  }catch{throw Error('Check the workspace export signing key.');}
  const file={...envelope,signature};
  if(Buffer.byteLength(JSON.stringify(file))>1048576)throw Error('The signed package exceeds the 1 MiB import limit.');
  return file;
}
export async function verifyWorkflow(tenant:string,input:unknown){
  if(input===undefined||Buffer.byteLength(JSON.stringify(input))>1048576)throw Error('Choose a workflow package up to 1 MiB.');
  const {workflow,signed}=readTransferFile(input),policy=await policyFor(tenant);
  if(!signed){
    if(policy.requireSigned)throw Error('This workspace requires a signed workflow from a trusted publisher.');
    return {workflow};
  }
  const matches=(policy.trusted??[]).filter(k=>k.issuer===signed.issuer&&k.id===signed.keyId);
  if(matches.length!==1)throw Error('This workspace does not trust the workflow publisher and key.');
  try{
    if(!matches[0].publicKey.startsWith('-----BEGIN PUBLIC KEY-----'))throw Error();
    const key=createPublicKey(matches[0].publicKey);
    const signature=Buffer.from(signed.signature,'base64url');
    if(key.asymmetricKeyType!=='ed25519'||signature.toString('base64url')!==signed.signature||!verify(null,message(signed),key,signature))throw Error();
  }catch{throw Error('The workflow signature could not be verified.');}
  return {workflow,provenance:{issuer:signed.issuer,keyId:signed.keyId}};
}
