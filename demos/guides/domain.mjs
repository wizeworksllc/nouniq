import {button,css,say,pause,show,click,see,type} from '../steps.mjs';

// Nadia gives the support page its own address. The DNS step happens outside NounIQ (ADR-031).
const own='role=region[name="Your own address"]';
// One address belongs to one workspace, so each run needs its own.
const address='help.kestrel-'+Math.random().toString(16).slice(2,6)+'.example';
export default ()=>({who:'Nadia',role:'designer',view:'Administration',scenes:[
  {name:'Write your address',steps:[
    say('Open Settings, then Support page for customers.'),
    show(css('button:has-text("Support page for customers")'),1800),
    click(css('button:has-text("Support page for customers")')),
    see(css(own)),
    say('Write your address. You need somebody who can change your domain settings.'),
    type(css(own+' >> input'),address,80),
    say('Tap Use it.'),
    click(button('Use it')),
    see(css(own+' >> dl'))]},
  {name:'Add the record',steps:[
    say('NounIQ shows one line for your domain settings. It is called a CNAME record.',{wait:true}),
    show(css(own+' >> dl'),3000),
    say('You add it outside NounIQ, where your domain is.',{wait:true}),
    say('Then tap Check now. NounIQ also looks on its own for 3 days.'),
    show(button('Check now'),1600),
    click(button('Check now'))]},
  {name:'Wait for the lock',steps:[
    say('NounIQ finds the record and makes the browser lock. Then customers can open the page.',{wait:true}),
    show(css('role=list[name="What happens next"]'),2800),
    say('Your old address keeps working.',{wait:true}),
    pause(800)]}
]});
