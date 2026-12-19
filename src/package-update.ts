import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
import {validate,type Definition,type Step} from './definition.ts';
import {entryKey,mapPackageGraph,type PackageEntry,type PackagePin,type WorkflowPackage} from './workflow-package.ts';

export type MergeChoice='local'|'incoming';
export type MergeConflict={id:string;field:string;local?:unknown;incoming?:unknown;choice?:MergeChoice};
export type PackageUpdateOptions={apply:boolean;revision:number;token?:string;publish?:boolean;bindings?:Record<string,string|null>;choices?:Record<string,MergeChoice>};
export type PackageMember={definition:string;source_name:string;source_version:number;imported_revision:number;
  graph:Definition|null;current:Definition;revision:number;published:boolean;issuer:string};
type Bundle=Extract<WorkflowPackage,{format:'nouniq.workflow.v2'}>;
export type UpdateItem={name:string;sourceName:string;sourceVersion:number;revision:number;nextRevision:number;published:boolean;
  before:Definition|null;incoming:Definition;after:Definition;edited:boolean;write:boolean;conflicts:MergeConflict[];issue?:string};
function object(value:unknown):value is Record<string,unknown>{
  return value!==null&&typeof value==='object'&&!Array.isArray(value);
}

function reconcile(name:string,base:Definition|null,local:Definition,incoming:Definition,choices:Record<string,MergeChoice>){
  const conflicts:MergeConflict[]=[];
  function choose(path:string[],left:unknown,right:unknown){
    const id=JSON.stringify([name,...path]),choice=choices[id];
    conflicts.push({id,field:path.join(' / ')||'Entire workflow',local:left,incoming:right,choice});
    return choice==='incoming'?right:left;
  }
  function merge(path:string[],prior:unknown,left:unknown,right:unknown):unknown{
    if(equal(left,right)||equal(prior,right))return left;
    if(equal(prior,left))return right;
    const keyField=({questions:'id',workflows:'definition',inputs:'to'} as Record<string,string>)[path.at(-1)??''];
    if(keyField&&Array.isArray(prior)&&Array.isArray(left)&&Array.isArray(right)){
      const lists=[prior,left,right],maps=lists.map(list=>new Map(list.map(item=>[item?.[keyField],item])));
      if(maps.every((m,i)=>m.size===lists[i].length&&[...m.keys()].every(k=>typeof k==='string'))){
        const [a,b,c]=maps,common=(keys:Iterable<string>)=>[...keys].filter(k=>a.has(k)&&b.has(k)&&c.has(k));
        const order=merge([...path,'Order'],common(a.keys()),common(b.keys()),common(c.keys())) as string[];
        // Insert additions beside their closest preceding neighbour on the side that introduced them.
        const ordered=[...order];
        for(const map of [c,b,a]){
          let previous:string|undefined;
          for(const key of map.keys()){
            if(!ordered.includes(key))ordered.splice(previous===undefined?0:ordered.indexOf(previous)+1,0,key);
            previous=key;
          }
        }
        return ordered.map(key=>merge([...path,key],a.get(key),b.get(key),c.get(key))).filter(value=>value!==undefined);
      }
    }
    if(object(prior)&&object(left)&&object(right)&&left.type===right.type){
      const fields=new Set([...Object.keys(prior),...Object.keys(left),...Object.keys(right)]);
      const merged:[string,unknown][]=[];
      for(const key of fields){
        const read=(v:Record<string,unknown>)=>Object.hasOwn(v,key)?v[key]:undefined;
        const value=merge([...path,key],read(prior),read(left),read(right));
        if(value!==undefined)merged.push([key,value]);
      }
      return Object.fromEntries(merged);
    }
    return choose(path,left,right);
  }
  function compareGraphs(){
    if(equal(local,incoming)||equal(base,incoming))return local;
    if(equal(base,local))return incoming;
    if(!base)return choose([],local,incoming) as Definition;
    try{validate(local,{draft:true});}catch{return choose([],local,incoming) as Definition;}
    const index=(graph:Definition)=>new Map(graph.nodes.map(step=>[step.id,step]));
    const original=index(base),current=index(local),next=index(incoming);
    const nodes:Step[]=[];
    for(const id of new Set([...next.keys(),...current.keys(),...original.keys()])){
      const step=merge(['Steps',id],original.get(id),current.get(id),next.get(id)) as Step|undefined;
      if(step)nodes.push(step);
    }
    return {nodes,edges:merge(['Connections'],base.edges,local.edges,incoming.edges) as Definition['edges']};
  }
  let graph=compareGraphs(),issue:string|undefined;
  try{validate(graph);}catch{
    // Independently valid edits can combine into an invalid graph. Offer an explicit whole-graph choice.
    if(conflicts.every(c=>c.choice)&&!conflicts.some(c=>c.id===JSON.stringify([name]))){
      conflicts.length=0;
      graph=choose([],local,incoming) as Definition;
    }
    try{validate(graph);}catch(e){issue=(e as Error).message;}
  }
  return {graph,conflicts,issue};
}

