import { itemAt } from '../../utils/array';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankTimeline } from '../../data/demoTimeline';
import { decodeTimeline } from '../../infrastructure/validation/timelineSchema';
import { sanitizeImportedTimeline } from '../../features/timeline-import-export/importTimeline';
import { timeViewport } from '../time/TimeViewport';
import { yearDate } from '../time/calendar';
import { storyDrop } from '../../features/timeline-explorer/boardDrop';
import { processGeometry, processCards } from '../../features/timeline-explorer/processGeometry';
import { addTimelineStories, changeCategories, createStory, updateTimelineStory } from './timelineOperations';
import { containsStory, moveProcess, removeProcess, upsertProcess } from './processes';
import { validateTimeline } from './timelineValidation';

const base = createBlankTimeline('guest', 'Автор');
const war = {
  id: 'war',
  title: 'Северная война',
  startDate: yearDate(1700),
  endDate: yearDate(1721),
  description: 'Балтика',
  categoryId: itemAt(base.categories, 0).id,
};
const other = { ...war, id: 'other', startDate: yearDate(1701), endDate: yearDate(1714) };
const timeline = upsertProcess(upsertProcess(base, war), other);
const child = createStory(timeline, 'child', 'guest', 'Полтава', yearDate(1709), war.categoryId, war.id);
const standalone = createStory(timeline, 'free', 'guest', 'Событие', yearDate(1709), '');
const full = addTimelineStories(timeline, [child, standalone]);

test('links use ids even for overlapping processes with identical titles and dates', () => {
  assert.equal(validateTimeline(full), null);
  assert.equal(full.startYear, 1700);
  assert.deepEqual(base.processes, []);
  const moved = changeCategories(full, []);
  assert.equal(itemAt(moved.processes, 0).categoryId, '');
  assert.equal(itemAt(moved.stories, 0).processId, war.id);
  const after = removeProcess(full, war.id);
  assert.deepEqual(after.processes, [other]);
  assert.ok(!('processId' in itemAt(after.stories, 0)));
  assert.equal(itemAt(after.stories, 1), itemAt(full.stories, 1));
  assert.equal(itemAt(full.stories, 0).processId, war.id);
});

test('moving a process changes every linked category, never its dates or unrelated stories', () => {
  const category = { id: 'target', title: 'История', color: '#113355' };
  const draft = addTimelineStories({ ...full, categories: [...full.categories, category] }, [
    { ...child, id: 'hidden', categoryId: '', endDate: yearDate(1711) },
    { ...child, id: 'grouped', groupName: 'Группа' },
    { ...child, id: 'other-child', processId: other.id },
  ]);
  const before = structuredClone(draft);
  const moved = moveProcess(draft, war.id, category.id);
  assert.deepEqual(upsertProcess(draft, { ...war, categoryId: category.id }), moved);
  assert.deepEqual(draft, before);
  assert.deepEqual(itemAt(moved.processes, 0), { ...war, categoryId: category.id });
  assert.equal(itemAt(moved.processes, 1), itemAt(draft.processes, 1));
  for (const [i, s] of draft.stories.entries()) {
    if (s.processId === war.id) {
      assert.deepEqual(itemAt(moved.stories, i), { ...s, categoryId: category.id, ...(s.groupName ? { groupName: '' } : {}) });
    } else assert.equal(itemAt(moved.stories, i), s);
  }
  assert.equal(validateTimeline(moved), null);
  assert.deepEqual(
    decodeTimeline(moved).stories.map((s) => s.processId),
    draft.stories.map((s) => s.processId),
  );
  assert.equal(moveProcess(moved, war.id, category.id), moved);
  assert.equal(moveProcess(moved, war.id, 'missing'), moved);
  assert.equal(moveProcess(moved, 'missing', ''), moved);
  assert.equal(itemAt(moveProcess(moved, war.id, '').stories, 0).categoryId, '');
  assert.equal(itemAt(moveProcess(timeline, war.id, '').processes, 0).categoryId, '');
});

test('form category changes preserve other edits and permissions, including removal of a category', () => {
  const edit = { ...war, title: 'Война', startDate: yearDate(1698), categoryId: '' };
  const next = upsertProcess(full, edit, false);
  assert.deepEqual(itemAt(next.processes, 0), edit);
  assert.equal(itemAt(next.stories, 0).categoryId, '');
  assert.equal(itemAt(next.stories, 1), itemAt(full.stories, 1));
  assert.equal(next.startYear, full.startYear);
  assert.equal(upsertProcess(full, edit).startYear, 1698);
  assert.equal(upsertProcess(full, { ...war, title: 'Новое название' }).stories, full.stories);
  assert.equal(upsertProcess(full, { ...war, categoryId: 'missing' }), full);
});

