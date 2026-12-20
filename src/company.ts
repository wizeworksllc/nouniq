// Facts about the company and its public pages. The server and the website read the same list.
// The legal pages show the street and the email address. Only use an address that a person reads.
export const company={name:'WizeWorks LLC',place:'Visalia, California',state:'California',county:'Tulare County',court:'Eastern District of California',street:'3727 East Paradise Ave',zip:'93292',email:'legal@wize.works'};
// The day of the last change to the rules. Change it when the words of a rule page change.
// Each new account keeps this date as the version of the terms that the person said yes to.
export const rulesDate='2026-12-20';
export const sitePages:Record<string,[title:string,about:string]>={
  '/':['NounIQ | Say what you need','Ask for a laptop, a repair or an answer in your own words. NounIQ brings in the right people and shows you each step.'],
  '/product':['Product','Follow one request from “I need” to “I have it”, and see every part of NounIQ.'],
  '/product/asking':['Asking','People type what they need in their own words. Try the search box from NounIQ.'],
  '/product/work':['Doing the work','One list for each person, a team queue, private notes, skills and shifts.'],
  '/product/decisions':['Yes or no','Approvals with deadlines, votes, groups and cover for holidays. Try a vote.'],
  '/product/workflows':['Workflows','Workflows that read like sentences. Try one for a laptop and see who gets it.'],
  '/product/records':['Things and places','Who has the camera, when it comes back, and what happened to it before.'],
  '/product/support-pages':['Support pages','A support page for your customers, with guides, topics and sign-in by email code.'],
  '/product/reports':['Where time goes','See what is stuck, what waits for a yes, and if next month fits.'],
  '/product/connections':['Connections','A signed API, webhooks, email and Microsoft Entra groups.'],
  '/solutions':['Your team','NounIQ for IT, people teams, facilities and customer support.'],
  '/solutions/it':['NounIQ for IT','Laptops, app access and problems: what people ask, an example workflow, and how to start.'],
  '/solutions/people':['NounIQ for people teams','Prepare a first day with IT and facilities, and see which part is late.'],
  '/solutions/facilities':['NounIQ for facilities','Repairs, doors and rooms, with a first question about safety.'],
  '/solutions/customers':['NounIQ for customer support','Questions about orders and invoices, with a support page in your color.'],
  '/fit':['Is NounIQ right for you?','Who should try NounIQ, who should wait, and what it does not have.'],
  '/moving':['Moving from another tool','A plan for four weeks, what comes with you, and what stays behind.'],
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
