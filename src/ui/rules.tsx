import {About} from './site-plain.tsx';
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
const address=<p>{company.name}, {company.street}, {company.place} {company.zip}, United States. <a href={'mailto:'+company.email}>{company.email}</a> or <a href="/contact?topic=privacy">write to us here</a>.</p>;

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
  {id:'what',title:'What we keep',body:<><Grid head={['What','What is in it','Why']} rows={[
    ['Your account','Your name, your email address, a scrambled form of your password, and which terms you said yes to. We cannot read the password.','So you can sign in'],
    ['Your old email address','Only if you change your email: the old address, the new address, the time and the browser that did it','So that the old address can undo the change'],
    ['Your sign-ins','The time, your internet address (IP address) and the name of your browser','To keep you signed in and to stop attacks'],
    ['The workspace','Requests, answers, messages, files, people, places, things, and who did what and when','To do the work that your company asks for'],
    ['Questions from customers','The email address, the words and the files that a customer sends to a support page','So the company can answer'],
    ['Messages to us','Your name, your company, your email address and your words. They come to us as an email.','So we can answer']]}/><p>This comes from you, from your company, or from your browser. You do not have to give it to us. But without a name and an email address, we cannot make an account.</p>
    <p>A workflow can move or close a request with a rule that your company wrote. Do you not agree with the result? Ask your company for a person who looks at it.</p></>},
  {id:'never',title:'What we never do',body:<Points>{[
    'We do not sell your data, and we do not share it for ads.',
    'We have no ad network, no counting script and no hidden picture that follows you.',
    'We do not send your words to an AI service, and we do not train AI with them.',
    'We do not buy data about you.']}</Points>},
  {id:'signal',title:'If your browser says “do not track”',body:<><p>Some browsers send a signal to each website. The names are “Do Not Track” and “Global Privacy Control”. We do not follow anybody from one website to the next, and we do not sell or share data. So we do nothing different when we get this signal. Everybody already gets what it asks for.</p>
    <p>No other company collects on our pages what you do over time and on other websites.</p></>},
  {id:'videos',title:'Videos in the guides',body:<p>Some guides have a video. The video comes from YouTube, a service of Google. Nothing comes from YouTube until you press play. When you press play, YouTube gets your internet address and can store notes in your browser. Then the <a href="https://policies.google.com/privacy">privacy rules of Google</a> apply to that video.</p>},
  {id:'see',title:'Who can see it',body:<><p><strong>Your company.</strong> People in your workspace see what their role lets them see. A question can be private. Then fewer people see the answer, and NounIQ writes down when an administrator looks at it.</p>
    <p><strong>Four companies that help us.</strong> Microsoft keeps the data. Cloudflare carries it between you and us. Resend sends our emails. Google keeps our mailbox. See <a href="/subprocessors">who helps us</a>.</p>
    <p><strong>Systems that your company connects.</strong> An administrator can connect other systems. Then your company decides what goes there.</p>
    <p><strong>Us.</strong> We look at the data in a workspace only to fix a problem, to keep NounIQ safe, or when the company asks us.</p>
    <p><strong>The law.</strong> If a court or the law makes us give data, we give only what we must. We tell you first, if the law lets us.</p>
    <p><strong>A new owner.</strong> If another company buys NounIQ, it gets the data too. It must keep the promises on this page. We tell you before that happens.</p></>},
  {id:'long',title:'How long we keep it',body:<><Grid head={['What','How long']} rows={[
    ['Your account','Until you ask us to delete it'],
    ['Your old email address','We delete it within a day after the 7 days to undo a change'],
    ['The email of somebody that a company invites','We delete the part before the @ within a day after the code is used or too old'],
    ['A sign-in to a workspace','It ends after 7 days without a visit, or when you sign out'],
    ['A sign-in to a support page','It ends after one hour'],
    ['The internet address and browser of a sign-in','We delete them within a day after the sign-in ends'],
    ['Messages to us','As long as we need them to answer you and to show what we agreed'],
    ['A code by email','It works for 10 minutes'],
    ['Files, messages and drafts in a workspace','The company picks: 30, 90, 180, 365 or 730 days, or no limit'],
    ['The rest of a workspace','Until the company asks us to delete it'],
    ['Safety copies of the database','7 days']]}/><p>After we delete something, it can still be in a safety copy for up to 7 days. Then it is gone.</p></>},
  {id:'where',title:'Where it is',body:<><p>We keep the data with Microsoft Azure, in the Central US region, in the United States. If you live in another country, your data comes to the United States.</p>
    <p>We make NounIQ for companies in the United States. Does your company have people in the European Union, the United Kingdom or Switzerland? <a href="/contact?topic=privacy">Write to us</a> before you put their data in NounIQ. First we need an extra contract.</p>
    <p>You cannot pick another country now. If your company must keep data in one country, NounIQ is not the right tool yet.</p></>},
  {id:'rights',title:'What you can ask for',body:<><Points>{['See what we have about you.','Fix what is wrong.','Delete it.','Get a copy that you can take to another tool.','Tell us to stop, or to use it less.']}</Points>
    <p>We do this for everybody, in every country. It is free, and we do not treat you worse because you ask. We answer in 30 days. First we check that you are you. Somebody else can ask for you, if you give them a written permission.</p>
    <p>Sometimes we must keep something: because a law says so, because we need it to stop an attack or to solve a dispute, or because it belongs to the history of a company. Then we tell you what we keep and why. Do you think that our answer is wrong? Write to us again, and we look at it again.</p>
    <p>Is it data in the workspace of a company? Then we send your question to that company, because it decides.</p>
    <p>If you are not happy with our answer, you can complain to the office that protects data where you live.</p></>},
  {id:'california',title:'If you live in California',body:<><p>California wants us to use its own words. In the last 12 months we collected these kinds of personal information, for the reasons in “What we keep”:</p>
    <Points>{['Identifiers: your name, your email address and your internet address.','Internet activity: when you signed in, and with which browser.','Information about your work: your role, your team and what you write in requests.',
    'Account sign-in data. The law calls it sensitive. We use it only to sign you in and to keep you safe.']}</Points>
    <p>We gave them only to the <a href="/subprocessors">companies that help us</a>, to run NounIQ. We did not sell them, we did not share them for ads, and we did not give them to others for their own marketing. That is also true for people under 16.</p>
    <p>You have the right to know, to delete, to correct, and to say no to a sale. You get the same service when you use these rights.</p></>},
  {id:'reason',title:'Why we are allowed to use it',body:<><p>Some laws, like the GDPR in Europe, want us to name the reason.</p><Points>{[
    'An agreement with you or your company: your account, your sign-ins and the workspace.',
    'A fair interest (the law says “legitimate interest”): to keep NounIQ safe and to answer your messages. You can tell us to stop.',
    'A law that tells us to keep or give something.']}</Points></>},
  {id:'children',title:'Children',body:<p>NounIQ is a tool for work. It is not for children under 16. Do you think that a child has an account? Write to us, and we delete it.</p>},
  {id:'wrong',title:'If something goes wrong',body:<p>If somebody gets your data who must not have it, we tell you without delay, and always in the time that the law gives us. We use plain words: what happened, what was in it, what we do about it, and what you can do.</p>},
  {id:'change',title:'If we change this page',body:<p>We change the date on this page. If the change matters to you, we tell you by email or inside NounIQ at least 30 days before it starts. We will not quietly give ourselves more rights over data that we already have.</p>},
  {id:'contact',title:'How to reach us',body:address}]}/>;

