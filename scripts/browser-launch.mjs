import {writeFile} from 'node:fs/promises';
import {chromium,firefox,webkit} from 'playwright-core';

export async function launchBrowser(channel=process.env.PLAYWRIGHT_CHANNEL||'chrome'){
  const browser=await (channel==='firefox'?firefox.launch({headless:true}):channel==='webkit'?webkit.launch({headless:true}):chromium.launch({channel,headless:true}));
  // To find out why a check stopped: write what each open page shows at the end into this file.
  const file=process.env.NOUNIQ_PAGE_DUMP;
  if(file){
    const close=browser.close.bind(browser);
    browser.close=async()=>{
      const pages=await Promise.all(browser.contexts().flatMap(c=>c.pages()).map(async p=>p.url()+'\n'+await p.locator('body').ariaSnapshot({timeout:3000}).catch(e=>e.message)));
      await writeFile(file,pages.join('\n\n=== ').split('\n').filter(line=>!/^\s*- (\/url:|img$)/.test(line)).join('\n'));
      await close();
    };
  }
  return browser;
}
