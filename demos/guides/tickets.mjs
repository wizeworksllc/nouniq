import {button,heading,link,say,pause,show,click,see,type} from '../steps.mjs';

// A customer of Kestrel Foods follows her question. The code comes by email, so the video ends at the code box.
export default demo=>({path:'/support/'+demo.slug,scenes:[
  {name:'Open the support page',steps:[
    see(heading('How can we help you?')),
    pause(600),
    say('This one is for you if you asked a company that uses NounIQ.',{wait:true}),
    say('Open the support page of the company.',{wait:true}),
    show({role:'region',name:'Ask us'},2000),
    say('Tap Follow my question.'),
    show(link('Follow my question'),1400),
    click(link('Follow my question'))]},
  {name:'Get a code',steps:[
    see(heading('What is your email?')),
    say('Type your email. You don’t need a password.'),
    type({role:'textbox',name:'Email'},'lena.fischer@example.test',60),
    click(button('Send me a code')),
    see(heading('Check your email')),
    say('We send you a code with 8 numbers. It works for 10 minutes.',{wait:true}),
    show({role:'textbox',name:'Your code'},2400),
    say('Type the code and tap See my questions.',{wait:true}),
    show(button('See my questions'),1600),
    say('Then open your question. You can answer it, or add a photo.',{wait:true}),
    pause(800)]}
]});
