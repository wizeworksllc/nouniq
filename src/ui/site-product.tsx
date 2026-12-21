import {Button,Input,MockupCode,MockupCodeLine,NativeSelect,SearchInput} from '@wizeworks/silicaui-react';
import {CalendarClock,Check,GitBranch,KeyRound,MessageCircle,PenLine,Radio,Receipt,Send,Split,ThumbsDown,ThumbsUp,Wrench,type LucideIcon} from 'lucide-react';
import {useState,type ReactNode} from 'react';
import {findServices} from '../catalog.ts';
import {voteOutcome,votingRules,type Step,type Voting} from '../definition.ts';
import {pathOf} from '../workflow-path.ts';
import {Face,LinkButton,Pic,Shape,type Noun} from './parts.tsx';
import {Beside,Facts,Flow,H2,Next,Part,PhoneShot,Shot,Text,Title,Token} from './site-parts.tsx';
import {boxWords,StepShape,votingWords,type Names} from './steps.tsx';

// One page for each part of the product. The parts that people can try run the code of the app.

/* Asking */
const services=[
  {definition:'New laptop',summary:'Get a laptop that fits your work. We move your files for you.',searchPhrases:'my laptop is slow\nbattery\nreplace my computer\nnew laptop'},
  {definition:'Get into an app',summary:'Ask for access or a license. Paid seats need a yes from a manager.',searchPhrases:'figma\nlicense\naccess to software\nsalesforce'},
  {definition:'Fix something here',summary:'Tell us about a broken door, light, tap or room.',searchPhrases:'broken\nleaking tap\ntoo cold\nlight does not work\nroom'},
  {definition:'Bring someone on board',summary:'Accounts, desk and laptop for a new person.',searchPhrases:'new hire\nsomebody starts\nnew colleague'},
  {definition:'Report a problem',summary:'Something stopped working? Tell us.',searchPhrases:'wi-fi\nslow\nerror\nnot working\nprinter'}
];
const tries=['my laptop is slow','room 5 is too cold','I need figma','somebody starts in january'];
function TryAsk(){
  const [text,type]=useState(tries[0]),found=findServices(services,text).slice(0,3);
  return <div className="min-w-0 rounded-box bg-base-100 p-panel md:p-9"><SearchInput size="lg" aria-label="What do you need?" placeholder="Say it in your own words" value={text} onValueChange={type} maxLength={120} autoComplete="off"/>
    <ul aria-live="polite" aria-label="What NounIQ finds" className="m-0 mt-3 flex min-h-64 list-none flex-col p-0">{text.trim()?<>{found.map(({service,phrase})=><li key={service.definition} className="flex items-center gap-4 border-b border-base-300 py-3.5"><Pic text={service.definition}/><span className="min-w-0"><span className="block font-semibold">{service.definition}</span><span className="block text-muted">{service.summary}{phrase&&' Matches “'+phrase+'”.'}</span></span></li>)}
      <li className="flex items-center gap-4 py-3.5"><Shape noun="person"><Send/></Shape><span className="min-w-0"><span className="block font-semibold wrap-anywhere">Send “{text.trim()}” as written</span><span className="block text-muted">A manager reads it and picks the right person.</span></span></li></>:<li className="py-3.5 text-muted">Type something that people at your company say.</li>}</ul>
    <div role="group" aria-label="Examples" className="flex flex-wrap gap-2 pt-4">{tries.map(t=><Button key={t} size="sm" color="sand" aria-pressed={t===text} onClick={()=>type(t)}>{t}</Button>)}</div></div>;
}
function Asking(){
  return <main><section className="grid items-center gap-x-16 gap-y-10 px-page pt-10 pb-section md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"><div className="min-w-0"><Title width="max-w-[11ch]" lead="They type what is wrong. NounIQ finds the right form, or sends the words to a person who can read them.">People ask in their own words</Title>
      <p className="mt-6 mb-0 max-w-[46ch] text-muted">Type in the box. It runs the search from the product on five example services.</p></div><TryAsk/></section>
    <Part className="bg-base-100"><H2>The form says what happens next</H2><Text className="pt-5 pb-10"><p>You write the questions. A service can ask up to 12, with lists, dates, places and things from your own records. A question can wait for an earlier answer, so someone who asks for a monitor never reads about phones.</p>
      <p>Before people send it, they see who has to say yes and who does the work. The draft saves itself, and a half-finished form is still there after lunch.</p></Text><Shot name="form" alt="The form for a new laptop. It asks three questions. Beside it, the page says that Elena says yes or no, Theo does the work, and the person says if it works."/></Part>
    <Part><Beside title="“Who has it now?” always has an answer" picture={<PhoneShot name="request" alt="A request on a phone. The steps show that Elena said yes and Theo has it now. Theo asks if Maya wants to keep the old dock."/>}>
      <p>Maya opens her request and sees the whole path: she asked, Elena said yes, Theo has it, and it is due on Tuesday.</p><p>When Theo needs something, his question sits at the top of the page with a box for the answer. If your workspace has email, Maya gets it there too. Her answer goes back to the same job, and the clock of the deadline can wait for it.</p>
      <p>If a manager says no, the reason is on the page as well.</p></Beside></Part>
    <Part className="bg-base-100"><H2 width="max-w-[24ch]">What people can do without a call to your team</H2><div className="pt-8"><Facts head={['They want to','In NounIQ']} rows={[
      ['Send a photo','Up to ten files for each request, each up to 10 MB. PDF, PNG, JPEG and text files work.'],
      ['Stop a request','They say why and cancel it. If somebody did a part of the work already, a manager looks at it first.'],
      ['Know about a bigger problem','Managers can post a note such as “Wi-Fi is slow in the Boise warehouse”. It shows up while people type, and they can ask for a message when it is fixed.'],
      ['Read how to do it themselves','Guides sit next to the service that they belong to.'],
      ['Say that it still does not work','“No, something is wrong” sends the job back to the same person, with a note.'],
      ['Tell you how it went','One score for the result and one for how easy it was, from 1 to 5.']]}/></div></Part>
    <Part className="bg-primary text-white"><H2 width="max-w-[18ch]">Priya can’t close it. Omar can.</H2><Text className="pt-5 pb-10"><p>You can make a job wait for the person who asked. Omar gets one question, “Does it work?”, and the request stays open until he taps yes.</p></Text><Shot name="works" alt="The page asks Omar: does it work? There are two answers: yes, it works, and no, something is wrong. The second one sends it back to Priya."/></Part>
    <Next href="/product/work" title="Doing the work">What your team sees on the other side.</Next></main>;
}

