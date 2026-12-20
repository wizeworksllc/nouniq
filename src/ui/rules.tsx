import {Button,Status} from '@wizeworks/silicaui-react';
import {RefreshCw} from 'lucide-react';
import type {ReactNode} from 'react';
import {company} from '../company.ts';
import {useHealth} from './foot.tsx';
import {Grid,Paper,Points} from './paper.tsx';
import {LinkButton} from './parts.tsx';

// Each sentence here is a promise. It must be true for the code and the servers.
// When you add a company that gets data, or a new cookie, change these pages in the same commit, and change rulesDate.
const ink={slate:'bg-night text-night-content',teal:'bg-primary text-primary-content',plum:'bg-secondary text-white',sand:'bg-sand text-sand-content'};
const address=<p>{company.name}, {company.place}. <a href="/contact?topic=privacy">Write to us here</a>.</p>;

const Privacy=()=><Paper title="Your data is yours." lead="This page says what we keep, who sees it, and how you take it away."
  short={[
    {paint:ink.teal,title:'We never sell it',detail:'Not to anybody. Not for ads.'},
    {paint:ink.slate,title:'No trackers',detail:'No ad network and no counting script on any page.'},
    {paint:ink.plum,title:'No AI reads it',detail:'NounIQ finds things with plain rules, not with an AI service.'},
    {paint:ink.sand,title:'You can take it away',detail:'Ask us. We answer in 30 days.'}]}
  parts={[
  {id:'who',title:'Who we are',body:<p>NounIQ is made and run by {company.name}, of {company.place}. In these pages, “we” is {company.name}.</p>},
  {id:'two',title:'Two kinds of data',body:<><p><strong>Data that we decide about.</strong> This is your account, your sign-ins, and the messages that you send to us.</p>
    <p><strong>Data that a company decides about.</strong> This is everything inside the workspace of a company: requests, answers, files and records. The company decides what goes in, who sees it and how long it stays. We only keep it and show it for the company. Is your question about that data? Ask the company first.</p></>},
  {id:'what',title:'What we keep',body:<Grid head={['What','What is in it','Why']} rows={[
    ['Your account','Your name, your email address and a scrambled form of your password. We cannot read the password.','So you can sign in'],
    ['Your sign-ins','The time, your internet address (IP address) and the name of your browser','To keep you signed in and to stop attacks'],
    ['The workspace','Requests, answers, messages, files, people, places, things, and who did what and when','To do the work that your company asks for'],
    ['Questions from customers','The email address, the words and the files that a customer sends to a support page','So the company can answer'],
    ['Messages to us','Your name, your company, your email address and your words. They come to us as an email.','So we can answer']]}/>},
  {id:'never',title:'What we never do',body:<Points>{[
    'We do not sell your data, and we do not share it for ads.',
    'We have no ad network, no counting script and no hidden picture that follows you.',
    'We do not send your words to an AI service, and we do not train AI with them.',
    'We do not buy data about you.']}</Points>},
  {id:'see',title:'Who can see it',body:<><p><strong>Your company.</strong> People in your workspace see what their role lets them see. A question can be private. Then fewer people see the answer, and NounIQ writes down when an administrator looks at it.</p>
    <p><strong>Two companies that help us.</strong> Microsoft keeps the data. Cloudflare carries it between you and us. See <a href="/subprocessors">who helps us</a>.</p>
    <p><strong>Systems that your company connects.</strong> An administrator can connect other systems. Then your company decides what goes there.</p>
    <p><strong>Us.</strong> We look at the data in a workspace only to fix a problem, to keep NounIQ safe, or when the company asks us.</p>
    <p><strong>The law.</strong> If a court or the law makes us give data, we give only what we must. We tell you first, if the law lets us.</p></>},
  {id:'long',title:'How long we keep it',body:<><Grid head={['What','How long']} rows={[
    ['Your account','Until you ask us to delete it'],
    ['A sign-in to a workspace','It ends after 7 days without a visit, or when you sign out'],
    ['A sign-in to a support page','It ends after one hour'],
    ['A code by email','It works for 10 minutes'],
    ['Files, messages and drafts in a workspace','The company picks: 30, 90, 180, 365 or 730 days, or no limit'],
    ['The rest of a workspace','Until the company asks us to delete it'],
    ['Safety copies of the database','7 days']]}/><p>After we delete something, it can still be in a safety copy for up to 7 days. Then it is gone.</p></>},
  {id:'where',title:'Where it is',body:<><p>We keep the data with Microsoft Azure, in the Central US region, in the United States. If you live in another country, your data comes to the United States.</p>
    <p>You cannot pick another country now. If your company must keep data in one country, NounIQ is not the right tool yet.</p></>},
  {id:'rights',title:'What you can ask for',body:<><Points>{['See what we have about you.','Fix what is wrong.','Delete it.','Get a copy that you can take to another tool.','Tell us to stop, or to use it less.']}</Points>
    <p>We do this for everybody, in every country. It is free, and we do not treat you worse because you ask. We answer in 30 days. First we check that you are you.</p>
    <p>Is it data in the workspace of a company? Then we send your question to that company, because it decides.</p>
    <p>If you are not happy with our answer, you can complain to the office that protects data where you live.</p></>},
  {id:'reason',title:'Why we are allowed to use it',body:<><p>Some laws, like the GDPR in Europe, want us to name the reason.</p><Points>{[
    'We have an agreement with you or your company, and we need the data to do the work.',
    'We have a fair interest to keep NounIQ safe and to answer you.',
    'A law tells us to keep or give something.']}</Points></>},
  {id:'children',title:'Children',body:<p>NounIQ is a tool for work. It is not for children under 16. Do you think that a child has an account? Write to us, and we delete it.</p>},
  {id:'wrong',title:'If something goes wrong',body:<p>If somebody gets your data who must not have it, we tell you fast and in plain words: what happened, what was in it, and what we do about it.</p>},
  {id:'change',title:'If we change this page',body:<p>We change the date on this page. If the change matters to you, we tell you before it starts. We will not quietly give ourselves more rights.</p>},
  {id:'contact',title:'How to reach us',body:address}]}/>;

