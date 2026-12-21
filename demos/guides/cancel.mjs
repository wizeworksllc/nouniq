import {randomUUID} from 'node:crypto';
import {button,label,heading,css,text,say,pause,show,click,see,type} from '../steps.mjs';

// Maya asked for a cable this morning. Then she found it, so she cancels the request.
export default async demo=>{
  const B='/api/tenants/'+demo.tenant+'/';
  await demo.people.Maya.call(B+'general-request',{key:randomUUID(),subject:'A cable for the screen in Room 5',details:'The HDMI cable is gone. We have a meeting at 2.',context:demo.records['DEN-R5'],category:'place',files:[]});
  return {who:'Maya',role:'initiator',view:'My requests',scenes:[
    {name:'Open the request',steps:[
      see(button('A cable for the screen in Room 5 A manager picks a person for this.')),
      say('Maya asked for a cable. Then she found it in a drawer.',{wait:true}),
      say('Open Your requests, and then the request.'),
      show(button('A cable for the screen in Room 5 A manager picks a person for this.'),1800),
      click(button('A cable for the screen in Room 5 A manager picks a person for this.')),
      see(heading('A cable for the screen in Room 5'))]},
    {name:'Say why',steps:[
      say('Open Cancel this request, and say why.'),
      click(css('summary:has-text("Cancel this request")')),
      see(label('Why do you want to cancel?')),
      type(label('Why do you want to cancel?'),'I found the cable. Thank you.'),
      say('A manager looks at the work that is already done. Until the manager says yes, the work goes on.',{wait:true}),
      show(css('form:has-text("Why do you want to cancel?")'),1800),
      click(button('Ask to cancel'))]},
    {name:'See that a manager looks at it',steps:[
      see(text('A manager looks at your cancel request')),
      {action:'focus',target:css('aside p:has-text("A manager looks at your cancel request")'),zoom:1.7},
      say('The page shows that a manager looks at it now.',{wait:true}),
      show(css('aside p:has-text("A manager looks at your cancel request")'),2200),
      say('When the manager says yes, the request is closed.',{wait:true}),
      {action:'wide'},
      pause(800)]}
  ]};
};