/* Doing the work */
function Working(){
  return <main><section className="on-night bg-night px-page pt-10 pb-section text-night-content md:pt-14"><Title width="max-w-[16ch]" quiet="opacity-85" lead="Theo opens NounIQ and the next job is on top, with the answers, the files and one green button.">A list that tells you where to start</Title>
      <div className="pt-10 md:pt-14"><Shot soon name="job" alt="The page My work. On the left is a list of jobs. On the right is the laptop for Omar, with the step “Set up the laptop and move the files” and a button to mark it done."/></div></section>
    <Part className="bg-base-100"><Beside wide title="The note for your team looks different from the reply" picture={<Shot name="note" alt="A box with three tabs: reply to Omar, ask and wait, and team note. The team note is open. Under it, it says: Omar does not see this."/>}>
      <p>Everybody has sent the wrong message to the wrong person once. In NounIQ the two have their own tab, and the line under the box says who will see it.</p><p>“Ask and wait” is the third one. It sends a question and stops the job until the answer comes. The deadline can stop too.</p></Beside></Part>
    <Part><H2 width="max-w-[22ch]">The queue knows how much of the day is left</H2><Text className="pt-5 pb-10"><p>Free jobs wait in the team queue until somebody takes one. NounIQ compares them with your skills, your shift and the hours you have left, and puts the ones that fit at the top.</p><p>You see the kind of job, the date and how long it usually takes. The name and the story of the person stay hidden until you take it, because a request can be private.</p></Text>
      <Shot name="queue" alt="The team queue says: you have 8 free hours, these 2 jobs fit. Below are jobs that need more time."/></Part>
    <Part className="bg-base-100"><H2 width="max-w-[24ch]">Who can take which job</H2><div className="pt-8"><Facts head={['NounIQ looks at','What you can set']} rows={[
      ['The team','People can be in more than one team. A job goes to a team or to one person.'],
      ['Skills','Up to 16 for each person, like “network”. A skill can have an end date, for a certificate that runs out.'],
      ['The shift','Work hours in the time zone of the person, days off, and shifts that rotate every 2, 3 or 4 weeks.'],
      ['Open jobs','A limit for each team, and one more across all teams of the same person.'],
      ['Time','People can write down how long a job took. NounIQ uses that for the next one of the same kind.']]}/></div></Part>
    <Part><H2 width="max-w-[22ch]">Three people write about the same Wi-Fi</H2><Text className="pt-5 pb-10"><p>NounIQ shows a manager the requests that use the same words. The manager joins them with one tap. Your team fixes it once, and each of the three still gets an answer. If it was a mistake, you can split them again.</p></Text>
      <Shot name="same" alt="Three requests from Omar, Ben and Ana about the Wi-Fi, side by side, with a button: make it one job."/></Part>
    <Part className="bg-base-100"><H2>When Theo is ill on Monday</H2><Text className="pt-5 pb-10"><p>A manager ticks his jobs and picks another person. NounIQ first shows what would move, for up to 50 jobs at a time. The notes, the files and the history move too, so Priya doesn’t start with “can you tell me again?”.</p></Text>
      <Shot name="open-work" alt="All open work: 13 open requests, 3 are stuck. A manager can tick rows and give them to one person."/></Part>
    <Next href="/product/decisions" title="Yes or no">What Elena gets when a request needs a manager.</Next></main>;
}

