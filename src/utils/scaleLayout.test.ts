import { itemAt } from './array';
import { verticalScaleLayout } from './verticalScaleLayout';
import { parseSmartDateInput } from './dateUtils';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline } from '../data/demoTimeline';
import { dateToDecimalYear, yearDate } from '../domain/time/calendar';
import { processEnd } from '../domain/timeline/processes';
import { packedCenters } from './posterIntervals';
import {
  verticalTracks,
  eventColumns,
  eventRows,
  ruler,
  scaleDates,
  scaleLayout,
  scaleRows,
  spanTracks,
} from './scaleLayout';

test('modernism uses the same narrow strip for successive spans, preserving overlapping and short ranges', () => {
  const t = createDemoTimeline();
  t.periods = [];
  t.processes = [
    process('a', 1066, 1069),
    process('b', 1070, 1071),
    process('c', 1070, 1075),
    process('d', 1076, 1076),
  ];
  const spans = scaleLayout(t).spans;
  const layout = verticalTracks(spans);
  assert.deepEqual(
    layout.items.map((s) => s.track),
    [0, 0, 1, 0],
  );
  assert.equal(verticalTracks(spans, 12).count, 4);
  assert.equal(itemAt(layout.items, 0).span.until, 1070);
  assert.equal(itemAt(layout.items, 1).span.from, 1070);
  assert.equal(verticalTracks([]).count, 0);
});

test('equal dates stay together and dense captions split before the ticks would need moving', () => {
  const timeline = createDemoTimeline();
  const years = [1061, 1067, 1072, 1072, 1075, 1077, 1078, 1080];
  timeline.stories = years.map((year, i) => ({
    ...itemAt(timeline.stories, i),
    startDate: yearDate(year),
    endDate: null,
  }));
  const m = scaleLayout(timeline);
  for (const limit of [3, 4, 6, 8]) {
    const rows = eventRows(m, limit, 1416, 337);
    assert.deepEqual(
      rows.flatMap((r) => r.events),
      m.events,
    );
    const cols = rows.flatMap(eventColumns);
    assert.deepEqual(
      cols.map((c) => c.label),
      [...new Set(years)].map(String),
    );
    assert.equal(itemAt(cols, 2).indices.length, 2);
    for (const row of rows) {
      assert.ok(row.events.length <= limit);
      const groups = eventColumns(row);
      const span = groups.at(-1)!.from - itemAt(groups, 0).from;
      groups.forEach((c, i) => {
        if (i >= 2) assert.ok((c.from - itemAt(groups, i - 2).from) * 1416 >= 337 * span);
      });
    }
  }
  timeline.stories = Array.from({ length: 11 }, () => itemAt(timeline.stories, 0));
  assert.deepEqual(
    eventRows(scaleLayout(timeline), 4, 1416, 337).map((r) => r.events.length),
    [4, 4, 3],
  );
  timeline.stories[1] = { ...itemAt(timeline.stories, 0), startDate: { ...yearDate(1061), month: 1 } };
  assert.equal(eventColumns(scaleLayout(timeline)).length, 3);
  assert.ok(eventRows(scaleLayout(timeline), 8, 1416, 337).every((r) => eventColumns(r).length <= 2));
  assert.equal(eventColumns(scaleLayout(timeline, { yearsOnly: true })).length, 1);
});

test('vertical caption packing keeps date order, minimum separation and both edge margins', () => {
  const sizes = [90, 115, 98, 67, 50];
  const centers = packedCenters([0, 0, 9, 272, 499], sizes, 500);
  assert.equal(itemAt(centers, 0), 45);
  assert.equal(centers.at(-1), 475);
  centers.slice(1).forEach((c, i) => assert.ok(c - itemAt(centers, i) >= (itemAt(sizes, i) + itemAt(sizes, i + 1)) / 2));
  assert.deepEqual(packedCenters([], [], 40), []);
});

test('dates edited for export move the bar but leave the source untouched', () => {
  const t = createDemoTimeline();
  t.processes = [process('a', 1961, 1965)];
  const dates = scaleDates('12.04.1961', '1964', true);
  assert.ok(dates);
  const m = scaleLayout(t, { entries: { 'process:a': { dates } } });
  const [row] = scaleRows(m, 16);
  assert.ok(row);
  const axis = ruler(row, 1400);
  const [bar] = spanTracks(m.processes, row, axis);
  assert.ok(bar);
  assert.equal(bar.left, axis.at(dateToDecimalYear(dates.start)));
  assert.equal(bar.right, axis.at(1965));
  assert.equal(itemAt(t.processes, 0).endDate.year, 1965);
  assert.equal(scaleDates('1980', '1979', true), null);
  assert.equal(scaleDates('31.02.2020', '', false), null);
  assert.equal(scaleDates('1961', '', true), null);
  assert.ok(scaleDates('44 до н.э.', '', false));
});

