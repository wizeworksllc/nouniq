import assert from 'node:assert/strict';
import test from 'node:test';
import {requestStages,sourceStages} from '../src/request-progress.ts';

test('people and connected systems read about the same events, each in their own words', () => {
  assert.deepEqual(Object.keys(requestStages).sort(), Object.keys(sourceStages).sort());
  assert.equal(sourceStages['run.started'], 'Request submitted');
});
