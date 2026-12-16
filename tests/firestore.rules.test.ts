import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  writeBatch,
  getDocs,collection,
  doc,
  updateDoc,
  getDoc,
  setDoc,
  serverTimestamp,
  deleteDoc,
  type Firestore,
} from 'firebase/firestore';
import { loadTimeline, commitTimeline, watchEditorRole } from '../src/infrastructure/firebase/timelineRepository';
import { createBlankTimeline, createDemoTimeline } from '../src/data/demoTimeline';
import { storyDrop } from '../src/features/timeline-explorer/boardDrop';
import { moveProcess, removeProcess } from '../src/domain/timeline/processes';
import { watchTimeline } from '../src/infrastructure/firebase/liveTimeline';
import { emptyLesson } from '../src/features/timeline-sharing/lesson';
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
  const process = {
    id: 'group_pr',
    title: 'Пилотируемые полёты',
    description: '',
    categoryId: '',
    startDate: { year: 1900, era: 'AD' as const },
    endDate: { year: 2000, era: 'AD' as const },
  };
  const changed = {
    ...t,
    title: 'Ignored',
    processes: [process],
    stories: [{ ...story, title: 'Changed', processId: process.id }],
  };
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
  assert.equal(loaded?.timeline.stories[0].processId, process.id);
  assert.deepEqual(loaded?.timeline.processes, [process]);
  assert.equal(loaded?.timeline.title, t.title);
});
test('processes are scoped to one timeline and deleted without losing their stories', async () => {
  const owner = db('owner'),
    t = sample(1);
  const p = {
    id: 'war',
    title: 'Северная война',
    description: 'Балтика',
    categoryId: '',
    startDate: { year: 1700, era: 'AD' as const },
    endDate: { year: 1721, era: 'AD' as const },
  };
  t.processes = [p];
  t.stories[0] = { ...t.stories[0], processId: p.id, startDate: { year: 1709, era: 'AD' }, endDate: null };
  await commitTimeline(owner, t, [], actor('owner'), false, null);
  const loaded = (await loadTimeline(owner, t.id))!.timeline;
  assert.deepEqual(loaded.processes, [p]);
  assert.equal(loaded.stories[0].processId, p.id);
  const path = 'timelines/' + t.id;
  const ref = doc(owner, path + '/processes/war');
  await assertFails(getDoc(doc(db('other'), path + '/processes/war')));
  await assertFails(updateDoc(ref, { title: 'No revision' }));
  await assertFails(deleteDoc(ref));
  for (const patch of [
    { id: 'other' },
    { title: '' },
    { categoryId: 0 },
    { admin: true },
    { description: 'x'.repeat(4001) },
    { endDate: { year: 1600, era: 'AD' } },
    { endDate: { year: 1721, era: 'AD', month: 2, day: 29 } },
  ]) {
    const batch = writeBatch(owner);
    batch.update(doc(owner, path), { revision: 2, updatedAt: serverTimestamp() });
    batch.update(ref, patch);
    await assertFails(batch.commit());
  }
  for (const patch of [
    { processId: 'missing' }, { processId: 'bad/id' }, { processId: 123 },
    { startDate: { year: 1699, era: 'AD' } }, { endDate: { year: 1722, era: 'AD' } },
  ]) {
    const batch = writeBatch(owner);
    batch.update(doc(owner, path), { revision: 2, updatedAt: serverTimestamp() });
    batch.update(doc(owner, path + '/stories/e_0'), { ...patch, updatedAt: serverTimestamp() });
    await assertFails(batch.commit());
  }
  await commitTimeline(owner, removeProcess(loaded, p.id), loaded.stories, actor('owner'), false, 1, loaded.processes);
  const after = await loadTimeline(owner, t.id);
  assert.deepEqual(after?.timeline.processes, []);
  assert.equal(after?.timeline.stories.length, 1);
  assert.ok(!('processId' in after!.timeline.stories[0]));
});

