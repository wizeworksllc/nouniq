import {button,label,heading,css,text,say,pause,show,click,see,type} from '../steps.mjs';

// Theo works on Omar's slow Wi-Fi. He writes to Omar, and he leaves a note for his team.
export default async demo=>{
  const B='/api/tenants/'+demo.tenant+'/',Theo=demo.people.Theo;
  const row=(await Theo.call(B+'team-page?term=&urgent=false&page=0')).rows.filter(r=>r.definition==='Report a problem').sort((a,b)=>a.queued_at.localeCompare(b.queued_at))[0];
  await Theo.call(B+'team-queue/claim',{run:row.run,node:row.node,revision:row.assignment_revision});
  const tab=name=>css('role=tab[name="'+name+'"]');
  return {who:'Theo',role:'provider',view:'',scenes:[
    {name:'Open the job',steps:[
      click(css('button:has-text("Report a problem")')),
      see(heading('Find out what is wrong and fix it.')),
      say('Open the job, and go to the box with three tabs.',{wait:true}),
      show(css('role=region[name="Messages and notes"]'),2200),
      say('Look at the line under the box before you send. It says who sees it.',{wait:true})]},
    {name:'Reply to the person',steps:[
      say('Reply goes to the person who asked. It doesn’t stop the job.'),
      type(label('Write to Omar'),'I am on my way to the warehouse.'),
      show(text('Omar sees this'),1800),
      click(css('role=tabpanel >> button:has-text("Send")')),
      see(css('main li:has-text("I am on my way to the warehouse.")'))]},
    {name:'Ask and wait',steps:[
      click(tab('Ask and wait')),
      see(label('What must Omar tell you?')),
      say('Ask and wait stops the job until the answer comes.',{wait:true}),
      show(text('The job waits for the answer'),2000)]},
    {name:'Write a team note',steps:[
      click(tab('Team note')),
      see(label('Write a note for your team')),
      say('Team note stays inside your team.'),
      type(label('Write a note for your team'),'The access point at dock 2 restarts every ten minutes.'),
      show(text('Omar does not see this'),1800),
      click(button('Save the note')),
      see(css('main li:has-text("The access point at dock 2")')),
      {action:'focus',target:css('role=list[name="What happened"]'),zoom:1.6},
      say('The list shows which lines are only for the team.',{wait:true}),
      show(css('main li:has-text("The access point at dock 2")'),2400),
      {action:'wide'},
      pause(600)]}
  ]};
};
