import {button,css,say,pause,show,click,see,scroll} from '../steps.mjs';

// Elena looks at what is stuck, gives a job that nobody has to Priya, and opens Where time goes.
export default ()=>({who:'Elena',role:'manager',view:'Stuck',scenes:[
  {name:'See what is stuck',steps:[
    say('Open What is stuck. This page is short on good days.'),
    show(css('main h1'),2600),
    say('Each card says why a request doesn’t move. These two wait for your yes.',{wait:true}),
    show(css('[role=article][aria-label="Get into an app for Maya Okafor"] p:has-text("You get this because")'),2600),
    scroll({role:'region',name:'Stuck with someone else'}),
    say('This one waits because no one was picked.',{wait:true}),
    show(css('td:has-text("No one was picked.")'),2400)]},
  {name:'Do something',steps:[
    say('Decide, give the job to somebody, or move a date. Here, give it to Priya.',{wait:true}),
    show(button('Give Move two desks near the window to Priya Raman'),1800),
    click(button('Give Move two desks near the window to Priya Raman')),
    see(css('[role=status]:has-text("Priya has it now.")')),
    say('Priya has it now, and the request leaves the list.',{wait:true}),
    show(css('[role=status]:has-text("Priya has it now.")'),2200)]},
  {name:'Find the slow steps',steps:[
    say('Open Where time goes to see the slow steps.'),
    click(button('Where time goes')),
    see(css('[role=region]:has(h2:has-text("waits for"))')),
    pause(600),
    say('The longest bar is on top. The box says what the requests waited for.',{wait:true}),
    show(css('[role=region]:has(h2:has-text("waits for"))'),2800),
    pause(800)]}
]});
