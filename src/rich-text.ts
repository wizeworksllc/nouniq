// A small, safe text format for what customers and staff write. It is a part of Markdown:
// ## and ### headings, - and 1. lists, > quotes, **bold**, _italic_, [links](https://…)
// and pictures on their own line as ![name](file:<id>). Nothing else has a meaning, and no HTML is ever read.
export type Inline={t:'text';v:string}|{t:'b';c:Inline[]}|{t:'i';c:Inline[]}|{t:'a';href:string;c:Inline[]}|{t:'br'};
export type Block={t:'p';c:Inline[]}|{t:'quote';c:Inline[]}|{t:'h';level:2|3;c:Inline[]}|{t:'ul';items:Inline[][]}|{t:'ol';items:Inline[][]}|{t:'img';id:string;name:string};

const uuid='[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const picture=new RegExp('^!\\[((?:\\\\.|[^\\]\\\\])*)\\]\\(file:('+uuid+')\\)$');
const escapable=/[\\*_[\]()#>!`.-]/;
const word=/[\p{L}\p{N}]/u;
export const safeHref=(href:string)=>/^(https?:\/\/|mailto:)[^\s<>"'`]+$/i.test(href)&&href.length<=2000;

export function parseRich(text:string):Block[]{
  const blocks:Block[]=[],lines=text.replace(/\r\n?/g,'\n').split('\n');
  let para:string[]=[],quote:string[]=[];
  const flush=()=>{
    if(para.length)blocks.push({t:'p',c:inline(para.join('\n'))});
    if(quote.length)blocks.push({t:'quote',c:inline(quote.join('\n'))});
    para=[];quote=[];
  };
  for(const line of lines){
    let m:RegExpExecArray|null;
    if(!line.trim()){flush();continue;}
    if((m=/^(#{2,3}) +(.*)$/.exec(line))){flush();blocks.push({t:'h',level:m[1].length as 2|3,c:inline(m[2].trim())});continue;}
    if((m=picture.exec(line.trim()))){flush();blocks.push({t:'img',name:unescape(m[1]),id:m[2]});continue;}
    if((m=/^(?:[-*]|(\d{1,3})\.) +(.*)$/.exec(line))){
      const kind=m[1]===undefined?'ul':'ol',last=blocks.at(-1);
      if(para.length||quote.length||last?.t!==kind)flush();
      const list=blocks.at(-1);
      if((list?.t==='ul'||list?.t==='ol')&&list.t===kind)list.items.push(inline(m[2]));else blocks.push({t:kind,items:[inline(m[2])]});
      continue;
    }
    if((m=/^> ?(.*)$/.exec(line))){if(para.length)flush();quote.push(m[1]);continue;}
    if(quote.length)flush();
    para.push(line);
  }
  flush();
  return blocks;
}

function unescape(s:string){return s.replace(/\\(.)/g,'$1');}
// Find a closing mark at this level. Escaped marks do not count.
function closing(s:string,mark:string,from:number){
  for(let i=from;i<s.length;i++){
    if(s[i]==='\\'){i++;continue;}
    if(s.startsWith(mark,i)){
      if(mark==='_'&&word.test(s[i+1]??''))continue;
      if(i>from)return i;
    }
  }
  return -1;
}
export function inline(s:string):Inline[]{
  const out:Inline[]=[];let text='';
  const push=(node:Inline)=>{if(text)out.push({t:'text',v:text});text='';out.push(node);};
  for(let i=0;i<s.length;){
    const c=s[i];
    if(c==='\\'&&escapable.test(s[i+1]??'')){text+=s[i+1];i+=2;continue;}
    if(c==='\n'){push({t:'br'});i++;continue;}
    if(s.startsWith('**',i)){const j=closing(s,'**',i+2);if(j>0){push({t:'b',c:inline(s.slice(i+2,j))});i=j+2;continue;}}
    if(c==='_'&&!word.test(s[i-1]??'')){const j=closing(s,'_',i+1);if(j>0){push({t:'i',c:inline(s.slice(i+1,j))});i=j+1;continue;}}
    if(c==='['){
      const j=closing(s,']',i+1);
      if(j>0&&s[j+1]==='('){
        const k=s.indexOf(')',j+2),href=k>0?s.slice(j+2,k):'';
        if(k>0&&safeHref(href)){push({t:'a',href,c:inline(s.slice(i+1,j))});i=k+1;continue;}
      }
    }
    text+=c;i++;
  }
  if(text)out.push({t:'text',v:text});
  return out;
}

// Back from the parts to the text. A line that starts like a mark gets a \ before it.
const plainText=(v:string)=>v.replace(/[\\*_[\]]/g,'\\$&');
export function writeInline(nodes:Inline[]):string{
  return nodes.map(n=>{
    if(n.t==='text')return plainText(n.v);
    if(n.t==='br')return '\n';
    if(n.t==='a')return '['+writeInline(n.c)+']('+n.href.replace(/\)/g,'%29')+')';
    const inner=writeInline(n.c),mark=n.t==='b'?'**':'_',lead=/^\s*/.exec(inner)![0],tail=/\s*$/.exec(inner)![0],core=inner.trim();
    return core?lead+mark+core+mark+tail:inner;
  }).join('');
}
const safeLine=(line:string)=>/^\d{1,3}\. /.test(line)?line.replace('.','\\.'):/^(#|- |>)/.test(line)?'\\'+line:line;
export function writeRich(blocks:Block[]):string{
  return blocks.map(b=>{
    if(b.t==='img')return '!['+b.name.replace(/[\\\]]/g,'\\$&')+'](file:'+b.id+')';
    if(b.t==='h')return '#'.repeat(b.level)+' '+writeInline(b.c).replace(/\n/g,' ');
    if(b.t==='ul'||b.t==='ol')return b.items.map((item,i)=>(b.t==='ul'?'- ':(i+1)+'. ')+writeInline(item).replace(/\n/g,' ')).join('\n');
    const lines=writeInline(b.c).split('\n').map(safeLine);
    return b.t==='quote'?lines.map(l=>'> '+l).join('\n'):lines.join('\n');
  }).filter(Boolean).join('\n\n');
}

const flat=(nodes:Inline[]):string=>nodes.map(n=>n.t==='text'?n.v:n.t==='br'?'\n':n.t==='a'?flat(n.c)+(flat(n.c)===n.href?'':' ('+n.href+')'):flat(n.c)).join('');
// The same words without marks, for a short summary, a mail or a search.
export function plainRich(text:string):string{
  return parseRich(text).map(b=>b.t==='img'?'[Picture: '+b.name+']':b.t==='ul'||b.t==='ol'?b.items.map((item,i)=>(b.t==='ul'?'- ':(i+1)+'. ')+flat(item)).join('\n'):flat(b.c)).join('\n\n');
}
export const fileRefs=(text:string)=>parseRich(text).flatMap(b=>b.t==='img'?[b.id]:[]);