export function planPackageUpdate(root:string,bundle:Bundle,members:PackageMember[],values:Record<string,string>,options:PackageUpdateOptions){
  const previous=members.find(m=>m.definition===root);
  if(!previous||previous.source_name!==bundle.name)throw Error('Choose a draft imported from this signed workflow and publisher.');
  if(previous.source_version>=bundle.version)throw Error('Choose a newer source publication.');
  const children=members.filter(m=>m!==previous);
  const assigned=new Map<PackageEntry,PackageMember>(),available=new Set(children);
  // Bind exact source pins first, including bundles that contain two revisions of one source.
  for(const child of bundle.dependencies){
    const found=children.find(m=>m.source_name===child.name&&m.source_version===child.version&&available.has(m));
    if(found){assigned.set(child,found);available.delete(found);}
  }
  const bindings:{id:string;source:string;version:number;options:{name:string;version:number}[];resolved:boolean}[]=[];
  const unmatched=bundle.dependencies.filter(c=>!assigned.has(c));
  const unused=[...available];
  for(const child of unmatched){
    const old=unused.filter(m=>m.source_name===child.name);
    if(!old.length)continue;
    if(old.length===1&&unmatched.filter(c=>c.name===child.name).length===1){
      assigned.set(child,old[0]);available.delete(old[0]);continue;
    }
    const id=entryKey(child.name,child.version),selected=options.bindings?.[id];
    bindings.push({id,source:child.name,version:child.version,options:old.map(m=>({name:m.definition,version:m.source_version})),resolved:selected!==undefined});
    if(selected===undefined||selected===null)continue;
    const match=old.find(m=>m.definition===selected);
    if(!match||!available.delete(match))throw Error('Choose a distinct previous destination for each incoming revision.');
    assigned.set(child,match);
  }
  assigned.set(bundle,previous);
  const pins=new Map<string,PackagePin>(),items:UpdateItem[]=[];
  const occupied=new Set(members.map(m=>m.definition));
  for(const source of [...bundle.dependencies,bundle]){
    const member=assigned.get(source);
    const suffix=createHash('sha256').update(JSON.stringify([root,source.name,source.version])).digest('hex').slice(0,12);
    const prefix=root.slice(0,34)+' · '+source.name.slice(0,37)+' · '+suffix;
    let name=member?.definition??prefix;
    if(!member){for(let serial=2;occupied.has(name);serial++)name=prefix+'-'+serial;occupied.add(name);}
    const incoming=mapPackageGraph(source,pins,values);
    const result=member?reconcile(name,member.graph,member.current,incoming,options.choices??{}):{graph:incoming,conflicts:[],issue:undefined};
    const write=source===bundle||!member||!equal(member.current,result.graph);
    const revision=member?.revision??0,nextRevision=revision+Number(write);
    pins.set(entryKey(source.name,source.version),{definition:name,version:nextRevision});
    items.push({name,sourceName:source.name,sourceVersion:source.version,revision,nextRevision,published:!!member?.published&&!write,
      before:member?.current??null,incoming,after:result.graph,edited:!!member&&(!member.graph||!equal(member.graph,member.current)),
      write,conflicts:result.conflicts,issue:result.issue});
  }
  const retained=[...available].map(m=>m.definition).sort();
  const token=createHash('sha256').update(JSON.stringify([root,bundle,values,items,retained,bindings,options.bindings??{}])).digest('hex');
  const head=items.at(-1)!;
  return {items,retained,bindings,token,revision:previous.revision,from:previous.source_version,to:bundle.version,
    before:previous.current,after:head.after,edited:items.some(i=>i.edited),ready:bindings.every(b=>b.resolved)&&items.every(i=>!i.issue&&i.conflicts.every(c=>!!c.choice))};
}
