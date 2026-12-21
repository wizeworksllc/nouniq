import {Button,FileInput,Input} from '@wizeworks/silicaui-react';
import Image from '@tiptap/extension-image';
import {Placeholder} from '@tiptap/extensions';
import {EditorContent,useEditor,useEditorState,type Editor,type JSONContent} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {Bold,Heading2,ImagePlus,Italic,Link2,List,ListOrdered,Quote} from 'lucide-react';
import {Fragment,useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {parseRich,safeHref,writeRich,type Block,type Inline} from '../rich-text.ts';

// Where a picture is. Null: the file is not here (any more).
export type PictureSource=(id:string)=>string|null;

// The words with their marks, as people read them. No HTML from the text is ever used.
export function RichView({text,src,className=''}:{text:string;src:PictureSource;className?:string}){
  return <div className={'flex min-w-0 flex-col gap-3 wrap-anywhere '+className}>{parseRich(text).map((b,i)=><Part key={i} b={b} src={src}/>)}</div>;
}
function words(list:Inline[]):ReactNode[]{
  return list.map((n,i)=>n.t==='text'?<Fragment key={i}>{n.v}</Fragment>:n.t==='br'?<br key={i}/>:n.t==='b'?<strong key={i}>{words(n.c)}</strong>:
    n.t==='i'?<em key={i}>{words(n.c)}</em>:<a key={i} href={n.href} target="_blank" rel="noopener noreferrer nofollow" className="link link-primary">{words(n.c)}</a>);
}
function Part({b,src}:{b:Block;src:PictureSource}){
  switch(b.t){
    case 'h':return b.level===2?<h3 className="m-0 mt-2 text-section font-semibold">{words(b.c)}</h3>:<h4 className="m-0 mt-1 font-semibold">{words(b.c)}</h4>;
    case 'quote':return <blockquote className="m-0 border-l-4 border-base-300 pl-4 text-muted">{words(b.c)}</blockquote>;
    case 'ul':return <ul className="m-0 flex list-disc flex-col gap-1 pl-6">{b.items.map((item,i)=><li key={i}>{words(item)}</li>)}</ul>;
    case 'ol':return <ol className="m-0 flex list-decimal flex-col gap-1 pl-6">{b.items.map((item,i)=><li key={i}>{words(item)}</li>)}</ol>;
    case 'img':return <Shot url={src(b.id)} name={b.name}/>;
    default:return <p className="m-0">{words(b.c)}</p>;
  }
}

function Shot({url,name}:{url:string|null;name:string}){
  const [broken,setBroken]=useState(false);
  return url&&!broken?<a href={url} target="_blank" rel="noopener" className="self-start" aria-label={'Open the picture '+name}><img src={url} alt={name} loading="lazy" onError={()=>setBroken(true)} className="block max-h-128 max-w-full rounded-field border border-base-300 bg-base-100"/></a>:
    <p className="m-0 self-start rounded-field border border-dashed border-base-300 px-3 py-2 text-sm text-muted">The picture {name} is not here.</p>;
}
// From the text to what the editor reads. Every word is escaped, so the text cannot bring its own HTML.
const esc=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]!);
function html(list:Inline[]):string{
  return list.map(n=>n.t==='text'?esc(n.v):n.t==='br'?'<br>':n.t==='b'?'<strong>'+html(n.c)+'</strong>':n.t==='i'?'<em>'+html(n.c)+'</em>':'<a href="'+esc(n.href)+'">'+html(n.c)+'</a>').join('');
}
function toEditor(text:string,src:PictureSource){
  return parseRich(text).map(b=>{
    if(b.t==='img'){const url=src(b.id);return url?'<img src="'+esc(url)+'" alt="'+esc(b.name)+'" data-file="'+b.id+'">':'';}
    if(b.t==='h')return '<h'+b.level+'>'+html(b.c)+'</h'+b.level+'>';
    if(b.t==='ul'||b.t==='ol')return '<'+b.t+'>'+b.items.map(i=>'<li><p>'+html(i)+'</p></li>').join('')+'</'+b.t+'>';
    return b.t==='quote'?'<blockquote><p>'+html(b.c)+'</p></blockquote>':'<p>'+html(b.c)+'</p>';
  }).join('');
}
// From what the editor holds back to the text. Only the parts of the format come out.
function marks(content:JSONContent[]=[]):Inline[]{
  return content.flatMap((n):Inline[]=>{
    if(n.type==='hardBreak')return [{t:'br'}];
    if(n.type!=='text'||!n.text)return [];
    let node:Inline={t:'text',v:n.text};
    const has=(m:string)=>n.marks?.find(x=>x.type===m);
    if(has('italic'))node={t:'i',c:[node]};
    if(has('bold'))node={t:'b',c:[node]};
    const href=has('link')?.attrs?.href;
    if(typeof href==='string'&&safeHref(href))node={t:'a',href,c:[node]};
    return [node];
  });
}
const lines=(content:JSONContent[]=[]):Inline[]=>content.flatMap((p,i)=>[...(i?[{t:'br'} as Inline]:[]),...(p.type==='paragraph'||p.type==='heading'?marks(p.content):lines(p.content))]);
function fromEditor(doc:JSONContent):string{
  const blocks=(doc.content??[]).flatMap((n):Block[]=>{
    switch(n.type){
      case 'heading':return [{t:'h',level:n.attrs?.level===3?3:2,c:marks(n.content)}];
      case 'bulletList':case 'orderedList':return [{t:n.type==='bulletList'?'ul':'ol',items:(n.content??[]).map(li=>lines(li.content))}];
      case 'blockquote':return [{t:'quote',c:lines(n.content)}];
      case 'image':return typeof n.attrs?.file==='string'?[{t:'img',id:n.attrs.file,name:String(n.attrs.alt||'Picture')}]:[];
      default:return [{t:'p',c:marks(n.content)}];
    }
  });
  return writeRich(blocks.filter(b=>b.t==='img'||('c' in b?b.c.length:b.items.length))).trim();
}

