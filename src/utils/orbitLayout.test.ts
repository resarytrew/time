import { itemAt } from './array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline } from '../data/demoTimeline';
import { yearDate } from '../domain/time/calendar';
import { editorialLayout, type EditorialEdits } from './editorialLayout';
import { orbitLayout } from './orbitLayout';

function fixture() {
  const t = createDemoTimeline();
  t.title = 'Владимир Мономах. Жизнь и правление';
  t.isDemo = false;
  t.stories = Array.from({ length: 29 }, (_, i) => ({
    ...itemAt(t.stories, 0),
    id: 's' + i,
    startDate: yearDate(1053 + Math.floor((i * 72) / 28)),
    endDate: null,
  }));
  t.periods = [1053, 1066, 1078, 1094, 1113].map((year, i) => ({
    ...itemAt(t.periods, 0),
    id: 'p' + i,
    startDate: yearDate(year),
    endDate: yearDate(itemAt([1066, 1078, 1094, 1113, 1125], i)),
  }));
  t.processes = [1090, 1100].map((year, i) => ({
    id: 'h' + i,
    description: '',
    title: 'Походы',
    categoryId: itemAt(t.categories, 0).id,
    startDate: yearDate(year),
    endDate: yearDate(1110),
  }));
  return t;
}
function layout(t: ReturnType<typeof fixture>, edits: EditorialEdits = {}) {
  return orbitLayout(t, editorialLayout(t, 'orbit', edits), edits);
}
test('one dial carries every event and true calendar intervals including transition years', () => {
  const t = fixture();
  const m = layout(t);
  assert.equal(m.events.length, 29);
  assert.equal(m.ticks.length, 73);
  assert.equal(m.range, '1053–1125');
  assert.equal(m.outer.count, 1);
  assert.equal(m.inner.count, 2);
  assert.equal(itemAt(m.outer.arcs, 0).until, itemAt(m.outer.arcs, 1).from);
  assert.equal(itemAt(m.inner.arcs, 0).until, 1111);
  for (const e of m.events) {
    assert.equal(e.angle, m.ticks.find((tick) => tick.time === e.from)?.angle);
    assert.equal(e.showDate, false);
  }
  assert.ok(Math.abs(m.angle(1073) - m.angle(1063) - (m.angle(1063) - m.angle(1053))) < 1e-9);
});
test('orbit edits affect the dial, linked colours and legend but leave the project intact', () => {
  const t = fixture(),
    category = 'category:' + itemAt(t.categories, 0).id;
  itemAt(t.stories, 2).processId = 'h0';
  const before = structuredClone(t);
  const m = layout(t, {
    entries: {
      [category]: { title: 'Княжения' },
      'story:s0': { hidden: true },
      'story:s2': { title: 'Новая подпись', dates: { start: yearDate(1102), end: null } },
      'process:h0': { dates: { start: yearDate(1101), end: yearDate(1115) } },
      'period:p0': { title: 'Детство', dates: { start: yearDate(1050), end: yearDate(1066) } },
      'period:p4': { hidden: true },
    },
    inks: { [category]: '#ff1166', 'period:p0': '#34737f' },
  });
  assert.equal(m.start, 1050);
  assert.equal(m.outer.arcs.length, 4);
  assert.equal(itemAt(m.outer.arcs, 0).name, 'Детство');
  assert.equal(itemAt(m.outer.arcs, 0).color, '#34737f');
  assert.equal(itemAt(m.categories, 0).title, 'Княжения');
  assert.equal(itemAt(m.inner.arcs, 1).until, 1116);
  const event = m.events.find((e) => e.name === 'Новая подпись')!;
  assert.equal(event.color, '#ff1166');
  assert.equal(event.angle, m.angle(1102));
  assert.equal(m.events.length, 28);
  assert.deepEqual(t, before);
});
test('periods alone, same-day events, BCE, months and very long timelines', () => {
  const t = fixture();
  const original = itemAt(t.stories, 0);
  t.stories = [];
  t.processes = [];
  assert.equal(layout(t).empty, false);
  t.periods = [];
  assert.equal(layout(t).empty, true);
  t.stories = [0, 1].map((i) => ({ ...original, id: '' + i, startDate: { ...yearDate(0), month: 2, day: 2 } }));
  const one = layout(t);
  assert.equal(one.range, '1 до н.э.');
  assert.equal(one.ticks.length, 12);
  assert.equal(itemAt(one.events, 0).angle, itemAt(one.events, 1).angle);
  assert.ok(itemAt(one.events, 0).showDate);
  itemAt(t.stories, 1).startDate = yearDate(2);
  assert.deepEqual(
    layout(t).ticks.map((t) => t.label),
    ['1 до н.э.', '1', '2'],
  );
  itemAt(t.stories, 0).startDate = yearDate(-999999);
  assert.ok(layout(t).ticks.length < 250);
});
