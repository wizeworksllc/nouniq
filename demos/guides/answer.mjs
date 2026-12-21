import {randomUUID} from 'node:crypto';
import {button,label,heading,css,say,pause,show,click,see,type} from '../steps.mjs';

// Two people wait for Maya: Sam asks if the tap works, and Theo asks about her old dock.
export default async demo=>{
  const B='/api/tenants/'+demo.tenant+'/',Sam=demo.people.Sam;
  const job=(await Sam.call(B+'tasks')).find(t=>t.run===demo.runs.tap);
  await Sam.call(B+'ask',{run:job.run,node:job.node,id:randomUUID(),question:'We put in a new tap. Does it work now?',confirmation:true,revision:job.assignment_revision});
  return {who:'Maya',role:'initiator',view:'My requests',scenes:[
    {name:'See what waits for you',steps:[
      see(heading('2 requests need you.')),
      say('The work waits for your answer, so these questions are always on top.',{wait:true}),
      say('Open Your requests. A yellow box shows who asks, and what.'),
      show(css('[role=note]:has-text("Does it work now?")'),2200),
      show(css('[role=note]:has-text("Theo asks")'),2200)]},
    {name:'Say if it works',steps:[
      click(button('Tell us')),
      see(heading('Does it work?')),
      say('If the question is “Does it work?”, tap yes or no.',{wait:true}),
      show(button('Yes, it works'),2000),
      say('A no sends it back to the person who did the work.',{wait:true}),
      show(button('No, something is wrong'),2200),
      click(button('Yes, it works')),
      see(heading('Fix something here')),
      pause(1200),
      click(button('Your requests')),
      see(heading('One request needs you.')),
      say('Now only one question is left.',{wait:true})]},
    {name:'Answer a question',steps:[
      click(button('Answer')),
      see(label('Your answer')),
      say('Tap Answer, write it, and send it.'),
      type(label('Your answer'),'Yes, please keep it. I use it every day.'),
      click(button('Send')),
      see(css('main li:has-text("Yes, please keep it.")')),
      say('Your answer goes to Theo, and the work goes on.',{wait:true}),
      show(css('main li:has-text("Yes, please keep it.")'),2400),
      pause(600)]}
  ]};
};
