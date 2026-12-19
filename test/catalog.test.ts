import test from 'node:test';
import assert from 'node:assert/strict';
import { findServices } from '../src/catalog.ts';
import { validate } from '../src/definition.ts';

const hardware = { definition: 'Équipement', summary: 'Deliver equipment to your desk.', searchPhrases: 'replacement laptop\nexternal monitor' };
const repairs = { definition: 'Fix a device', summary: 'Repair a damaged device.', searchPhrases: 'laptop repair' };
const named = { definition: 'Laptop', summary: '', searchPhrases: '' };

test('discovery ranks exact titles, explains phrase matches and keeps ambiguous choices visible', () => {
  const catalog = [hardware, repairs, named];
  assert.deepEqual(findServices(catalog,'laptop').map(m => m.service),[named,hardware,repairs]);
  assert.deepEqual(findServices(catalog,'I need an external monitor').map(m => m.phrase),['external monitor']);
  for (const query of ['équip', 'Equipement', 'deliver to my desk']) {
    assert.equal(findServices(catalog,query)[0].service,hardware);
  }
  assert.deepEqual(findServices(catalog,' ').map(m=>m.service),catalog);
  for (const query of ['🧩', 'gardening']) assert.deepEqual(findServices(catalog,query),[]);
});

test('catalog settings validate during publication while older definitions still work', () => {
  const graph = (settings: object) => ({nodes:[{id:'begin',type:'start',...settings},{id:'end',type:'end',outcome:'Done'}],edges:[{from:'begin',to:'end'}]});
  for (const settings of [{},{summary:'', searchPhrases:''},{summary:hardware.summary,searchPhrases:hardware.searchPhrases}])
    validate(graph(settings));
  for (const settings of [{summary:5},{summary:'a'.repeat(241)},{searchPhrases:['laptop']},
    {searchPhrases:'x\n'.repeat(10)},{searchPhrases:'x'.repeat(81)},{searchPhrases:'nul\0'},{searchPhrase:'typo'}])
    assert.throws(()=>validate(graph(settings)));
});
