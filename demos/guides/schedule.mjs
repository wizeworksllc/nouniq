import {button,label,text,css,say,pause,show,click,see,fill,pick} from '../steps.mjs';

// Nadia already has a live workflow for the fire door check. She plans it for every Monday morning.
async function fireDoors(demo){
  const B='/api/tenants/'+demo.tenant+'/',{Nadia,Sam}=demo.people,definition='Check the fire doors';
  const nodes=[{id:'start',type:'start',summary:'Check that each fire door closes by itself.',searchPhrases:'fire door\nsafety check',
    questions:[{id:'q1',label:'Which building?',required:true,kind:'choice',options:['Denver','Austin','Boise']}]},
    {id:'check',type:'humanTask',assignee:Sam.actor,instructions:'Open and close each fire door. Write down the ones that stay open.',deadline:{calendar:'elapsed',minutes:1440,zone:'America/New_York'}},
    {id:'end',type:'end',outcome:'The fire doors close.'}];
  const {revision}=await Nadia.call(B+'drafts',{definition,graph:{nodes,edges:nodes.slice(1).map((n,i)=>({from:nodes[i].id,to:n.id}))},revision:0});
  await Nadia.call(B+'publish',{definition,revision});
}
// The next Monday, at 8 in the morning, as the box wants it.
function nextMonday(){
  const d=new Date();d.setDate(d.getDate()+((8-d.getDay())%7||7));
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'T08:00';
}
export default async demo=>{
  await fireDoors(demo);
  return {who:'Nadia',role:'designer',view:'Administration',scenes:[
    {name:'Find the page',steps:[
      say('For work that comes back, like a check of the fire doors each Monday.'),
      pause(1500),
      say('First make a workflow for the check and publish it. Here it is ready.',{wait:true}),
      say('Open Settings, then Requests that start by themselves.'),
      show(css('button:has-text("Requests that start by themselves")'),1800),
      click(css('button:has-text("Requests that start by themselves")')),
      see({role:'region',name:'Make a plan'})]},
    {name:'Make the plan',steps:[
      say('Pick the workflow.'),
      pick(label('What we ask for'),'Check the fire doors'),
      say('Answer its questions.',{wait:true}),
      click({text:'Denver',within:{role:'radiogroup',name:'Which building?'}}),
      say('Choose how often, and the first day.',{wait:true}),
      fill(label('Time between two requests'),'7'),
      show(label('Time between two requests'),1200),
      fill(label('The first time'),nextMonday()),
      show(label('The first time'),1600),
      say('Tap Make the plan.',{wait:true}),
      click(button('Make the plan')),
      see(css('[role=status]:has-text("The plan is on.")')),
      say('The plan says how often, who asks, and when the next one starts.',{wait:true}),
      show({role:'region',name:'Plans'},3000),
      pause(600)]}
  ]};
};
