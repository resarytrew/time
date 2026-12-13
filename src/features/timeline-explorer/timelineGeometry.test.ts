import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoTimeline } from '../../data/demoTimeline';
import { computeVisibleSpan } from '../../utils/timelineMath';
import { filterStories } from './filterStories';
import { getViewport, layoutTimeline, clampYear, panByPixels, zoomAt, zoomForRange } from './timelineGeometry';

test('category board clamps to project bounds while linear view follows the requested year', () => {
  const t = createDemoTimeline();
  t.look.zoom = 1;
  assert.equal(getViewport(t, 1000).centerYear, (t.startYear + t.endYear) / 2);
  t.look.zoom = 50;
  assert.equal(getViewport(t, 1000).viewStart, t.startYear);
  assert.equal(getViewport(t, 3000).viewEnd, t.endYear);
  t.look.layout = 'standard';
  assert.equal(getViewport(t, 1960).centerYear, 1960);
});

test('wheel zoom preserves the date under the cursor and drag uses visible width', () => {
  const span = computeVisibleSpan(100, 10);
  const next = zoomAt(1950, span, 100, 16, 0.75);
  assert.ok(Math.abs(next + computeVisibleSpan(100, 16) * 0.25 - (1950 + span * 0.25)) < 1e-9);
  assert.equal(panByPixels(1950, 200, 800, 40), 1940);
  assert.equal(clampYear(1900, 2000, 2010), 2005);
  assert.equal(clampYear(1900, 2000, 1800), 1895);
});

test('fit range selects the closest zoom that retains padding', () => {
  const zoom = zoomForRange(150, 1900, 1920);
  assert.ok(computeVisibleSpan(150, zoom) >= 24);
  assert.ok(computeVisibleSpan(150, zoom + 1) < 24);
  assert.equal(zoomForRange(150, 1900, 2050), 1);
});

test('2D and 3D positions can be computed without React or browser dimensions', () => {
  const t = createDemoTimeline();
  t.look.zoom = 1;
  t.look.layout = 'duration';
  const story = t.stories[0];
  const layout = () => layoutTimeline(t, t.stories, getViewport(t, story.sortKey), 960);
  const flat = layout();
  const card = flat.placed2D.find((item) => item.story.id === story.id);
  assert.ok(card);
  assert.ok(Math.abs(card.xPct - 50) < 1e-8);
  assert.ok(card.top < flat.height);
  assert.equal(flat.placed3D.length, 0);
  t.look.viewMode = '3d';
  const gallery = layout();
  assert.equal(gallery.placed2D.length, 0);
  assert.ok(gallery.placed3D.length > 1);
  for (const slide of gallery.placed3D) {
    assert.ok(Math.abs(slide.offsetX - (slide.translateX * 960) / 1120) < 1e-8);
    assert.equal(slide.rotation, -Math.sign(slide.translateX) * 26);
  }
});

test('filters combine text, tags and excluded categories without reordering the source', () => {
  const story = createDemoTimeline().stories[0];
  const stories = [
    { ...story, categoryId: 'one', tags: ['Tag'] },
    { ...story, categoryId: 'two', body: 'TAG' },
  ];
  assert.deepEqual(filterStories(stories, ['one'], ' tag '), [stories[1]]);
  assert.deepEqual(filterStories(stories, [], ' '), stories);
});