test('linking and reparenting from forms inherit the category of the target process', () => {
  const draft = upsertProcess(full, { ...other, categoryId: '' });
  const linked = updateTimelineStory(draft, { ...standalone, processId: war.id });
  assert.equal(itemAt(linked.stories, 1).categoryId, war.categoryId);
  const switched = updateTimelineStory(linked, { ...itemAt(linked.stories, 1), processId: other.id });
  assert.equal(itemAt(switched.stories, 1).categoryId, '');
  assert.equal(itemAt(switched.stories, 1).sortKey, standalone.sortKey);
  assert.equal(itemAt(addTimelineStories(timeline, [{ ...standalone, processId: war.id }]).stories, 0).categoryId, war.categoryId);
});

test('dropping on a band changes membership, never dates, even across lanes', () => {
  const event = { ...standalone, endDate: yearDate(1714) };
  const attached = storyDrop(event, war.categoryId, war, 90, 100);
  assert.equal(attached.action, 'attach');
  assert.deepEqual(attached.story, { ...event, categoryId: war.categoryId, processId: war.id });
  const target = { ...other, categoryId: '' };
  const moved = storyDrop(attached.story, '', target, -100, 1);
  assert.equal(moved.action, 'attach');
  assert.deepEqual(moved.story, { ...event, processId: other.id });
  const detached = storyDrop(moved.story, '', undefined, -20, 1);
  assert.equal(detached.action, 'detach');
  assert.deepEqual(detached.story, event);
  assert.equal(storyDrop(moved.story, war.categoryId, undefined, 75, 100).story.categoryId, war.categoryId);
  assert.equal(storyDrop(event, '', undefined, 5, 100).story.startDate.year, 1714);
});

test('same process, invalid ranges and drops outside the board keep the original story', () => {
  const interval = { ...child, endDate: yearDate(1715) };
  for (const [result, action] of [
    [storyDrop(interval, war.categoryId, war, 40, 100), 'same'],
    [storyDrop(interval, other.categoryId, other, -1, 100), 'outside'],
    [storyDrop(interval, undefined, undefined, 40, 100), 'cancel'],
  ] as const) {
    assert.equal(result.action, action);
    assert.equal(result.story, interval);
  }
  assert.equal(
    storyDrop({ ...standalone, startDate: yearDate(1700) }, other.categoryId, other, 1, 100).action,
    'outside',
  );
});

test('old projects, local storage and JSON roundtrip, missing and invalid references', () => {
  const legacy = { ...base, processes: undefined };
  assert.deepEqual(decodeTimeline(legacy).processes, []);
  assert.deepEqual(sanitizeImportedTimeline(legacy, base, 'guest')?.processes, []);
  assert.deepEqual(decodeTimeline(JSON.parse(JSON.stringify(full))).processes, [war, other]);
  assert.equal(sanitizeImportedTimeline(full, base, 'guest')?.stories[0]?.processId, war.id);
  for (const processes of [
    [],
    [war, war],
    [{ ...war, categoryId: 'missing' }],
    [{ ...war, endDate: yearDate(1708) }],
  ]) {
    const invalid = { ...full, processes };
    assert.ok(validateTimeline(invalid));
    assert.throws(() => decodeTimeline(invalid));
    assert.equal(sanitizeImportedTimeline(invalid, base, 'guest'), null);
  }
});

test('partial ending dates include their entire unit, including leap day and BC/AD', () => {
  assert.ok(containsStory(war, { ...child, endDate: { ...yearDate(1721), month: 12, day: 31 } }));
  assert.ok(!containsStory(war, { ...child, endDate: yearDate(1722) }));
  const p = { ...war, startDate: yearDate(-1), endDate: { ...yearDate(0), month: 2 } };
  assert.ok(containsStory(p, { startDate: { ...yearDate(0), month: 2, day: 29 }, endDate: null }));
  assert.ok(!containsStory(p, { startDate: yearDate(0), endDate: yearDate(1) }));
});

test('bands clip to viewport and zoom reveals cards without collisions for equal dates', () => {
  assert.equal(processGeometry(war, timeViewport(2000, 100, 1000)), null);
  const distant = processGeometry(war, timeViewport(1700, 500, 1000))!;
  assert.equal(distant.width, 44);
  assert.ok(!distant.detailed);
  const close = processGeometry(war, timeViewport(1709, 10, 1000))!;
  assert.equal(close.width, 1000);
  assert.ok(close.detailed);
  for (const width of [320, 480, 601, 940, 1700]) {
    const cards = processCards(Array(18).fill(child), close.start, close.end, width);
    cards.forEach((card, i) => {
      assert.ok(card.left >= 0 && card.left + card.size <= width);
      assert.equal(card.anchor, width / 2);
      if (i && itemAt(cards, i - 1).row === card.row) assert.ok(itemAt(cards, i - 1).left + card.size < card.left);
    });
  }
});