const Terms=()=><Paper title="What we expect from each other." lead="These terms are the agreement between you and us when you use NounIQ."
  short={[
    {paint:ink.slate,title:'Your data stays yours',detail:'We only keep it and show it for you.'},
    {paint:ink.teal,title:'Be fair',detail:'No attacks, no lies, nothing against the law.'},
    {paint:ink.sand,title:'You can stop',detail:'At any time. Ask for a copy first.'},
    {paint:ink.plum,title:'It is a young product',detail:'We give no warranty, and what we pay for damage has a limit.'}]}
  parts={[
  {id:'deal',title:'The agreement',body:<><p>The agreement is between you and {company.name}, of {company.place}. You accept it when you say yes to it and make an account, or when you use NounIQ after you could read it.</p>
    <p>Do you use NounIQ for a company? Then you promise that you may accept these terms for the company. In these terms, “you” is also that company.</p>
    <p>Are you a customer who asks a question on a support page? The company on that page answers you. You do not buy anything from us.</p></>},
  {id:'what',title:'What NounIQ is',body:<><p>NounIQ is a tool for requests at work. People ask, other people decide and do the work, and everybody can see where it is.</p><p>It is for work, not for private use at home. We make it for companies in the United States.</p></>},
  {id:'account',title:'Your account',body:<Points>{[
    'One account is for one person. Do not share it.','Use a password that you do not use anywhere else.','Tell us fast if somebody else uses your account.',
    'You must be 16 or older, and old enough to make an agreement where you live.']}</Points>},
  {id:'admin',title:'If you run a workspace',body:<Points>{[
    'You decide who comes in and what each person can do. You are responsible for what they do in your workspace.',
    'Your workflows do what you tell them. Test a workflow before you make it live.',
    'If you connect another system, you are responsible for what you send there.',
    'You need a good reason, and the right to do it, before you put data about people in NounIQ.',
    'Your own privacy page must tell your people and your customers about NounIQ.',
    'A person must look at each important decision about somebody, like hiring, firing, pay or discipline. Do not let a workflow decide that alone.']}</Points>},
  {id:'data',title:'Your data stays yours',body:<><p>You own what you put in NounIQ. You let us keep it, copy it for safety, send it, and show it to the people that you pick. We may do this only to run NounIQ for you. It ends when you delete the data.</p>
    <p>Our <a href="/data-agreement">data agreement</a> is part of these terms. Our <a href="/privacy">privacy page</a> says more about your data.</p></>},
  {id:'ours',title:'What belongs to us',body:<><p>The software, the design, the name and the logo of NounIQ belong to {company.name}, or to people who let us use them. While this agreement runs, you may use NounIQ for the work of your company. You get no other rights in it.</p>
    <p>Do you send us an idea? Thank you. We may use it for free, and we do not have to keep it secret.</p></>},
  {id:'not',title:'What you may not do',body:<Points>{[
    'Break the law, or keep something that is against the law.',
    <>Go into a workspace that is not yours, or look for holes in another way than our <a href="/security#report">safety page</a> says.</>,
    'Attack NounIQ, send too much traffic, or go around a limit.',
    'Send spam, viruses or lies about who you are.',
    'Sell NounIQ as your own product, or copy it to make a product like it, if we have no written agreement about it.',
    'Use NounIQ for an emergency, or for work where a mistake or a stop can hurt somebody. Call the emergency number first.',
    'Use NounIQ if a law of the United States says that nobody may do business with you (sanctions).']}</Points>},
  {id:'copyright',title:'If somebody copied your work',body:<><p>Is your text, picture or file in NounIQ without your permission? <a href="/contact">Write to us</a>. Your message must have:</p><Points>{[
    'Your name, address, phone number and email address, and your signature. Your typed name is enough.','Which work is yours.','Where the copy is, so that we can find it.',
    'This sentence: “I honestly believe that the owner, its agent or the law does not allow this use.”','This sentence: “This message is correct. Under penalty of perjury, I am the owner, or I may act for the owner.”']}</Points>
    <p>Then we take the copy away, and we tell the person who put it there. They can answer if they think that it is a mistake. We close the account of somebody who does this again and again.</p></>},
  {id:'special',title:'Data that does not belong here',body:<p>Do not put health records, card or bank numbers, government numbers (like a Social Security number), or other data that a law protects in a special way into NounIQ. We have no agreement for health data (HIPAA) and no outside safety report (like SOC 2) now.</p>},
  {id:'price',title:'Price',body:<p>We have no price list yet. You pay nothing until you and we agree on a price in writing. We will not start to charge you by surprise.</p>},
  {id:'promise',title:'What we do not promise',body:<><p>We work hard to keep NounIQ up. But we do not promise that it always works, that it has no mistakes, or that it never loses data. Keep your own copy of what you cannot lose.</p>
    <p><strong>You get NounIQ “as is” and “as available”. As far as the law allows, we give no warranty of any kind, express or implied. That includes the implied warranties of merchantability, fitness for a particular purpose, title and non-infringement.</strong></p>
    <p>NounIQ changes. If we take away something that you need, we tell you first.</p></>},
  {id:'end',title:'How it ends',body:<><p>You can stop at any time. Ask us for a copy of your data. Then ask us to delete the workspace.</p>
    <p>We can stop an account that breaks these terms, puts other people at risk, or must stop by law. We tell you first and give you time to get a copy, except when it is urgent.</p>
    <p>If we ever close NounIQ, we tell you at least 60 days before.</p>
    <p>Some parts stay true after the end: what belongs to whom, the warranty, the damage, the claims, and the law and the court.</p></>},
  {id:'liability',title:'If there is damage',body:<><p><strong>As far as the law allows, neither you nor we pay the other for indirect, incidental, special, consequential or punitive damages, or for lost profit, lost business or lost data.</strong></p>
    <p><strong>As far as the law allows, everything that we pay for all claims about NounIQ together is at most the larger of these two: what you paid us to use NounIQ in the 12 months before the problem, or 100 US dollars.</strong></p>
    <p><strong>Only the price to use NounIQ counts.</strong> Money that you paid {company.name} for other work or products does not count. Examples are setup, moving your data, training, advice and custom software. These terms are not about that work. It has its own agreement.</p>
    <p>This is true for each kind of claim, like contract or negligence, and also if somebody knew that the damage could happen. You get NounIQ at this price because of these limits.</p>
    <p>We do not limit what the law does not let us limit. Examples are fraud, harm that somebody does on purpose, gross negligence, and death or injury because we were careless. The limits for you do not touch the next part.</p></>},
  {id:'claims',title:'If somebody goes after us because of you',body:<><p>This part is for companies. Somebody else can make a claim against us because of the data that you put in NounIQ, or because you broke these terms or a law. Then you defend us, and you pay what it costs us, with the fees of the lawyers. Lawyers call this “to indemnify”.</p>
    <p>We tell you fast, we let you lead the defense, and we help you. You may not agree to a deal that makes us pay or take the blame, if we did not say yes. You do not pay for the part that is our own fault.</p></>},
  {id:'law',title:'Which law and which court',body:<><p>The law of the State of {company.state} and the federal law of the United States apply. The rules that pick the law of another place do not.</p>
    <p><strong>Talk to us first.</strong> Tell us about the problem and give us 30 days to fix it. If that does not help, only these courts decide: the state courts in {company.county}, {company.state}, or the federal court for the {company.court}. You and we accept these courts. Each side can still ask any court to stop an attack or a theft at once.</p>
    <p>As far as the law allows, each person brings only their own case. Nobody brings or joins a case for a group (a class action).</p>
    <p>Are you a consumer? Then you keep each right that the law where you live does not let you give away.</p></>},
  {id:'change',title:'If we change these terms',body:<p>We change the date on this page. If the change matters to you, we tell you by email or inside NounIQ at least 30 days before it starts. We can be faster only if the law or your safety needs it. A change never works for a problem that was there before. If you do not agree, you can stop and take your data with you.</p>},
  {id:'small',title:'The small rules',body:<Points>{[
    'These terms, the data agreement, and a paper that we both signed are the whole agreement. If they say different things, the signed paper wins. For data about people, the data agreement wins over these terms.',
    'If a court says that one sentence is not good, the other sentences stay.',
    'If we do not use a right today, we can still use it later.',
    'You may give this agreement to somebody else only if we say yes. We may give it to a company that buys NounIQ. We tell you then.',
    'Nobody is at fault for something that they cannot control, like a storm, a war or a break in the internet.',
    'This agreement is only between you and us. It gives no rights to others.',
    'We send you important messages by email or inside NounIQ. You say yes that this counts as writing. You write to us on our contact page.']}</Points>},
  {id:'contact',title:'How to reach us',body:address}]}/>;

