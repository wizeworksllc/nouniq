import {button,label,heading,css,say,pause,show,click,see,type} from '../steps.mjs';

// Theo finds the camera, reads its story and reports a problem with it.
export default ()=>({who:'Theo',role:'provider',view:'Things',scenes:[
  {name:'Find a thing',steps:[
    say('Open Things or Places. Each thing has a page with its loans and its requests.',{wait:true}),
    show({role:'navigation',name:'Directory'},2000),
    say('Find one by name, person or number.'),
    type(label('Search things'),'camera',90),
    see(button('Camera for events')),
    pause(600),
    click(button('Camera for events'))]},
  {name:'Read its story',steps:[
    see(heading('Camera for events')),
    say('Open it to see its whole story.',{wait:true}),
    show({role:'region',name:'Its story'},2600),
    say('Now says who has it, and since when.',{wait:true}),
    show({role:'region',name:'Now'},2200),
    say('Tap Report a problem to start a request from there.'),
    show(button('Report a problem'),1600),
    click(button('Report a problem'))]},
  {name:'Report a problem',steps:[
    see(heading('Tell us what you need')),
    say('The thing is already filled in.',{wait:true}),
    show({role:'combobox',name:'Which thing?'},2000),
    say('Say what is wrong, and send it.'),
    type(label('Say it in a few words'),'The lens cap is missing'),
    type(label('Tell us more'),'Maya gave it back without the cap.'),
    click(button('Send request')),
    see(css('[role=status]:has-text("We have your request.")')),
    say('The request names the camera, so the team knows what it is about.',{wait:true}),
    show(css('aside >> text="Camera for events"'),2600),
    pause(800)]}
]});
