import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editHistory, type EditHistory } from './editHistory';

test('undo and redo keep the latest view, while new edits discard redo', () => {
  let state: EditHistory<{ title: string; zoom: number }> = { past: [], current: { title: 'A', zoom: 1 }, future: [] };
  state = editHistory(state, { type: 'edit', update: (prev) => ({ ...prev, title: 'B' }) });
  state = editHistory(state, { type: 'view', update: (prev) => ({ ...prev, zoom: 20 }) });
  state = editHistory(state, { type: 'undo' });
  assert.deepEqual(state.current, { title: 'A', zoom: 20 });
  assert.deepEqual(editHistory(state, { type: 'redo' }).current, { title: 'B', zoom: 20 });
  state = editHistory(state, { type: 'edit', update: (prev) => ({ ...prev, title: 'C' }) });
  assert.equal(state.future.length, 0);
});

test('history is capped and reset when replacing the draft', () => {
  let state: EditHistory<number> = { past: [], current: 0, future: [] };
  for (let index = 0; index < 60; index++) state = editHistory(state, { type: 'edit', update: (n) => n + 1 });
  assert.equal(state.past.length, 50);
  assert.deepEqual(editHistory(state, { type: 'reset', value: 5 }), { past: [], current: 5, future: [] });
});
