import {button,label,heading,css,say,pause,show,click,see,type,fill,pick,scroll} from '../steps.mjs';

// Nadia makes a team for the warehouse, puts two people in it, and says who their manager is.
export default ()=>({who:'Nadia',role:'designer',view:'Administration',scenes:[
  {name:'Make a team',steps:[
    say('A job can go to a team, and one person of the team takes it.',{wait:true}),
    say('Open Settings, then Teams.'),
    click(css('main button:has-text("people do the work")')),
    see(heading('Teams')),
    say('Tap Make a team.',{wait:true}),
    click(button('Make a team')),
    type(label('Name'),'Warehouse tech'),
    click(button('Make it')),
    see(button('Change the team Warehouse tech'))]},
  {name:'Put people in it',steps:[
    say('Put people in it.'),
    click(css('role=group[name="Who is in it"] >> role=checkbox[name="Sam Duarte"]')),
    pause(700),
    click(css('role=group[name="Who is in it"] >> role=checkbox[name="Theo Lindqvist"]')),
    see(css('button[aria-label="Change the team Warehouse tech"]:has-text("Theo Lindqvist")')),
    say('Add their skills and work hours if you want NounIQ to sort the jobs for them.',{wait:true}),
    type(label('Skills of Sam Duarte'),'scanners, network'),
    show(css('summary:has-text("Hours, days off and dates") >> nth=0'),1800),
    click(css('button[aria-label="Save the limits of Sam Duarte"]')),
    pause(900)]},
  {name:'Say who is whose manager',steps:[
    scroll(css('role=region[name="Who is whose manager"]')),
    say('Say who is whose manager on the same page. Then a workflow can ask “their manager”.',{wait:true}),
    pick(label('Manager of Elena Brandt'),'Nadia Karim'),
    show(label('Manager of Elena Brandt'),2200),
    pause(600)]}
]});