/* Yes or no */
const voters=['Elena Brandt','Nadia Karim','Marcus Bell'];
function TryVotes(){
  const [rule,pick]=useState<Voting>('majority'),[votes,cast]=useState<Record<string,boolean>>({}),{size}=votingRules[rule],who=voters.slice(0,size),given=who.filter(n=>n in votes);
  const result=voteOutcome(rule,given.filter(n=>votes[n]).length,given.length);
  return <div className="flex min-w-0 flex-col gap-5 rounded-box bg-base-200 p-panel text-base-content md:p-8"><label className="flex flex-col gap-1.5 font-semibold">The rule<NativeSelect className="w-full" value={rule} onChange={e=>{pick(e.target.value as Voting);cast({});}}>{(Object.keys(votingRules) as Voting[]).map(k=><option key={k} value={k}>{votingWords[k]}</option>)}</NativeSelect></label>
    <ul className="m-0 flex list-none flex-col gap-2 p-0">{who.map(n=><li key={n} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-base-100 px-4 py-3"><Face name={n} size="sm"/><span className="min-w-28 flex-1 font-semibold">{n}</span><span className="flex gap-2">
      {([[true,'Yes',ThumbsUp],[false,'No',ThumbsDown]] as const).map(([v,word,Icon])=><Button key={word} size="sm" variant={votes[n]===v?'solid':'outline'} color={votes[n]===v?'neutral':undefined} disabled={!!result&&!(n in votes)} aria-label={n+' says '+word.toLowerCase()} aria-pressed={votes[n]===v} onClick={()=>cast({...votes,[n]:v})}><Icon size={17} aria-hidden="true"/>{word}</Button>)}</span></li>)}</ul>
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-3 text-lg"><span role="status"><strong className="font-semibold">{result==='approved'?'It is a yes.':result==='rejected'?'It is a no.':'No decision yet.'}</strong> {result==='approved'?given.length<size?'The last vote is not needed.':'The work starts.':result==='rejected'?'A yes is not possible now.':given.length?given.length+' of '+size+' voted.':'Vote for them.'}</span>{given.length>0&&<Button size="sm" variant="outline" onClick={()=>cast({})}>Start again</Button>}</div></div>;
}
function Deciding(){
  return <main><section className="grid items-center gap-x-16 gap-y-10 bg-warning px-page py-section text-warning-content lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"><div className="min-w-0"><Title width="max-w-[11ch]" quiet="" lead="One manager is enough for a laptop. For a new office you may want three. Pick a rule and vote for them.">Who has to say yes?</Title></div><TryVotes/></section>
    <Part><H2 width="max-w-[22ch]">The reason is on the card</H2><Text className="pt-5 pb-10"><p>Elena sees what Maya wants, what she wrote, and why the request came to her. She can say yes, say no with a reason, or write something first. If it isn’t hers to decide, “Not for me” passes it to another manager.</p></Text>
      <Shot name="stuck" alt="Three requests are stuck, two need your yes. Each card says what the person wants and since when it waits, and has the buttons yes, go ahead, no, and say something."/></Part>
    <Part className="bg-base-100"><H2>You choose who decides</H2><div className="pt-8"><Facts head={['In the workflow','What it means']} rows={[
      ['One person','You name them.'],['Their manager','NounIQ looks up the manager of the person who asks. You set who reports to whom in the settings.'],
      ['A group','NounIQ picks the manager in the group who has the fewest open decisions. If that person leaves, the next one gets it.'],
      ['Two managers','Both must say yes.'],['Three managers','Two of three, or all three. They answer one after the other, and it ends as soon as the result is sure.'],
      ['Nobody, sometimes','One answer can skip the step. “Everyday, 13 inch” goes straight to the service desk, and the other laptops go to Elena.']]}/></div>
      <p className="mt-8 mb-0 max-w-[62ch] text-muted">Rules look at choices, words and dates. A rule can’t compare an amount of money yet, so “above $1,500” has to be a choice in the form.</p></Part>
    <Part><H2>If Elena doesn’t answer</H2><Text className="pt-5"><p>Give the step a deadline, in normal hours or in work hours with your holidays. You decide what happens when it passes. Either the request stays open and the managers hear about it, or it closes with a text that you wrote and the person can ask again.</p><p>A yes that comes after the closing doesn’t count. The history says that nobody answered in time, so it never looks like a no from Elena.</p></Text></Part>
    <Part className="bg-base-100"><Beside title="Two weeks in Portugal" picture={<PhoneShot name="cover" alt="A form that reads as a sentence: Nadia Karim decides for me from December 21 until December 28 because I am on holiday."/>}>
      <p>Before Elena leaves, she fills in one sentence: who decides for her, from which day, until which day. New requests go to that person, and the ones that still wait move over too. After the last day they come back.</p>
      <p>The person who covers can’t decide about their own requests. The same is true for everybody: nobody in NounIQ can say yes to what they asked for.</p></Beside></Part>
    <Next href="/product/workflows" title="Workflows">How you write these rules.</Next></main>;
}

