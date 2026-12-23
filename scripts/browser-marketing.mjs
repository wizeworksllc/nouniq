import {launchBrowser} from './browser-launch.mjs';
import {AxeBuilder} from '@axe-core/playwright';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const origin=process.env.LOCAL_TEST_ORIGIN??'http://localhost:4321',capture='http://localhost:'+(process.env.NOUNIQ_MAIL_PORT??'4326'),dir=process.env.NOUNIQ_PUBLIC_EVIDENCE;
const browser=await launchBrowser();
const page=await (await browser.newContext()).newPage(),errors=[];
page.setDefaultTimeout(8000);
page.on('pageerror',e=>errors.push(e.message));
const link=name=>page.getByRole('link',{name,exact:true});
const button=name=>page.getByRole('button',{name,exact:true});
const field=name=>page.getByLabel(name);
const menu=page.getByRole('banner').getByRole('navigation',{name:'Main'});
async function check(name){
  await page.locator('h1:visible').first().waitFor();
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:950});
    await page.evaluate(()=>document.fonts.ready);
    if(dir&&[390,1440].includes(width))await page.screenshot({path:dir+'/'+name+'-'+width+'.png',fullPage:true});
    // The picture of the steps turns from wide to narrow after the resize.
    await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1,null,{timeout:2000}).catch(()=>errors.push([name,width,'page overflow']));
    if([320,1440].includes(width)){
      const audit=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
      for(const v of audit.violations)errors.push([name,width,v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    }
  }
}
const open={Product:'/product','Your team':'/solutions'};
async function visit(name,title=name){
  if(open[name]){
    // Two names open a list of pages. The list itself must pass the check too.
    await menu.getByRole('button',{name,exact:true}).click();
    const all=page.locator('.navigation-menu-popup a[href="'+open[name]+'"]');await all.waitFor();
    // From one list to the other: the mouse opens it first, and the click must keep it open.
    const other=Object.keys(open).find(n=>n!==name);
    await menu.getByRole('button',{name:other,exact:true}).click();await page.locator('.navigation-menu-popup a[href="'+open[other]+'"]').waitFor();
    await menu.getByRole('button',{name,exact:true}).click();await all.waitFor();
    if(dir)await page.screenshot({path:dir+'/menu-'+name+'.png'});
    // The list fades in. Its colors are right only when it is fully there.
    await page.waitForFunction(()=>{const list=document.querySelector('.navigation-menu-popup');return list&&getComputedStyle(list).opacity==='1'&&!list.getAnimations({subtree:true}).length;});
    // Base UI puts empty marks around the list. They send the keyboard into the list, and a screen reader skips them.
    const audit=await new AxeBuilder({page}).exclude('[data-base-ui-focus-guard]').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
    for(const v of audit.violations)errors.push(['menu '+name,v.id,v.nodes[0].target,v.nodes[0].failureSummary]);
    await page.keyboard.press('Escape');await all.waitFor({state:'detached'});
    await menu.getByRole('button',{name,exact:true}).focus();await page.keyboard.press('Enter');await all.waitFor();
    await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('href')),open[name]);
    await page.keyboard.press('Enter');
  }else await menu.getByRole('link',{name,exact:true}).click();
  await page.waitForFunction(title=>document.title===title+' | NounIQ',title);
  await check(name);
}
try{
  await page.goto(origin);
  await check('Front page');
  await visit('Product');
  await page.goto(origin+'/contact?topic=tour');
  await field('Seeing it live').waitFor();
  assert.ok(await field('Seeing it live').isChecked());
  await visit('Your team');
  for(const name of ['People team','Facilities','Customer support','IT']){
    await button(name).click();
    assert.equal(await button(name).getAttribute('aria-pressed'),'true');
  }
  // Each page about one part and one team.
  const more=await page.getByRole('contentinfo').getByRole('link').evaluateAll(links=>[...new Set(links.map(link=>link.getAttribute('href')))].filter(path=>/^\/(product|solutions)\/|^\/(fit|moving)$/.test(path)));
  assert.equal(more.length,14);
  for(const path of more){
    await page.goto(origin+path);await check(path.slice(1).replace('/','-'));
    const broken=await page.evaluate(async()=>{for(const i of document.images)i.loading='eager';await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));return [...document.images].filter(i=>!i.naturalWidth).map(i=>i.src);});
    assert.deepEqual(broken,[],path);
  }
  // The three pages that run parts of the app.
  await page.goto(origin+'/product/asking');await page.getByRole('main').getByRole('searchbox').fill('room 5 is too cold');
  await page.getByRole('main').getByText('Fix something here').first().waitFor();
  await page.goto(origin+'/product/decisions');
  for(const yes of await page.getByRole('main').getByRole('button',{name:/yes/i}).all())if(await yes.isEnabled())await yes.click();
  await page.goto(origin+'/product/workflows');await page.getByRole('main').getByRole('button',{name:'Power, 14 inch'}).click();
  await page.getByRole('main').getByText(/Elena/).first().waitFor();
  // On a phone the menu has all pages in one list.
  await page.setViewportSize({width:390,height:844});await button('Menu').click();
  await page.getByRole('menuitem',{name:'Reports'}).click();await page.waitForURL('**/product/reports');
  await page.setViewportSize({width:1440,height:950});
  await visit('Guides');
  await field('Search the guides').fill('zzznomatch');await page.getByText('No guide has these words.').waitFor();
  await field('Search the guides').fill('DNS');await page.getByRole('navigation',{name:'Guides'}).getByRole('link',{name:'Use your own web address'}).click();
  await page.waitForURL('**/docs#domain');
  // An address that people saved before must still open the right guide.
  await page.goto(origin);await page.goto(origin+'/docs#workflows');
  await page.getByRole('heading',{level:2,name:'Make a workflow live'}).waitFor();
  await visit('Talk to us');
  await button('Send it').click();assert.ok(await page.locator('form:invalid').count());
  await page.getByRole('main').getByRole('link',{name:'Find my support page'}).click();await page.getByLabel('Link or short name').waitFor();
  await page.getByRole('banner').getByRole('link',{name:'NounIQ home'}).click();
  // The end of each page: every link opens, and the search finds a page from plain words.
  const foot=page.getByRole('contentinfo');
  await foot.getByRole('link').first().waitFor();
  const paths=await foot.getByRole('link').evaluateAll(links=>[...new Set(links.map(link=>link.getAttribute('href')))].filter(path=>path.startsWith('/')));
  assert.ok(paths.length>18);
  for(const path of paths){
    const opened=await page.goto(origin+path);
    if(opened)assert.equal(opened.status(),200,path);
    await page.locator('h1:visible').first().waitFor();
    const part=path.split('#')[1];
    if(part)await page.locator('#'+part).waitFor();
  }
  for(const path of ['/privacy','/terms','/security','/accessibility','/cookies','/data-agreement','/subprocessors','/about','/status','/not-a-page']){
    await page.goto(origin+path);await check(path);
  }
  await page.goto(origin);
  await foot.getByRole('searchbox',{name:'What do you need?'}).fill('please delete my data');
  await page.keyboard.press('Enter');await page.waitForURL('**/privacy#rights');
  await button('Back to the top').scrollIntoViewIfNeeded();
  await foot.getByText('NounIQ works now').waitFor();
  await visit('Price');
  await page.getByLabel('People who do the work').selectOption('11 to 50');
  await page.getByLabel('Requests each month').selectOption('more than 10,000');
  await link('Ask for our price').click();
  const price=page.getByRole('radio',{name:'The price'});await price.waitFor();
  assert.ok(await price.isChecked());
  assert.match(await field('Your message').inputValue(),/11 to 50.*more than 10,000/s);
  const email=randomUUID()+'@example.test';
  await field('Your name').fill('Website evaluation');await field('Company').fill('Example lab');
  await field('Work email').fill(email);await button('Send it').click();
  await page.getByText('We have your message.').waitFor();
  const reference=await page.getByRole('main').getByRole('status').locator('p').last().innerText();
  let found=false;
  for(let i=0;i<30&&!found;i++){
    const matches=await (await fetch(capture+'/api/v1/search?query='+encodeURIComponent('to:inquiries@nouniq.test'))).json();
    if(matches.messages.length){
      const message=await (await fetch(capture+'/api/v1/message/'+matches.messages[0].ID)).json();
      found=message.Text.includes(reference)&&message.Text.includes(email)&&message.Text.includes('11 to 50');
    }
    if(!found)await wait(200);
  }
  assert.ok(found,'Mailpit captured the submitted inquiry');
  await button('Write another one').click();await field('Your name').waitFor();
  assert.deepEqual(errors,[]);
  console.log('Passed the front page, 19 website pages, the two menus, ten rule and help pages, every footer link, the footer search, responsive layouts, accessibility, the guide search, price and contact handoff, contact validation and mail capture.');
}finally{await browser.close();}
