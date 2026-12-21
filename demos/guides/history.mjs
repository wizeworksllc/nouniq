import {button,heading,css,say,pause,show,click,see,type,pick} from '../steps.mjs';

// Nadia finds out who said yes to Maya's new laptop.
const yes=css('button:has-text("said yes to") >> nth=0');
const seeIt=css('[role=listitem]:has-text("said yes to") >> nth=0 >> button:has-text("See it")');
export default ()=>({who:'Nadia',role:'designer',view:'History',scenes:[
  {name:'Open the list',steps:[
    see(heading('Who changed what')),
    say('Open Who changed what. Nobody can edit this list, also not an administrator.',{wait:true}),
    show({role:'group',name:'What the list shows'},2400)]},
  {name:'Pick a person and a word',steps:[
    say('Change the colored words to pick a person, a time or a word.'),
    pick({role:'combobox',name:'Who'},'Elena Brandt'),
    pause(500),
    type({role:'textbox',name:'Words'},'laptop',110),
    see(yes),
    say('Now the list shows only what Elena did with laptops.',{wait:true}),
    click(yes),
    say('Open a line to read each detail.',{wait:true}),
    show(css('[role=listitem]:has-text("said yes to") >> nth=0'),2600)]},
  {name:'Save or read a change',steps:[
    say('Tap Download to save the lines that you see.',{wait:true}),
    show(button('Download'),1800),
    say('Tap See it to read one change in its request.'),
    click(seeIt),
    see(heading('New laptop')),
    say('Here you see each step of the request, and who did it.',{wait:true}),
    show({role:'region',name:'Each step'},2600),
    pause(800)]}
]});
