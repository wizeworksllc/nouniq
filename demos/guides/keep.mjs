import {button,css,say,pause,show,click,see,fill,pick,scroll} from '../steps.mjs';

// Nadia says when old files and messages can go, and keeps one request for a lawyer.
export default demo=>({who:'Nadia',role:'designer',view:'Administration',scenes:[
  {name:'Open the rules',steps:[
    say('Open Settings, then Backups and how long we keep things.'),
    show(css('button:has-text("Backups and how long we keep things")'),1800),
    click(css('button:has-text("Backups and how long we keep things")')),
    see({role:'region',name:'The rules'}),
    say('Keep what you need and let the rest go.',{wait:true})]},
  {name:'Change the colored words',steps:[
    say('Change the colored words. They say when files, messages and unsent requests can go.'),
    pick({role:'combobox',name:'When files can go'},'after 1 year'),
    pick({role:'combobox',name:'When messages can go'},'after 1 year'),
    pick({role:'combobox',name:'When a request that nobody sent can go'},'after 90 days'),
    say('Nothing goes away by itself. You look at the list first, and then you say yes.',{wait:true}),
    say('Tap Save the rules.'),
    show(button('Save the rules'),1400),
    click(button('Save the rules')),
    see(button('Look at the list')),
    show({role:'region',name:'Ready to delete'},2000)]},
  {name:'Never delete one request',steps:[
    say('If a lawyer still needs a request, add it to Never delete these.'),
    show({role:'region',name:'Never delete these'},2000),
    fill({role:'textbox',name:'Number of the request'},demo.runs.tap),
    click(button('Look it up')),
    see(button('Never delete it')),
    click(button('Never delete it')),
    see(css('[role=status]:has-text("We keep the messages of this request, always.")')),
    scroll({role:'region',name:'Backups'}),
    say('Now NounIQ keeps the messages of this request, always.',{wait:true}),
    show(css('[role=status]:has-text("We keep the messages")'),2400),
    pause(800)]}
]});
