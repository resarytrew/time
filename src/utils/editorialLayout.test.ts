import { itemAt } from './array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline } from '../data/demoTimeline';
import { editorialLayout, splitEvenly } from './editorialLayout';

test('poster edits apply to the selected template without changing timeline data', () => {
  const timeline = createDemoTimeline();
  const before = structuredClone(timeline);
  const atlas = editorialLayout(timeline, 'atlas', {
    heading: 'Атлас',
    entries: {
      'story:st_sputnik': { title: 'Спутник', note: 'Примечание' },
      'story:st_mir': { hidden: true },
    },
    photos: { 'chapter:0': 'photo.jpg' },
    chapters: { 0: 'Начало' },
    captions: { 0: 'Фото' },
    chapterCount: 3,
  });
  assert.equal(atlas.heading, 'Атлас');
  assert.equal(itemAt(atlas.items, 0).name, 'Спутник');
  assert.equal(itemAt(atlas.items, 0).note, 'Примечание');
  assert.equal(
    atlas.items.some((s) => s.key === 'story:st_mir'),
    false,
  );
  assert.equal(itemAt(atlas.chapters, 0).image, 'photo.jpg');
  assert.equal(itemAt(atlas.chapters, 0).title, 'Начало');
  assert.equal(itemAt(atlas.chapters, 0).caption, 'Фото');
  assert.deepEqual(
    atlas.chapters.flatMap((ch) => ch.group),
    atlas.items,
  );
  assert.equal(editorialLayout(timeline, 'orbit', { photos: { cover: null } }).cover, undefined);
  assert.equal(editorialLayout(timeline, 'exhibition').items.length, timeline.stories.length);
  assert.deepEqual(timeline, before);
});

test('processes keep their full range and links even when showing only story start dates', () => {
  const timeline = createDemoTimeline();
  timeline.processes = [
    {
      id: 'p',
      title: 'Процесс',
      description: '',
      categoryId: 'c',
      startDate: { year: 12, era: 'BC' },
      endDate: { year: 2000, era: 'AD' },
    },
  ];
  timeline.stories = [{ ...itemAt(timeline.stories, 0), processId: 'p' }];
  const { items } = editorialLayout(timeline, 'exhibition', { startOnly: true });
  assert.equal(itemAt(items, 0).year, '12 до н.э.–2000');
  assert.match(itemAt(items, 1).label, /№ 1/);
  assert.equal(itemAt(items, 1).end, null);
  timeline.stories = [];
  for (const style of ['exhibition', 'atlas', 'orbit'] as const) {
    assert.equal(editorialLayout(timeline, style).range, '12 до н.э.—2000');
  }
});

test('long timelines split into balanced groups in the same order', () => {
  const data = Array.from({ length: 29 }, (_, i) => i);
  const groups = splitEvenly(data, Math.ceil(data.length / 14));
  assert.deepEqual(
    groups.map((g) => g.length),
    [10, 10, 9],
  );
  assert.deepEqual(groups.flat(), data);
  assert.deepEqual(splitEvenly([], 3), []);
});
