import {join} from 'node:path';
import {button,label,heading,css,say,pause,show,click,see,type,upload} from '../steps.mjs';

// Nadia brings in a list of things. The first file has a mistake, the second one is right.
const file=css('input[type=file][accept*=json]');
export default (demo,more)=>({who:'Nadia',role:'designer',view:'Things',scenes:[
  {name:'Open the file box',steps:[
    see(heading('Things')),
    say('Open Things and tap Import.'),
    show(button('Import'),1400),
    click(button('Import')),
    see({role:'dialog',name:'Import places and things'}),
    say('One file can have up to 200 things and places. Get the example file first.',{wait:true}),
    show(css('a:has-text("Get an example file")'),2200),
    say('Put your things in it. Each one needs a number that no other thing has.',{wait:true})]},
  {name:'Check the file',steps:[
    say('Pick your file. NounIQ reads it, and nothing is saved yet.'),
    upload(file,join(more.files,'things-wrong.json')),
    see(css('[role=alert]:has-text("Row 3")')),
    say('This file uses the same number two times. NounIQ says which line is wrong.',{wait:true}),
    show(css('[role=alert]:has-text("Row 3")'),2600),
    say('Fix the line and pick the file again.'),
    upload(file,join(more.files,'things.json')),
    see(css('[role=status]:has-text("We add 4.")')),
    say('Now NounIQ shows what is new, and what is here already.',{wait:true}),
    show(css('[role=status]:has-text("We add 4.")'),2600)]},
  {name:'Add them',steps:[
    say('When the list looks right, tap Add.'),
    show(button('Add 4'),1400),
    click(button('Add 4')),
    see(css('role=region[name="Things"] >> text=/of 12$/')),
    type(label('Search things'),'tablet',90),
    see(css('button:has-text("Tablet for the warehouse") >> nth=0')),
    say('The new things are in the list now.',{wait:true}),
    show({role:'region',name:'Things'},2400),
    pause(800)]}
]});