const DataAgreement=()=><Paper title="The data agreement." lead="Lawyers call this a data processing agreement, or DPA. It is for companies that have a workspace. It is part of our terms."
  short={[
    {paint:ink.slate,title:'You decide',detail:'We do only what you tell us to do with the data.'},
    {paint:ink.teal,title:'We keep it safe',detail:'And we tell you fast if something goes wrong.'},
    {paint:ink.sand,title:'You know who helps us',detail:'We tell you before a new company starts.'}]}
  parts={[
  {id:'roles',title:'Who does what',body:<p>You decide why and how the data about people in your workspace is used. The law calls you the controller. We work with the data only for you. The law calls us the processor. In some states of the United States, the words are “business” and “service provider”.</p>},
  {id:'about',title:'Which data this is about',body:<Grid head={['What','In this agreement']} rows={[
    ['Why','To run NounIQ for you. These are the only reasons: to keep your requests, files and records; to show them to the people that you pick; to run your workflows; to send the messages that you turn on; to make safety copies; to fix mistakes; and to stop attacks.'],['How long','As long as you have a workspace, plus the time in “At the end”'],
    ['Whose data','Your workers, your customers, and other people in your requests'],
    ['What kind','Names, email addresses, jobs, places, equipment, requests, messages and files. You decide what else.'],
    ['What not','Health records, card or bank numbers, government numbers, and other data that a law protects in a special way']]}/>},
  {id:'never',title:'What we may not do',body:<><p>You give us the data only for the reasons above. So we may not:</p><Points>{[
    'sell the data, or share it for ads.',
    'keep, use or give away the data for another reason, also not for our own business.',
    'use the data outside the direct work between you and us.',
    'put the data together with data that we get from somebody else.']}</Points><p>An exception is only what the law clearly lets a service provider do.</p></>},
  {id:'do',title:'What we do',body:<Points>{[
    'We use the data only in the ways that our terms, your settings and your written words tell us.',
    'We tell you if we think that something you ask is against the law.',
    'We follow the privacy laws that apply to us, like the CCPA in California, and we protect the data as well as that law asks from you.',
    'If we can no longer do that, we tell you in 5 working days. Then you can stop us, and we repair it.',
    'Everybody at our company who can get to the data must keep it secret.',
    <>We protect it in the ways that our <a href="/security">safety page</a> shows.</>,
    'We help you when a person asks to see, fix or delete their data. If they ask us, we send them to you.',
    'We help you when you must check a risk or talk to a data office.']}</Points>},
  {id:'help',title:'Other companies',body:<p>You let us use the companies on the page <a href="/subprocessors">Who helps us</a>. We have a contract with each of them. It must protect the data as well as this agreement does, and we are responsible for what they do. We tell you at least 30 days before a new company gets your data. If you have a good reason to say no, tell us. If we find no other way, you can stop.</p>},
  {id:'wrong',title:'If something goes wrong',body:<><p>If somebody gets your data who must not have it, we tell you at once after we find it. We tell you what happened, which data and about how many people, what it can mean for them, what we do, and what you can do. We do not wait until we know everything.</p>
    <p>You tell your own people and the offices, because you know them. We help you. When we tell you, that does not mean that it is our fault.</p></>},
  {id:'move',title:'Data that goes to another country',body:<p>We keep the data in the United States. Does a law, like the GDPR, want a special contract for this? Write to us before you put such data in NounIQ. Then we agree on the standard contract of the European Union with you (the “standard contractual clauses”).</p>},
  {id:'check',title:'How you can check us',body:<><p>You may take fair steps to see that we use the data in the right way. Ask us, and we answer your questions about safety in writing. If that is not enough, or if a data office asks, we agree with you on a check that does not put other companies at risk. You can do this once each 12 months, and each time after something went wrong.</p>
    <p>Do we use the data in a way that this agreement does not allow? Tell us. Then you may stop it, and we repair it and show you that we did.</p></>},
  {id:'end',title:'At the end',body:<p>When you stop, you can ask for a copy. Then we delete the data in 30 days. It leaves the safety copies 7 days later. We keep something longer only if a law makes us. If you ask, we write to you that it is gone.</p>},
  {id:'first',title:'Which paper wins',body:<p>This agreement is part of our <a href="/terms">terms</a>. The limits in “If there is damage” also work here, as far as the law allows. For data about people, this agreement wins over the terms. A standard contract of the European Union wins over both.</p>},
  {id:'sign',title:'Do you need a signed copy?',body:<p><a href="/contact?topic=privacy">Write to us</a> with the name of your company. We send you a copy to sign.</p>}]}/>;

