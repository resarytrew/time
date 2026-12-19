import { itemAt } from './array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankTimeline, createDemoTimeline } from '../data/demoTimeline';
import { copyStory } from './copyStory';
import { cursorDate, placeCards, shiftStory } from './boardLayout';
import { parseEventLines } from './eventPaste';
import { buildAxisColumns, layoutStories2D, layoutStories3D } from './timelineMath';
import { dateToDecimalYear } from './dateUtils';

const demo = createDemoTimeline();

test('new projects open without stock events and with a working category', () => {
  const blank = createBlankTimeline('guest', 'Гость');
  assert.equal(blank.stories.length, 0);
  assert.equal(blank.periods.length, 0);
  assert.ok(blank.categories.length);
  assert.equal(blank.look.layout, 'categories');
});

test('pasted events accept two columns, full dates, years and BC dates', () => {
  const rows = parseEventLines('12 апреля 1961 — Старт\n\n1965-03-18\tВыход в космос\n44 до н.э. – Март\n1969;Луна');
  assert.equal(rows.length, 4);
  assert.equal(itemAt(rows, 1).number, 3);
  assert.equal(itemAt(rows, 1).title, 'Выход в космос');
  assert.equal(itemAt(rows, 2).date?.era, 'BC');
  assert.equal(itemAt(rows, 3).date?.month, null);
  assert.ok(rows.every((r) => !r.error));
});

test('paste reports malformed input instead of silently changing dates', () => {
  const invalid = parseEventLines('31.02.2026 — День\n29.02.1900 — День\n13.13.2020 — День\nНе дата\n2020 — ');
  assert.ok(invalid.every((r) => r.error));
  assert.equal(itemAt(parseEventLines('29.02.2000 — День'), 0).error, '');
});

test('packed rows stay in bounds and keep their date anchors for simultaneous events', () => {
  const events = Array.from({ length: 35 }, (_, i) => ({
    ...itemAt(demo.stories, 0),
    id: String(i),
    sortKey: i < 10 ? 0 : i > 20 ? 100 : 42,
  }));
  for (const width of [240, 400, 985, 1250, 2100]) {
    const cards = placeCards(events, 0, 100, width, 220, 18);
    assert.equal(cards.length, events.length);
    cards.forEach(({ story, anchor, left, row }, i) => {
      assert.equal(anchor, (story.sortKey / 100) * width);
      assert.ok(left >= 0 && left + 220 <= width + 0.01);
      const prev = cards[i - 1];
      if (prev?.row === row) assert.ok(left >= prev.left + 238 - 0.01);
    });
  }
});

test('moving a grouped event across tracks removes its group and preserves the time interval', () => {
  const event = { ...demo.stories.find((s) => s.id === 'st_mir')!, groupName: 'Группа' };
  const shifted = shiftStory(event, 3, 'other');
  assert.equal(shifted.startDate.year, 1989);
  assert.equal(shifted.endDate?.year, 2004);
  assert.equal(shifted.sortKey, dateToDecimalYear(shifted.startDate));
  assert.equal(shifted.groupName, '');
  assert.equal(event.startDate.year, 1986);
});

test('dense secondary layouts do not reuse occupied slots', () => {
  const events = Array.from({ length: 12 }, (_, i) => ({ ...itemAt(demo.stories, 0), id: String(i) }));
  const flat = layoutStories2D(events, demo.categories, 1950, 2030, 'standard', 'normal', '#fff');
  assert.equal(new Set(flat.map((s) => s.lane)).size, 12);
  const gallery = layoutStories3D(events, demo.categories, itemAt(events, 0).sortKey, 80, '#fff');
  assert.equal(new Set(gallery.map((s) => s.translateX)).size, gallery.length);
  assert.equal(gallery.filter((s) => s.translateX === 0).length, 1);
  assert.ok(buildAxisColumns(-1_000_000, 100_000).length < 24);
});

test('zoomed cursor rounds to a real calendar day and preserves precision', () => {
  const day = { year: 2024, month: 2, day: 29, era: 'AD' as const };
  assert.deepEqual(cursorDate(dateToDecimalYear(day), 0.6), day);
  assert.equal(cursorDate(2023 + 58 / 365, 0.6).day, 28);
  assert.deepEqual(cursorDate(-42.75, 10), { year: 44, month: 4, era: 'BC' });
  const event = demo.stories.find((s) => s.id === 'st_gagarin')!;
  const next = shiftStory(event, 1 / 12, event.categoryId, 3);
  assert.equal(next.startDate.month, 5);
  assert.equal(next.startDate.day, 12);
  assert.equal(next.startDate.hour, 9);
});

test('exact-fit cards stay on a single row with fractional spacing', () => {
  const width = 742;
  const gap = width * 0.022;
  const size = (width - gap * 3) / 4;
  const cards = placeCards(demo.stories.slice(0, 5), 1950, 100, width, size, gap);
  assert.deepEqual(cards.map(c=>c.row), [0, 0, 0, 0, 1]);
});

test('duplicating from a card preserves metadata but assigns independent IDs and editable fields', () => {
  const story = demo.stories.find(s => s.media.length)!;
  const copy = copyStory(story, 'new-author');
  assert.notEqual(copy.id, story.id);
  assert.equal(copy.authorId, 'new-author');
  assert.equal(copy.sortKey, story.sortKey);
  assert.notEqual(copy.startDate, story.startDate);
  assert.notEqual(copy.tags, story.tags);
  assert.equal(copy.media.length, story.media.length);
  assert.notEqual(itemAt(copy.media, 0).id, itemAt(story.media, 0).id);
  assert.equal(itemAt(copy.media, 0).url, itemAt(story.media, 0).url);
  assert.match(copy.title, /копия/);
});
