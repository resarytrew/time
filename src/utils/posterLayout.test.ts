import { itemAt } from './array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline } from '../data/demoTimeline';
import { dateToDecimalYear } from '../domain/time/calendar';
import {
  magazineLayout,
  posterChapters,
  posterDate,
  posterDimensions,
  posterLanes,
  posterRange,
  trackWidth,
} from './posterLayout';

const demo = createDemoTimeline();
const ids = demo.stories.map((s) => s.id);
const moon = demo.stories.find((s) => s.id === 'st_apollo11')!;

test('magazine edits affect only the selected slots and preserve all draft data and chapter membership', () => {
  const before = structuredClone(demo);
  const original = magazineLayout(demo);
  const edited = magazineLayout(demo, {
    titles: { 0: '  Старт  ', 1: ' ', 3: 'Будущее' },
    images: { cover: 'blob:banner', 0: 'blob:first', 2: null, 3: '/space/hubble.webp' },
  });
  assert.deepEqual(edited.covers, ['blob:banner']);
  assert.deepEqual(
    edited.chapters.map((c) => c.title),
    ['Старт', 'Луна и планеты', 'Жизнь на орбите', 'Будущее'],
  );
  assert.deepEqual(
    edited.chapters.map((c) => c.photos),
    [['blob:first'], itemAt(original.chapters, 1).photos, [], ['/space/hubble.webp']],
  );
  assert.deepEqual(
    edited.chapters.map((c) => c.stories),
    original.chapters.map((c) => c.stories),
  );
  assert.deepEqual(magazineLayout(demo, { images: { cover: undefined } }), original);
  assert.deepEqual(demo, before);
});

test('cover and chapter images are independent even without project media', () => {
  const project = { ...demo, isDemo: false, introImage: '', stories: [{ ...moon, media: [] }] };
  const edited = magazineLayout(project, { images: { cover: null, 0: 'blob:moon' }, titles: { 0: 'Первые шаги' } });
  assert.deepEqual(edited.covers, []);
  assert.equal(edited.chapters.length, 1);
  assert.deepEqual(itemAt(edited.chapters, 0).photos, ['blob:moon']);
  assert.equal(itemAt(edited.chapters, 0).title, 'Первые шаги');
  const onlyCover = magazineLayout(project, { images: { cover: 'blob:my-cover' } });
  assert.deepEqual(onlyCover.covers, ['blob:my-cover']);
  assert.deepEqual(itemAt(onlyCover.chapters, 0).photos, []);
});

test('poster uses dates in the draft including interval ends instead of the editor range', () => {
  const { start, span, label } = posterRange(demo.stories);
  assert.equal(label, '1957–2021');
  assert.ok(start + span < 2030);
  assert.throws(() => posterRange([]), /добавьте события/);
  const old = { year: 44, era: 'BC' as const };
  const story = { ...moon, startDate: old, sortKey: dateToDecimalYear(old), endDate: { year: 20, era: 'AD' as const } };
  assert.equal(posterRange([story]).label, '44 до н.э.–20');
  assert.equal(posterDate(story, 'auto'), '44 до н.э. – 20');
  assert.equal(posterRange([{ ...story, endDate: null }]).label, '44 до н.э.');
});

test('same-month ranges are compact only for full dates and preserve explicit formats', () => {
  assert.equal(posterDate(moon, 'auto'), '20–24 июля 1969');
  assert.equal(posterDate(moon, 'dd.MM.yyyy'), '20.07.1969 – 24.07.1969');
  assert.equal(posterDate(moon, 'yyyy'), '1969');
  assert.equal(
    posterDate({ ...moon, endDate: { ...moon.endDate!, formatOverride: 'yyyy' } }, 'auto'),
    '20 июля 1969 – 1969',
  );
});

test('classic keeps every dot on its date and all demo cards in four lanes', () => {
  const lanes = posterLanes({ ...demo, endYear: 2060 });
  assert.deepEqual(
    lanes.map((l) => l.rows.length),
    [1, 1, 1, 1],
  );
  const { start, span } = posterRange(demo.stories);
  const cards = lanes.flatMap((l) => l.rows.flatMap((r) => r.cards));
  assert.deepEqual(cards.map((c) => c.story.id).sort(), [...ids].sort());
  for (const { story, anchor } of cards) assert.equal(anchor, ((story.sortKey - start) / span) * trackWidth);
  assert.deepEqual(
    demo.stories.map((s) => s.id),
    ids,
  );
});

test('dense and simultaneous events never overlap or disappear, including missing categories', () => {
  const stories = Array.from({ length: 33 }, (_, i) => ({
    ...moon,
    id: String(i),
    categoryId: 'missing',
    sortKey: i < 10 ? 1969 : 1969 + i / 12,
    endDate: null,
    media: [],
  }));
  const [lane] = posterLanes({ ...demo, stories });
  assert.ok(lane);
  assert.equal(lane.title, 'Без категории');
  assert.deepEqual(
    lane.rows.flatMap((r) => r.cards.map((c) => c.story.id)),
    stories.map((s) => s.id),
  );
  for (const { cards, width } of lane.rows) {
    cards.forEach((card, i) => {
      assert.ok(card.left >= 0 && card.left + width <= trackWidth + 1e-6);
      if (i) {
        assert.ok(card.left >= itemAt(cards, i - 1).left + width + 17.99);
        assert.ok(card.anchor - itemAt(cards, i - 1).anchor >= 18);
      }
    });
  }
});

test('magazine presents all events from the current draft once in chronological order', () => {
  const columns = posterChapters(demo);
  assert.deepEqual(
    columns.map((c) => c.range),
    ['1957–1965', '1969–1981', '1986–1998', '2012–2021'],
  );
  assert.deepEqual(
    columns.map((c) => c.title),
    ['Первые полёты', 'Луна и планеты', 'Жизнь на орбите', 'Новые горизонты'],
  );
  assert.equal(itemAt(itemAt(columns, 3).photos, 0), '/space/webb.webp');
  for (const n of [1, 2, 3, 5, 14]) {
    const stories = demo.stories.slice(0, n).map((s) => ({ ...s, media: [] }));
    const chapters = posterChapters({ ...demo, isDemo: false, stories, periods: [], categories: [] });
    assert.equal(chapters.length, Math.min(4, n));
    assert.deepEqual(
      chapters.flatMap((c) => c.stories),
      [...stories].sort((a, b) => a.sortKey - b.sortKey),
    );
    assert.ok(chapters.every((c) => c.photos.length === 0 && c.title.startsWith('Глава')));
  }
  assert.deepEqual(
    demo.stories.map((s) => s.id),
    ids,
  );
  assert.equal(itemAt(posterChapters({ ...demo, stories: [moon] }), 0).title, 'Лунная гонка и станции');
});

test('PNG scales down for long posters and explains the canvas limit', () => {
  assert.equal(posterDimensions(1000).width, 3840);
  for (const h of [4000, 10000, 15500]) {
    const { width, height } = posterDimensions(h);
    assert.ok(width * height <= 28000000 && height <= 15500);
  }
  assert.throws(() => posterDimensions(15501), /PDF/);
});