const Picture=Image.extend({addAttributes(){return {...this.parent?.(),file:{default:null,parseHTML:el=>el.getAttribute('data-file'),renderHTML:a=>a.file?{'data-file':a.file}:{}}};}})
  .configure({inline:false,allowBase64:false,HTMLAttributes:{class:'max-h-80 max-w-full rounded-field'}});
type Added={id:string;name:string;url:string};

// The editor for one text. It shows the marks while you write, and gives the text in the safe format.
// pictures: the files that are still here. A picture of a file that goes out leaves the text too.
export function RichEditor({label,hint,value,change,src,addPicture,pictures,disabled,placeholder='',max=20000,small=false}:{label:ReactNode;hint?:ReactNode;value:string;change:(text:string)=>void;small?:boolean;
  src:PictureSource;addPicture?:(file:File)=>Promise<Added|null>;pictures?:string[];disabled?:boolean;placeholder?:string;max?:number}){
  const id=useId(),picker=useRef<HTMLInputElement>(null),[linking,setLinking]=useState(false),[href,setHref]=useState(''),[long,setLong]=useState(false);
  const add=useRef(addPicture);add.current=addPicture;
  const put=async(editor:Editor,files:File[])=>{
    for(const file of files.filter(f=>/^image\/(png|jpeg)$/.test(f.type))){
      const done=await add.current?.(file);
      if(done)editor.chain().focus().insertContent({type:'image',attrs:{src:done.url,alt:done.name,file:done.id}}).run();
    }
  };
  const editor=useEditor({
    extensions:[StarterKit.configure({heading:{levels:[2,3]},code:false,codeBlock:false,strike:false,underline:false,horizontalRule:false,
      link:{openOnClick:false,autolink:true,defaultProtocol:'https',isAllowedUri:url=>safeHref(url)}}),Picture,Placeholder.configure({placeholder})],
    content:toEditor(value,src),editable:!disabled,
    editorProps:{attributes:{role:'textbox','aria-multiline':'true','aria-labelledby':id+'-label',...(hint?{'aria-describedby':id+'-hint'}:{}),class:(small?'min-h-16':'min-h-32')+' outline-none focus:outline-none focus-visible:outline-none'},
      // Pictures from other places cannot come in: only files that the customer adds here.
      transformPastedHTML:h=>h.replace(/<img\b[^>]*>/gi,''),
      handlePaste:(view,event)=>{const files=[...event.clipboardData?.files??[]];if(!files.length||!add.current)return false;event.preventDefault();void put(editorRef.current!,files);return true;},
      handleDrop:(view,event)=>{const files=[...(event as DragEvent).dataTransfer?.files??[]];if(!files.length||!add.current)return false;event.preventDefault();void put(editorRef.current!,files);return true;}},
    onUpdate:({editor})=>{const text=fromEditor(editor.getJSON());setLong(text.length>max);change(text);},
  });
  const editorRef=useRef<Editor|null>(null);editorRef.current=editor;
  useEffect(()=>{editor?.setEditable(!disabled);},[disabled,editor]);
  const keep=pictures?.join(',');
  useEffect(()=>{
    if(!editor||keep===undefined)return;
    const here=new Set(keep.split(',')),gone:{from:number;to:number}[]=[];
    editor.state.doc.descendants((node,pos)=>{if(node.type.name==='image'&&!here.has(String(node.attrs.file)))gone.push({from:pos,to:pos+node.nodeSize});});
    if(!gone.length)return;
    const tr=editor.state.tr;
    for(const g of gone.reverse())tr.delete(g.from,g.to);
    editor.view.dispatch(tr);
  },[keep,editor]);
  const on=useEditorState({editor,selector:({editor:e})=>e?{bold:e.isActive('bold'),italic:e.isActive('italic'),heading:e.isActive('heading'),ul:e.isActive('bulletList'),ol:e.isActive('orderedList'),quote:e.isActive('blockquote'),link:e.isActive('link')}:null});
  if(!editor)return null;
  const tool=(name:string,active:boolean|undefined,icon:ReactNode,run:()=>void)=><Button key={name} type="button" variant="ghost" size="sm" shape="square" active={!!active} aria-pressed={!!active}
    aria-label={name} title={name} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={run}>{icon}</Button>;
  const link=()=>{const url=href.trim();if(!url)editor.chain().focus().extendMarkRange('link').unsetLink().run();
    else{const full=/^[a-z]+:/i.test(url)?url:'https://'+url;if(!safeHref(full))return;editor.chain().focus().extendMarkRange('link').setLink({href:full}).run();}setLinking(false);};
  return <div className="flex flex-col gap-2"><span id={id+'-label'} className="font-semibold">{label}</span>
    <div className="rich-text-editor">
      <div className="rich-text-editor-toolbar" role="toolbar" aria-label="Marks for the text">
        {tool('Bold',on?.bold,<Bold/>,()=>editor.chain().focus().toggleBold().run())}
        {tool('Italic',on?.italic,<Italic/>,()=>editor.chain().focus().toggleItalic().run())}
        {tool('Heading',on?.heading,<Heading2/>,()=>editor.chain().focus().toggleHeading({level:2}).run())}
        <span className="rich-text-editor-sep" aria-hidden="true"/>
        {tool('List',on?.ul,<List/>,()=>editor.chain().focus().toggleBulletList().run())}
        {tool('Numbered list',on?.ol,<ListOrdered/>,()=>editor.chain().focus().toggleOrderedList().run())}
        {tool('Quote',on?.quote,<Quote/>,()=>editor.chain().focus().toggleBlockquote().run())}
        <span className="rich-text-editor-sep" aria-hidden="true"/>
        {tool('Link',on?.link||linking,<Link2/>,()=>{setHref(String(editor.getAttributes('link').href??''));setLinking(!linking);})}
        {addPicture&&tool('Picture',false,<ImagePlus/>,()=>picker.current?.click())}
      </div>
      {linking&&<div className="flex flex-wrap items-center gap-2 border-b border-base-200 bg-base-200 px-2 pb-2">
        <Input size="sm" className="min-w-0 flex-[1_1_14rem]" aria-label="Web address of the link" placeholder="https://" value={href} autoFocus onChange={e=>setHref(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();link();}if(e.key==='Escape')setLinking(false);}}/>
        <Button type="button" size="sm" color="primary" onClick={link}>{href.trim()?'Add link':'Take it out'}</Button><Button type="button" size="sm" variant="ghost" onClick={()=>setLinking(false)}>Close</Button></div>}
      <EditorContent editor={editor} className="rich-text-editor-content"/>
    </div>
    {addPicture&&<FileInput ref={picker} className="sr-only" tabIndex={-1} aria-hidden="true" accept="image/png,image/jpeg" multiple onChange={e=>{void put(editor,[...e.target.files??[]]);e.target.value='';}}/>}
    {hint&&<small id={id+'-hint'} className="text-sm text-muted">{hint}</small>}
    {long&&<p role="alert" className="m-0 text-sm text-error">The text is too long. Make it shorter.</p>}</div>;
}
