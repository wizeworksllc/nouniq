import {button,label,heading,css,say,pause,show,click,see,type} from '../steps.mjs';

// This video cannot read an email yet. Run the stack without account mail for it, or it stops at the sign-up code (ADR-037).
// Without mail, the panel to invite people is a different one, so the video does not open it.
// Jordan makes an account and a workspace, and finds where to invite the team.
export default (demo,more)=>({path:'/signup',scenes:[
  {name:'Make an account',steps:[
    see(heading('Nice to meet you')),
    say('A workspace is the place for one company. You can have one for a test and throw it away later.',{wait:true}),
    say('Make an account.'),
    type(label('Your name'),'Jordan Lee'),
    type(css('#account input[name=email]'),more.newEmail,40),
    {action:'fill',target:css('#account input[name=password]'),secret:more.newPassword},
    click(css('#account input[name=terms]')),
    click(button('Create my account'))]},
  {name:'Name the workspace',steps:[
    say('NounIQ sends a code to your email. Type it, and you are in.',{wait:true}),
    see(label('What is your company called?')),
    say('Give your workspace a name.'),
    type(label('What is your company called?'),'Kestrel Foods'),
    say('Pick what people ask you for most. NounIQ starts a workflow for each one.',{wait:true}),
    show(css('role=group[name="What do people ask you for most?"]'),2200),
    click(button('Open my workspace')),
    see(button('People'))]},
  {name:'Invite your team',steps:[
    say('Open People and invite your team.'),
    click(button('People')),
    see(heading('People')),
    show(button('Invite people'),1800),
    say('Use two people for a test: one who asks and one who decides.',{wait:true}),
    say('You can’t say yes to your own request. That is why a test needs a second person.',{wait:true}),
    show(button('Invite people'),1800),
    pause(600)]}
]});