/* Workflows */
export const crew:Names={people:[{actor:'elena',name:'Elena Brandt'},{actor:'theo',name:'Theo Lindqvist'}],teams:[{id:'desk',name:'Service desk'},{id:'building',name:'Facilities'},{id:'people',name:'People team'},{id:'orders',name:'Customer care'}],groups:[]};
export const within=(minutes:number)=>({calendar:'elapsed' as const,minutes,zone:'America/New_York'});
const laptops=['Everyday, 13 inch','Power, 14 inch','Help me choose'];
export const laptopSteps:Step[]=[{id:'start',type:'start',questions:[{id:'q1',kind:'choice',options:laptops,label:'Which one fits your work?',required:true},{id:'q2',kind:'place',label:'Where should it go?',required:true}]},
  {id:'yes',type:'approval',assignee:'elena',instructions:'Say yes or no to the laptop',onReject:'',bypassWhen:{question:'q1',equals:laptops[0]},deadline:within(2880)},
  {id:'setup',type:'humanTask',assignee:'theo',instructions:'Set up the laptop and move the files',deadline:within(2880)},
  {id:'bring',type:'humanTask',assignee:'theo',instructions:'Bring it to the desk',requireConfirmation:true},{id:'end',type:'end',outcome:'The laptop works'}];
