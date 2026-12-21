import {button,css,say,pause,show,click,see,pick} from '../steps.mjs';

// Nadia changes the New laptop workflow while people use it, checks the changes and makes the new version live.
const step=n=>({role:'group',name:'Step '+n+' of 6'});
export default ()=>({who:'Nadia',role:'designer',view:'Workflows',scenes:[
  {name:'Change the steps',steps:[
    say('Open requests keep the old rules. Only new ones use your change.'),
    show(button('Open New laptop'),2400),
    say('Open Workflows and then the workflow.',{wait:true}),
    click(button('Open New laptop')),
    see(step(4)),
    say('Change the steps. Here, Theo gets one day to bring the laptop. NounIQ saves while you work.'),
    show(step(4),1800),
    pick({label:'Time to do it',within:step(4)},'1 day'),
    see(css('main [role=status]:has-text("Saved just now")')),
    show(css('main [role=status]:has-text("Saved just now")'),2000)]},
  {name:'See the changes',steps:[
    say('Tap See changes. The new and changed steps are marked.',{wait:true}),
    click(button('See changes')),
    see({role:'list',name:'Steps'}),
    show(css('[aria-label="Steps"] > li:has-text("Changed")'),2400),
    show(css('[aria-label="Steps"] > li:has(:text-is("New"))'),2000),
    say('Look at the box on the right. It says how many open requests there are, and who can ask.',{wait:true}),
    show({role:'region',name:'When you make it live'},3200)]},
  {name:'Make it live',steps:[
    say('Tap the button to make it live. The number is the one of your new version.',{wait:true}),
    show(css('main button:has-text("Make version")'),1800),
    click(css('main button:has-text("Make version")')),
    see(css('main h1:has-text("is live")')),
    say('Was it a mistake? Find the older version in the list, and tap Use again.',{wait:true}),
    show({role:'region',name:'All versions'},2800),
    pause(600)]}
]});
