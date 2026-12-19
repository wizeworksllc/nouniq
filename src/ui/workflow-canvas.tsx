import { Button, Input, SearchInput } from '@wizeworks/silicaui-react';
import { GitBranch, Box, CheckCheck, ClipboardCheck, ListTree, Mail, Minus, Plus, UserRound, Zap } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { maxWorkflowSteps, type Step } from '../definition.ts';
import { stepNames } from '../version-comparison.ts';

export const stepIcons = { entraGroup:UserRound,delay:ListTree,signal:Zap,children:GitBranch,notify:Mail,condition:GitBranch,start:Zap, humanTask:UserRound, approval:ClipboardCheck, setValue:Box, issueReceipt:Mail, end:CheckCheck };
type Insertable = Exclude<Step['type'], 'start' | 'end'>;
type Insert = (type: Insertable, index: number) => void;
const groups = [
  { name: 'Human work', types: ['humanTask', 'approval'] },
  { name:'Logic', types:['condition','delay','signal','children'] },
  { name: 'Actions', types: ['setValue', 'issueReceipt','notify','entraGroup'] },
] as const;

function StepOptions({choose,full=false}:{choose:(type:Insertable)=>void;full?:boolean}) {
  return groups.map(group=><div className="step-options" key={group.name}>
    <h3>{group.name}</h3>
    {group.types.map(type=>{
      const Icon=stepIcons[type];
      return <Button key={type} variant="ghost" color="primary" disabled={full}
        aria-label={'+ '+stepNames[type]} onClick={()=>choose(type)}>
        <Icon size={17} aria-hidden="true"/>{stepNames[type]}
      </Button>;
    })}
  </div>);
}

export function StepLibrary({count,insert}:{count:number;insert:Insert}) {
  return <section className="step-library"><h2>Add a step</h2>
    <StepOptions choose={type=>insert(type,count-1)} full={count>=maxWorkflowSteps}/>
    {count>=maxWorkflowSteps && <p>The workflow has reached its {maxWorkflowSteps}-step limit.</p>}
  </section>;
}

function summary(step:Step,steps:Step[]) {
  switch(step.type){
    case 'approval': return step.instructions+(step.deadline?.onTimeout?' · Declines at deadline':'');
    case 'humanTask': return step.instructions;
    case 'entraGroup': return 'Verify group membership';
    case 'delay': return step.minutes+' minutes';
    case 'signal': return step.name;
    case 'children': return step.workflows.map(c=>c.definition).join(', ');
    case 'notify': return step.message;
    case 'condition': {
      const target=steps.find(s=>s.id===step.matchTarget);
      return 'Matched → '+(target?stepNames[target.type]:'Choose a step')+' · Otherwise → next step';
    }
    case 'end': return step.outcome;
    case 'setValue': return step.key;
    case 'issueReceipt': return 'Local receipt service';
    case 'start': return 'Start';
  }
}

export function revealSelection(viewport:HTMLElement|null) {
  const card=viewport?.querySelector<HTMLElement>('button[aria-pressed="true"]');
  if(!viewport || !card) return;
  const bounds=viewport.getBoundingClientRect(), rect=card.getBoundingClientRect();
  if(rect.top<bounds.top || rect.height>viewport.clientHeight)
    viewport.scrollTop+=rect.top-bounds.top-4;
  else if(rect.bottom>bounds.bottom)
    viewport.scrollTop+=rect.bottom-bounds.bottom+4;
}

function StepMap({steps,position,viewport,select,close}:{
  steps:Step[];position:number;viewport:RefObject<HTMLDivElement|null>;
  select:(id:string)=>void;close:()=>void;
}) {
  const [query,setQuery]=useState('');
  const [visible,setVisible]=useState<Set<string>>(new Set());
  const search=useRef<HTMLInputElement>(null);
  const results=useRef<HTMLUListElement>(null);
  useEffect(()=>{search.current?.focus();},[]);
  useLayoutEffect(()=>revealSelection(results.current),[position,query]);
  useEffect(()=>{
    const root=viewport.current;
    if(!root) return;
    const observer=new IntersectionObserver(entries=>{
      setVisible(current=>{
        const next=new Set(current);
        for(const entry of entries){
          const id=(entry.target as HTMLElement).dataset.stepId!;
          if(entry.isIntersecting) next.add(id); else next.delete(id);
        }
        return next;
      });
    },{root});
    root.querySelectorAll('[data-step-id]').forEach(card=>observer.observe(card));
    return ()=>observer.disconnect();
  },[steps,viewport]);
  const term=query.trim().toLowerCase();
  const number=term.match(/^#?(\d+)$/);
  const matches=steps.map((step,index)=>{
    const detail=step.type==='start' ? step.summary : step.type==='setValue' ? step.key+' = '+step.value : summary(step,steps);
    return {step,index,detail};
  }).filter(({step,index,detail})=>number ? index+1===Number(number[1])
    : [stepNames[step.type],detail].join(' ').toLowerCase().includes(term));
  function jump(id:string) {
    flushSync(()=>{select(id);close();});
    revealSelection(viewport.current);
    viewport.current?.querySelector<HTMLButtonElement>('.node[aria-pressed="true"]')?.focus();
  }
  return <section className="step-map" id="step-map" aria-label="Step map" onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();close();}
  }}>
    <div className="map-track">
      <div className="map-marks" aria-hidden="true">{steps.map((step,index)=>
        <span key={step.id} className={'map-mark n-'+step.type} data-visible={visible.has(step.id)} data-selected={index===position}/>
      )}</div>
      <Input className="map-slider" type="range" min={1} max={steps.length} value={position+1}
        aria-label="Navigate workflow steps" aria-orientation="vertical"
        aria-valuetext={'Step '+(position+1)+' of '+steps.length+', '+stepNames[steps[position].type]}
        onChange={e=>select(steps[e.currentTarget.valueAsNumber-1].id)}
        onPointerUp={()=>revealSelection(viewport.current)}/>
    </div>
    <div className="map-search">
      <label>Find a step<SearchInput ref={search} value={query} placeholder="Step number, type or text"
        onValueChange={value=>setQuery(value)} onKeyDown={e=>{
          if(e.key==='Enter' && !e.nativeEvent.isComposing && term && matches.length){
            e.preventDefault();jump(matches[0].step.id);
          }
        }}/></label>
      <small role="status">{term ? matches.length+' matching '+(matches.length===1?'step':'steps') : 'Step '+(position+1)+' of '+steps.length}</small>
      {matches.length>0 && <ul ref={results} aria-label="Matching steps">{matches.map(({step,index,detail})=><li key={step.id}>
        <Button variant="ghost" color="primary" aria-pressed={position===index} onClick={()=>jump(step.id)}>
          <span>{index+1}. {stepNames[step.type]}</span>{detail && <small>{detail}</small>}
        </Button>
      </li>)}</ul>}
    </div>
  </section>;
}

