import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';

// The website must sound like a person who knows the product. docs/06-brand/SITE-COPY.md has the reasons for this list.
const files=['site.tsx','site-parts.tsx','site-product.tsx','site-teams.tsx','site-plain.tsx','site-guides.ts','marketing.tsx','foot.tsx'];
// The spoken words of the guide videos too.
const ui=new URL('../src/ui/',import.meta.url),videos=readdirSync(new URL('../demos/guides/',import.meta.url)).map(f=>'../../demos/guides/'+f).concat('../../demos/intros.mjs');
files.push(...videos);
const words=/\b(additionally|aligns? with|bolster(s|ed)?|boasts?|crucial|cutting-edge|delv(e|es|ing)|effortless(ly)?|elevat(e|es|ing)|empower(s|ing)?|emphasiz(e|es|ing)|enduring|enhanc(e|es|ed|ing)|ensur(e|es|ing)|foster(s|ed|ing)?|game-changer|garner(s|ed)?|groundbreaking|harness(es|ing)?|highlight(s|ing)|holistic|intricate|interplay|landscape|leverag(e|es|ing)|meticulous(ly)?|multifaceted|pivotal|revolutioni[sz]e(s|d)?|robust|seamless(ly)?|showcas(e|es|ing)|streamlin(e|es|ed|ing)|supercharg(e|es|ed)|tapestry|testament|transformative|underscor(e|es|ing)|unlock(s|ing)?|unleash(es)?|vibrant|world-class)\b/i;
const phrases:[RegExp,string][]=[
  [/\u2014/,'a long dash'],[/\b(serves|stands) as\b/i,'“serves as”'],[/\bnot (just|only|merely)\b.{0,60}\bbut\b/i,'“not just, but”'],
  [/\bit[’']s not\b.{0,40}[,.;] it[’']s\b/i,'“it’s not this, it’s that”'],[/\bplays? an? \w+ role\b/i,'“plays a role”'],
  [/\bin today[’']s\b/i,'“in today’s world”'],[/\bsay goodbye\b/i,'“say goodbye”'],[/\ball[- ]in[- ]one\b/i,'“all in one”'],
  [/[\u{1F300}-\u{1FAFF}\u2728\u2705\u{1F680}]/u,'a small picture'],[/\$\d/,'an amount of money. We have no price list, and a rule cannot compare amounts']
];
function texts(name:string){
  const source=ts.createSourceFile(name,readFileSync(new URL(name,ui),'utf8'),ts.ScriptTarget.Latest,true,name.endsWith('x')?ts.ScriptKind.TSX:name.endsWith('.mjs')?ts.ScriptKind.JS:ts.ScriptKind.TS),found:[number,string][]=[];
  const visit=(node:ts.Node)=>{
    if((ts.isStringLiteralLike(node)||ts.isJsxText(node))&&node.text.includes(' '))found.push([source.getLineAndCharacterOfPosition(node.getStart()).line+1,node.text]);
    ts.forEachChild(node,visit);
  };
  visit(source);return found;
}
test('the website has no words that sound like a machine wrote them',()=>{
  const wrong:string[]=[];
  for(const name of files)for(const [line,text] of texts(name)){
    const word=words.exec(text);if(word)wrong.push(name+':'+line+' '+word[0]);
    for(const [look,why] of phrases)if(look.test(text)&&!(why.startsWith('an amount')&&text.includes('has to be a choice')))wrong.push(name+':'+line+' has '+why);
  }
  assert.deepEqual(wrong,[]);
});
test('each picture of the website exists for a wide screen and for a phone',()=>{
  const sizes=JSON.parse(readFileSync(new URL('../src/pictures/sizes.json',import.meta.url),'utf8')) as Record<string,number[]>;
  for(const name of Object.keys(sizes))assert.ok(existsSync(new URL('../src/pictures/'+name+'.webp',import.meta.url)),name);
  for(const name of Object.keys(sizes).filter(name=>!name.endsWith('-phone')))assert.ok(sizes[name+'-phone'],name+' needs a phone picture');
});
