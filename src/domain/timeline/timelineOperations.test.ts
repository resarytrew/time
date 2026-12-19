import { itemAt } from '../../utils/array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline, createBlankTimeline } from '../../data/demoTimeline';
import { validateTimeline } from './timelineValidation';
import {
  addTimelineStories,
  updateTimelineStory,
  changeCategories,
  bulkStories,
  bulkTags,
  replaceTimelineText,
} from './timelineOperations';

test('story edits recompute sort keys, include end dates, protect identity and never mutate the baseline', () => {
  const timeline = createDemoTimeline();
  const story = itemAt(timeline.stories, 0);
  const original = structuredClone(timeline);
  const updated = updateTimelineStory(timeline, {
    ...story,
    startDate: { year: 44, era: 'BC' },
    endDate: { year: 2050, month: 12, era: 'AD' },
    sortKey: 9876,
    authorId: 'other',
    timelineId: 'other',
  });
  assert.equal(updated.startYear, -43);
  assert.equal(updated.endYear, 2051);
  assert.equal(itemAt(updated.stories, 0).sortKey, -43);
  assert.equal(itemAt(updated.stories, 0).timelineId, timeline.id);
  assert.equal(itemAt(updated.stories, 0).authorId, story.authorId);
  assert.deepEqual(timeline, original);
  assert.equal(updateTimelineStory(timeline, { ...story, id: 'missing' }), timeline);
  const invalid = updateTimelineStory(timeline, { ...story, endDate: { year: 1, era: 'AD' } });
  assert.equal(validateTimeline(invalid)?.story?.id, story.id);
});
test('batch creation, grouping, tags, text and deletion respect selection and existing bounds', () => {
  const t = createBlankTimeline('guest', 'Name');
  const s = {
    ...itemAt(createDemoTimeline().stories, 0),
    title: 'A',
    categoryId: itemAt(t.categories, 0).id,
    groupName: 'group',
    endDate: { year: 2100, era: 'AD' as const },
  };
  const added = addTimelineStories(t, [s, s, { ...s, id: 'second' }]);
  assert.equal(added.stories.length, 2);
  assert.equal(added.endYear, 2100);
  const moved = changeCategories(added, []);
  assert.equal(itemAt(moved.stories, 0).groupName, '');
  assert.equal(itemAt(moved.stories, 0).categoryId, '');
  const tagged = bulkTags(moved, ['second'], ['tag'], false);
  assert.equal(itemAt(tagged.stories, 0), itemAt(moved.stories, 0));
  assert.ok(itemAt(tagged.stories, 1).tags.includes('tag'));
  const edited = replaceTimelineText(tagged, ['second'], 'title', 'A', 'B');
  assert.deepEqual(
    edited.stories.map((s) => s.title),
    ['A', 'B'],
  );
  assert.deepEqual(
    bulkStories(edited, [s.id], null).stories.map((s) => s.title),
    ['B'],
  );
});