function TryFlow(){
  const [pick,set]=useState(laptops[0]),path=pathOf(laptopSteps,[{id:'q1',value:pick}]);
  return <div className="grid gap-x-12 gap-y-8 rounded-box bg-base-100 p-panel text-base-content md:p-9 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"><Flow steps={laptopSteps} names={crew} title="New laptop" label="The workflow for a new laptop"/>
    <div className="min-w-0 rounded-box bg-sand p-panel"><h2 className="m-0 text-section font-semibold">Try it with</h2><div role="group" aria-label="Answer" className="flex flex-wrap gap-2 pt-3 pb-6">{laptops.map(l=><Button key={l} size="sm" color={l===pick?'neutral':'paper'} aria-pressed={l===pick} onClick={()=>set(l)}>{l}</Button>)}</div>
      <p role="status" className="m-0 pb-4 text-band font-semibold">{path.some(s=>s.type==='approval')?'Elena has to say yes.':'Nobody has to say yes.'}</p>
      <ol aria-label="The way of this request" className="m-0 flex list-none flex-col gap-2.5 p-0">{path.map(s=>{const [a,b]=boxWords(s,crew,'New laptop');return <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-base-100 px-3.5 py-2.5"><StepShape step={s} title="New laptop" size="sm"/><span className="min-w-0"><span className="block font-semibold">{a}</span><span className="block text-sm text-muted">{b}</span></span></li>;})}</ol></div></div>;
}
const kinds:[LucideIcon,Noun,string,string][]=[
  [Wrench,'process','Somebody does a job','A person, a team, or whoever a manager picks. With a deadline if you want one.'],
  [ThumbsUp,'person','Somebody says yes or no','One manager, a group, or a vote.'],
  [MessageCircle,'person','Tell the person who asked','A message in the request, and by email if your workspace has email.'],
  [Split,'process','Go a different way','If an answer is, is not, has the words, is before or is after. Up to 16 comparisons in one rule.'],
  [CalendarClock,'process','Wait some time','From one minute to 365 days. A manager can move the date for one request.'],
  [GitBranch,'process','Start other workflows','Up to eight at the same time. The first one waits until all of them end.'],
  [Radio,'process','Wait for a signal','Another system says that it can go on.'],
  [PenLine,'thing','Write something down','Keep a fact with the request.'],
  [KeyRound,'person','Add to a Microsoft group','NounIQ adds the person and checks it. If that fails, a person gets the job.'],
  [Receipt,'process','Wait for a receipt','NounIQ goes on when the receipt service has answered.']
];
function Flows(){
  return <main><section className="bg-secondary px-page pt-10 pb-section text-white md:pt-14"><Title width="max-w-[14ch]" quiet="opacity-90" lead="Here is one for laptops. Change the answer and look at who gets it.">A workflow is a page of sentences</Title><div className="pt-10 md:pt-14"><TryFlow/></div></section>
    <Part className="bg-base-100"><H2 width="max-w-[22ch]">The builder looks almost the same</H2><Text className="pt-5 pb-10"><p>Each colored word is a menu. Change the person, the days or the question, and the path on the right changes with it. It saves while you work and tells you which step isn’t finished.</p><p>“Try it” walks one request through every step. No message goes out and no real work starts.</p></Text>
      <Shot name="builder" alt="The builder with the workflow New laptop. The steps are sentences on the left. On the right is the path for an everyday laptop: nobody has to say yes."/></Part>
    <Part><H2>Ten kinds of steps</H2><ul className="m-0 grid list-none gap-x-16 p-0 pt-6 md:grid-cols-2">{kinds.map(([Icon,noun,name,detail])=><li key={name} className="flex gap-4.5 border-t border-base-300 py-5"><Shape noun={noun}><Icon/></Shape><span className="min-w-0"><span className="block text-lg font-semibold">{name}</span><span className="text-muted">{detail}</span></span></li>)}</ul></Part>
    <Part className="bg-base-100"><H2 width="max-w-[20ch]">Change it on a busy day</H2><Text className="pt-5 pb-10"><p>Nothing changes until you publish. Before that, NounIQ shows the steps with your change marked, how many requests are open, and who can ask for it.</p><p>The open ones finish with the version that they started with. Only new requests take the new way. The old versions stay in the list, and you can go back to one.</p></Text>
      <Shot name="changes" alt="One change to New laptop. Step 5 is new: we tell the person who asked that the laptop is on the way. Three open requests keep version 1."/></Part>
    <Part><H2>The limits</H2><div className="pt-8"><Facts head={['Part','How much']} rows={[['Steps in one workflow','Up to 128'],['Questions in one form','Up to 12, with up to 32 choices in a list'],['Workflows inside workflows','Up to 8 at one step, and 8 levels deep'],['Deadlines','Normal time, or work hours with your own hours and holidays'],
      ['Two people change the same one','The second person sees both texts. They take the other one, or keep theirs as a new workflow.'],['Moving it','Export a workflow as a file and bring it into another workspace. A signed package shows that nobody changed it on the way.'],['Plans','A workflow can start by itself, one time or again and again, for work like a check each month.']]}/></div></Part>
    <Next href="/product/records" title="Things and places">What the requests are about.</Next></main>;
}

/* Things and places */
const story:[string,string,string][]=[['March 3','Nadia added it','Camera for events, number CAM-04.'],['May 12','Omar borrowed it','For the opening in Boise. Due back on May 19.'],['May 18','Omar asked for one more week','Elena said yes.'],['May 25','Theo took it back','His note on that request says that the strap is missing.'],['December 18','Maya has it','For the food fair. Due back on Thursday.']];
function Keeping(){
  return <main><section className="bg-primary px-page pt-10 pb-section text-white md:pt-14"><Title width="max-w-[15ch]" quiet="opacity-90" lead="Laptops, cameras, rooms and doors. Each one has a page, and the page remembers.">Where is the camera?</Title><div className="pt-10 md:pt-14"><Shot soon name="things" alt="A list of 9 things. Maya has the camera for events since Friday and brings it back on Thursday. The other things are on the shelf."/></div></section>
    <Part className="bg-base-100"><div className="grid gap-x-20 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]"><div className="min-w-0"><H2 width="max-w-[14ch]">The story of one camera</H2><Text className="pt-5"><p>Loans, returns and requests about a thing land on its page. When the strap is gone in December, you can find out that it was gone in May.</p><p>Nobody types this list. It comes from the work.</p></Text></div>
      <ol className="m-0 list-none border-l-2 border-base-300 p-0">{story.map(([day,what,more])=><li key={day} className="relative pb-7 pl-7 last:pb-0"><span aria-hidden="true" className="absolute top-2 left-0 size-3 -translate-x-[calc(50%+1px)] rounded-full bg-primary"/><span className="block text-sm text-muted">{day}</span><span className="block text-lg font-semibold">{what}</span><span className="text-muted">{more}</span></li>)}</ol></div></Part>
    <Part><Beside title="People see what they have" picture={<PhoneShot name="things-mine" alt="Maya has one thing from work, a camera. It must come back on Thursday. She can keep it one more week or give it back now."/>}>
      <p>Maya sees her camera, the day it has to come back, and two buttons: keep it longer, or give it back.</p><p>A longer loan is a question to a manager. A return is a job for the person who looks after the shelf, and Maya gets a receipt when they have it.</p></Beside></Part>
    <Part className="bg-base-100"><H2 width="max-w-[22ch]">Some things aren’t a laptop or a room</H2><Text className="pt-5"><p>You can make your own kinds of records: a project, a contract, a vehicle, a customer. You choose the fields. After that a form can ask “Which contract?” and people pick it from the list.</p></Text></Part>
    <Part><div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-2"><div className="min-w-0"><H2>Bring your list in</H2><Text className="pt-5"><p>Put your things and places in a JSON file, a plain text format that a small script can make from a spreadsheet. One file holds up to 200 records.</p><p>NounIQ reads it first and tells you what is new, what it has already, and which line is wrong. Then you decide. If you send the same file twice, nothing doubles.</p><p className="text-muted">NounIQ doesn’t search your network for devices, and it doesn’t track where they are.</p></Text></div>
      <MockupCode tabIndex={0} role="region" aria-label="A file with one camera and one place" className="min-w-0 overflow-x-auto text-sm">{['{','  "format": "nouniq.directory.v1",','  "records": [','    { "kind": "asset", "reference": "CAM-04",','      "title": "Camera for events",','      "custodian": null, "archived": false },','    { "kind": "place", "reference": "DEN-3",','      "title": "Denver, floor 3",','      "custodian": null, "archived": false }','  ]','}'].map((l,i)=><MockupCodeLine key={i}>{l}</MockupCodeLine>)}</MockupCode></div></Part>
    <Next href="/product/support-pages" title="Support pages">The same work, for people outside your company.</Next></main>;
}

/* Support pages */
const colors:[string,string][]=[['teal','Teal'],['plum','Plum'],['slate','Slate']];
function TryPage(){
  const [title,write]=useState('How can we help you?'),[accent,paint]=useState('teal');
  return <div className="flex min-w-0 flex-col gap-4"><div data-accent={accent} className="overflow-hidden rounded-box border border-base-300 bg-base-200"><div className="bg-primary px-panel py-8 text-white md:px-9 md:py-11"><p className="m-0 font-semibold">Kestrel Foods</p><p className="mt-4 mb-0 min-h-[1.1em] text-title font-semibold wrap-anywhere">{title}</p></div>
      <ul aria-label="Topics in the example" className="m-0 grid list-none gap-2.5 p-panel sm:grid-cols-2">{['An order is late or wrong','An invoice','A broken product','Something else'].map(t=><li key={t} className="flex items-center gap-3 rounded-2xl bg-base-100 px-4 py-3.5 font-semibold"><Check size={18} className="flex-none text-primary" aria-hidden="true"/>{t}</li>)}</ul></div>
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4"><label className="flex min-w-52 flex-1 flex-col gap-1.5 font-semibold">Title<Input className="w-full font-normal" value={title} onChange={e=>write(e.target.value)} maxLength={80}/></label>
      <div role="group" aria-label="Color" className="flex gap-2">{colors.map(([id,name])=><Button key={id} color={id===accent?'neutral':'paper'} aria-pressed={id===accent} onClick={()=>paint(id)}>{name}</Button>)}</div></div></div>;
}
function Outside(){
  return <main><section className="grid items-center gap-x-16 gap-y-10 px-page pt-10 pb-section md:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"><div className="min-w-0"><Title width="max-w-[11ch]" lead="Customers and suppliers ask on a page with your name, your color and your words. Change it here to see.">A front door for your customers</Title></div><TryPage/></section>
    <Part className="bg-base-100"><H2 width="max-w-[22ch]">Guides first, then a person</H2><Text className="pt-5 pb-10"><p>You write up to 30 guides, and customers can search them. If that isn’t enough, they pick one of up to eight topics. Each topic can go to a person, a team or a workflow, and can ask its own questions, like the order number.</p></Text>
      <Shot name="portal" alt="The support page of Kestrel Foods. It has a search box, four topics to ask about, and a list of guides such as “When does my order come?”."/></Part>
    <Part><div className="grid items-center gap-x-20 gap-y-10 lg:grid-cols-2"><div className="min-w-0"><H2 width="max-w-[16ch]">They sign in with a code</H2><Text className="pt-5"><p>A customer types an email address and gets a code with eight numbers. That opens their own questions and nobody else’s. They can answer, add a photo, or come back next week with a new code.</p><p>A draft stays on the page for as long as you allow, from 7 days to a year.</p></Text></div>
      <div role="img" aria-label="An example code with eight numbers" className="flex min-w-0 gap-1.5 rounded-box bg-night p-panel sm:gap-2 md:p-9">{[...'48210735'].map((n,i)=><span key={i} className="flex h-[clamp(3rem,7vw,5.5rem)] min-w-0 flex-1 items-center justify-center rounded-xl bg-base-200 text-sheet font-semibold">{n}</span>)}</div></div></Part>
    <Part className="bg-base-100"><H2>What your team sees</H2><Text className="pt-5"><p>A question from a customer is a job like any other. It has an owner, a deadline and a history, and you can pass it on. Team notes stay inside. The customer sees only the replies.</p></Text></Part>
    <Part><H2>Good to know before you open it</H2><div className="pt-8"><Facts head={['Part','How it works']} rows={[['Address','It starts as a page on nouniq.com. You can use your own, like help.example.com, after a small change in your domain settings (DNS).'],['Look','Your name or a logo up to 256 KB, three colors, and a line at the end of the page.'],['Email','The codes go out by email, so the page needs email to be switched on.'],['Language','English only for now.'],['Workflows','A topic can start a workflow that has jobs in it. A step with a yes or no doesn’t work for customers yet.'],['Phone and chat','NounIQ doesn’t have them. Customers write on the page.'],['Closing for a while','Turn off one topic or the whole page. The settings stay.']]}/></div></Part>
    <Next href="/product/reports" title="Where time goes">What you learn after a month.</Next></main>;
}

/* Reports */
function Learning(){
  return <main><section className="px-page pt-10 pb-section md:pt-14"><Title width="max-w-[17ch]" lead="In this example a laptop takes 2.8 days. Theo has it for one of them. The rest of the time it waits, mostly for a yes.">Most of a request is waiting</Title><div className="pt-10 md:pt-14"><Shot soon name="time" alt="A chart of the average days from ask to done. New laptop takes 2.8 days: 1 day somebody has it and 1.8 days waiting. The waiting is mostly for a manager’s yes, 1.7 days."/></div>
      <Text className="pt-8"><p>Green means that somebody had the job. Yellow means that it waited. The dark box says what it waited for, so you know if you need another person or a simpler rule.</p></Text></section>
    <Part className="on-night bg-night text-night-content"><Beside title="Start the day with what is stuck" picture={<PhoneShot name="stuck" alt="On a phone: three requests are stuck, two need your yes."/>}>
      <p>The first page for a manager is a short list of requests that don’t move, with the reason for each one. A question has no answer. Nobody was picked. A date has passed.</p><p>Next to each reason is the button that solves it.</p></Beside></Part>
    <Part className="bg-base-100"><Beside wide title="Ask if it was easy" picture={<Shot name="ratings" alt="Four people gave a rating. Three say that it was easy, one says that it was hard. The hard one is about “Get into an app”."/>}>
      <p>People give one score for the result and one for how easy it was. A good laptop after a bad week gets a 5 and a 2, and that is worth a look.</p><p>The scores of a service show only after three different people gave one, so it is hard to guess who said what.</p></Beside></Part>
    <Part><H2 width="max-w-[20ch]">Will next month fit?</H2><Text className="pt-5 pb-10"><p>NounIQ takes the requests of the past weeks, the time your team wrote down and the shifts, and compares them for the next week, month or three months. Then you can ask what if: ten percent more work, or five extra jobs a day because of a move.</p><p>It is a guess from your own numbers, and the page says so.</p></Text><Shot name="plan" alt="All the work fits. Hours for each of the next four weeks, and a panel with fields to change the amount of work, extra jobs, and minutes for one job."/></Part>
    <Part className="bg-base-100"><H2 width="max-w-[22ch]">Who changed the rule in March?</H2><Text className="pt-5 pb-10"><p>Requests, decisions, messages and settings add lines to the history. You can filter it by person, time and word, and download it. The app can add a line, but it can’t change or delete one.</p></Text><Shot name="history" alt="The page Who changed what. Each line has a time, a person and what they did, for example: Theo asked a question about New laptop."/></Part>
    <Part><H2>What you can take out</H2><div className="pt-8"><Facts head={['Report','What is in it']} rows={[['Where time goes','Days with somebody, days waiting, and the slow steps of each workflow'],['What people say','First answers, requests that came back, and scores. Also as a file for a spreadsheet (CSV).'],['The plan','Work and free hours for each day. Also as CSV.'],['Promises','How often you answered and finished in time, with up to four calendars for different regions'],['History','The lines that you filter, as a JSON file']]}/></div></Part>
    <Next href="/product/connections" title="Connections">How other systems talk to NounIQ.</Next></main>;
}

/* Connections */
const call=[`import {createHmac} from 'node:crypto';`,``,`const path = '/api/v1/sources/monitor/requests';`,`const body = JSON.stringify({`,`  eventId: 'sensor-42',`,`  answers: {q1: 'Cold storage', q2: 'Above 8 °C'}`,`});`,`const time = String(Math.floor(Date.now() / 1000));`,`const signature = createHmac('sha256', Buffer.from(key, 'hex'))`,`  .update(time + '\\nPOST\\n' + path + '\\n' + body)`,`  .digest('hex');`,``,`await fetch('https://nouniq.com' + path, {`,`  method: 'POST', body,`,`  headers: {`,`    'Content-Type': 'application/json',`,`    'X-NounIQ-Timestamp': time,`,`    'X-NounIQ-Signature': signature`,`  }`,`});`];
function Connecting(){
  return <main><section className="px-page pt-10 pb-section md:pt-14"><Title width="max-w-[17ch]" lead="A freezer gets warm at 3 AM. A sensor opens a request, somebody fixes it, and the sensor says when it is cold again.">Other systems can ask for help too</Title></section>
    <Part className="bg-base-100"><H2>In and out</H2><div className="pt-8"><Facts head={['Connection','What it does','Direction']} rows={[['Signed API','Opens requests, reads their state, adds later events, and tells a waiting workflow to go on','In'],['Webhooks','A small message to your address when something happens to a request. It has the number of the request and no private answers.','Out'],['Email','A mail to your address becomes a request, and a reply lands in the right one. It works with a mail gateway that you run.','In'],['Microsoft Entra ID','A workflow adds a person to a group, then checks that it worked','Out'],['Files','Workflows, things and places, history and reports','In and out']]}/></div></Part>
    <Part><div className="grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]"><div className="min-w-0"><H2>One signed call</H2><Text className="pt-5"><p>Each system gets a name and its own key, and may start only the workflow that was picked for it. The signature covers the time, the address and every byte of the body, and it is good for five minutes.</p><p>Send the same event twice and you get the same request back. That makes a retry safe.</p><p>The full description is an OpenAPI file, a format that many tools can read.</p></Text><LinkButton href="/api/v1/openapi.json" variant="outline" className="mt-6 bg-base-100">Open the file</LinkButton></div>
      <MockupCode tabIndex={0} aria-label="Example code that opens a request" role="region" className="min-w-0 overflow-x-auto text-sm">{call.map((l,i)=><MockupCodeLine key={i}>{l||' '}</MockupCodeLine>)}</MockupCode></div></Part>
    <Part className="bg-base-100"><div className="grid gap-x-20 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]"><H2 width="max-w-[14ch]">When a webhook goes out</H2><Text><p>You pick the workflow and the moments: somebody asks for it, a manager says <Token>yes</Token> or <Token>no</Token>, nobody decides in time, a job is late, access did not work, a workflow behind it stops, it is done, or it is stopped.</p><p>Your system has to answer. If it doesn’t, NounIQ tries again with the same number, so you can throw away a double. What still doesn’t arrive shows up in the settings, and you can send it again from there.</p></Text></div></Part>
    <Part><H2>How you switch it on</H2><Text className="pt-5"><p>We set up the keys and the addresses for the API, webhooks, email and Microsoft together with you. You can’t do that part alone in the settings yet.</p><p>There is no store with ready connections, and people can’t sign in with a company login (SSO) yet. If you need one of these to start, tell us which.</p></Text><LinkButton href="/contact?topic=tour" color="primary" size="lg" className="mt-8">Talk to us</LinkButton></Part>
    <Next href="/fit" title="Is NounIQ right for you?">A list of what it can do and what is missing.</Next></main>;
}
export const productViews:Record<string,()=>ReactNode>={'/product/asking':Asking,'/product/work':Working,'/product/decisions':Deciding,'/product/workflows':Flows,'/product/records':Keeping,'/product/support-pages':Outside,'/product/reports':Learning,'/product/connections':Connecting};
