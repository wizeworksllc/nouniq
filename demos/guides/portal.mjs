import {button,css,say,pause,show,click,see,pick} from '../steps.mjs';

// Nadia sets up the support page of Kestrel Foods and turns it on.
export default async demo=>{
  const B='/api/tenants/'+demo.tenant+'/',{Nadia}=demo.people;
  // The demo company has the page on already. It starts off here, so the video can turn it on.
  const now=await Nadia.call(B+'support-portal');
  await Nadia.call(B+'support-portal',{...now,enabled:false});
  return {who:'Nadia',role:'designer',view:'Administration',scenes:[
    {name:'Open the settings',steps:[
      say('Open Settings, then Support page for customers.'),
      show(css('button:has-text("Support page for customers")'),1800),
      click(css('button:has-text("Support page for customers")')),
      see(button('Turn it on')),
      say('People outside your company ask here. They need no account.',{wait:true})]},
    {name:'Choose how it looks',steps:[
      say('Choose a title and a color. The picture on the right shows the page.',{wait:true}),
      show({role:'region',name:'How it looks'},2400),
      show(css('[role=img][aria-label^="The first page"]'),2200),
      say('Say what people can ask about. You can write guides too.',{wait:true}),
      show({role:'region',name:'What they can ask about'},2400)]},
    {name:'Say who gets each topic',steps:[
      say('Say for each topic who gets it.'),
      click(button('Change the topic A broken product')),
      pick({role:'combobox',name:'Who gets it'},'Team: Service desk'),
      pause(600),
      say('Tap Save it to keep the change.'),
      show(button('Save it'),1400),
      click(button('Save it')),
      see(css('button:has-text("Goes to Service desk")'))]},
    {name:'Turn it on',steps:[
      say('Turn it on, and share the address.'),
      show(button('Turn it on'),1600),
      click(button('Turn it on')),
      see({role:'link',name:'Open the page'}),
      show(css('[role=status]:has-text("It is on the page now.")'),2000),
      say('Your customers can use the page now.',{wait:true}),
      show({role:'link',name:'Open the page'},2000),
      pause(800)]}
  ]};
};
