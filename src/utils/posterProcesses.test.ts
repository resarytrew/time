import { itemAt } from './array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlankTimeline } from '../data/demoTimeline';
import { yearDate, dateToDecimalYear } from '../domain/time/calendar';
import { createStory } from '../domain/timeline/timelineOperations';
import { posterRange, posterLanes, magazineLayout, posterWidth } from './posterLayout';
import { chronologyLayout, inset } from './chronologyLayout';
import { processKeys } from './posterProcesses';

const blank = createBlankTimeline('guest', 'Автор');
const war = {
  id: 'war',
  title: 'Северная война',
  categoryId: itemAt(blank.categories, 0).id,
  startDate: yearDate(1700),
  endDate: yearDate(1721),
  description: '',
};
const concurrent = { ...war, id: 'other', categoryId: '', startDate: yearDate(1701), endDate: yearDate(1714) };
const project = { ...blank, periods: [], stories: [], processes: [concurrent, war] };

test('process-only timelines retain categories, inclusive bounds and distinct keys in all PNG layouts', () => {
  const before = structuredClone(project);
  const range = posterRange([], project.processes);
  assert.equal(range.label, '1700–1721');
  assert.ok(range.start < 1700 && range.start + range.span >= 1722);
  const lanes = posterLanes(project);
  assert.deepEqual(
    lanes.map((l) => [l.id, itemAt(l.processes, 0).id, l.rows.length]),
    [
      [war.categoryId, war.id, 0],
      ['', concurrent.id, 0],
    ],
  );
  const axis = chronologyLayout(project);
  assert.equal(axis.last, 1721);
  assert.equal(itemAt(axis.processes, 0).from, axis.x(1700));
  assert.equal(itemAt(axis.processes, 0).to, axis.x(1722));
  assert.notEqual(itemAt(axis.processes, 0).row, itemAt(axis.processes, 1).row);
  assert.equal(axis.bands.length, 0);
  assert.deepEqual(
    [...processKeys(project.processes)],
    [
      ['war', '01'],
      ['other', '02'],
    ],
  );
  assert.deepEqual(
    magazineLayout(project).chapters.map((c) => c.range),
    ['1700–1721', '1701–1714'],
  );
  assert.deepEqual(project, before);
});

test('a named chapter preserves category labels, even on a process with no events', () => {
  const m = magazineLayout(project, { titles: { 0: 'Правление' } });
  assert.equal(itemAt(m.chapters, 0).title, 'Правление');
  assert.equal(itemAt(itemAt(m.chapters, 0).sections, 0).category, itemAt(blank.categories, 0).title);
  const events = Array.from({ length: 8 }, (_, i) =>
    createStory(project, String(i), 'guest', 'Событие', yearDate(1700 + i), war.categoryId),
  );
  const mixed = magazineLayout({ ...project, stories: events, processes: [] }, { titles: { 0: 'Глава' } });
  assert.deepEqual(
    itemAt(mixed.chapters, 0).sections.map((s) => s.category),
    [itemAt(blank.categories, 0).title, undefined],
  );
});

test('only explicit links group events, and each event appears once even across overlapping intervals', () => {
  const event = (id: string, year: number, parent?: string) =>
    createStory(project, id, 'guest', id, yearDate(year), '', parent);
  const stories = [
    event('peace', 1721, war.id),
    event('free', 1709),
    event('battle', 1709, war.id),
    event('other', 1709, concurrent.id),
  ];
  const t = { ...project, stories };
  const before = structuredClone(t);
  const lanes = posterLanes(t);
  assert.deepEqual(
    itemAt(lanes, 0).rows.flatMap((r) => r.cards.map((c) => c.story.id)),
    ['battle', 'peace'],
  );
  const axis = chronologyLayout(t);
  const markers = [...axis.lower, ...axis.upper].flatMap((c) => c.events);
  assert.deepEqual(markers.map((m) => m.story.id).sort(), stories.map((s) => s.id).sort());
  assert.ok(markers.every((m) => m.anchor === axis.x(m.story.sortKey)));
  const chapters = magazineLayout(t, { titles: { 0: 'Переименовано' }, images: { 0: 'blob:custom' } }).chapters;
  assert.equal(itemAt(chapters, 0).title, 'Переименовано');
  assert.deepEqual(itemAt(chapters, 0).photos, ['blob:custom']);
  assert.equal(itemAt(itemAt(chapters, 0).sections, 0).process?.id, war.id);
  assert.deepEqual(
    chapters.map((c) => c.stories.map((s) => s.id)),
    [['battle', 'peace'], ['other'], ['free']],
  );
  assert.deepEqual(t, before);
});

test('short and overlapping processes keep true dates and separate labels next to periods across eras', () => {
  const endDate = { ...yearDate(0), month: 2 };
  const processes = Array.from({ length: 6 }, (_, i) => ({
    ...war,
    id: 'p' + i,
    startDate: endDate,
    endDate,
    title: 'А'.repeat(160),
  }));
  const periods = [{ ...war, color: '#ff0000', startDate: yearDate(-10), endDate: yearDate(8) }];
  const axis = chronologyLayout({ ...project, periods, processes });
  assert.equal(axis.bands.length, 1);
  assert.equal(new Set(axis.processes.map((p) => p.row)).size, 6);
  for (const p of axis.processes) {
    assert.ok(p.labelX >= inset && p.labelX + p.width <= posterWidth - inset);
    assert.equal(p.from, axis.x(dateToDecimalYear(endDate)));
    assert.equal(p.to, axis.x(dateToDecimalYear({ ...endDate, month: 3 })));
  }
  assert.equal(posterRange([], processes).label, '1 до н.э.');
  const chapters = magazineLayout({ ...project, processes }).chapters;
  assert.equal(chapters.length, 4);
  assert.deepEqual(
    chapters.flatMap((c) => c.sections.map((s) => s.process)),
    processes,
  );
});
