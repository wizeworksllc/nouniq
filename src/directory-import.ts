import type {DirectoryRecord} from './intake.ts';

type Entry=Pick<DirectoryRecord,'kind'|'reference'|'title'|'custodian'|'archived'>;
export type DirectoryFile={format:'nouniq.directory.v1';records:Entry[]};
export type DirectoryReview={created:number;existing:number};
export const directoryExample:DirectoryFile={format:'nouniq.directory.v1',records:[
  {kind:'asset',reference:'LT-001',title:'Loaner laptop',custodian:null,archived:false},
  {kind:'place',reference:'RM-101',title:'Meeting room',custodian:null,archived:false}
]};
function text(value:unknown,max:number):value is string{
  return typeof value==='string' && !!value.trim() && value.length<=max && !value.includes('\0');
}
export function readDirectoryFile(input:unknown):DirectoryFile{
  if(!input||typeof input!=='object'||!('format' in input)||input.format!=='nouniq.directory.v1' ||
    !('records' in input)||!Array.isArray(input.records)||!input.records.length||input.records.length>200)
    throw Error('Choose a nouniq.directory.v1 file with 1–200 records.');
  const seen=new Set<string>();
  const records:Entry[]=input.records.map((row,index)=>{
    const prefix='Row '+(index+1)+': ';
    if(!row||typeof row!=='object'||Object.keys(row).some(k=>!['kind','reference','title','custodian','archived'].includes(k))||
      row.kind!=='asset'&&row.kind!=='place'||!text(row.reference,100)||!text(row.title,160)||
      row.custodian!==null && !text(row.custodian,256)||typeof row.archived!=='boolean')
      throw Error(prefix+'check kind, reference, title, custodian and archived.');
    const reference=row.reference.trim(),key=JSON.stringify([row.kind,reference]);
    if(seen.has(key))throw Error(prefix+'duplicate reference '+reference+'.');
    seen.add(key);
    return {kind:row.kind,reference,title:row.title.trim(),custodian:row.custodian?.trim()??null,archived:row.archived};
  });
  return {format:'nouniq.directory.v1',records};
}
