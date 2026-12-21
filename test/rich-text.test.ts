import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fileRefs,parseRich,plainRich,writeRich,type Block} from '../src/rich-text.ts';

const id='3f2a9c1d-0000-4000-8000-000000000001';

test('the format reads headings, lists, quotes, marks, links and pictures',()=>{
  const blocks=parseRich('## What broke\n\nThe **screen** is _dark_ since [today](https://example.com/a).\nSecond line\n\n- one\n- two\n\n1. first\n2. second\n\n> They said so\n\n![screen.png](file:'+id+')');
  assert.deepEqual(blocks.map(b=>b.t),['h','p','ul','ol','quote','img']);
  assert.deepEqual(blocks[0],{t:'h',level:2,c:[{t:'text',v:'What broke'}]});
  assert.deepEqual(blocks[1],{t:'p',c:[{t:'text',v:'The '},{t:'b',c:[{t:'text',v:'screen'}]},{t:'text',v:' is '},{t:'i',c:[{t:'text',v:'dark'}]},
    {t:'text',v:' since '},{t:'a',href:'https://example.com/a',c:[{t:'text',v:'today'}]},{t:'text',v:'.'},{t:'br'},{t:'text',v:'Second line'}]});
  assert.deepEqual(blocks[5],{t:'img',name:'screen.png',id});
  assert.deepEqual(fileRefs('x\n\n![a](file:'+id+')'),[id]);
});

test('no HTML and no unsafe links get a meaning',()=>{
  const [p]=parseRich('<img src=x onerror=alert(1)> [click](javascript:alert(1)) [mail](mailto:a@b.c)');
  assert.equal(p.t,'p');
  const nodes=(p as Extract<Block,{t:'p'}>).c;
  assert.equal(nodes[0].t,'text');
  assert.ok((nodes[0] as {v:string}).v.startsWith('<img src=x onerror=alert(1)> [click](javascript:alert(1))'));
  assert.deepEqual(nodes.at(-1),{t:'a',href:'mailto:a@b.c',c:[{t:'text',v:'mail'}]});
});

test('words with marks in them come back the same after writing',()=>{
  for(const text of ['A file_name_here stays plain.','Price: 2 * 3 = 6 and [not a link]','# not a heading','- not a list','1. not a list','> not a quote','snake_case and **bold** _italic_'])
    assert.equal(plainRich(writeRich([{t:'p',c:[{t:'text',v:text}]}])),text,text);
  const blocks:Block[]=[{t:'h',level:3,c:[{t:'text',v:'Steps'}]},{t:'ol',items:[[{t:'b',c:[{t:'text',v:'Open'}]},{t:'text',v:' it'}],[{t:'text',v:'Close it'}]]},
    {t:'p',c:[{t:'i',c:[{t:'text',v:'Thanks '}]},{t:'text',v:'team'}]},{t:'img',id,name:'a ] b.png'}];
  assert.deepEqual(parseRich(writeRich(blocks)),[blocks[0],blocks[1],{t:'p',c:[{t:'i',c:[{t:'text',v:'Thanks'}]},{t:'text',v:' team'}]},blocks[3]]);
});

test('plain words keep their lines and name the pictures',()=>{
  assert.equal(plainRich('## Hi\n\nOne\nTwo\n\n- a\n\n![shot.png](file:'+id+')'),'Hi\n\nOne\nTwo\n\n- a\n\n[Picture: shot.png]');
  assert.equal(plainRich('Old text from before.\nWith a second line.'),'Old text from before.\nWith a second line.');
});