const Terms=()=><Paper title="What we expect from each other." lead="These terms are the agreement between you and us when you use NounIQ."
  short={[
    {paint:ink.slate,title:'Your data stays yours',detail:'We only keep it and show it for you.'},
    {paint:ink.teal,title:'Be fair',detail:'No attacks, no lies, nothing against the law.'},
    {paint:ink.sand,title:'You can stop',detail:'At any time. Ask for a copy first.'},
    {paint:ink.plum,title:'It is a young product',detail:'We work hard, but we cannot promise that it never stops.'}]}
  parts={[
  {id:'deal',title:'The agreement',body:<><p>The agreement is between you and {company.name}, of {company.place}. You accept it when you make an account or use NounIQ.</p>
    <p>Do you use NounIQ for a company? Then you say that you may accept these terms for the company. In these terms, “you” is also that company.</p>
    <p>Are you a customer who asks a question on a support page? The company on that page answers you. You do not buy anything from us.</p></>},
  {id:'what',title:'What NounIQ is',body:<p>NounIQ is a tool for requests at work. People ask, other people decide and do the work, and everybody can see where it is.</p>},
  {id:'account',title:'Your account',body:<Points>{[
    'One account is for one person. Do not share it.','Use a password that you do not use anywhere else.','Tell us fast if somebody else uses your account.',
    'You must be 16 or older, and old enough to make an agreement where you live.']}</Points>},
  {id:'admin',title:'If you run a workspace',body:<Points>{[
    'You decide who comes in and what each person can do.',
    'Your workflows do what you tell them. Test a workflow before you make it live.',
    'If you connect another system, you are responsible for what you send there.',
    'You need a good reason, and the right to do it, before you put data about people in NounIQ.',
    'Your own privacy page must tell your people and your customers about NounIQ.']}</Points>},
  {id:'data',title:'Your data stays yours',body:<><p>You own what you put in NounIQ. You let us keep it, copy it for safety, and show it to the people that you pick. We may do this only to run NounIQ for you. It ends when you delete the data.</p>
    <p>Our <a href="/data-agreement">data agreement</a> is part of these terms. Our <a href="/privacy">privacy page</a> says more about your data.</p></>},
  {id:'not',title:'What you may not do',body:<Points>{[
    'Break the law, or keep something that is against the law.',
    <>Go into a workspace that is not yours, or look for holes in another way than our <a href="/security#report">safety page</a> says.</>,
    'Attack NounIQ, send too much traffic, or go around a limit.',
    'Send spam, viruses or lies about who you are.',
    'Sell NounIQ as your own product, if we have no written agreement about it.']}</Points>},
  {id:'special',title:'Data that does not belong here',body:<p>Do not put health records, card numbers, or other data that a law protects in a special way into NounIQ. We have no agreement for health data (HIPAA) and no outside safety report (like SOC 2) now.</p>},
  {id:'price',title:'Price',body:<p>We have no price list yet. You pay nothing until you and we agree on a price in writing. We will not start to charge you by surprise.</p>},
  {id:'promise',title:'What we do not promise',body:<><p>You get NounIQ as it is. We work hard to keep it up, but we do not promise that it always works, or that it has no mistakes. Where the law lets us, we give no other promise, spoken or unspoken.</p>
    <p>NounIQ changes. If we take away something that you need, we tell you first.</p></>},
  {id:'end',title:'How it ends',body:<><p>You can stop at any time. Ask us for a copy of your data. Then ask us to delete the workspace.</p>
    <p>We can stop an account that breaks these terms, puts other people at risk, or must stop by law. We tell you first and give you time to get a copy, except when it is urgent.</p>
    <p>If we ever close NounIQ, we tell you at least 60 days before.</p></>},
  {id:'liability',title:'If there is damage',body:<><p>As far as the law allows, we do not pay for indirect damage, for lost profit, or for something that we could not control. In any 12 months, we pay at most what you paid us in those 12 months.</p>
    <p>We do not limit what the law does not let us limit. Examples are fraud, and death or injury because we were careless.</p></>},
  {id:'law',title:'Which law and which court',body:<><p>The law of the State of {company.state} applies.</p>
    <p><strong>Talk to us first.</strong> Tell us about the problem and give us 30 days to fix it. If that does not help, the state or federal courts in {company.state} decide. Each person brings their own case, not a case for a group.</p>
    <p>Are you a consumer outside the United States? Then you keep the rights that the law gives you where you live.</p></>},
  {id:'change',title:'If we change these terms',body:<p>We change the date on this page. If the change matters to you, we tell you before it starts. If you do not agree, you can stop and take your data with you.</p>},
  {id:'contact',title:'How to reach us',body:address}]}/>;

