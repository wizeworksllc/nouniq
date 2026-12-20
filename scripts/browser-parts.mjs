// The words of the app that several browser checks need. When the app changes a word, change it here.
export const exact=name=>({name,exact:true});
export const button=(scope,name)=>scope.getByRole('button',exact(name));

// Workflow builder. A workflow is a list of sentences; each sentence opens to show the rest of its choices.
export const builderUrl=(origin,tenant,definition)=>origin+'/workspace?'+new URLSearchParams({workspace:tenant,role:'designer',view:'Build',q:definition});
export const step=(page,n)=>page.getByRole('group',{name:new RegExp('^Step '+n+' of ')});
export async function openStep(page,n){
  const open=button(page,'Open step '+n);
  await step(page,n).waitFor();
  if(await open.count())await open.click();
  return step(page,n);
}
// The builder saves by itself after a short wait.
export const saved=page=>page.getByRole('main').getByText(/Saved just now/).first().waitFor();
export async function publish(page){
  await button(page.getByRole('main'),'Publish').first().click();
  await page.getByText(/^Version \d+ is live\. New requests use it now\.$/).waitFor();
}

// The first page after sign up asks two questions. Without a workflow to start with, the workspace is empty.
export async function createWorkspace(page,title,{empty=true}={}){
  await page.getByRole('heading',{name:'Two questions, then you are in.'}).waitFor();
  await page.getByLabel('What is your company called?').fill(title);
  if(empty)for(const box of await page.getByRole('checkbox').all())if(await box.isChecked())await box.click();
  await button(page,'Open my workspace').click();
  await page.getByRole('navigation',{name:/^(Administrator|Main on a phone)$/}).first().waitFor();
}
// A part of a page that opens: the name is the line that a person taps.
export async function unfold(scope,name){
  const part=scope.locator('details').filter({has:scope.page?.().locator('summary').filter({hasText:name})??scope.locator('summary').filter({hasText:name})}).first();
  await part.waitFor();
  if(!await part.evaluate(el=>el.open))await part.locator('summary').first().click();
  return part;
}
// A row of a list is one button. Its name starts with the title, and the small words come after it.
export const row=(scope,title)=>scope.getByRole('button',{name:new RegExp('^'+title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))});
// The address of one page of a workspace.
export const pageUrl=(origin,tenant,role,view='',extra={})=>origin+'/workspace?'+new URLSearchParams({workspace:tenant,role,...(view?{view}:{}),...extra});
// The menu of one job. A line can have a number behind its name.
export const menu=(page,label)=>page.getByRole('navigation').getByRole('button',{name:new RegExp('^'+label+' ?\\d*$')}).first();
export const yourAccount=page=>page.getByRole('button',{name:/, your account$/}).first();
// A person with more than one job picks what they do now.
export async function takeJob(page,job){
  await yourAccount(page).click();
  await page.getByRole('menuitem',{name:new RegExp('^'+job)}).click();
}
// Find anything: type some words, then pick the line with this name.
export async function find(page,words,line){
  await page.keyboard.press('Control+k');
  const box=page.getByRole('dialog').getByPlaceholder('A person, a place, a thing or a request');
  await box.fill(words);
  if(line)await page.getByRole('dialog').getByRole('option',{name:line}).first().click();
  return box;
}
