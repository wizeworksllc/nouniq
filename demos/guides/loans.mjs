import {button,heading,css,say,pause,show,click,see} from '../steps.mjs';

// Maya has a camera on loan and a laptop that is hers to keep.
export default async demo=>{
  const {Nadia,Maya}=demo.people,B='/api/tenants/'+demo.tenant+'/';
  await Nadia.call(B+'records/save',{id:demo.records['K3-00817'],revision:1,kind:'asset',reference:'K3-00817',title:'Everyday laptop, 13 inch',custodian:Maya.actor,archived:false});
  return {who:'Maya',role:'initiator',view:'Assets',scenes:[
    {name:'Your things',steps:[
      see(heading('You have 2 things from work.')),
      say('Your things shows what you have from work.',{wait:true}),
      show({role:'region',name:'Your things'},2400),
      say('The laptop is yours to keep, so it has no date. The camera is on loan.',{wait:true}),
      say('Something that must come back soon is at the top.',{wait:true}),
      show({role:'note'},2400)]},
    {name:'Keep it longer',steps:[
      say('Tap Keep it one more week.'),
      show(button('Keep it one more week'),1500),
      click(button('Keep it one more week')),
      see(button('Do not ask for more time')),
      say('A manager decides about it. Until then, the note says what you asked for.',{wait:true}),
      show({role:'note'},2600)]},
    {name:'Give it back',steps:[
      say('Or tap Give it back now.'),
      show(button('Give it back now'),1500),
      click(button('Give it back now')),
      see(heading('Return Camera for events')),
      say('NounIQ starts a request to give it back.',{wait:true}),
      show(css('[aria-label="Who has it now"]'),2400),
      say('The person who takes it writes down that it is back.',{wait:true}),
      pause(800)]}
  ]};
};