const DataAgreement=()=><Paper title="The data agreement." lead="Lawyers call this a data processing agreement, or DPA. It is for companies that have a workspace. It is part of our terms."
  short={[
    {paint:ink.slate,title:'You decide',detail:'We do only what you tell us to do with the data.'},
    {paint:ink.teal,title:'We keep it safe',detail:'And we tell you fast if something goes wrong.'},
    {paint:ink.sand,title:'You know who helps us',detail:'We tell you before a new company starts.'}]}
  parts={[
  {id:'roles',title:'Who does what',body:<p>You decide why and how the data about people in your workspace is used. The law calls you the controller. We work with the data only for you. The law calls us the processor. In some states of the United States, the words are “business” and “service provider”. We do not sell the data, share it for ads, or use it for anything else.</p>},
  {id:'about',title:'Which data this is about',body:<Grid head={['What','In this agreement']} rows={[
    ['Why','To run NounIQ for you'],['How long','As long as you have a workspace, plus the time in “At the end”'],
    ['Whose data','Your workers, your customers, and other people in your requests'],
    ['What kind','Names, email addresses, jobs, places, equipment, requests, messages and files. You decide what else.'],
    ['What not','Health records, card numbers, and other data that a law protects in a special way']]}/>},
  {id:'do',title:'What we do',body:<Points>{[
    'We use the data only in the ways that our terms, your settings and your written words tell us.',
    'We tell you if we think that something you ask is against the law.',
    'Everybody at our company who can get to the data must keep it secret.',
    <>We protect it in the ways that our <a href="/security">safety page</a> shows.</>,
    'We help you when a person asks to see, fix or delete their data.',
    'We help you when you must check a risk or talk to a data office.']}</Points>},
  {id:'help',title:'Other companies',body:<p>You let us use the companies on the page <a href="/subprocessors">Who helps us</a>. They must protect the data as well as we do, and we are responsible for what they do. We tell you at least 30 days before a new company gets your data. If you have a good reason to say no, tell us. If we find no other way, you can stop.</p>},
  {id:'wrong',title:'If something goes wrong',body:<p>If somebody gets your data who must not have it, we tell you without delay after we know it. We tell you what we know, what we do, and what you can do. We do not wait until we know everything.</p>},
  {id:'move',title:'Data that goes to another country',body:<p>We keep the data in the United States. Does a law, like the GDPR, want a special contract for this? Write to us before you put such data in NounIQ. Then we agree on the standard contract of the European Union with you (the “standard contractual clauses”).</p>},
  {id:'check',title:'How you can check us',body:<p>Ask us, and we answer your questions about safety in writing. If that is not enough, or if a data office asks, we agree with you on a check that does not put other companies at risk.</p>},
  {id:'end',title:'At the end',body:<p>When you stop, you can ask for a copy. Then we delete the data in 30 days. It leaves the safety copies 7 days later. We keep something longer only if a law makes us.</p>},
  {id:'sign',title:'Do you need a signed copy?',body:<p><a href="/contact?topic=privacy">Write to us</a> with the name of your company. We send you a copy to sign.</p>}]}/>;

