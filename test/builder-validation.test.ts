import assert from 'node:assert/strict';
import test from 'node:test';
import { validate, type Definition } from '../src/definition.ts';
import { checkDraft, plainIssue } from '../src/ui/builder-validation.ts';

const graph: Definition = {
  nodes: [
    { id: 'start', type: 'start' },
    { id: 'review', type: 'approval', assignee: 'former-manager', instructions: 'Review access', onReject: 'Declined' },
    { id: 'end', type: 'end', outcome: '' },
  ],
  edges: [{ from: 'start', to: 'review' }, { from: 'review', to: 'end' }],
};

test('builder identifies an ineligible owner and a separate incomplete step by identity', () => {
  const issues = checkDraft('Access', graph, [{ actor: 'former-manager', name: 'Sam', roles: ['provider'] }]);
  assert.deepEqual(issues, [
    { target: 'step', stepId: 'review', message: 'Choose a workspace manager for this step.' },
    { target: 'step', stepId: 'end', message: 'Supply 1–256 text characters for outcome' },
  ]);
  assert.throws(() => validate(graph), /end\.outcome/);
  assert.equal(validate(graph, { draft: true }).nodes.size, 3);
});

test('builder reports invalid connections when individual steps are valid', () => {
  const broken: Definition = { nodes: [{ id: 's', type: 'start' }, { id: 'e', type: 'end', outcome: 'Ready' }], edges: [] };
  assert.deepEqual(checkDraft('Access', broken, []), [{ target: 'graph', message: 'Connect the linear workflow' }]);
});

test('the editor says each problem in plain words and passes other texts through', () => {
  assert.equal(plainIssue('Choose a workspace provider for this step.'), 'Pick the person who does this.');
  assert.match(plainIssue('Supply 1–256 text characters for outcome'), /^Something is empty here\./);
  assert.equal(plainIssue('A text that nobody knows'), 'A text that nobody knows');
});
