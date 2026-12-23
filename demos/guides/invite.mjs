import {button,css,heading,text,say,pause,show,click,see,type} from '../steps.mjs';

// Nadia sends an invite to a new person, and gives Ana one more role.
export default ()=>({who:'Nadia',role:'designer',view:'People',scenes:[
  {name:'Write the invite',steps:[
    see(heading('People')),
    say('NounIQ sends the email. The person opens the link and joins.',{wait:true}),
    say('Open People and tap Invite people.'),
    click(button('Invite people')),
    say('Type one or more emails, or pick a person from the list.'),
    type(css('role=dialog[name="Invite people"] >> #invite-who'),'lena@kestrelfoods.example'),
    say('Pick a role: requester, support staff or manager.'),
    click(css('role=radio[name=/^Support staff/]'))]},
  {name:'Send it',steps:[
    say('Tap Send invite. The link works one time, for 7 days.',{wait:true}),
    click(button('Send invite')),
    see(text('We sent the invite.')),
    show(css('role=region[name="People"]'),2400)]},
  {name:'Give one person more roles',steps:[
    click(button('Settings')),
    click(css('main button:has-text("Roles and access")')),
    see(heading('Roles and access')),
    say('One person can have more than one role. Tick the boxes after they have joined.',{wait:true}),
    click(css('role=checkbox[name="Ana Silva, manager"]')),
    see(css('input[placeholder="Why?"]')),
    say('Say why. Other people can read it in the audit log.'),
    type(css('input[placeholder="Why?"]'),'Ana leads the Austin office now.'),
    click(button('Save it')),
    see(text('Saved. It works for Ana now.')),
    show(css('role=row[name=/^Ana Silva/]'),2400),
    pause(600)]}
]});
