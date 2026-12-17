import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline } from '../data/demoTimeline';
import { dateToDecimalYear, yearDate } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { ruler, scaleDates, scaleLayout, scaleRows, spanTracks } from './scaleLayout';

test('dates edited for export move the bar but leave the source untouched', () => {
  const t = createDemoTimeline();
  t.processes = [process('a', 1961, 1965)];
  const dates = scaleDates('12.04.1961', '1964', true);
  assert.ok(dates);
  const m = scaleLayout(t, { entries: { 'process:a': { dates } } });
  const [row] = scaleRows(m, 16);
  const axis = ruler(row, 1400);
  const [bar] = spanTracks(m.processes, row, axis);
  assert.equal(bar.left, axis.at(dateToDecimalYear(dates.start)));
  assert.equal(bar.right, axis.at(1965));
  assert.equal(t.processes[0].endDate.year, 1965);
  assert.equal(scaleDates('1980', '1979', true), null);
  assert.equal(scaleDates('31.02.2020', '', false), null);
  assert.equal(scaleDates('1961', '', true), null);
  assert.ok(scaleDates('44 до н.э.', '', false));
});

function process(id: string, start: number, end: number) {
  return { id, title: id, description: '', categoryId: '', startDate: yearDate(start), endDate: yearDate(end) };
}
test('dates, bar edges and event markers use a single linear calendar', () => {
  const t = createDemoTimeline();
  t.processes = [process('a', 1961, 1965), process('b', 1971, 1998)];
  const m = scaleLayout(t);
  const [row] = scaleRows(m, 16);
  const axis = ruler(row, 1400);
  assert.equal(axis.at(1957), 0);
  assert.equal(axis.at(2027), 1400);
  const [first, second, third, a, b] = spanTracks(m.spans, row, axis);
  assert.equal(first.left, 0);
  assert.equal(first.right, second.left);
  assert.equal(third.left, 820);
  assert.equal(a.left, 80);
  assert.equal(a.right, 180);
  assert.equal(b.left, 280);
  assert.equal(b.right, 840);
  assert.equal(axis.ticks.length, 70);
  assert.ok(axis.at(m.events[0].from) > 0 && axis.at(m.events[0].from) < 20);
});
test('intervals crossing several rows are clipped to each visible segment, including rows with no related events', () => {
  const t = createDemoTimeline();
  t.processes = [process('long', 1955, 2032)];
  const m = scaleLayout(t);
  const rows = scaleRows(m, 4);
  assert.deepEqual(
    rows.flatMap((r) => r.events),
    m.events,
  );
  rows.forEach((row, i) => {
    const axis = ruler(row, 1500);
    const segment = spanTracks(m.spans, row, axis).find((s) => s.key === 'process:long')!;
    assert.equal(segment.left, 0);
    assert.equal(segment.right, 1500);
    assert.equal(segment.title.startsWith('←'), i > 0);
    assert.equal(segment.title.endsWith('→'), i < rows.length - 1);
    for (const e of row.events) assert.ok(axis.at(e.from) >= 0 && axis.at(e.from) < 1500);
  });
});
test('only periods or overlapping processes without stories, BC years and partial date bounds', () => {
  const t = createDemoTimeline();
  t.stories = [];
  assert.equal(scaleLayout(t).empty, false);
  t.periods = [];
  const partial = { ...process('a', -2, 1), endDate: { ...yearDate(1), month: 2 } };
  t.processes = [partial, process('b', 0, 1)];
  const m = scaleLayout(t);
  const [row] = scaleRows(m, 4);
  const axis = ruler(row, 1200);
  const [a, b] = spanTracks(m.spans, row, axis);
  assert.equal(a.left, axis.at(dateToDecimalYear(partial.startDate)));
  assert.equal(a.right, axis.at(processEnd(partial.endDate)));
  assert.notEqual(a.track, b.track);
  assert.ok(axis.ticks.some((t) => t.label === '1 до н.э.'));
  assert.ok(axis.ticks.every((t) => t.label !== '0'));
  assert.equal(m.range, '3 до н.э.–1');
});
test('poster overrides never change the project and an empty selection is detectable', () => {
  const t = createDemoTimeline();
  const before = structuredClone(t);
  const entries = { 'period:per_dawn': { title: 'Период' }, 'story:st_sputnik': { hidden: true } };
  const m = scaleLayout(t, { entries, heading: 'Тест', photos: { cover: null } });
  assert.equal(m.cover, undefined);
  assert.equal(m.periods[0].name, 'Период');
  assert.equal(m.events.length, t.stories.length - 1);
  assert.deepEqual(t, before);
  const all = [...m.stories, ...m.spans];
  assert.ok(scaleLayout(t, { entries: Object.fromEntries(all.map((e) => [e.key, { hidden: true }])) }).empty);
});
test('dense dates and very long scales keep ticks bounded without stretching short processes', () => {
  const t = createDemoTimeline();
  t.periods = [];
  t.processes = [process('all', -999999, 100000), process('short', 1997, 1997)];
  const m = scaleLayout(t);
  const [row] = scaleRows(m, 100);
  const axis = ruler(row, 1400);
  const [, narrow] = spanTracks(m.spans, row, axis);
  assert.ok(axis.ticks.length < 160);
  assert.ok(narrow.right - narrow.left < 1);
  assert.ok(narrow.room > 100);
  t.processes = [];
  t.stories = Array.from({ length: 10 }, () => t.stories[0]);
  for (const r of scaleRows(scaleLayout(t), 4)) {
    assert.equal(r.end - r.start, 1);
    assert.equal(ruler(r, 1600).ticks.length, 12);
  }
});
