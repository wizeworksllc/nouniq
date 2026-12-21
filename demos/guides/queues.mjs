import {button,heading,css,say,pause,show,click,see} from '../steps.mjs';

// Theo looks at his own jobs, takes a free one from the team queue, and finishes it.
const doThis=css('role=region[name="Do this now"]');
export default ()=>({who:'Theo',role:'provider',view:'',scenes:[
  {name:'Your jobs',steps:[
    see(heading('My work')),
    say('My work shows the jobs that are yours, with the next one on top.',{wait:true}),
    show(css('role=region[name="Your jobs"]'),2000),
    say('Pick a job. The green box says what to do now.',{wait:true}),
    show(doThis,2400),
    say('Ask the person if something is missing. The job waits for the answer.',{wait:true}),
    show(css('role=region[name="Do this now"] >> button:has-text(" first")'),2400)]},
  {name:'Take a free job',steps:[
    click(css('role=navigation[name="Provider"] >> role=button[name=/^Team queue/]')),
    see(css('role=region[name="Good for you"]')),
    say('Take a free job from Team queue when you have time.',{wait:true}),
    say('NounIQ shows first the jobs that fit your skills and your day.'),
    show(css('role=region[name="Good for you"]'),2600),
    click(css('button[aria-label^="Take Open a door"]')),
    see(heading('Change the badge.')),
    say('The job is yours now.',{wait:true})]},
  {name:'Mark it done',steps:[
    say('When the work is done, tap Mark it done.'),
    show(button('Mark it done'),1800),
    click(button('Mark it done')),
    see(heading('Done. Good work.')),
    say('Some jobs end only when the person says that it works.',{wait:true}),
    show(css('role=region[name="This job"]'),1800),
    pause(600)]}
]});