test('public processes can be read but guests and unverified users cannot update them', async () => {
  const t = sample(0);
  t.privacy = 'public';
  t.processes = [{
    id: 'transition', title: 'Рубеж эр', description: '', categoryId: '',
    startDate: { year: 1, era: 'BC', month: 2, day: 29 },
    endDate: { year: 1, era: 'AD' },
  }];
  await commitTimeline(db('owner'), t, [], actor('owner'), false, null);
  const guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
  const unverified = env.authenticatedContext('owner', { email_verified: false }).firestore() as unknown as Firestore;
  const loaded = await loadTimeline(guest, t.id);
  assert.deepEqual(loaded?.timeline.processes, t.processes);
  for (const client of [guest, unverified, db('stranger')]) {
    const batch = writeBatch(client);
    batch.update(doc(client, 'timelines', t.id), { revision: 2, updatedAt: serverTimestamp() });
    batch.update(doc(client, 'timelines', t.id, 'processes', 'transition'), { title: 'Изменено' });
    await assertFails(batch.commit());
  }
});

test('owner can move a process and update all linked events with precise dates', async () => {
  const owner = db('owner'),
    t = sample(6);
  t.processes = [
    {
      id: 'process',
      title: 'Исследование',
      categoryId: '',
      description: '',
      startDate: { era: 'AD', year: 1957, month: 1, day: 1 },
      endDate: { era: 'AD', year: 1961, month: 12, day: 31 },
    },
  ];
  t.stories = t.stories.map((s) => ({
    ...s,
    processId: 'process',
    startDate: { era: 'AD', year: 1957, month: 10, day: 4, hour: 5, minute: 10 },
    endDate: { era: 'AD', year: 1961, month: 12, day: 31, hour: 23, minute: 59 },
  }));
  const saved = await commitTimeline(owner, t, [], actor('owner'), false, null);
  const target = t.categories[0].id;
  const updated = moveProcess(
    {
      ...t,
      processes: [{ ...t.processes[0], description: 'Документы' }],
      stories: t.stories.map((s) => ({ ...s, title: 'Новое название' })),
    },
    'process',
    target,
  );
  await commitTimeline(owner, updated, saved.timeline.stories, actor('owner'), false, 1, t.processes);
  const read = await loadTimeline(owner, t.id);
  assert.equal(read?.timeline.processes[0].description, 'Документы');
  assert.equal(read?.timeline.processes[0].categoryId, target);
  assert.equal(read?.timeline.stories.length, 6);
  assert.ok(read?.timeline.stories.every((s) => s.categoryId === target));
  assert.ok(read?.timeline.stories.every((s) => s.processId === 'process' && s.title === 'Новое название'));
});

test('linking, reparenting and detaching one story persists without changing either process', async () => {
  const owner = db('owner');
  const t = sample(1);
  const startDate = { year: 1709, era: 'AD' as const };
  t.stories[0] = { ...t.stories[0], startDate, endDate: null };
  t.processes = ['first', 'second'].map((id, i) => ({
    id,
    title: id,
    description: '',
    categoryId: i ? t.categories[0].id : '',
    startDate,
    endDate: startDate,
  }));
  let saved = await commitTimeline(owner, t, [], actor('owner'), false, null);
  for (const target of [...t.processes, undefined]) {
    const current = saved.timeline;
    const { story } = storyDrop(current.stories[0], target?.categoryId ?? '', target, 15, 50);
    saved = await commitTimeline(
      owner,
      { ...current, stories: [story] },
      current.stories,
      actor('owner'),
      false,
      saved.revision,
      current.processes,
    );
    const read = (await loadTimeline(owner, t.id))!.timeline;
    assert.deepEqual(read.processes, t.processes);
    assert.equal(read.stories.length, 1);
    assert.equal(read.stories[0].id, story.id);
    assert.equal(read.stories[0].processId, target?.id);
    assert.equal(read.stories[0].categoryId, story.categoryId);
    assert.deepEqual(read.stories[0].startDate, startDate);
  }
});

