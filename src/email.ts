import {toEmailHtml} from '@wizeworks/silicaui-builder/email';
import type {EmailDocument,LayoutChild,SectionNode} from '@wizeworks/silicaui-builder/email';
import {company} from './company.ts';

// One template for every NounIQ email: design D ("cards and numbers"), ADR-033.
// A sender fills a Letter with words and links. render() makes the HTML part with the SilicaUI
// email engine, and the plain text part from the same Letter, so the two always say the same thing.
// The pictures are PNG files on the platform (images/mail), because email apps do not show SVG.

export type Badge='question-note'|'job-mist'|'clock-alarm'|'alert-note'|'alert-alarm'|'stop-alarm'|'check-calm'|'chat-mist'|'key-calm'|'lock-mist'|'mail-mist';
export type Tone='plain'|'late'|'bad'|'good';
export type Fact={label:string;value:string;tone?:Tone;mono?:boolean};
export type Help={icon:'book'|'map'|'pulse'|'chat'|'shield';title:string;text:string;href:string};
// A footer line is plain words, with an optional link at its end.
export type Line={text:string;link?:{label:string;href:string}};
export type Letter={
  subject:string;
  // The words that an inbox shows next to the subject.
  preview:string;
  // The team or company under the logo, such as "WizeWorks IT".
  team?:string;
  badge:Badge;
  headline:string;
  lead:string;
  card?:{label?:string;title?:string;code?:string;facts?:Fact[];note?:{label:string;text:string}};
  button?:{label:string;href:string};
  // Short rows after the button, such as "Not you?".
  aside?:{title:string;text:string};
  help?:Help[];
  footer:Line[];
};

const ink='#26313b',slate='#2e3a46',muted='#56636e',line='#e2dfd2',ivory='#f8f6ee',teal='#0f766e';
const toneColor:Record<Tone,string>={plain:slate,late:'#7a4e00',bad:'#9c2f2b',good:'#0b655e'};
const font="Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const mono="'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace";

export const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const safe=(href:string)=>/^(https?:|mailto:)/i.test(href)?escape(href):'#';

let next=0;
const id=()=>'n'+(++next);
const text=(html:string,size=16,color=ink,weight:'normal'|'medium'|'semibold'|'bold'='normal',height=Math.round(size*1.5)):LayoutChild=>
  ({kind:'text',id:id(),html,align:'left',color,linkColor:teal,fontSize:size,fontWeight:weight,lineHeight:height});
const raw=(html:string):LayoutChild=>({kind:'html',id:id(),html});
const section=(children:LayoutChild[],extra:Partial<SectionNode>={}):SectionNode=>
  ({kind:'section',id:id(),bg:ivory,paddingX:40,paddingY:0,align:'left',children,...extra});
const card=(children:LayoutChild[],paddingY=0):SectionNode=>
  section(children,{bg:'#ffffff',paddingX:0,paddingY,radius:12,borderWidth:1,borderColor:line,marginX:40,marginY:0});
const space=(height:number):SectionNode=>section([{kind:'spacer',id:id(),height}]);

// A table row of cells with a line between them. Inline styles only, so every app shows it the same.
function cells(facts:Fact[]){
  const width=Math.floor(100/facts.length);
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr>'+
    facts.map((f,i)=>'<td width="'+width+'%" valign="top" style="padding:16px 22px;'+(i?'border-left:1px solid '+line+';':'')+'">'+
      '<div style="font-size:13px;line-height:18px;color:'+muted+'">'+escape(f.label)+'</div>'+
      '<div style="padding-top:4px;font-size:'+(f.mono?'16':'20')+'px;line-height:26px;font-weight:600;color:'+toneColor[f.tone??'plain']+
      (f.mono?';font-family:'+mono:'')+'">'+escape(f.value)+'</div></td>').join('')+'</tr></table>';
}
const rule='<div style="border-top:1px solid '+line+';font-size:1px;line-height:1px">&nbsp;</div>';
const block=(label:string,body:string,big=false)=>'<div style="padding:18px 22px">'+
  '<div style="font-size:13px;line-height:18px;color:'+muted+'">'+escape(label)+'</div>'+
  '<div style="padding-top:6px;'+(big?'font-size:20px;line-height:28px;font-weight:600;color:'+slate:'font-size:17px;line-height:26px;color:'+ink)+'">'+body+'</div></div>';
const keepLines=(s:string)=>escape(s).replace(/\r?\n/g,'<br>');

function head(letter:Letter,assets:string){
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'+
    '<td valign="middle"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#ffffff;border:1px solid '+line+';border-radius:12px;padding:10px 14px">'+
    '<img src="'+assets+'/mail/logo.png" width="92" height="26" alt="NounIQ" style="display:block;width:92px;height:26px;border:0"></td></tr></table>'+
    (letter.team?'<div style="padding:6px 0 0 4px;font-size:14px;line-height:20px;color:'+muted+'">'+escape(letter.team)+'</div>':'')+'</td>'+
    '<td valign="middle" align="right" width="48"><img src="'+assets+'/mail/'+letter.badge+'.png" width="48" height="48" alt="" style="display:block;width:48px;height:48px;border:0"></td>'+
    '</tr></table>';
}

