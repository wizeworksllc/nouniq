import {validate,type Definition,type Step} from './definition.ts';

export type PackageEntry={name:string;version:number;graph:Definition};
export type WorkflowPackage=PackageEntry & ({format:'nouniq.workflow.v1'}|{format:'nouniq.workflow.v2';dependencies:PackageEntry[]});
export type SignedWorkflowFile={format:'nouniq.signed-workflow.v1';issuer:string;keyId:string;content:string;signature:string};
export function readTransferFile(input:unknown):{workflow:WorkflowPackage;signed?:SignedWorkflowFile}{
  if(!input||typeof input!=='object'||!('format' in input)||input.format!=='nouniq.signed-workflow.v1')
    return {workflow:readWorkflowPackage(input)};
  const file=input as Partial<SignedWorkflowFile>;
  if(Object.keys(file).length!==5||typeof file.issuer!=='string'||!/^[a-f0-9-]{36}$/i.test(file.issuer)||
    typeof file.keyId!=='string'||!/^[A-Za-z0-9_-]{1,48}$/.test(file.keyId)||typeof file.signature!=='string'||
    !/^[A-Za-z0-9_-]{86}$/.test(file.signature)||typeof file.content!=='string'||file.content.length>1048576)
    throw Error('The workflow signature envelope is invalid.');
  return {workflow:readWorkflowPackage(JSON.parse(file.content)),signed:file as SignedWorkflowFile};
}
type ReferenceKind='provider'|'manager'|'team'|'group'|'approvalGroup';
type Reference={key:string;kind:ReferenceKind;source:string};
export const entryKey=(name:string,version:number)=>JSON.stringify([name,version]);
export function childRefs(graph:Definition){return graph.nodes.flatMap(s=>s.type==='children'?s.workflows:[]);}
function readEntry(value:unknown,extra:string[]=[]):PackageEntry{
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Choose a NounIQ workflow package.');
  const p=value as Partial<PackageEntry>;
  if(typeof p.name!=='string'||p.name.length>100||!p.name.trim()||typeof p.version!=='number'||!Number.isSafeInteger(p.version)||p.version<1||
    Object.keys(p).some(k=>!['name','version','graph',...extra].includes(k)))throw Error('Unsupported workflow package or missing source version.');
  validate(p.graph);
  return {name:p.name,version:p.version,graph:p.graph!};
}
export function readWorkflowPackage(input:unknown):WorkflowPackage{
  if(!input||typeof input!=='object'||!('format' in input))throw Error('Choose a NounIQ workflow package.');
  if(input.format==='nouniq.workflow.v1')return {format:input.format,...readEntry(input,['format'])};
  if(input.format!=='nouniq.workflow.v2'||!('dependencies' in input)||!Array.isArray(input.dependencies)||input.dependencies.length>64)
    throw Error('Unsupported workflow package format or dependency count.');
  const root=readEntry(input,['format','dependencies']),entries=input.dependencies.map(d=>readEntry(d));
  const indexed=new Map(entries.map(e=>[entryKey(e.name,e.version),e])),ordered:PackageEntry[]=[],seen=new Set<string>();
  const visiting=new Set([entryKey(root.name,root.version)]);
  let calls=0;
  function visit(e:PackageEntry,depth:number){
    for(const child of childRefs(e.graph)){
      if(++calls>64||depth>8)throw Error('The package exceeds the supported nesting limit.');
      const key=entryKey(child.definition,child.version),dep=indexed.get(key);
      if(!dep||visiting.has(key))throw Error('The package contains a missing or circular dependency.');
      visiting.add(key);visit(dep,depth+1);visiting.delete(key);
      if(!seen.has(key)){ordered.push(dep);seen.add(key);}
    }
  }
  visit(root,1);
  if(ordered.length!==entries.length)throw Error('The package contains duplicate or unused dependencies.');
  return {...root,format:input.format,dependencies:ordered};
}

function rewriteStep(step:Step,resolve:(kind:ReferenceKind,source:string)=>string):Step{
  switch(step.type){
    case 'start':return step.ownerTeam?{...step,ownerTeam:resolve('team',step.ownerTeam)}:step;
    case 'humanTask':return step.assignment==='triage'?step:{...step,assignee:resolve(step.assignment==='team'?'team':'provider',step.assignee)};
    case 'approval':return step.assignment==='requesterManager'?step:{...step,assignee:resolve(step.assignment==='approvalGroup'?'approvalGroup':'manager',step.assignee)};
    case 'entraGroup':return {...step,group:resolve('group',step.group),fallback:resolve('provider',step.fallback)};
    default:return step;
  }
}
export function packageReferences(p:WorkflowPackage):Reference[]{
  const refs=new Map<string,Reference>();
  for(const e of [p,...(p.format==='nouniq.workflow.v2'?p.dependencies:[])]){
    for(const step of e.graph.nodes)rewriteStep(step,(kind,source)=>{
      const key=JSON.stringify([kind,source]);refs.set(key,{key,kind,source});return source;
    });
  }
  return [...refs.values()];
}
export const importedChildName=(root:string,source:string,index:number)=>root.slice(0,44)+' · '+source.slice(0,42)+' · '+(index+1);
export type PackagePin={definition:string;version:number};
export function mapPackageGraph(entry:PackageEntry,pins:Map<string,PackagePin>,values:Record<string,string>):Definition{
  const nodes=entry.graph.nodes.map(step=>{
    if(step.type==='children')return {...step,workflows:step.workflows.map(child=>{
      const pin=pins.get(entryKey(child.definition,child.version));
      if(!pin)throw Error('The package is missing a child workflow.');
      return {...child,...pin};
    })};
    return rewriteStep(step,(kind,source)=>values[JSON.stringify([kind,source])]);
  });
  const graph={nodes,edges:entry.graph.edges};
  validate(graph);
  return graph;
}
export function importEntries(p:Extract<WorkflowPackage,{format:'nouniq.workflow.v2'}>,root:string,values:Record<string,string>){
  const pins=new Map(p.dependencies.map((entry,i)=>[entryKey(entry.name,entry.version),{definition:importedChildName(root,entry.name,i),version:1}]));
  return [...p.dependencies,p].map(source=>({
    source,name:source===p?root:pins.get(entryKey(source.name,source.version))!.definition,graph:mapPackageGraph(source,pins,values)
  }));
}
