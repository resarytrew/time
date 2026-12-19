import { itemAt } from './array';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Story } from '../types/timeline';
import { groupCategoryStories, normalizeStoryGroup } from './storyGroups';

const makeStory = (id: string, categoryId: string): Story => ({
  id, categoryId, timelineId: 'timeline', authorId: 'author', title: id, intro: '', body: '',
  startDate: { year: 1709, era: 'AD' }, endDate: null, sortKey: 1709, tags: [], link: '', media: [],
});

test('groups only the selected events in the target category and supports removal', () => {
  const stories = [makeStory('a', 'history'), makeStory('b', 'history'), makeStory('c', 'other'), makeStory('d', 'history')];
  const grouped = groupCategoryStories(stories, 'history', new Set(['a', 'b', 'c']), '  Северная   война  ');
  assert.deepEqual(grouped.map((story) => story.groupName), ['Северная война', 'Северная война', undefined, undefined]);
  assert.equal(itemAt(grouped, 0).sortKey, itemAt(stories, 0).sortKey);
  const removed = groupCategoryStories(grouped, 'history', new Set(['a']), '');
  assert.equal(itemAt(removed, 0).groupName, '');
  assert.equal(itemAt(removed, 1).groupName, 'Северная война');
});

test('rejects non-string group names and caps their length', () => {
  assert.equal(normalizeStoryGroup(null), '');
  assert.equal(normalizeStoryGroup('а'.repeat(81)).length, 80);
});
