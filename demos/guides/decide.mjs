import {button,label,css,say,pause,show,click,see,gone,type} from '../steps.mjs';

// Elena says yes to Maya, looks at Ben's answers, and says no to Ben with a reason.
const maya='[role=article][aria-label="Get into an app for Maya Okafor"]',ben='[role=article][aria-label="New laptop for Ben Cole"]';
const inBen=name=>({role:'button',name,within:{css:ben}});
export default ()=>({who:'Elena',role:'manager',view:'Stuck',scenes:[
  {name:'Find what needs your yes',steps:[
    say('Open Blocked requests. The requests that need your yes are at the top.'),
    show({role:'region',name:'You decide'},2600),
    say('The card tells you which rule sent it to you.',{wait:true}),
    show(css(maya+' p:has-text("You get this because")'),2400)]},
  {name:'Say yes',steps:[
    say('Maya needs Figma for the new packaging. Tap Yes, go ahead.',{wait:true}),
    click({role:'button',name:'Yes, go ahead',within:{css:maya}}),
    gone(css(maya)),
    pause(800)]},
  {name:'Read more first',steps:[
    say('Ben asks for a laptop. Open Answers and files if you need more.'),
    click(inBen('Answers and files')),
    see(css(ben+' dl')),
    show(css(ben+' dl'),2600),
    say('If somebody else has to decide, tap Not for me and pick that person.',{wait:true}),
    click(inBen('Not for me')),
    show(inBen('Pick somebody else'),2000),
    click(inBen('Go back'))]},
  {name:'Say no and why',steps:[
    say('Here the answer is no. Tap No and write why. Ben can read it.'),
    click(inBen('No')),
    type(label('Why not? Ben reads this.'),'Your laptop is one year old. Theo can make it faster first.'),
    click(inBen('Say no')),
    see(css('[role=status]:has-text("You said no.")')),
    say('Ben knows it now, and both requests leave your list.',{wait:true}),
    show(css('[role=status]:has-text("You said no.")'),2200),
    pause(600)]}
]});
