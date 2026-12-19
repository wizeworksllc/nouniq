import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

test('the workspace uses SilicaUI for shared controls',()=>{
  const ui=new URL('../src/ui/',import.meta.url);
  const controls=new Set(['button','textarea','input','select','fieldset','table','progress','details','summary','kbd']);
  const custom:string[]=[];
  for(const name of readdirSync(ui).filter(name=>name.endsWith('.tsx'))){
    const source=ts.createSourceFile(name,readFileSync(new URL(name,ui),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    function visit(node:ts.Node){
      if(ts.isJsxOpeningElement(node)||ts.isJsxSelfClosingElement(node)){
        const tag=node.tagName.getText(source);
        // The minimap maps the top of a vertical track to the first node and
        // exposes each node's name through the native slider's aria-valuetext.
        const minimap=name==='workflow-canvas.tsx'&&tag==='input'&&
          node.attributes.properties.some(attr=>ts.isJsxAttribute(attr)&&attr.name.getText(source)==='type'&&
            attr.initializer&&ts.isStringLiteral(attr.initializer)&&attr.initializer.text==='range');
        if(controls.has(tag)&&!minimap){
          custom.push(name+' line '+(source.getLineAndCharacterOfPosition(node.getStart()).line+1)+' <'+tag+'>');
        }
      }
      ts.forEachChild(node,visit);
    }
    visit(source);
  }
  assert.deepEqual(custom,[],'Use the corresponding SilicaUI component for workspace controls');
});
