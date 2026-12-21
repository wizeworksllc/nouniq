import {button,label,heading,css,say,pause,show,click,see,type} from '../steps.mjs';

// Theo took Omar's Wi-Fi job, but it needs somebody who knows the network better. He gives it back.
export default async demo=>{
  const B='/api/tenants/'+demo.tenant+'/',Theo=demo.people.Theo;
  const row=(await Theo.call(B+'team-page?term=&urgent=false&page=0')).rows.filter(r=>r.definition==='Report a problem').sort((a,b)=>a.queued_at.localeCompare(b.queued_at))[0];
  await Theo.call(B+'team-queue/claim',{run:row.run,node:row.node,revision:row.assignment_revision});
  return {who:'Theo',role:'provider',view:'',scenes:[
    {name:'Open the job',steps:[
      say('Give a job back when it needs a different skill, or when you took the wrong one.',{wait:true}),
      say('Open the job in My work.'),
      click(css('button:has-text("Report a problem")')),
      see(heading('Find out what is wrong and fix it.'))]},
    {name:'Write what you did',steps:[
      click(css('role=tab[name="Team note"]')),
      say('Write a team note about what you did already. The next person starts there.'),
      type(label('Write a note for your team'),'I restarted the access point. It did not help. It needs somebody who knows the network.'),
      click(button('Save the note')),
      see(css('main li:has-text("I restarted the access point.")'))]},
    {name:'Give it back',steps:[
      say('Tap Give it back.',{wait:true}),
      show(button('Give it back to Service desk'),1800),
      click(button('Give it back to Service desk')),
      see(heading('It is back in the team queue.')),
      say('It is in the team queue again, with your note.',{wait:true}),
      click(button('See the team queue')),
      see(css('role=region[name="Also waiting"]')),
      show(css('role=region[name="Also waiting"]'),2400),
      say('You see this button on jobs from a team queue. For other jobs, a manager can give the job to somebody else.',{wait:true}),
      pause(400)]}
  ]};
};
