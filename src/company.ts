// Facts about the company and its public pages. The server and the website read the same list.
// The legal pages show the street and the email address. Only use an address that a person reads.
export const company={name:'WizeWorks LLC',place:'Visalia, California',state:'California',county:'Tulare County',court:'Eastern District of California',street:'3727 East Paradise Ave',zip:'93292',email:'legal@wize.works'};
// The day of the last change to the rules. Change it when the words of a rule page change.
// Each new account keeps this date as the version of the terms that the person said yes to.
export const rulesDate='2026-12-20';
export const sitePages:Record<string,[title:string,about:string]>={
  '/':['NounIQ | Say what you need','Ask for a laptop, a repair or an answer in your own words. NounIQ brings in the right people and shows you each step.'],
  '/product':['Product','Follow one request from “I need” to “I have it”.'],
  '/solutions':['Your team','NounIQ for IT, people teams, facilities and customer support.'],
  '/pricing':['Price','Tell us about your team and ask for our price.'],
  '/docs':['Guides','Short guides for each job in NounIQ.'],
  '/contact':['Talk to us','Ask about the price, your privacy or a security problem, or see NounIQ live.'],
  '/support':['Find your support page','Find the support page of the company that you asked.'],
  '/about':['Who we are','NounIQ is made by WizeWorks LLC in Visalia, California.'],
  '/status':['Does NounIQ work now?','A live check of NounIQ.'],
  '/security':['How we keep it safe','What protects your data in NounIQ, and what we do not have yet.'],
  '/accessibility':['For everybody','How we make NounIQ work with a keyboard, a screen reader and large text.'],
  '/privacy':['Privacy','What NounIQ keeps, who sees it, and how you take it away.'],
  '/cookies':['Cookies','NounIQ has no ad cookies and no trackers. These are the few that it needs.'],
  '/terms':['Terms','What you can expect from NounIQ, and what we expect from you.'],
  '/data-agreement':['Data agreement','How NounIQ works with the data of your company.'],
  '/subprocessors':['Who helps us','The companies that help us run NounIQ, and what they can see.']
};
export const pageTitle=(path:string)=>path==='/'?sitePages['/'][0]:(sitePages[path]?.[0]??'This page is not here')+' | NounIQ';
