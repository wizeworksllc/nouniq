import {button,css,say,pause,show,click,see,type} from '../steps.mjs';

// Nadia gives the support page its own address. The DNS step happens outside NounIQ.
export default ()=>({who:'Nadia',role:'designer',view:'Administration',scenes:[
  {name:'Write your address',steps:[
    say('Open Settings, then Support page for customers.'),
    show(css('button:has-text("Support page for customers")'),1800),
    click(css('button:has-text("Support page for customers")')),
    see(css('input[placeholder="help.example.com"]')),
    say('Write your address and save. You need somebody who can change your domain settings.'),
    type(css('input[placeholder="help.example.com"]'),'help.example.com',80),
    show(button('Save it'),1400),
    click(button('Save it')),
    see(button('Check it now'))]},
  {name:'Prove that it is yours',steps:[
    say('NounIQ shows one line for your domain settings. It is called a TXT record.',{wait:true}),
    show(css('p:has(strong:has-text("_nouniq."))'),3000),
    say('Adding the line happens outside NounIQ, where your domain is.',{wait:true}),
    say('Then tap Check it now.'),
    click(button('Check it now')),
    see(css('[role=alert]:has-text("TXT record")')),
    say('Here the line is not there yet, so NounIQ says that it did not find it.',{wait:true}),
    show(css('[role=alert]:has-text("TXT record")'),2400)]},
  {name:'Send the address to NounIQ',steps:[
    say('Ask the person who looks after your network to send that address to NounIQ over HTTPS.',{wait:true}),
    say('Your old address keeps working.',{wait:true}),
    show(css('a:has-text("Open the page")'),2000),
    pause(800)]}
]});
