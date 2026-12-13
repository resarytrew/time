import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyStoryTags, parseStoryTags } from './storyTags';

test('bulk tags deduplicate and remove ignoring case', () => {
  assert.deepEqual(parseStoryTags(' Флот, флот, XVIII век, , '), ['Флот', 'XVIII век']);
  assert.deepEqual(applyStoryTags(['Флот'], ['флот', 'Море'], false), ['Флот', 'Море']);
  assert.deepEqual(applyStoryTags(['Флот', 'Море'], ['флот'], true), ['Море']);
});

test('adding tags preserves existing tags when the limit is reached', () => {
  const tags = Array.from({ length: 15 }, (_, i) => `tag ${i}`);
  assert.deepEqual(applyStoryTags(tags, ['new'], false), tags);
});