const Helpers=()=><Paper title="Who helps us." lead="Lawyers call them subprocessors. They are the companies that work for us and can touch your data. There are two."
  parts={[
  {id:'list',title:'The list',body:<Grid head={['Company','What they do for us','What they can touch','Where']} rows={[
    ['Microsoft Azure','They run our servers and keep our database','Everything in NounIQ','Central US, United States'],
    ['Cloudflare','They carry the traffic between you and us, and stop attacks','Your internet address, and the pages and forms on their way','In a city near you']]}/>},
  {id:'not',title:'Who is not on the list',body:<><p>We have no ad company, no company that counts visits, and no AI company.</p><p>Your company can connect its own systems to NounIQ, like Microsoft Entra. Those work for your company, not for us.</p></>},
  {id:'change',title:'If the list changes',body:<p>We change this page first. We tell the administrators of each workspace at least 30 days before a new company gets data.</p>}]}/>;

const Cookies=()=><Paper title="Two cookies. No trackers." lead="A cookie is a small note that a website puts in your browser. We only use the ones that make NounIQ work, so we do not ask you with a pop-up."
  parts={[
  {id:'list',title:'The cookies',body:<Grid head={['Name','What it does','When it goes away']} rows={[
    [<code key="a" className="text-sm">nouniq-local.<wbr/>session_token</code>,'It keeps you signed in to your workspace','After 7 days without a visit, or when you sign out'],
    [<code key="b" className="text-sm">nouniq-support.<wbr/>session_token</code>,'It keeps a customer signed in to a support page','After one hour, or when you sign out']]}/>},
  {id:'browser',title:'Notes in your browser',body:<><p>These stay on your device. Nobody else gets them.</p><Points>{['If you like light or dark.','Which workspace and which view you had open.','The page to go back to after you sign in.','How many people you want each day, if you plan a team.']}</Points></>},
  {id:'not',title:'What we do not use',body:<p>We have no cookies for ads and no cookies that count visits. No other company puts a script on our pages.</p>},
  {id:'off',title:'How to turn them off',body:<p>You can delete or block cookies in your browser. Then the website still works, but you cannot sign in.</p>}]}/>;