function process(id: string, start: number, end: number) {
  return {
    id,
    title: id,
    description: '',
    categoryId: '',
    startDate: yearDate(start),
    endDate: yearDate(end),
  };
}
test('dates, bar edges and event markers use a single linear calendar', () => {
  const t = createDemoTimeline();
  t.processes = [process('a', 1961, 1965), process('b', 1971, 1998)];
  const m = scaleLayout(t);
  const [row] = scaleRows(m, 16);
  assert.ok(row);
  const axis = ruler(row, 1400);
  assert.equal(axis.at(1957), 0);
  assert.equal(axis.at(2027), 1400);
  const [first, second, third, a, b] = spanTracks(m.spans, row, axis);
  assert.ok(first && second && third && a && b);
  assert.equal(first.left, 0);
  assert.equal(first.right, second.left);
  assert.equal(third.left, 820);
  assert.equal(a.left, 80);
  assert.equal(a.right, 180);
  assert.equal(b.left, 280);
  assert.equal(b.right, 840);
  assert.equal(axis.ticks.length, 70);
  assert.ok(axis.at(itemAt(m.events, 0).from) > 0 && axis.at(itemAt(m.events, 0).from) < 20);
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
  assert.ok(row);
  const axis = ruler(row, 1200);
  const [a, b] = spanTracks(m.spans, row, axis);
  assert.ok(a && b);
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
  assert.equal(itemAt(m.periods, 0).name, 'Период');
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
  assert.ok(row);
  const axis = ruler(row, 1400);
  const [, narrow] = spanTracks(m.spans, row, axis);
  assert.ok(narrow);
  assert.ok(axis.ticks.length < 160);
  assert.ok(narrow.right - narrow.left < 1);
  assert.ok(narrow.room > 100);
  t.processes = [];
  t.stories = Array.from({ length: 10 }, () => itemAt(t.stories, 0));
  for (const r of scaleRows(scaleLayout(t), 4)) {
    assert.equal(r.end - r.start, 1);
    assert.equal(ruler(r, 1600).ticks.length, 12);
  }
});

test('named months preserve the sign and partial dates retain the clock', () => {
  for (const input of ['15 марта -44', 'March 15th -44', 'март -44'])
    assert.equal(parseSmartDateInput(input)?.era, 'BC');
  assert.equal(parseSmartDateInput('15 марта -44 н.э.'), null);
  const t = createDemoTimeline();
  for (const month of [undefined, 3]) {
    const startDate = { ...yearDate(2000), month, hour: 12, minute: 30 };
    t.stories = [{ ...itemAt(t.stories, 0), startDate, endDate: null }];
    const { startText, endText } = itemAt(scaleLayout(t).events, 0);
    const date = scaleDates(startText, endText, false)?.start;
    assert.equal(date?.month ?? undefined, month);
    assert.equal(date?.hour, 12);
    assert.equal(date?.minute, 30);
  }
});
test('vertical layout fits simultaneous captions, a narrow interval and an empty event column', () => {
  const t = createDemoTimeline();
  t.periods = [];
  t.processes = [process('short', 1000, 1000), process('wide', 1001, 2000)];
  t.stories = t.stories
    .slice(0, 2)
    .map((s) => ({ ...s, title: 'Long heading '.repeat(14), startDate: yearDate(1200), endDate: null }));
  const layout = () =>
    verticalScaleLayout(
      scaleLayout(t),
      'Headline '.repeat(15),
      false,
      (text, width, size) => ({ height: Math.ceil((text.length * size * 0.6) / width) * size }),
      (word, size) => word.length * size * 0.6,
    );
  const full = layout();
  assert.equal(full.rows.length, 1);
  const [first, second] = itemAt(full.rows, 0).notes;
  assert.ok(first && second);
  assert.ok(first.y + first.caption.height < second.y);
  assert.ok(second.y + second.caption.height < full.h);
  assert.equal(itemAt(full.keys, 0).number, itemAt(full.bars, 0).number);
  t.stories = [];
  const empty = layout();
  assert.equal(empty.rows.length, 0);
  assert.ok(empty.w < full.w && empty.keyY < empty.h);
  assert.ok(empty.labels.every((label, i) => !i || label.center > itemAt(empty.labels, i - 1).center));
});
