import { itemAt } from './array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline } from '../data/demoTimeline';
import { chronologyLayout, chronologyYears, inset } from './chronologyLayout';
import { posterWidth } from './posterLayout';
import { yearDate } from '../domain/time/calendar';

const demo = createDemoTimeline();
const story = (year: number, index: number) => ({
  ...itemAt(demo.stories, 0),
  id: String(index),
  startDate: yearDate(year),
  sortKey: year,
  endDate: null,
});
const period = (start: number, end: number) => ({
  ...itemAt(demo.periods, 0),
  startDate: yearDate(start),
  endDate: yearDate(end),
});

test('central ruler preserves actual anchors and gives adjacent reigns a common boundary', () => {
  const years = [1462, 1463, 1471, 1472, 1478, 1480, 1485, 1492, 1497, 1505, 1510, 1514, 1521, 1533];
  const stories = years.map(story).reverse();
  const axis = chronologyLayout({ ...demo, stories, periods: [period(1505, 1533), period(1462, 1505)] });
  assert.equal(axis.upper.length, 7);
  assert.equal(axis.lower.length, 7);
  assert.equal(axis.start, 1462);
  assert.equal(axis.last, 1533);
  assert.equal(itemAt(axis.bands, 0).right, itemAt(axis.bands, 1).left);
  assert.equal(itemAt(axis.bands, 1).left, axis.x(1505));
  assert.deepEqual(
    axis.bands.map((b) => b.row),
    [0, 0],
  );
  assert.equal(itemAt(stories, 0).sortKey, 1533);
  for (const [side, columns] of [axis.upper, axis.lower].entries()) {
    columns.forEach(({ center, width, events }, i) => {
      const year = itemAt(years, i * 2 + side);
      assert.equal(itemAt(events, 0).story.sortKey, year);
      assert.equal(itemAt(events, 0).anchor, inset + ((year - 1462) / 71) * (posterWidth - 2 * inset));
      if (i) assert.ok(center - itemAt(columns, i - 1).center >= width);
    });
  }
});
test('single, crowded, identical and uncategorized events remain visible without periods', () => {
  assert.throws(() => chronologyLayout({ ...demo, stories: [] }), /Сначала/);
  for (const n of [1, 2, 9, 13, 14, 15, 27, 42]) {
    const stories = Array.from({ length: n }, (_, i) => ({
      ...story(i < 8 ? 2020 : 2021 + i, i),
      categoryId: '',
      media: [],
    }));
    const axis = chronologyLayout({ ...demo, stories, periods: [] });
    assert.equal(axis.bands.length, 0);
    const events = [...axis.upper, ...axis.lower].flatMap((c) => c.events);
    assert.deepEqual(events.map((e) => e.story.id).sort(), stories.map((s) => s.id).sort());
    assert.ok(events.every((e) => Number.isFinite(e.anchor) && e.anchor >= inset && e.anchor <= posterWidth - inset));
  }
});
test('the scale spans intervals and periods, handles overlapping bands and BCE', () => {
  const axis = chronologyLayout({
    ...demo,
    stories: [{ ...story(-5, 1), endDate: yearDate(20) }],
    periods: [period(-9, 6), period(2, 10)],
  });
  assert.equal(axis.start, -9);
  assert.equal(axis.last, 20);
  assert.notEqual(itemAt(axis.bands, 0).row, itemAt(axis.bands, 1).row);
  assert.equal(chronologyYears(-9, 0), '10–1 до н.э.');
  assert.equal(chronologyYears(0, 1), '1 до н.э.–1');
  assert.equal(chronologyYears(1971, 1971.3), '1971');
});