const Safety=()=><Paper title="How we keep it safe." lead="No big words. This is what we do today, and what we do not have yet."
  short={[
    {paint:ink.slate,title:'Each company apart',detail:'The database itself keeps the workspaces apart.'},
    {paint:ink.teal,title:'Nobody can edit the history',detail:'The app can add a line. It cannot change or delete one.'},
    {paint:ink.sand,title:'Only what you need',detail:'Each role sees its own part of the work.'}]}
  parts={[
  {id:'apart',title:'Workspaces stay apart',body:<p>Each row in the database has the number of its workspace. The database checks this number each time, not only the app. So a mistake in one page does not open the data of another company.</p>},
  {id:'sign',title:'Signing in',body:<Points>{[
    'A password has 12 letters or more. We keep only a scrambled form (scrypt).',
    'When you make a new password with a link from an email, we sign you out everywhere.',
    'A customer signs in with a code of 8 numbers. It works for 10 minutes and stops after 5 wrong tries.',
    'An administrator can stop a person at any time. The next click of that person does not work.',
    'We slow down anybody who tries too often.']}</Points>},
  {id:'history',title:'The history',body:<><p>NounIQ writes down who did what, and when. The app may add a line, but the database does not let it change or delete one.</p>
    <p>When an administrator looks at private answers or at the access list, that is a line too.</p></>},
  {id:'web',title:'On the way and at rest',body:<Points>{[
    'The connection to your browser is encrypted. That means that nobody on the way can read it.',
    'Microsoft encrypts the disks of the database.',
    'You cannot reach the database from the internet.',
    'Our pages do not let a script from another company run.']}</Points>},
  {id:'copies',title:'Safety copies',body:<p>Microsoft copies the database and keeps the copies for 7 days. If we lose data, we can go back to a moment in those 7 days.</p>},
  {id:'yet',title:'What we do not have yet',body:<><p>You should know this before you decide.</p><Points>{[
    'No outside report, like SOC 2 or ISO 27001.',
    'No second step at sign in, like a code on your phone.',
    'No sign in with the account of your company (SSO).',
    'No virus check of files. Open a file only if you know who sent it.',
    'No safety copy in a second region.']}</Points></>},
  {id:'report',title:'Did you find a hole?',body:<><p>Please tell us before you tell others. Give us the steps, and give us time to fix it. Do not look at the data of other people, do not delete anything, and do not stop the service.</p>
    <p>If you follow these rules, we thank you and we do not go to court about it.</p><div><LinkButton href="/contact?topic=security" color="primary">Report a security problem</LinkButton></div></>}]}/>;

const Everybody=()=><Paper title="For everybody." lead="Everybody needs something at work. So everybody must be able to use NounIQ."
  short={[
    {paint:ink.teal,title:'Our goal',detail:'WCAG 2.2, level AA. That is the common rule for websites that everybody can use.'},
    {paint:ink.slate,title:'No mouse needed',detail:'You can do the work with the keys, also when you build a workflow.'},
    {paint:ink.sand,title:'Any size',detail:'From a small phone to a wide screen, with text at double size.'}]}
  parts={[
  {id:'do',title:'What we do',body:<Points>{[
    'Each button and each box has a name that a screen reader can say.','You can always see which button you are on.',
    'A color is never the only sign. There is a word or a shape too.','We move less if your device asks for less motion.',
    'We write short sentences with common words.','You can pick light or dark inside the app.']}</Points>},
  {id:'check',title:'How we check it',body:<p>We run an automatic check on our pages, in light and dark, on a phone and on a wide screen. We try the important work with only the keys. We look at the pages with text at double size.</p>},
  {id:'yet',title:'What is not good yet',body:<Points>{[
    'No outside company has checked NounIQ.','NounIQ speaks only English.',
    'Files that people add can be hard to read with a screen reader. We cannot fix the files of other people.']}</Points>},
  {id:'tell',title:'Is something hard for you?',body:<p>That is our mistake, not yours. <a href="/contact">Tell us</a> which page it is and what you use. We help you to do the work in another way until it is fixed.</p>}]}/>;