function Connector({position,step,insert,full}:{position:number;step:Step;insert:Insert;full:boolean}) {
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const label='Insert after step '+position+' · '+stepNames[step.type];
  return <div className="flow-connector"
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget)) setOpen(false);}}
    onKeyDown={e=>{
      if(open && e.key==='Escape'){
        e.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <Button ref={trigger} variant="outline" color="primary" className="connector-button" disabled={full}
      aria-label={label} title={label} aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Plus aria-hidden="true" size={14}/>
    </Button>
    {open && <div className="connector-options" role="group" aria-label={label}>
      <StepOptions choose={type=>{setOpen(false);insert(type,position);}}/>
    </div>}
  </div>;
}

export function WorkflowCanvas({steps,selected,select,edit,move,insert,issues,viewport}:{
  edit:()=>void;
  steps:Step[];selected:string;select:(id:string)=>void;move:(from:number,to:number)=>void;
  insert:Insert;issues:Map<string,string>;viewport:RefObject<HTMLDivElement|null>;
}) {
  const [zoom,setZoom]=useState(100);
  const [showMap,setShowMap]=useState(false);
  const mapButton=useRef<HTMLButtonElement>(null);
  const position=steps.findIndex(step=>step.id===selected);
  useLayoutEffect(()=>revealSelection(viewport.current),[selected,position,zoom,viewport]);
  return <section className="flow" aria-labelledby="canvas-title">
    <div className="canvas-toolbar"><h2 id="canvas-title">Steps</h2>
      <Button ref={mapButton} variant="ghost" color="primary" className="map-button"
        aria-expanded={showMap} aria-controls={showMap?'step-map':undefined}
        onClick={()=>setShowMap(!showMap)}><ListTree size={16}/>Step map</Button>
      <div className="canvas-zoom" role="group" aria-label="Canvas zoom">
        <Button variant="ghost" aria-label="Zoom out" disabled={zoom<=75} onClick={()=>setZoom(zoom-25)}><Minus size={16}/></Button>
        <Button variant="ghost" aria-label={'Reset canvas zoom, currently '+zoom+'%'} title="Reset canvas zoom" onClick={()=>setZoom(100)}>{zoom}%</Button>
        <Button variant="ghost" aria-label="Zoom in" disabled={zoom>=150} onClick={()=>setZoom(zoom+25)}><Plus size={16}/></Button>
      </div>
    </div>
    {showMap && <StepMap steps={steps} position={position} select={select} viewport={viewport}
      close={()=>{setShowMap(false);mapButton.current?.focus({preventScroll:true});}}/>}
    <div className="canvas-viewport" ref={viewport} role="region" aria-label="Workflow steps" tabIndex={0}>
      <ol style={{zoom:zoom/100}}>
        {steps.map((step,index)=>{
          const Icon=stepIcons[step.type];
          return <li key={step.id}>
            <div draggable={index>0 && index<steps.length-1}
              onDragStart={e=>e.dataTransfer.setData('application/x-nouniq-step',step.id)}
              onDragOver={e=>{if(e.dataTransfer.types.includes('application/x-nouniq-step')) e.preventDefault();}}
              onDrop={e=>{
                e.preventDefault();
                move(steps.findIndex(s=>s.id===e.dataTransfer.getData('application/x-nouniq-step')),index);
              }}>
              <Button color="primary" variant="outline" className={'node n-'+step.type}
                data-step-id={step.id} aria-pressed={selected===step.id} onClick={()=>{select(step.id);edit()}}>
                <i className="node-icon" aria-hidden="true"><Icon size={21}/></i>
                <span>{stepNames[step.type]}</span><small>{summary(step,steps)}</small>
                {issues.has(step.id) && <small className="node-issue">Needs attention</small>}
              </Button>
            </div>
            {index<steps.length-1 && <Connector step={step} position={index+1} insert={insert} full={steps.length>=maxWorkflowSteps}/>}
          </li>;
        })}
      </ol>
    </div>
  </section>;
}
