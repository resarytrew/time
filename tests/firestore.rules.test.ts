import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, updateDoc, getDoc, setDoc, serverTimestamp, deleteDoc, type Firestore } from 'firebase/firestore';
import { loadTimeline, commitTimeline, watchEditorRole } from '../src/infrastructure/firebase/timelineRepository';
import { createBlankTimeline, createDemoTimeline } from '../src/data/demoTimeline';
import { RevisionConflict } from '../src/application/timeline/projects';

let env: RulesTestEnvironment;
const actor = (uid: string) => ({ uid, email: null, displayName: uid });
function db(uid: string) {
  return env.authenticatedContext(uid, { email_verified: true }).firestore() as unknown as Firestore;
}
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required');
  env = await initializeTestEnvironment({
    projectId: 'demo-lenta',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
after(async () => {
  await env?.cleanup();
});

function sample(size: number) {
  const t = createBlankTimeline('owner', 'owner');
  const story = createDemoTimeline().stories[0];
  t.stories = Array.from({ length: size }, (_, i) => ({
    ...story,
    id: 'e_' + i,
    timelineId: t.id,
    authorId: 'owner',
    title: 'Event ' + i,
    categoryId: '',
    media: [],
  }));
  t.groupEditEnabled = true;
  return t;
}
test('atomic creation and paginated server read retain all 500 events', async () => {
  const owner = db('owner'),
    t = sample(500);
  const first = await commitTimeline(owner, t, [], actor('owner'), false, null);
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.revision, 1);
  assert.deepEqual(new Set(loaded?.timeline.stories.map((s) => s.id)), new Set(t.stories.map((s) => s.id)));
  const edited = {
    ...first.timeline,
    stories: first.timeline.stories.slice(1).map((s) => ({ ...s, title: 'Changed' })),
  };
  await commitTimeline(owner, edited, first.timeline.stories, actor('owner'), false, 1);
  const latest = await loadTimeline(owner, t.id);
  assert.equal(latest?.timeline.stories.length, 499);
  assert.ok(latest?.timeline.stories.every((s) => s.title === 'Changed'));
});
test('private project, real membership, restricted editor fields, revocation and rollback', async () => {
  const owner = db('owner'),
    other = db('other'),
    t = sample(1);
  const saved = await commitTimeline(owner, t, [], actor('owner'), false, null);
  const path = 'timelines/' + t.id;
  await assertFails(getDoc(doc(other, path)));
  await setDoc(doc(owner, path + '/config/groupEdit'), { code: 'test-code', updatedAt: serverTimestamp() });
  await setDoc(doc(other, path + '/editors/other'), {
    uid: 'other',
    role: 'editor',
    displayName: 'Member',
    joinedWithCode: 'test-code',
    joinedAt: serverTimestamp(),
  });
  const story = saved.timeline.stories[0];
  await assertFails(updateDoc(doc(other, path), { revision: 2, title: 'Forbidden', updatedAt: serverTimestamp() }));
  await assertFails(
    updateDoc(doc(other, path + '/stories/' + story.id), { title: 'Standalone', updatedAt: serverTimestamp() }),
  );
  const changed = { ...t, title: 'Ignored', stories: [{ ...story, title: 'Changed' }] };
  const next = await commitTimeline(other, changed, [story], actor('other'), true, 1);
  assert.equal(next.timeline.title, t.title);
  assert.equal(next.timeline.stories[0].authorId, 'owner');
  await deleteDoc(doc(owner, path + '/editors/other'));
  await assertFails(getDoc(doc(other, path)));
  const invalid = { ...t, title: 'Must roll back', stories: [{ ...story, title: 'Lost' }] };
  await assertFails(commitTimeline(owner, invalid, [{ ...story, authorId: 'other' }], actor('owner'), false, 2));
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.revision, 2);
  assert.equal(loaded?.timeline.stories[0].title, 'Changed');
  assert.equal(loaded?.timeline.title, t.title);
});
test('two writers with the same revision cannot both commit', async () => {
  const owner = db('owner'),
    t = sample(1);
  await commitTimeline(owner, t, [], actor('owner'), false, null);
  const results = await Promise.allSettled(
    ['first', 'second'].map((title) =>
      commitTimeline(
        db('owner'),
        { ...t, title, stories: t.stories.map((s) => ({ ...s, title })) },
        t.stories,
        actor('owner'),
        false,
        1,
      ),
    ),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.ok(results.some((r) => r.status === 'rejected' && r.reason instanceof RevisionConflict));
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.revision, 2);
  assert.equal(loaded?.timeline.title, loaded?.timeline.stories[0].title);
});

test('legacy documents start at zero and guest readers cannot write public projects', async () => {
  const owner = db('owner'),
    t = sample(0);
  t.privacy = 'public';
  await env.withSecurityRulesDisabled(async (context) => {
    const data = { ...t, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    const { stories, ...meta } = data;
    assert.equal(stories.length, 0);
    delete meta.timeSystem;
    await setDoc(doc(context.firestore() as unknown as Firestore, 'timelines', t.id), meta);
  });
  const guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
  const loaded = await loadTimeline(guest, t.id);
  assert.equal(loaded?.revision, 0);
  await assertFails(
    updateDoc(doc(guest, 'timelines', t.id), { title: 'Test', revision: 1, updatedAt: serverTimestamp() }),
  );
  const next = await commitTimeline(owner, t, [], actor('owner'), false, 0);
  assert.equal(next.revision, 1);
  await assert.rejects(commitTimeline(owner, t, [], actor('owner'), false, 0), RevisionConflict);
});

test('live membership tracks join, group switch and removal for a public project', { timeout: 15000 }, async () => {
  const owner = db('owner'),
    member = db('member'),
    t = sample(1);
  t.privacy = 'public';
  await commitTimeline(owner, t, [], actor('owner'), false, null);
  const path = 'timelines/' + t.id;
  await setDoc(doc(owner, path + '/config/groupEdit'), { code: 'test-code', updatedAt: serverTimestamp() });
  const memberDoc = doc(member, path + '/editors/member');
  const nextRole = () => {
    let resolve!: (role: 'editor' | null) => void;
    const promise = new Promise<'editor' | null>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  };
  let pending = nextRole();
  const stop = watchEditorRole(member, t.id, 'member', (role) => {
    if (role === expected) pending.resolve(role);
  });
  let expected: 'editor' | null = null;
  try {
    assert.equal(await pending.promise, null);
    pending = nextRole();
    expected = 'editor';
    await setDoc(memberDoc, {
      uid: 'member',
      role: 'editor',
      displayName: 'Member',
      joinedWithCode: 'test-code',
      joinedAt: serverTimestamp(),
    });
    assert.equal(await pending.promise, 'editor');
    pending = nextRole();
    expected = null;
    await updateDoc(doc(owner, path), { groupEditEnabled: false, revision: 2, updatedAt: serverTimestamp() });
    assert.equal(await pending.promise, null);
    await assertFails(commitTimeline(member, t, t.stories, actor('member'), true, 2));
    pending = nextRole();
    expected = 'editor';
    await updateDoc(doc(owner, path), { groupEditEnabled: true, revision: 3, updatedAt: serverTimestamp() });
    assert.equal(await pending.promise, 'editor');
    pending = nextRole();
    expected = null;
    await deleteDoc(doc(owner, path + '/editors/member'));
    assert.equal(await pending.promise, null);
    await assertFails(commitTimeline(member, t, t.stories, actor('member'), true, 3));
  } finally {
    stop();
  }
});
