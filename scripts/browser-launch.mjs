import {chromium,firefox,webkit} from 'playwright-core';

export function launchBrowser(channel=process.env.PLAYWRIGHT_CHANNEL||'chrome'){
  if(channel==='firefox')return firefox.launch({headless:true});
  if(channel==='webkit')return webkit.launch({headless:true});
  return chromium.launch({channel,headless:true});
}