test('multiple overlapping processes retain independent story links in a single save', async () => {
  const owner = db('owner'),
    t = sample(25);
  t.processes = t.stories.map((s, i) => ({
    id: 'p' + i,
    title: 'История ' + i,
    categoryId: '',
    description: '',
    startDate: { era: 'AD', year: 1900 },
    endDate: { era: 'AD', year: 2000 },
  }));
  t.stories = t.stories.map((s, i) => ({ ...s, processId: t.processes[i].id }));
  await commitTimeline(owner, t, [], actor('owner'), false, null);
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.timeline.processes.length, 25);
  for (const story of loaded!.timeline.stories) assert.equal(story.processId, story.id.replace('e_', 'p'));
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
    const { stories, processes, ...meta } = data;
    assert.equal(processes.length, 0);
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

async function joinClass(timelineId: string, uid: string) {
  const pupil = db(uid);
  await setDoc(doc(pupil, 'timelines', timelineId, 'editors', uid), {
    uid,
    displayName: uid,
    role: 'editor',
    joinedWithCode: 'access',
    joinedAt: serverTimestamp(),
  });
  return pupil;
}
test(
  '30 simultaneous editors and their teacher observe all independent cards and shared history',
  { timeout: 60000 },
  async () => {
    const owner = db('owner'),
      t = sample(1);
    const initial = await commitTimeline(owner, t, [], actor('owner'), false, null);
    const base = initial.timeline;
    const root = doc(owner, 'timelines', t.id);
    await setDoc(doc(root, 'config/groupEdit'), { code: 'access', updatedAt: serverTimestamp() });
    const clients = await Promise.all(Array.from({ length: 30 }, (_, i) => joinClass(t.id, 'student' + i)));
    const stops: (() => void)[] = [];
    const sessions = [owner, ...clients].map((client) => {
      let start!: () => void;
      const ready = new Promise<void>((resolve) => {
        start = resolve;
      });
      const observed = new Promise<void>((resolve, reject) => {
        stops.push(
          watchTimeline(
            client,
            t.id,
            (s) => {
              start();
              if (new Set(s.timeline.stories.map((card) => card.authorId)).size === 31 && s.revision === 31)
                resolve();
            },
            reject,
            () => {},
          ),
        );
      });
      return { ready, observed };
    });
    try {
      await Promise.all(sessions.map((s) => s.ready));
      await Promise.all(
        clients.map((client, i) => {
          const uid = 'student' + i;
          const story = { ...base.stories[0], id: 'card' + i, title: uid, authorId: uid };
          return commitTimeline(
            client,
            { ...base, stories: [...base.stories, story] },
            base.stories,
            actor(uid),
            true,
            1,
            [],
            base,
          );
        }),
      );
      await Promise.all(sessions.map((s) => s.observed));
      const final = await loadTimeline(owner, t.id);
      assert.equal(final?.revision, 31);
      assert.equal(new Set(final?.timeline.stories.map((s) => s.authorId)).size, 31);
      assert.equal((await getDocs(collection(root, 'history'))).size, 30);
      assert.equal((await getDoc(doc(root, 'stories/card0'))).data()?.version, 1);
    } finally {
      for (const stop of stops) stop();
    }
  },
);

test('classroom restrictions, presence, comments, moderation and revocation are enforced', async () => {
  const owner = db('owner'),
    t = sample(1);
  t.privacy = 'public';
  const base = (await commitTimeline(owner, t, [], actor('owner'), false, null)).timeline;
  const root = doc(owner, 'timelines', t.id);
  await setDoc(doc(root, 'config/groupEdit'), { code: 'access', updatedAt: serverTimestamp() });
  const member = await joinClass(t.id, 'pupil');
  const path = doc(member, 'timelines', t.id);
  const by = { uid: 'pupil', name: 'Pupil', at: serverTimestamp() };
  const lesson = {
    ...emptyLesson,
    active: true,
    groups: { one: { name: 'A', from: 1900, to: 2000, category: '' } },
    assignments: { pupil: 'one' },
  };
  const room = doc(root, 'lesson/current');
  await assertFails(setDoc(doc(path, 'lesson/current'), lesson));
  await setDoc(room, lesson);
  const entry = { ...by, storyId: 'e_0', text: 'Question' };
  const comment = doc(path, 'comments/question');
  await setDoc(comment, entry);
  await assertFails(setDoc(doc(path, 'comments/fake'), { ...entry, uid: 'owner' }));
  await assertFails(getDoc(doc(db('unknown'), 'timelines', t.id, 'comments/question')));
  const presence = doc(path, 'presence/session');
  await setDoc(presence, {
    ...by,
    storyId: 'e_0',
    year: 1957,
    lane: '',
    cursor: true,
    field: 'intro',
    zoom: 5,
    center: 1960,
  });
  const story = { ...base.stories[0], id: 'new', authorId: 'pupil' };
  const add = (year: number) =>
    commitTimeline(
      member,
      { ...base, stories: [...base.stories, { ...story, startDate: { year, era: 'AD' }, endDate: null }] },
      base.stories,
      actor('pupil'),
      true,
      1,
      [],
      base,
    );
  await assertFails(add(2100));
  await updateDoc(room, { locked: true });
  await assertFails(add(1957));
  await updateDoc(room, { locked: false, review: true });
  await assertFails(add(1957));
  await setDoc(doc(path, 'proposals/new'), { ...by, story });
  await assertFails(deleteDoc(doc(path, 'proposals/new')));
  await deleteDoc(doc(root, 'proposals/new'));
  await updateDoc(room, { review: false });
  await add(1957);
  const version = await loadTimeline(member, t.id);
  const updated = version!.timeline;
  const edit = {
    ...updated,
    stories: updated.stories.map((s) => (s.id === 'new' ? { ...s, body: 'Описание' } : s)),
  };
  await commitTimeline(member, edit, updated.stories, actor('pupil'), true, 2, [], updated);
  const saved = await getDoc(doc(root, 'stories/new'));
  assert.equal(saved.data()?.version, 2);
  assert.equal(saved.data()?.body, 'Описание');
  assert.ok(saved.data()?.textState);
  await assert.rejects(
    commitTimeline(member, edit, updated.stories, actor('pupil'), true, 2, [], updated),
    RevisionConflict,
  );
  await deleteDoc(doc(root, 'editors/pupil'));
  await assertFails(getDoc(presence));
  await assertFails(getDoc(comment));
  await assertFails(getDocs(collection(path, 'history')));
});

test('WebSocket joins two Yjs replicas and disconnects a revoked editor', { timeout: 20000 }, async () => {
  const { createServer } = await import('../server/collaboration');
  const { initializeApp, deleteApp } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const { HocuspocusProvider } = await import('@hocuspocus/provider');
  const { storyDoc } = await import('../src/application/timeline/sharedText');
  const owner = db('owner'),
    t = sample(1);
  t.stories[0].body = 'Полтавская битва';
  const base = (await commitTimeline(owner, t, [], actor('owner'), false, null)).timeline;
  const root = doc(owner, 'timelines', t.id);
  await setDoc(doc(root, 'config/groupEdit'), { code: 'access', updatedAt: serverTimestamp() });
  await joinClass(t.id, 'writer');
  const app = initializeApp({ projectId: 'demo-lenta' }, 'test-sync');
  const server = createServer(
    getFirestore(app),
    async (uid) => ({ uid, email_verified: true, exp: Date.now() / 1000 + 3600 }),
    0,
  );
  await server.listen();
  const clients: InstanceType<typeof HocuspocusProvider>[] = [];
  const synced = new Set<string>();
  let revoked = false;
  async function waitFor(check: () => boolean) {
    for (let i = 0; i < 150; i++) {
      if (check()) return;
      await new Promise((resolve) => setTimeout(resolve, 35));
    }
    assert.fail('Socket condition timed out: ' + [...synced]);
  }
  try {
    for (const uid of ['owner', 'writer']) {
      const provider = new HocuspocusProvider({
        url: 'ws://127.0.0.1:' + server.address.port,
        name: t.id + ':story:e_0',
        document: storyDoc(base.stories[0]),
        token: uid,
        onSynced: ({ state }) => {
          if (state) synced.add(uid);
        },
        onClose: () => {
          if (uid === 'writer') revoked = true;
        },
        onAuthenticationFailed: () => {
          if (uid === 'writer') revoked = true;
        },
      });
      clients.push(provider);
    }
    await waitFor(() => synced.size === 2);
    const [a, b] = clients.map((c) => c.document.getText('body'));
    a.insert(0, 'FIRST ');
    b.insert(b.length, ' LAST');
    await waitFor(() => a.toString() === b.toString());
    assert.equal(a.toString(), 'FIRST ' + base.stories[0].body + ' LAST');
    assert.equal(revoked, false);
    await deleteDoc(doc(root, 'editors/writer'));
    await waitFor(() => revoked);
  } finally {
    for (const c of clients) {
      c.destroy();
      c.document.destroy();
    }
    await server.destroy();
    await deleteApp(app);
  }
});
