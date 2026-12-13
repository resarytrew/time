import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankTimeline, createDemoTimeline } from '../../data/demoTimeline';
import { sanitizeImportedTimeline } from './importTimeline';

test('wrapped JSON retains the destination project identity and recalculates story dates', () => {
  const current = createBlankTimeline('owner', 'Author');
  const source = createDemoTimeline();
  const actual = source.stories[0].sortKey;
  source.stories[0].sortKey = -500;
  const imported = sanitizeImportedTimeline({ timeline: source }, current, 'editor');
  assert.ok(imported);
  assert.equal(imported.id, current.id);
  assert.equal(imported.ownerId, current.ownerId);
  assert.equal(imported.stories[0].authorId, 'editor');
  assert.equal(imported.stories[0].timelineId, current.id);
  assert.equal(imported.stories[0].sortKey, actual);
  assert.equal(current.stories.length, 0);
});

test('invalid dates, nonfinite zoom and excessive story counts are rejected', () => {
  const t = createDemoTimeline();
  for (const data of [
    { stories: [{ startDate: { year: 2021, month: 2, day: 29, era: 'AD' } }] },
    { look: { zoom: Infinity } },
    { stories: Array(501).fill(t.stories[0]) },
  ]) {
    assert.equal(sanitizeImportedTimeline({ ...t, ...data }, t, 'guest'), null);
  }
});
