import {button,label,heading,css,text,say,pause,show,click,see,type,pick,scroll} from '../steps.mjs';

// Nadia makes a code for a new person, and gives Ana one more job.
export default ()=>({who:'Nadia',role:'designer',view:'Administration',scenes:[
  {name:'Make a code',steps:[
    say('Each person joins with a code. You send the code yourself, in any way you like.',{wait:true}),
    say('Open Settings, then Who can do what.'),
    click(css('main button:has-text("Who can do what")')),
    see(heading('Who can do what')),
    scroll(css('role=region[name="Invite somebody"]')),
    say('Pick what the person may do: ask for things, do the work, or decide.',{wait:true}),
    pick(css('role=combobox[name="The person can"]'),'do the work'),
    say('Tap Make a code.'),
    click(button('Make a code')),
    see(label('The code'))]},
  {name:'Send it',steps:[
    say('Copy the code and send it. It works one time, for 24 hours.',{wait:true}),
    show(button('Copy it'),1800),
    say('The person makes an account, or signs in, and types the code.',{wait:true}),
    show(css('role=region[name="Waiting to join"]'),2400)]},
  {name:'Give one person more jobs',steps:[
    scroll(css('role=region[name="People"]')),
    say('One person can have more than one job. Tick the boxes next to the name after they have joined.',{wait:true}),
    click(css('role=checkbox[name="Ana Silva, decides"]')),
    see(css('input[placeholder="Why?"]')),
    say('Say why. Other people can read it in Who changed what.'),
    type(css('input[placeholder="Why?"]'),'Ana leads the Austin office now.'),
    click(button('Save it')),
    see(text('Saved. It works for Ana now.')),
    show(css('role=row[name=/^Ana Silva/]'),2400),
    pause(600)]}
]});