const AboutUs=()=><Paper dated={false} title="Work should be easy to ask for." lead={'NounIQ is made by '+company.name+' in '+company.place+'.'}
  short={[
    {paint:ink.slate,title:'People',detail:'Who needs it, and who can help.'},
    {paint:ink.teal,title:'Places',detail:'Where it must go.'},
    {paint:'bg-warning text-warning-content',title:'Things',detail:'What it is about.'},
    {paint:ink.plum,title:'Work',detail:'The steps between them.'}]}
  parts={[
  {id:'name',title:'Why the name',body:<p>A noun is a word for a person, a place or a thing. Each request at work is made of nouns: “Maya needs a laptop in Denver.” NounIQ starts with that sentence, and not with a long form.</p>},
  {id:'believe',title:'What we believe',body:<Points>{[
    'You should not need a course to ask for help.','You should always see who has your request now.','A worker needs one next step, not forty fields.',
    'A rule should read like a sentence. Then the people who know the work can change it.','We say what does not work yet.']}</Points>},
  {id:'reach',title:'How to reach us',body:<><p>{company.name}<br/>{company.place}<br/>United States</p><div><LinkButton href="/contact" color="primary">Talk to us</LinkButton></div></>}]}/>;

const clock=(at:string)=>new Date(at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
function Works(){
  const {health,busy,check}=useHealth(),look=health===undefined,ok=!!health?.works;
  const rows:[string,string,boolean|undefined][]=[['The website','You can read this page',true],['Sign in, workspaces and support pages','We ask the server and the database',look?undefined:ok]];
  return <main><section className="px-page pt-8 pb-section md:pt-12">
    <h1 className="m-0 max-w-[15ch] text-display font-bold text-balance">{look?'We look now.':ok?'Yes, NounIQ works.':'Something is wrong.'}</h1>
    <p role="status" className="mt-5 mb-0 max-w-[46ch] text-lead text-muted">{look?'This takes a second.':ok?'We checked at '+clock(health!.at)+'.':'Try again in some minutes. If it stays, tell us.'}</p>
    <ul className="m-0 mt-10 flex max-w-200 list-none flex-col rounded-box bg-base-100 px-panel py-2">{rows.map(([name,detail,fine])=><li key={name} className="flex min-h-18 flex-wrap items-center gap-x-4 gap-y-1 border-b border-base-300 py-3 last:border-0">
      <Status aria-hidden="true" color={fine===undefined?'line':fine?'success':'warning'}/><span className="min-w-0 flex-1"><span className="block font-semibold">{name}</span><span className="block text-sm text-muted">{detail}</span></span><span className="font-semibold">{fine===undefined?'We look…':fine?'It works':'It does not work'}</span></li>)}</ul>
    <div className="flex flex-wrap items-center gap-4 pt-6"><Button variant="outline" className="bg-base-100" disabled={busy} onClick={()=>void check()}><RefreshCw aria-hidden="true"/>Check again</Button><LinkButton href="/contact" variant="ghost">Tell us about a problem</LinkButton></div>
    <p className="mt-8 mb-0 max-w-[60ch] text-muted">This is a check of this moment. We do not show the past days here yet.</p></section></main>;
}
export function Missing(){
  return <main className="flex flex-col items-start justify-center px-page py-section"><h1 className="m-0 max-w-[14ch] text-display font-bold text-balance">This page is not here.</h1>
    <p className="mt-5 mb-8 max-w-[46ch] text-lead text-muted">Maybe the address is old, or it has a small mistake. Say what you need at the end of this page, and we find it.</p>
    <div className="flex flex-wrap gap-3"><LinkButton href="/" color="primary" size="lg">Go to the front page</LinkButton><LinkButton href="/support" variant="outline" size="lg" className="bg-base-100">Find my support page</LinkButton></div></main>;
}
export const rulePages:Record<string,()=>ReactNode>={'/privacy':Privacy,'/terms':Terms,'/data-agreement':DataAgreement,'/subprocessors':Helpers,'/cookies':Cookies,'/security':Safety,'/accessibility':Everybody,'/about':AboutUs,'/status':Works};
