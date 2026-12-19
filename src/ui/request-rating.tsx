import {Button,Collapse,CollapseContent,CollapseTitle,NativeSelect} from '@wizeworks/silicaui-react';
import {useState} from 'react';
import type {Rating} from '../experience.ts';

const satisfaction=['Very dissatisfied','Dissatisfied','Neutral','Satisfied','Very satisfied'];
const ease=['Very difficult','Difficult','Neither easy nor difficult','Easy','Very easy'];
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
      ask(false);set(undefined);notify(remove?'Ratings removed.':'Ratings saved.');
    }catch(e){warn((e as Error).message);}
    finally{lock(false);}
  }
  function field(key:'satisfaction'|'ease',title:string,options:string[]){
    return <label>{title}<NativeSelect aria-label={title} value={edit[key]??''} disabled={busy||disabled||confirm} onChange={e=>{
      set({...edit,[key]:Number(e.target.value)||null});notify('');warn('');
    }}>
      <option value="">Choose a rating</option>
      {options.map((name,i)=><option key={name} value={i+1}>{i+1} / {name}</option>)}
    </NativeSelect></label>;
  }
  return <Collapse><CollapseTitle>{current.satisfaction?'Your service ratings':'Rate this service'}</CollapseTitle>
    <CollapseContent><section className="stack" aria-label="Service feedback">
      <p>Optional. Managers see summary scores once three people respond. Ratings do not reopen the request.</p>
      {field('satisfaction','How satisfied were you with the outcome?',satisfaction)}
      {field('ease','How easy was it to get help?',ease)}
      {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
      {stale?<><p role="alert">Your ratings changed in another session.</p><Button type="button" onClick={()=>{set(undefined);ask(false);warn('');}}>Show current ratings</Button></>:
        confirm?<><p>Remove both ratings from this request?</p><div className="buttons">
          <Button type="button" disabled={busy||disabled} color="error" onClick={()=>void send(true)}>Confirm removal</Button>
          <Button type="button" disabled={busy||disabled} variant="outline" onClick={()=>ask(false)}>Keep ratings</Button></div></>:
        <div className="buttons"><Button type="button" color="primary" disabled={busy||disabled||!edit.satisfaction||!edit.ease||
          current.satisfaction===edit.satisfaction&&current.ease===edit.ease} onClick={()=>void send()}>Save ratings</Button>
          {current.satisfaction!==null&&<Button type="button" variant="outline" disabled={busy||disabled} onClick={()=>{ask(true);notify('');}}>Remove ratings</Button>}
        </div>}
    </section></CollapseContent>
  </Collapse>;
}
