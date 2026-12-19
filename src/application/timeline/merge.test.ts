import { itemAt } from '../../utils/array';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoTimeline } from '../../data/demoTimeline';
import { editDraft, openDraft, receiveRemote, resolveConflict } from './draft';
import { mergeTimeline } from './merge';
import { editedDoc, encodeText, readText, storyDoc } from './sharedText';
import { revertVersion, versionDelta } from './versions';
import { validateTimeline } from '../../domain/timeline/timelineValidation';
import { yearDate } from '../../domain/time/calendar';
import { decodeTimeline } from '../../infrastructure/validation/timelineSchema';
import type { Story, TimelineData } from '../../types/timeline';

const demo = createDemoTimeline();
const base = decodeTimeline({
  ...demo,
  stories: [{ ...itemAt(demo.stories, 0), body: 'Битва', startDate: yearDate(1709) }],
});
const card = itemAt(base.stories, 0);
const patch = (changes: Partial<Story>): TimelineData => ({ ...base, stories: [{ ...card, ...changes }] });
function type(value: string) {
  const doc = editedDoc(card, { ...card, body: value });
  return patch({ body: value, textState: encodeText(doc) });
}
test('concurrent edits preserve both ends, persisted state and retransmissions', () => {
  const a = type('Первая. Битва'),
    b = type('Битва под Полтавой.');
  const first = mergeTimeline(base, a, b);
  const other = mergeTimeline(base, b, a);
  const story = itemAt(first.timeline.stories, 0);
  assert.equal(first.conflicts.length, 0);
  assert.equal(story.body, 'Первая. Битва под Полтавой.');
  assert.equal(readText(storyDoc(story)).body, story.body);
  assert.equal(story.body, itemAt(other.timeline.stories, 0).body);
  assert.equal(itemAt(mergeTimeline(a, first.timeline, b).timeline.stories, 0).body, story.body);
});
test('unsaved typing during the first save retains the saved base and recovers from invalid state', () => {
  const saved = itemAt(type('Битва под Полтавой').stories, 0);
  const local = editedDoc(saved, { ...card, body: 'Первая. Битва под Полтавой', textState: 'AA==' });
  const peer = editedDoc(saved, { ...saved, body: 'Битва под Полтавой.' });
  const merged = mergeTimeline(
    patch(saved),
    patch({ ...readText(local), textState: encodeText(local) }),
    patch({ ...readText(peer), textState: encodeText(peer) }),
  );
  assert.equal(itemAt(merged.timeline.stories, 0).body, 'Первая. Битва под Полтавой.');
  local.destroy();
  peer.destroy();
});
test('dates conflict as a single field, unrelated text and newly created cards survive either choice', () => {
  const left = patch({ startDate: yearDate(1708), sortKey: 1708, body: 'Мой текст' });
  const right = patch({ startDate: yearDate(1710), sortKey: 1710 });
  right.stories.push({ ...card, id: 'other' });
  left.stories.push({ ...card, id: 'mine' });
  const state = receiveRemote(editDraft(openDraft(base, 1), { type: 'edit', update: () => left }), right, 2);
  assert.equal(state.conflicts.length, 1);
  assert.equal(state.history.current.stories.length, 3);
  assert.equal(itemAt(resolveConflict(state, itemAt(state.conflicts, 0), false).history.current.stories, 0).sortKey, 1708);
  const resolved = resolveConflict(state, itemAt(state.conflicts, 0), true);
  assert.equal(itemAt(resolved.history.current.stories, 0).sortKey, 1710);
  assert.equal(itemAt(resolved.history.current.stories, 0).body, 'Мой текст');
  assert.equal(resolved.conflicts.length, 0);
  assert.equal(receiveRemote(resolved, base, 1), resolved);
});
test('recovering an offline edit against a remote deletion requires a decision', () => {
  const remote = { ...base, stories: [] };
  const state = receiveRemote(openDraft(base, 1), remote, 2, patch({ body: 'Черновик' }));
  assert.equal(itemAt(state.history.current.stories, 0).body, 'Черновик');
  assert.equal(state.conflicts.length, 1);
  assert.equal(resolveConflict(state, itemAt(state.conflicts, 0), true).isDirty, false);
  assert.equal(itemAt(resolveConflict(state, itemAt(state.conflicts, 0), false).history.current.stories, 0).body, 'Черновик');
});
test('undo keeps remote date, redo keeps remote date, inverse history preserves unrelated cards', () => {
  const left = patch({ body: 'Текст' });
  const right = patch({ startDate: yearDate(1720), sortKey: 1720 });
  const result = receiveRemote(editDraft(openDraft(base, 5), { type: 'edit', update: () => left }), right, 6);
  const undo = editDraft(result, { type: 'undo' });
  assert.deepEqual(undo.history.current, right);
  assert.equal(undo.isDirty, false);
  assert.equal(itemAt(editDraft(undo, { type: 'redo' }).history.current.stories, 0).sortKey, 1720);
  const restored = revertVersion(
    { ...left, stories: [...left.stories, { ...card, id: 'another' }] },
    versionDelta(base, left),
  );
  assert.equal(restored.stories.length, 2);
  assert.equal(itemAt(restored.stories, 0).body, card.body);
});
test('shortened process and simultaneous child outside it are not silently saved', () => {
  const p = {
    id: 'p',
    title: 'Процесс',
    description: '',
    categoryId: '',
    startDate: yearDate(1700),
    endDate: yearDate(1721),
  };
  const start = { ...base, processes: [p] };
  const result = mergeTimeline(
    start,
    { ...start, processes: [{ ...p, endDate: yearDate(1705) }] },
    { ...start, stories: [{ ...card, processId: 'p' }] },
  );
  assert.ok(validateTimeline(result.timeline)?.message.includes('процесс'));
});
