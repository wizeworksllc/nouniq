import { Button, Collapse, CollapseContent, CollapseTitle, FileInput } from '@wizeworks/silicaui-react';
import {useState} from 'react';
import {directoryExample,readDirectoryFile,type DirectoryFile,type DirectoryReview} from '../directory-import.ts';
import {api,useAction,type Person} from './common.tsx';

export function DirectoryImport({base,reload,people}:{base:string;reload:()=>Promise<void>;people:Person[]}){
  const [file,setFile]=useState<DirectoryFile>(),[preview,setPreview]=useState<DirectoryReview>();
  const a=useAction();
  return <Collapse><CollapseTitle>Import equipment and locations</CollapseTitle><CollapseContent>
    <p>Choose up to 200 records. Use a workspace member ID for a private record, or null to share it with all requesters.</p>
    <a download="nouniq-directory-example.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(directoryExample,null,2))}>Download example JSON</a>
    <Collapse ghost><CollapseTitle>Workspace member IDs</CollapseTitle><CollapseContent><dl>{people.map(person=><div key={person.actor}><dt>{person.name}</dt><dd><code>{person.actor}</code></dd></div>)}</dl></CollapseContent></Collapse>
    <form className="intake-form" onSubmit={e=>{e.preventDefault();if(!file||!preview)return;void a.act(async()=>{
      const result=await api<DirectoryReview>(base+'records/import',{package:file});
      setFile(undefined);setPreview(undefined);await reload();
      return 'Directory import complete. Added '+result.created+' and kept '+result.existing+' existing records.';
    });}}>
    <label>Directory import file<FileInput accept=".json,application/json" aria-label="Directory import file" disabled={a.busy} onChange={e=>{
      const picked=e.currentTarget.files?.[0];e.currentTarget.value='';setFile(undefined);setPreview(undefined);
      if(!picked)return;
      void a.act(async()=>{
        if(picked.size>1048576)throw Error('Choose a file up to 1 MiB.');
        let input:unknown;
        try{input=JSON.parse(await picked.text());}catch{throw Error('Choose a valid JSON file.');}
        const parsed=readDirectoryFile(input);
        const review=await api<DirectoryReview>(base+'records/import-preview',{package:parsed});
        setFile(parsed);setPreview(review);
      });
    }}/></label>
    {preview && <><p role="status">{preview.created} to add · {preview.existing} already present</p>
      <Button type="submit" disabled={a.busy||!preview.created}>Import records</Button></>}
    {a.notice}</form></CollapseContent></Collapse>;
}