// Outlook drops a link around a table, so the title and the arrow carry the link, not the row.
function helpRows(help:Help[],assets:string){
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">'+help.map((h,i)=>{
    const top=i?'border-top:1px solid '+line+';':'',href=safe(h.href);
    return '<tr><td width="20" valign="middle" style="'+top+'padding:14px 0 14px 22px"><img src="'+assets+'/mail/help-'+h.icon+'.png" width="20" height="20" alt="" style="display:block;border:0"></td>'+
      '<td valign="middle" style="'+top+'padding:14px">'+
      '<a href="'+href+'" target="_blank" style="font-size:15px;line-height:21px;font-weight:600;color:'+ink+';text-decoration:none">'+escape(h.title)+'</a>'+
      '<div style="font-size:14px;line-height:20px;color:'+muted+'">'+escape(h.text)+'</div></td>'+
      '<td width="20" valign="middle" align="right" style="'+top+'padding:14px 22px 14px 0"><a href="'+href+'" target="_blank" aria-hidden="true" style="font-size:16px;color:'+muted+';text-decoration:none">&rarr;</a></td></tr>';
  }).join('')+'</table>';
}

export function renderHtml(letter:Letter,assets:string){
  next=0;
  const parts:SectionNode[]=[space(36),section([raw(head(letter,assets))]),space(20),
    section([text(escape(letter.headline),28,slate,'semibold',36)]),space(8),
    section([text(escape(letter.lead),17,muted,'normal',26)]),space(20)];
  const c=letter.card;
  if(c){
    const inside:LayoutChild[]=[];
    const add=(html:string)=>{if(inside.length)inside.push(raw(rule));inside.push(raw(html));};
    if(c.title)add(block(c.label??'',escape(c.title),true));
    if(c.code)add('<div style="padding:22px">'+'<div style="font-size:14px;line-height:20px;color:'+muted+'">'+escape(c.label??'Your code')+'</div>'+
      '<div style="padding-top:6px;font-family:'+mono+';font-size:38px;line-height:46px;letter-spacing:4px;color:'+slate+'">'+escape(c.code)+'</div></div>');
    if(c.facts?.length)add(cells(c.facts));
    if(c.note)add(block(c.note.label,keepLines(c.note.text)));
    parts.push(card(inside),space(20));
  }
  if(letter.button)parts.push(section([{kind:'button',id:id(),label:letter.button.label,href:letter.button.href,bg:teal,color:'#ffffff',
    radius:8,align:'left',paddingX:22,paddingY:14}]),space(24));
  if(letter.aside)parts.push(card([raw(block(letter.aside.title,escape(letter.aside.text)))]),space(24));
  if(letter.help?.length)parts.push(section([text('More help',20,slate,'semibold',28)]),space(12),card([raw(helpRows(letter.help,assets))]),space(24));
  if(letter.button)parts.push(section([text('The button does not work? Copy this link into your browser:<br><a href="'+safe(letter.button.href)+'" style="word-break:break-all">'+escape(letter.button.href)+'</a>',12,muted,'normal',18)]),space(10));
  parts.push(section([text(letter.footer.map(l=>escape(l.text)+(l.link?' <a href="'+safe(l.link.href)+'">'+escape(l.link.label)+'</a>':'')).join('<br>')+
    '<br>NounIQ &middot; '+escape(company.name)+' &middot; '+escape(company.place),12,muted,'normal',18)]),space(36));
  const doc:EmailDocument={version:'1',subject:letter.subject,preheader:letter.preview,
    root:{kind:'body',id:'body',width:600,bg:ivory,contentBg:ivory,fontFamily:font,colorScheme:'light',children:parts}};
  return toEmailHtml(doc,{head:{css:'a{color:'+teal+'} @media only screen and (max-width:480px){.sui-body td{word-break:break-word}}'}});
}

// The plain part: the same words, for apps that do not show HTML and for screen readers that prefer it.
export function renderText(letter:Letter){
  const out:string[]=[];
  if(letter.team)out.push(letter.team,'');
  out.push(letter.headline,'',letter.lead);
  const c=letter.card;
  if(c){
    out.push('');
    if(c.title)out.push((c.label?c.label+': ':'')+c.title);
    if(c.code)out.push((c.label??'Your code')+': '+c.code);
    for(const f of c.facts??[])out.push(f.label+': '+f.value);
    if(c.note)out.push('',c.note.label+':',c.note.text);
  }
  if(letter.button)out.push('',letter.button.label+':',letter.button.href);
  if(letter.aside)out.push('',letter.aside.title,letter.aside.text);
  if(letter.help?.length){out.push('','More help');for(const h of letter.help)out.push('','- '+h.title,'  '+h.text,'  '+h.href);}
  out.push('','--');
  for(const l of letter.footer)out.push(l.text+(l.link?' '+l.link.label+': '+l.link.href:''));
  out.push('NounIQ · '+company.name+' · '+company.place);
  return out.join('\n');
}

export function render(letter:Letter,assets:string){
  return {subject:letter.subject,html:renderHtml(letter,assets),text:renderText(letter)};
}
