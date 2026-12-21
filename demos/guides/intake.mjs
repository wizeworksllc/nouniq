import {button,label,heading,css,say,pause,show,click,see,type,fill,pick} from '../steps.mjs';

// Ben asks for a repair in his own words, and NounIQ finds the service.
export default ()=>({who:'Ben',role:'initiator',view:'Overview',scenes:[
  {name:'Say what you need',steps:[
    say('Open Ask, and say what you need in your own words.'),
    pause(1200),
    type(label('What do you need?'),'the light in my office does not work'),
    see(button('Ask for Fix something here')),
    say('NounIQ shows the services that fit. You don’t have to know which team does it.',{wait:true}),
    show(button('Ask for Fix something here'),2200),
    say('If nothing fits, you can send your words as they are.'),
    show(css('button:has-text("as written")'),2400),
    click(button('Ask for Fix something here'))]},
  {name:'Answer the questions',steps:[
    see(heading('Fix something here')),
    say('Answer the questions. NounIQ saves what you type, so you can come back later.'),
    pick(label('Where is it?'),'Austin, ground floor · AUS-1'),
    type(label('What is wrong?'),'It flickers all day, and now it is off.'),
    say('Add a photo or a file if it helps.',{wait:true}),
    click(css('summary:has-text("Add a file")')),
    show(css('label:has-text("Add photos or files")'),2000),
    say('The box on the right says who does the work.',{wait:true}),
    show(css('aside:has-text("What happens after you send it")'),2200),
    click(button('Send request'))]},
  {name:'See who has it',steps:[
    see(css('[role=status]:has-text("We have your request.")')),
    say('Send it. Your request shows who has it now, and what comes next.',{wait:true}),
    show(css('[aria-label="Who has it now"]'),2600),
    say('Open Your requests at any time to see where it is.',{wait:true}),
    show(button('Your requests'),2000),
    pause(800)]}
]});
