import {Button,Collapse,CollapseContent,CollapseTitle,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {Rating} from '../experience.ts';
import {field as look} from './parts.tsx';

const satisfaction=['Very bad','Bad','OK','Good','Very good'];
const ease=['Very hard','Hard','OK','Easy','Very easy'];
const initial:Rating={revision:0,satisfaction:null,ease:null};
export function RequestRating({value,save,disabled=false}:{value:Rating|null;save:(input:Rating)=>Promise<Rating>;disabled?:boolean}){
  const [draft,set]=useState<Rating>(),[saved,remember]=useState<Rating>(),[busy,lock]=useState(false);
  const [message,notify]=useState(''),[error,warn]=useState(''),[confirm,ask]=useState(false);
  const current=saved&&saved.revision>(value?.revision??0)?saved:value??initial;
  const edit=draft??current;
  const stale=edit.revision!==current.revision;
  async function send(remove=false){
    if(busy||disabled||stale)return;
    lock(true);warn('');notify('');
    try{
      remember(await save(remove?{...initial,revision:edit.revision}:edit));
      ask(false);set(undefined);notify(remove?'Your answers are gone.':'Thank you. We have your answers.');
    }catch(e){warn((e as Error).message);}
    finally{lock(false);}
  }
  function field(key:'satisfaction'|'ease',title:string,options:string[]){
    return <label className={look+' flex-[1_1_14rem]'}>{title}<NativeSelect aria-label={title} value={edit[key]??''} disabled={busy||disabled||confirm} onChange={e=>{
      set({...edit,[key]:Number(e.target.value)||null});notify('');warn('');
    }}>
      <option value="">Pick one</option>
      {options.map((name,i)=><option key={name} value={i+1}>{name}</option>)}
    </NativeSelect></label>;
  }
  return <Collapse><CollapseTitle>{current.satisfaction?'What you said about our help':'How was our help?'}</CollapseTitle>
    <CollapseContent><section className="m-0 flex flex-col items-start gap-4 pt-1" aria-label="How was our help?">
      <p className="m-0">You can skip this. Managers see only numbers, and only after three people answer.</p><div className="flex w-full flex-wrap gap-4">
      {field('satisfaction','How is the result?',satisfaction)}
      {field('ease','How easy was it to get help?',ease)}</div>
      {error&&<p role="alert" className="m-0">{error}</p>}{message&&<p role="status" className="m-0">{message}</p>}
      {stale?<><p role="alert">Your answers changed in another window.</p><Button type="button" onClick={()=>{set(undefined);ask(false);warn('');}}>Show them</Button></>:
        confirm?<><p>Do you want to take both answers away?</p><div className="flex flex-wrap gap-2">
          <Button type="button" disabled={busy||disabled} color="error" onClick={()=>void send(true)}>Take them away</Button>
          <Button type="button" disabled={busy||disabled} variant="outline" onClick={()=>ask(false)}>Keep them</Button></div></>:
        <div className="flex flex-wrap gap-2"><Button type="button" color="primary" disabled={busy||disabled||!edit.satisfaction||!edit.ease||
          current.satisfaction===edit.satisfaction&&current.ease===edit.ease} onClick={()=>void send()}>Send</Button>
          {current.satisfaction!==null&&<Button type="button" variant="outline" disabled={busy||disabled} onClick={()=>{ask(true);notify('');}}>Take them away</Button>}
        </div>}
    </section></CollapseContent>
  </Collapse>;
}
