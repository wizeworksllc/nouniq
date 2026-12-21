import {button,label,css,say,pause,show,click,see,pick,scroll} from '../steps.mjs';

// Elena finds out why "Get into an app" is slow: it waits for a manager's yes.
const box='[role=region]:has(h2:has-text("waits for"))';
export default ()=>({who:'Elena',role:'manager',view:'Reports',scenes:[
  {name:'Pick the days',steps:[
    say('Look at this page once a month, with the people who do the work.'),
    show(css('main h1'),2400),
    say('Open Where time goes and pick how many days to look at.',{wait:true}),
    pick({role:'combobox',name:'Show'},'Last 90 days'),
    pause(800)]},
  {name:'Pick the service',steps:[
    say('Pick the service with the longest bar. Green is work, yellow is waiting.',{wait:true}),
    show({role:'region',name:'Average days from ask to done'},2600),
    say('The longest one is open first. Pick another one to compare it.'),
    click(css('button:has-text("Get into an app")')),
    see(css('h1:has-text("Get into an app")')),
    pause(600)]},
  {name:'Read the dark box',steps:[
    say('Read the dark box. It says what the requests waited for.',{wait:true}),
    show(css(box),2600),
    say('Here they wait for a manager to say yes.',{wait:true}),
    show(css(box+' li:has-text("A manager says yes")'),2200),
    say('If it is a yes, ask if that step is needed for every answer.',{wait:true}),
    say('If it is a person, look at Your team.'),
    click(button('Your team')),
    see({role:'region',name:'Today'}),
    show({role:'region',name:'Today'},2800),
    say('Each line shows how many jobs a person has, and the hours due today.',{wait:true}),
    pause(600)]}
]});
