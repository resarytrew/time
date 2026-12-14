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
    { stories: [{ ...t.stories[0], startDate: { year: 2021, month: 2, day: 29, era: 'AD' } }] },
    { look: { zoom: Infinity } },
    { stories: Array.from({ length: 501 }, (_, i) => ({ ...t.stories[0], id: 'e' + i })) },
  ]) {
    assert.equal(sanitizeImportedTimeline({ ...t, ...data }, t, 'guest'), null);
  }
});

test('runtime schema rejects invalid nested types, ranges, identities and unordered dates', () => {
  const t = createDemoTimeline();
  const s = t.stories[0];
  for (const patch of [
    { look: { viewMode: 'fake' } },
    { look: { zoom: 0 } },
    { settings: { showSearch: 1 } },
    { stories: [s, s] },
    { stories: [{ ...s, id: 'bad/id' }] },
    { stories: [{ ...s, media: [{ id: 'm', type: 'text' }] }] },
    { stories: [{ ...s, startDate: { year: 1, era: 'other' } }] },
    { stories: [{ ...s, endDate: { year: 12, era: 'AD' } }] },
    { categories: [null] },
    { periods: [{ ...t.periods[0], color: 123 }] },
  ]) {
    assert.equal(sanitizeImportedTimeline({ ...t, ...patch }, t, 'guest'), null);
  }
  const clean = sanitizeImportedTimeline({ ...t, extra: true, look: { ...t.look, extra: true } }, t, 'guest');
  assert.ok(clean && !('extra' in clean) && !('extra' in clean.look));
});
test('legacy negative year bounds migrate once and stale story coordinates are discarded', () => {
  const t = createDemoTimeline();
  const s = { ...t.stories[0], startDate: { year: 44, era: 'BC' }, endDate: null, sortKey: -44 };
  const loaded = sanitizeImportedTimeline({ ...t, timeSystem: undefined, startYear: -45, stories: [s] }, t, 'guest');
  assert.ok(loaded);
  assert.equal(loaded.startYear, -44);
  assert.equal(loaded.stories[0].sortKey, -43);
  assert.equal(sanitizeImportedTimeline(loaded, t, 'guest')?.startYear, -44);
});

test('500 well-formed events are accepted without truncation', () => {
  const t = createDemoTimeline();
  const stories = Array.from({ length: 500 }, (_, i) => ({ ...t.stories[0], id: 'e' + i }));
  assert.equal(sanitizeImportedTimeline({ ...t, stories }, t, 'guest')?.stories.length, 500);
});
