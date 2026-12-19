import { itemAt } from '../../utils/array';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTimeline } from '../../data/demoTimeline';
import { openDraft, editDraft, acknowledgeSave } from './draft';
import { saveTimeline, RevisionConflict, InvalidTimeline, openProject } from './projects';

test('edits made during cloud promotion survive the response and undo stays in the new project', async () => {
  const initial = openDraft(createDemoTimeline());
  const sent = editDraft(initial, { type: 'edit', update: (t) => ({ ...t, title: 'sent' }) });
  const user = { uid: 'author', displayName: 'Author', email: null };
  const response = saveTimeline(
    {
      saveLocalTimeline: () => assert.fail('unexpected local write'),
      async saveTimelineToFirestore({ timeline: t, baseline, actor, revision }) {
        assert.equal(revision, null);
        assert.equal(baseline, undefined);
        assert.equal(actor.uid, t.ownerId);
        return { timeline: t, revision: 1 };
      },
    },
    sent.history.current,
    sent.savedTimeline,
    user,
    null,
  );
  const later = editDraft(sent, { type: 'edit', update: (t) => ({ ...t, title: 'later' }) });
  const saved = await response;
  const current = acknowledgeSave(later, sent, saved.timeline, saved.revision);
  assert.equal(current.savedTimeline.title, 'sent');
  assert.equal(current.history.current.title, 'later');
  assert.equal(current.history.current.id, saved.timeline.id);
  assert.equal(itemAt(current.history.current.stories, 0).timelineId, saved.timeline.id);
  assert.equal(current.isDirty, true);
  const undo = editDraft(current, { type: 'undo' });
  assert.equal(undo.isDirty, false);
  assert.equal(undo.history.current.id, saved.timeline.id);
  assert.equal(editDraft(undo, { type: 'redo' }).history.current.title, 'later');
});
test('stale completions after refresh or navigation cannot replace the active draft', () => {
  const t = createDemoTimeline();
  const sent = openDraft(t, 1);
  const switched = openDraft({ ...t, title: 'next' }, 2, 1);
  assert.equal(acknowledgeSave(switched, sent, t, 2), switched);
  const pending = editDraft(sent, { type: 'edit', update: (prev) => ({ ...prev, title: 'changed' }) });
  const current = acknowledgeSave(pending, sent, t, 2);
  assert.equal(current.history.current.title, 'changed');
  assert.equal(current.serverRevision, 2);
  assert.equal(current.isDirty, true);
  assert.equal(acknowledgeSave(current, sent, t, 2), current);
});
test('application save passes baseline and revision and surfaces conflicts without retrying as create', async () => {
  const t = { ...createDemoTimeline(), isDemo: false, ownerId: 'owner' };
  let calls = 0;
  await assert.rejects(
    saveTimeline(
      {
        saveLocalTimeline: () => assert.fail('unexpected local write'),
        async saveTimelineToFirestore({ timeline: target, baseline, actor, revision }) {
          calls++;
          assert.equal(target, t);
          assert.equal(baseline, t);
          assert.equal(actor.uid, 'member');
          assert.equal(revision, 9);
          throw new RevisionConflict();
        },
      },
      t,
      t,
      { uid: 'member', email: null, displayName: null },
      9,
    ),
    RevisionConflict,
  );
  assert.equal(calls, 1);
});

test('invalid data is rejected before the storage adapter is called', async () => {
  const t = createDemoTimeline();
  await assert.rejects(
    saveTimeline(
      { saveLocalTimeline: () => assert.fail(), saveTimelineToFirestore: async () => assert.fail() },
      { ...t, title: ' ' },
      t,
      null,
      null,
    ),
    InvalidTimeline,
  );
  assert.equal(await openProject(async () => assert.fail(), 'invalid/id'), null);
  assert.deepEqual(await openProject(async () => ({ timeline: t, revision: 0 }), t.id), {
    timeline: t,
    revision: 0,
  });
});
