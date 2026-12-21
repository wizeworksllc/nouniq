import {button,label,text,css,say,pause,show,click,see,type,fill,pick} from '../steps.mjs';

// Nadia makes a workflow for apps from an example, changes two boxes, tries two answers and publishes it.
const answer='Which application do you need? Enter Standard bundle for the pre-approved bundle.';
const step=n=>({role:'group',name:'Step '+n+' of 5'});
export default ()=>({who:'Nadia',role:'designer',view:'Workflows',scenes:[
  {name:'Start from an example',steps:[
    say('A workflow says what you ask, and who does what, in which order.'),
    show(css('main h1'),2200),
    say('Open Workflows and tap Make a new one.',{wait:true}),
    click(button('Make a new one')),
    see({role:'radiogroup',name:'Start with'}),
    say('Start from an example, or from nothing.',{wait:true}),
    click(text('Get an app, with a short way')),
    type(label('The name that people see'),'Apps for work'),
    click(button('Make it'))]},
  {name:'Change the words',steps:[
    see(step(1)),
    say('Read each step like a sentence. Change the words in the colored boxes.',{wait:true}),
    show(step(2),2400),
    say('The Service desk does the work.'),
    pick(label('Who does it'),'Service desk'),
    say('Say what happens when somebody says no, and how long they have to answer.',{wait:true}),
    show(step(3),2200),
    pick(label('Time to answer'),'2 working days'),
    pause(600)]},
  {name:'Try it and publish',steps:[
    say('Use Try it to see who gets the request for each answer.',{wait:true}),
    show({role:'region',name:'Try it'},2400),
    say('The standard bundle needs no yes. Figma goes to the manager first.'),
    fill(label(answer),'Figma'),
    see(css('section[aria-label="Try it"] [role=status]:has-text("needs a yes")')),
    show(css('section[aria-label="Try it"] [role=status]'),2400),
    say('Then tap Publish. New requests use it now.',{wait:true}),
    click(button('Publish')),
    see(css('[role=status]:has-text("New requests use it now.")')),
    show(css('[role=status]:has-text("New requests use it now.")'),2400),
    pause(600)]}
]});
