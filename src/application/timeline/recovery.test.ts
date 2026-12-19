import { itemAt } from '../../utils/array';
import { draftBackup } from './draftBackup';
import { saveSession } from './saveSession';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBlankTimeline } from '../../data/demoTimeline';
import { yearDate } from '../../domain/time/calendar';
import {
  addTimelineStories,
  createStory,
  updateTimelineStory,
} from '../../domain/timeline/timelineOperations';
import { createDraftStore } from '../../features/timeline-editor/useDraft';
import { readCopy, writeCopy } from '../../infrastructure/storage/draftCopies';
import { navigationRequests, projectList } from './navigation';

const t = createBlankTimeline('owner', 'Owner');
const story = createStory(t, 'one', 'owner', 'Card', yearDate(2000), '');
const base = addTimelineStories(t, [story]);
const dated = (year: number) => updateTimelineStory(base, { ...story, startDate: yearDate(year) });
const empty = { ...base, stories: [] };

test('a late response cannot replace a new project, session or keystroke', () => {
  const store = createDraftStore(base);
  const nav = navigationRequests(store.snapshot);
  const a = nav.begin(),
    b = nav.begin();
  assert.equal(a.current(), false);
  assert.equal(b.canReplace(), true);
  store.setDraftTimeline(() => dated(2001));
  assert.equal(b.canReplace(), false);
  store.receive({ ...base, title: 'remote' }, 2);
  assert.equal(itemAt(store.snapshot().history.current.stories, 0).startDate.year, 2001);
  assert.equal(store.snapshot().history.current.title, 'remote');
  store.activateDraft(base, 3);
  assert.equal(b.current(), false);
  const c = nav.begin();
  nav.invalidate();
  assert.equal(c.current(), false);
});

test('project list keeps two guest projects, one demo and 31 distinct cloud rows', () => {
  const locals = [createBlankTimeline('guest', 'A'), createBlankTimeline('guest', 'B')];
  const cloud = Array.from({ length: 31 }, () => createBlankTimeline('owner', 'C'));
  const list = projectList([...locals, ...locals], cloud);
  assert.equal(list.length, 34);
  assert.equal(new Set(list.map((t) => t.id)).size, 34);
});

test('field conflicts track edits and undo and collapse into a single row on either deletion', () => {
  for (const localDeletes of [false, true])
    for (const cloud of [false, true]) {
      const store = createDraftStore(base);
      store.setDraftTimeline(() => dated(2001));
      store.receive(dated(2002), 2);
      store.setDraftTimeline(() => dated(2003));
      assert.deepEqual(itemAt(store.snapshot().conflicts, 0).local, yearDate(2003));
      store.changeHistory('undo');
      assert.deepEqual(itemAt(store.snapshot().conflicts, 0).local, yearDate(2001));
      if (localDeletes) store.setDraftTimeline(() => empty);
      else store.receive(empty, 3);
      const state = store.snapshot();
      assert.deepEqual(
        state.conflicts.map((c) => c.path),
        [['stories', 'one']],
      );
      const raw = JSON.stringify({ ...state, current: state.history.current });
      const copy = readCopy(raw, t.id);
      const restored = createDraftStore(state.savedTimeline);
      restored.recover(copy.savedTimeline, copy.current, copy.conflicts);
      assert.equal(restored.snapshot().conflicts.length, 1);
      restored.resolve(itemAt(restored.snapshot().conflicts, 0), cloud);
      assert.equal(restored.snapshot().conflicts.length, 0);
      assert.equal(restored.snapshot().history.current.stories.length, Number(cloud === localDeletes));
    }
});

test('recovery accepts incomplete text, rejects corrupt and unrelated snapshots and reports quota failures', () => {
  const store = createDraftStore(base);
  store.setDraftTimeline((prev) => ({ ...prev, title: '', introImage: 'https:' }));
  const state = store.snapshot();
  const raw = JSON.stringify({ ...state, current: state.history.current });
  assert.equal(readCopy(raw, t.id).current.title, '');
  assert.throws(() => readCopy(raw, 'other'));
  assert.throws(() => readCopy(JSON.stringify({ ...state, current: { ...t, stories: [null] } }), t.id));
  assert.throws(
    () =>
      writeCopy(
        {
          setItem() {
            throw Error('quota');
          },
          removeItem() {},
        },
        'test',
        state,
      ),
    /quota/,
  );
});

test('account change invalidates a pending save, queued responses and the revision floor', () => {
  const events: (boolean | number)[] = [];
  const session = saveSession(
    (s) => events.push(s.revision),
    (value) => events.push(value),
  );
  const old = session.beginSave();
  assert.ok(old);
  assert.equal(session.beginSave(), null);
  session.enqueue({ timeline: base, revision: 8 });
  session.invalidate();
  const current = session.beginSave();
  assert.ok(current);
  old.acknowledge(12);
  old.finish();
  assert.ok(!old.current() && current.current());
  session.enqueue({ timeline: t, revision: 2 });
  current.acknowledge(3);
  current.finish();
  assert.deepEqual(events, [true, true, false]);
  session.enqueue({ timeline: t, revision: 3 });
  assert.deepEqual(events, [true, true, false, 3]);
});

test('a failed flush retries the latest revision and never resurrects discarded edits', () => {
  const store = createDraftStore(base);
  const saved: number[] = [];
  let quota = true,
    warnings = 0;
  const backup = draftBackup(
    (state) => {
      if (quota) throw Error('quota');
      saved.push(state.revision);
    },
    () => warnings++,
  );
  store.setDraftTimeline(() => dated(2001));
  backup.schedule(store.snapshot());
  store.setDraftTimeline(() => dated(2002));
  backup.schedule(store.snapshot());
  assert.deepEqual(saved, []);
  assert.equal(backup.flush(), false);
  assert.equal(backup.flush(), false);
  assert.equal(warnings, 1);
  quota = false;
  assert.equal(backup.flush(), true);
  store.setDraftTimeline(() => dated(2003));
  backup.schedule(store.snapshot());
  store.setDraftTimeline(base);
  backup.schedule(store.snapshot());
  assert.deepEqual(saved, [2, 4]);
  backup.flush();
  assert.deepEqual(saved, [2, 4]);
});