const Helpers=()=><Paper title="Who helps us." lead="Lawyers call them subprocessors. They are the companies that work for us and can touch your data. There are four."
  parts={[
  {id:'list',title:'The list',body:<Grid head={['Company','What they do for us','What they can touch','Where']} rows={[
    ['Microsoft Azure','They run our servers and keep our database','Everything in NounIQ','Central US, United States'],
    ['Cloudflare','They carry the traffic between you and us, and stop attacks','Your internet address, and the pages and forms on their way','In a city near you'],
    ['Resend','They send the emails of NounIQ, like codes, notices and password links','The email address and the text of each email','United States'],
    ['Google Workspace','They keep our mailbox','What you write to us, by email or with the contact form','United States']]}/>},
  {id:'not',title:'Who is not on the list',body:<><p>We have no ad company, no company that counts visits, and no AI company.</p><p>Your company can connect its own systems to NounIQ, like Microsoft Entra. Those work for your company, not for us.</p></>},
  {id:'change',title:'If the list changes',body:<p>We change this page first. We tell the administrators of each workspace at least 30 days before a new company gets data.</p>}]}/>;

const Cookies=()=><Paper title="Two cookies. No trackers." lead="A cookie is a small note that a website puts in your browser. We only use the ones that make NounIQ work, so we do not ask you with a pop-up."
  parts={[
  {id:'list',title:'The cookies',body:<Grid head={['Name','What it does','When it goes away']} rows={[
    [<code key="a" className="text-sm">nouniq-local.<wbr/>session_token</code>,'It keeps you signed in to your workspace','After 7 days without a visit, or when you sign out'],
    [<code key="b" className="text-sm">nouniq-support.<wbr/>session_token</code>,'It keeps a customer signed in to a support page','After one hour, or when you sign out']]}/>},
  {id:'browser',title:'Notes in your browser',body:<><p>These stay on your device. Nobody else gets them.</p><Points>{['If you like light or dark.','Which workspace and which view you had open.','The page to go back to after you sign in.','How many people you want each day, if you plan a team.']}</Points></>},
  {id:'not',title:'What we do not use',body:<><p>We have no cookies for ads and no cookies that count visits. No other company puts a script on our pages.</p><p>There is one exception. When you press play on the video of a guide, YouTube shows it inside our page. Then YouTube can store its own notes in your browser. Before you press play, nothing comes from YouTube.</p></>},
  {id:'off',title:'How to turn them off',body:<p>You can delete or block cookies in your browser. Then the website still works, but you cannot sign in.</p>}]}/>;

