import {Button,Checkbox,Collapse,CollapseContent,CollapseTitle,Fieldset,FieldsetLegend,Input,NativeSelect,Textarea} from '@wizeworks/silicaui-react';
import {FileInput} from '@wizeworks/silicaui-react';
import {Questions} from './intake.tsx';
import {encodeFile} from './files.tsx';
import {useState} from 'react';
import {api,Feedback,useAction,useResource,type Person} from './common.tsx';
import type {PortalService,PortalSettings,SupportForm} from '../support.ts';

const defaults:PortalSettings={slug:'',title:'',intro:'Tell us what happened or check the progress of a ticket.',
  enabled:false,revision:0,accent:'teal',forms:[
    {topic:'Report a problem',prompt:'What did you expect to happen, and what happened instead?',provider:''},
    {topic:'Ask a question',prompt:'What can we help you with?',provider:''}
  ]};

export function PortalAdmin({base,people}:{base:string;people:Person[]}){
  const url=base+'support-portal';
  const {data,reload,error}=useResource<PortalSettings|null>(url);
  const routes=useResource<PortalService[]>(url+'/routes');
  const org=useResource<import('./organization.tsx').Organization>(base+'organization');
  const [draft,set]=useState<PortalSettings>(),action=useAction();
  const value=draft??data??defaults;
  const change=(patch:Partial<PortalSettings>)=>set({...value,...patch});
  const form=(index:number,patch:Partial<SupportForm>)=>change({forms:value.forms.map((f,i)=>i===index?{...f,...patch}:f)});
  const [part,selectPart]=useState('Branding');
  const articles=value.articles??[];
  const [uploading,upload]=useState(false),[fileError,fileWarning]=useState('');
  const domainUrl=data?.verified&&data.domain?location.protocol+'//'+data.domain+(location.port?':'+location.port:''):'';
  const providers=people.filter(p=>p.roles.includes('provider'));
  return <Collapse><CollapseTitle>Public support portal</CollapseTitle><CollapseContent>
    <Feedback error={error}/>
    {data?.enabled&&<p>Share <a href={'/support/'+data.slug} target="_blank" rel="noopener">{location.origin+'/support/'+data.slug}</a></p>}
    {data?.domain&&<section className="portal-domain">
      <h3>Custom domain</h3>
      {data.verified?<p>{data.enabled?<a target="_blank" rel="noopener" href={domainUrl}>{domainUrl}</a>:'Verified while offline'}</p>:<>
        {data.domain.endsWith('.localhost')?<p>Connect this browser preview without changing public DNS.</p>:<>
          <p>Publish a TXT record at <strong>_nouniq.{data.domain}</strong> with the following value.</p>
          <code>nouniq-verification={data.challenge}</code>
          <p>Route this host to the application separately. Verification checks ownership only.</p>
        </>}
        <Button type="button" color="primary" variant="outline" disabled={!!draft||action.busy}
          onClick={()=>void action.act(async()=>{await api(url+'/verify',{revision:data.revision});await reload();return 'Domain connected.';})}>
          Verify domain</Button>
      </>}
    </section>}
    {data!==undefined&&<form className="intake-form portal-editor" noValidate onSubmit={e=>{
      e.preventDefault();
      const first=e.currentTarget.querySelector<HTMLInputElement>('input:invalid,textarea:invalid,select:invalid');
      if(first){
        const target=first.closest<HTMLElement>('[data-part]')?.dataset.part;
        if(target)selectPart(target);
        requestAnimationFrame(()=>first.reportValidity());return;
      }
      void action.act(async()=>{
      await api(url,value);await reload();set(undefined);
      return value.enabled?'Support portal published.':'Support portal is offline.';
    });}}>
      <label><Checkbox color="primary" checked={value.enabled} onChange={e=>change({enabled:e.target.checked})}/>Enable public support portal</label>
      <small>Branding, published articles and questions are public. Routing stays private. Customers verify their email before submitting or tracking tickets.</small>
      <div className="buttons" role="group" aria-label="Portal sections">
        {['Branding','Intake','Knowledge','Preview'].map(name=><Button key={name} type="button" variant={name===part?'solid':'outline'} color="primary"
          aria-pressed={name===part} onClick={()=>selectPart(name)}>{name}</Button>)}
      </div>
      <div hidden={part!=='Branding'} data-part="Branding">
      <label>Saved draft lifetime<NativeSelect value={value.draftDays??''} onChange={e=>change({draftDays:Number(e.target.value)||null})}>
        <option value="">Until submitted or discarded</option>
        {[7,30,90,180,365].map(n=><option value={n} key={n}>{n} days after last save</option>)}
      </NativeSelect></label>
      <small>Applies to new saves. Existing drafts keep their expiry. Submitted tickets and files are unaffected.</small>
      <label>Portal address<Input required pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" readOnly={!!data} maxLength={40} value={value.slug}
        onChange={e=>change({slug:e.target.value.toLowerCase()})} placeholder="your-organization"/></label>
      <small>{location.origin}/support/{value.slug||'your-organization'} &middot; Permanent after saving. Use 3 to 40 lowercase letters, numbers or hyphens.</small>
      <label>Portal title<Input required maxLength={80} value={value.title} onChange={e=>change({title:e.target.value})}/></label>
      <label>Portal introduction<Textarea required maxLength={240} value={value.intro} onChange={e=>change({intro:e.target.value})}/></label>
      <label>Accent color<NativeSelect value={value.accent} onChange={e=>change({accent:e.target.value})}>
        <option value="teal">Teal</option><option value="plum">Plum</option><option value="slate">Slate</option>
      </NativeSelect></label>
      <Fieldset><FieldsetLegend>Brand and address</FieldsetLegend>
        <label>Organization name<Input value={value.identityLabel??''} maxLength={60} onChange={e=>change({identityLabel:e.target.value})}/></label>
        <label>Support hours or footer<Input value={value.footer??''} maxLength={180} onChange={e=>change({footer:e.target.value})}/></label>
        <label>Organization logo<FileInput accept=".png,.jpg,.jpeg" disabled={uploading||action.busy} onChange={async e=>{
          const file=e.target.files?.[0];if(!file)return;
          fileWarning('');upload(true);
          try{
            if(!file.size||file.size>262144||!/\.(png|jpe?g)$/i.test(file.name))throw Error('Choose a PNG or JPEG up to 256 KiB.');
            const logo=await encodeFile({file,id:crypto.randomUUID()});
            set(previous=>({...(previous??value),logo}));
          }catch(err){fileWarning((err as Error).message);}
          finally{upload(false);}
        }}/></label><small>PNG or JPEG, up to 256 KiB. Use a logo designed for a light background.</small>
        <Feedback error={fileError}/>
        {value.logo&&<div><span>{value.logo.name}</span> <Button type="button" variant="outline" onClick={()=>change({logo:null})}>Remove logo</Button></div>}
        <label>Custom domain<Input maxLength={240} value={value.domain??''} placeholder="help.example.com"
          onChange={e=>change({domain:e.target.value.toLowerCase()})}/></label>
        <small>Save the hostname, then verify ownership above. Clear the field and save to disconnect it.</small>
        <Button type="button" variant="outline" disabled={!value.slug} onClick={()=>change({domain:value.slug+'.localhost'})}>Use local preview domain</Button>
      </Fieldset>
      </div>
      <div hidden={part!=='Intake'} data-part="Intake">
      {value.forms.map((f,i)=><Fieldset key={i}><FieldsetLegend>Support form {i+1}</FieldsetLegend>
        <label>Topic<Input required maxLength={48} value={f.topic} onChange={e=>form(i,{topic:e.target.value})}/></label>
        <label>Question for the customer<Input required maxLength={160} value={f.prompt} onChange={e=>form(i,{prompt:e.target.value})}/></label>
        <label>Route tickets to<NativeSelect value={f.team?'team/'+f.team:f.service?'service/'+f.service:f.provider} onChange={e=>{
          const v=e.target.value;
          form(i,{provider:v.startsWith('team/')||v.startsWith('service/')?'':v,team:v.startsWith('team/')?v.slice(5):undefined,
            includeService:false,service:v.startsWith('service/')?v.slice(8):undefined});
        }}>
          <option value="">Manager triage</option>
          {f.team&&!org.data?.teams.some(t=>t.id===f.team)&&<option value={'team/'+f.team}>Unavailable team</option>}
          {org.data?.teams.map(t=><option key={t.id} value={'team/'+t.id}>Team - {t.name}</option>)}
          {f.service&&!routes.data?.some(s=>s.key===f.service)&&<option value={'service/'+f.service}>Service changed - select a version</option>}
          {routes.data?.map(s=><option key={s.key} value={'service/'+s.key}>Service - {s.definition} v{s.version}</option>)}
          {f.provider&&!providers.some(p=>p.actor===f.provider)&&<option value={f.provider}>Unavailable provider</option>}
          {providers.map(p=><option key={p.actor} value={p.actor}>{p.name}</option>)}
        </NativeSelect></label>
        <Feedback error={routes.error||org.error}/>
        {f.service?<ServiceFields route={routes.data?.find(s=>s.key===f.service)} form={f} approve={includeService=>form(i,{includeService})}/>:
          <small>Eligible services start with subject and details, use only human work and have no team audience restriction.</small>}
        <Questions external questions={f.questions??[]} change={questions=>form(i,{questions})}/>
        {value.forms.length>1&&<Button type="button" variant="outline" onClick={()=>change({forms:value.forms.filter((_,n)=>n!==i)})}>Remove form {i+1}</Button>}
      </Fieldset>)}
      {value.forms.length<8&&<Button type="button" variant="outline" onClick={()=>change({forms:[...value.forms,{topic:'',prompt:'',provider:''}]})}>Add support form</Button>}
      </div>
      <div hidden={part!=='Knowledge'} data-part="Knowledge">
      <Fieldset><FieldsetLegend>Knowledge base</FieldsetLegend>
        <small>Published articles are visible to everyone who opens this portal. Save settings to apply changes.</small>
        {articles.map((a,i)=>{
          const edit=(patch:Partial<typeof a>)=>change({articles:articles.map(item=>item.id===a.id?{...item,...patch}:item)});
          return <Fieldset key={a.id}><FieldsetLegend>Article {i+1}</FieldsetLegend>
            <label>Article title<Input required value={a.title} maxLength={120} onChange={e=>edit({title:e.target.value})}/></label>
            <label>Category<Input required value={a.category} maxLength={60} onChange={e=>edit({category:e.target.value})}/></label>
            <label>Article content<Textarea required rows={6} value={a.body} maxLength={6000} onChange={e=>edit({body:e.target.value})}/></label>
            <label><Checkbox color="primary" checked={a.published} onChange={e=>edit({published:e.target.checked})}/>Publish article</label>
            <Button type="button" variant="outline" onClick={()=>change({articles:articles.filter(item=>item.id!==a.id)})}>Remove article {i+1}</Button>
          </Fieldset>;
        })}
        <Button type="button" variant="outline" disabled={articles.length>=30}
          onClick={()=>change({articles:[...articles,{id:crypto.randomUUID(),title:'',body:'',category:'General',published:false}]})}>Add article</Button>
      </Fieldset>
      </div>
      {part==='Preview'&&<section className="data-panel"><h2>{value.title||'Support portal'}</h2>
        <p>{value.intro}</p><h3>How can we help?</h3>
        {value.forms.map((f,i)=><p key={i}><strong>{f.topic}</strong> · {f.prompt}</p>)}
        <h3>Published guides</h3>{articles.filter(a=>a.published).map(a=><p key={a.id}>{a.title} · {a.category}</p>)}
        <p>{value.footer}</p>
      </section>}
      <div className="buttons portal-save"><Button color="primary" type="submit" disabled={uploading||action.busy}>Save portal settings</Button>
        <small>{value.enabled?'Saves all sections and publishes changes.':'Saves all sections and keeps the portal offline.'}</small></div>
    </form>}{action.notice}
  </CollapseContent></Collapse>;
}

function ServiceFields({route,form,approve}:{route?:PortalService;form:SupportForm;approve:(value:boolean)=>void}){
  if(!route)return <p>Choose a current version before publishing.</p>;
  return <>
    <p>Subject and details fill {route.labels[0]} and {route.labels[1]} in this version.</p>
    {!!route.extra.length&&<Fieldset><FieldsetLegend>Additional service questions</FieldsetLegend>
      <p>Review these labels and choices before sharing them on the public portal.</p>
      <ul>{route.extra.map(q=><li key={q.id}>{q.label}{q.providerOnly?' (restricted answer)':''} / {q.kind??'text'} / {q.required?'required':'optional'}
        {q.options&&' / '+q.options.join(', ')}{q.when&&' / shown when '+route.extra.find(p=>p.id===q.when?.question)?.label+' is '+q.when.equals}</li>)}</ul>
      <label><Checkbox color="primary" checked={!!form.includeService} onChange={e=>approve(e.target.checked)}/>Publish service questions for {form.topic}</label>
    </Fieldset>}
  </>;
}
