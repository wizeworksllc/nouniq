import {button,heading,css,say,pause,show,click,see,type,pick} from '../steps.mjs';

// Nadia finds out who said yes to Maya's new laptop.
const yes=css('role=row[name=/Request approved/] >> nth=0');
export default ()=>({who:'Nadia',role:'designer',view:'History',scenes:[
  {name:'Open the log',steps:[
    see(heading('Audit log')),
    say('Open Audit log. Nobody can edit this list, also not an administrator.',{wait:true}),
    show(css('role=region[name="Audit log"]'),2400)]},
  {name:'Use the filters',steps:[
    say('Use the filters to pick a date, a person or an action. You can also search.'),
    pick({role:'combobox',name:'Person'},'Person: Elena Brandt'),
    pause(500),
    type({role:'searchbox',name:'Search the log'},'laptop',110),
    see(yes),
    say('Now the list shows only what Elena did with laptops.',{wait:true}),
    say('Tap the time of an entry to read all of it.'),
    click(css('role=row[name=/Request approved/] >> nth=0 >> role=button')),
    show(css('role=dialog[name="Log entry"]'),2600)]},
  {name:'Open or save',steps:[
    say('Tap Export log to save the entries that fit.',{wait:true}),
    show(button('Export log'),1800),
    click(button('Open item')),
    see(heading('New laptop')),
    say('Here you see each step of the request, and who did it.',{wait:true}),
    show({role:'region',name:'Each step'},2600),
    pause(800)]}
]});
