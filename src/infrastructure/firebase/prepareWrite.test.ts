import { itemAt } from '../../utils/array';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBlankTimeline } from '../../data/demoTimeline';
import { yearDate } from '../../domain/time/calendar';
import { addTimelineStories, createStory } from '../../domain/timeline/timelineOperations';
import { validateTimeline } from '../../domain/timeline/timelineValidation';
import { decodeTimeline } from '../validation/timelineSchema';
import {
  sanitizeImportedTimeline,
  serializeTimeline,
} from '../../features/timeline-import-export/importTimeline';
import { prepareWrite } from './prepareWrite';

const actor = { uid: 'owner', displayName: 'Test', email: null };
const blank = createBlankTimeline(actor.uid, 'Test');
const base = addTimelineStories(
  blank,
  ['a', 'b', 'c'].map((id) => createStory(blank, id, actor.uid, id, yearDate(1990), '')),
);
test('the transaction and the history entry cover exactly the same two changed cards', () => {
  const baseline = prepareWrite({ timeline: base, actor, revision: null }).saved;
  const [a, , c] = baseline.stories;
  assert.ok(a && c);
  const timeline = { ...baseline, stories: [{ ...a, title: 'Changed' }, c] };
  const result = prepareWrite({ timeline, actor, baseline, revision: 1 });
  assert.equal(result.cardsOnly, true);
  assert.deepEqual(
    result.cards.map((c) => c.id),
    ['a', 'b'],
  );
  assert.deepEqual(result.history?.storyIds, ['a', 'b']);
  assert.equal(itemAt(result.cards, 1).story, undefined);
  assert.ok(itemAt(result.cards, 0).story?.textState);
  assert.equal(itemAt(baseline.stories, 0).title, 'a');
  assert.equal(
    prepareWrite({ timeline: { ...timeline, title: 'Other' }, actor, baseline, revision: 1 }).cardsOnly,
    false,
  );
});
test('invalid nested fields are rejected by validation, import and persistence', () => {
  for (const timeline of [
    { ...base, look: { ...base.look, zoom: 0 } },
    { ...base, stories: [{ ...itemAt(base.stories, 0), tags: ['first', 'x'.repeat(41)] }] },
    { ...base, stories: [{ ...itemAt(base.stories, 0), startDate: { ...yearDate(1900), month: 2, day: 29 } }] },
  ]) {
    assert.ok(validateTimeline(timeline));
    assert.equal(sanitizeImportedTimeline(JSON.parse(serializeTimeline(timeline)), base, actor.uid), null);
    assert.throws(() => decodeTimeline(timeline));
    assert.throws(() => prepareWrite({ timeline, actor, revision: null }));
  }
});
