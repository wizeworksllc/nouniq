import {button,label,css,say,pause,show,click,see,type} from '../steps.mjs';

// Elena goes on holiday. Nadia decides for her for one week.
export default ()=>({who:'Elena',role:'manager',view:'Cover',scenes:[
  {name:'Fill in the sentence',steps:[
    say('Do this before your holiday. Open Cover my decisions.'),
    show(button('Cover my decisions'),2000),
    say('Fill in the sentence: who decides for you, from which day, until which day, and why.',{wait:true}),
    show({role:'combobox',name:'Who decides for you'},1600),
    show(label('First day'),1200),
    show(label('Last day'),1200),
    type(label('Why'),'I am on holiday'),
    say('The box below shows what they will see while you are away.',{wait:true}),
    show({role:'region',name:'What they will see'},2600)]},
  {name:'Save it',steps:[
    say('Tap Save it.',{wait:true}),
    click(button('Save it')),
    see(css('[role=status]:has-text("decides for you then.")')),
    show({role:'region',name:'Who decides for you'},2600),
    say('After the last day, decisions come back to you. You can cancel it at any time.',{wait:true}),
    pause(800)]}
]});