const Safety=()=><Paper title="How we keep it safe." lead="No big words. This is what we do today, and what we do not have yet."
  short={[
    {paint:ink.slate,title:'Each company apart',detail:'The database itself keeps the workspaces apart.'},
    {paint:ink.teal,title:'The app cannot edit the history',detail:'The app can add a line. It cannot change or delete one.'},
    {paint:ink.sand,title:'Only what you need',detail:'Each role sees its own part of the work.'}]}
  parts={[
  {id:'apart',title:'Workspaces stay apart',body:<p>Each row in the database has the number of its workspace. The database checks this number each time, not only the app. It does this so that a mistake in one page does not open the data of another company.</p>},
  {id:'sign',title:'Signing in',body:<Points>{[
    'A password has 12 letters or more. We keep only a scrambled form (scrypt).',
    'When you make a new password with a link from an email, we sign you out everywhere.',
    'To make an account, you need a code of 8 numbers that we send to your email.',
    'To change your email, you need your password and a code that we send to the new address. For 7 days, the old address can undo it.',
    'A customer signs in with a code of 8 numbers. It works for 10 minutes and stops after 5 wrong tries.',
    'An administrator can stop a person at any time. The next click of that person does not work.',
    'We slow down anybody who tries too often.']}</Points>},
  {id:'history',title:'The history',body:<><p>NounIQ writes down who did what, and when. The app may add a line, but the database does not let it change or delete one.</p>
    <p>When you change your email, the administrators of your company see that it changed, and the part after the @. They do not see the whole address.</p><p>A company can say which email addresses may join. Then its administrators see the part after the @ of the people in the company.</p>
    <p>When an administrator looks at private answers or at the access list, that is a line too.</p></>},
  {id:'web',title:'On the way and at rest',body:<Points>{[
    'The connection to your browser is encrypted. That means that nobody on the way can read it.',
    'Microsoft encrypts the disks of the database.',
    'You cannot reach the database from the internet.',
    'Our pages do not let a script from another company run.']}</Points>},
  {id:'copies',title:'Safety copies',body:<p>Microsoft copies the database and keeps the copies for 7 days. If we lose data, we can go back to a moment in those 7 days.</p>},
  {id:'yet',title:'What we do not have yet',body:<><p>No system is fully safe, and ours is not either. You should know this before you decide.</p><Points>{[
    'No outside report, like SOC 2 or ISO 27001.',
    'No second step at sign in, like a code on your phone.',
    'No sign in with the account of your company (SSO).',
    'No virus check of files. Open a file only if you know who sent it.',
    'No safety copy in a second region.']}</Points></>},
  {id:'report',title:'Did you find a hole?',body:<><p>Please tell us before you tell others. Give us the steps, and give us time to fix it. Do not look at the data of other people, do not delete anything, and do not stop the service.</p>
    <p>If you honestly follow these rules, you have our permission for the test. We thank you, and we do not go to court about it. We do not pay a reward now.</p><div><LinkButton href="/contact?topic=security" color="primary">Report a security problem</LinkButton></div></>}]}/>;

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

const clock=(at:string)=>new Date(at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
function Works(){
  const {health,busy,check}=useHealth(),look=health===undefined,ok=!!health?.works;
  const rows:[string,string,boolean|undefined][]=[['The website','You can read this page',true],['Sign in, workspaces and support pages','We ask the server and the database',look?undefined:!!health?.pages],['Email and steps that run by themselves','We ask if the program that does them is awake',look?undefined:!!health?.worker]];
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
export const rulePages:Record<string,()=>ReactNode>={'/privacy':Privacy,'/terms':Terms,'/data-agreement':DataAgreement,'/subprocessors':Helpers,'/cookies':Cookies,'/security':Safety,'/accessibility':Everybody,'/about':About,'/status':Works};
