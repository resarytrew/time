import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Story } from '../types/timeline';
import { replaceStoryText } from './storyText';

const story: Story = { id: 'a', timelineId: 't', authorId: 'u', title: 'Санкт Петербург', intro: '', body: 'X. X. x.', startDate: { year: 1703, era: 'AD' }, endDate: null, sortKey: 1703, categoryId: '', tags: [], link: '', media: [] };

test('replace is literal, case sensitive, and only changes the requested field', () => {
  assert.deepEqual(replaceStoryText(story, 'body', 'X.', '$&'), { ...story, body: '$& $& x.' });
});

test('replace does not create empty titles or text that would be truncated at save', () => {
  assert.equal(replaceStoryText(story, 'title', story.title, ' '), story);
  assert.equal(replaceStoryText(story, 'title', story.title, 'я'.repeat(201)), story);
});
