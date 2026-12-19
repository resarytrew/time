import { itemAt } from '../src/utils/array';
import { lessonSchema } from '../src/domain/timeline/lesson';
import { invitationCode, newInvitationCode, stored } from '../src/domain/timeline/schemas';
import { decodeTimeline, memberSchema } from '../src/infrastructure/validation/timelineSchema';
import { submitProposals } from '../src/infrastructure/firebase/proposals';
import { validateWrite } from '../src/infrastructure/firebase/validateWrite';
import { changeLesson } from '../src/infrastructure/firebase/lesson';
import { deleteProject, markDeleting } from '../src/infrastructure/firebase/deleteProject';
import { listProjects } from '../src/infrastructure/firebase/projectList';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment,
  assertFails,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  writeBatch,
  getDocs,
  collection,
  doc,
  updateDoc,
  getDoc,
  setDoc,
  serverTimestamp,
  deleteDoc,
  type Firestore,
} from 'firebase/firestore';
import {
  loadTimeline,
  commitTimeline,
  watchEditorRole,
} from '../src/infrastructure/firebase/timelineRepository';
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
  const story = itemAt(createDemoTimeline().stories, 0);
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
  const first = await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.revision, 1);
  assert.deepEqual(new Set(loaded?.timeline.stories.map((s) => s.id)), new Set(t.stories.map((s) => s.id)));
  const edited = {
    ...first.timeline,
    stories: first.timeline.stories.slice(1).map((s) => ({ ...s, title: 'Changed' })),
  };
  await commitTimeline(owner, {
    timeline: edited,
    actor: actor('owner'),
    revision: 1,
    baseline: first.timeline,
  });
  const latest = await loadTimeline(owner, t.id);
  assert.equal(latest?.timeline.stories.length, 499);
  assert.ok(latest?.timeline.stories.every((s) => s.title === 'Changed'));
});
test('private project, real membership, restricted editor fields, revocation and rollback', async () => {
  const owner = db('owner'),
    other = db('other'),
    t = sample(1);
  const saved = await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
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
  const story = itemAt(saved.timeline.stories, 0);
  await assertFails(
    updateDoc(doc(other, path), { revision: 2, title: 'Forbidden', updatedAt: serverTimestamp() }),
  );
  await assertFails(
    updateDoc(doc(other, path + '/stories/' + story.id), {
      title: 'Standalone',
      updatedAt: serverTimestamp(),
    }),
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
  const next = await commitTimeline(other, {
    timeline: changed,
    actor: actor('other'),
    revision: 1,
    baseline: saved.timeline,
  });
  assert.equal(next.timeline.title, t.title);
  assert.equal(itemAt(next.timeline.stories, 0).authorId, 'owner');
  await deleteDoc(doc(owner, path + '/editors/other'));
  await assertFails(getDoc(doc(other, path)));
  const invalid = { ...t, title: 'Must roll back', stories: [{ ...story, title: 'Lost' }] };
  await assertFails(
    commitTimeline(owner, {
      timeline: invalid,
      actor: actor('owner'),
      revision: 2,
      baseline: { ...t, stories: [{ ...story, authorId: 'other' }] },
    }),
  );
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.revision, 2);
  assert.equal(loaded?.timeline.stories[0]?.title, 'Changed');
  assert.equal(loaded?.timeline.stories[0]?.processId, process.id);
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
  t.stories[0] = {
    ...itemAt(t.stories, 0),
    processId: p.id,
    startDate: { year: 1709, era: 'AD' },
    endDate: null,
  };
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const loaded = (await loadTimeline(owner, t.id))!.timeline;
  assert.deepEqual(loaded.processes, [p]);
  assert.equal(itemAt(loaded.stories, 0).processId, p.id);
  const path = 'timelines/' + t.id;
  const ref = doc(owner, path + '/processes/war');
  await assertFails(getDoc(doc(db('other'), path + '/processes/war')));
  await assertFails(updateDoc(ref, { title: 'No revision' }));
  await assertFails(deleteDoc(ref));
  assert.throws(() => decodeTimeline({ ...loaded, processes: [{ ...p, categoryId: 'missing' }] }));
  for (const patch of [
    { id: 'other' },
    { title: '' },
    { categoryId: 0 },
    { categoryId: 'missing' },
    { admin: true },
    { description: 'x'.repeat(4001) },
    { endDate: { year: 1600, era: 'AD' } },
    { endDate: { year: 1721, era: 'AD', month: 2, day: 29 } },
  ]) {
    const batch = writeBatch(owner);
    batch.update(doc(owner, path), { revision: 2, updatedAt: serverTimestamp() });
    batch.update(ref, { version: 2, ...patch });
    await assertFails(batch.commit());
  }
  for (const patch of [
    { processId: 'missing' },
    { processId: 'bad/id' },
    { processId: 123 },
    { startDate: { year: 1699, era: 'AD' as const } },
    { endDate: { year: 1722, era: 'AD' as const } },
  ]) {
    const batch = writeBatch(owner);
    batch.update(doc(owner, path), { revision: 2, updatedAt: serverTimestamp() });
    const card = itemAt(loaded.stories, 0);
    const validation = await validateWrite(owner, 'owner', [
      { ...card, ...patch, processId: card.processId },
    ]);
    validation.consume(batch);
    batch.update(doc(owner, path + '/stories/e_0'), {
      ...patch,
      ...validation.fields(card.id),
      version: 2,
      updatedAt: serverTimestamp(),
    });
    await assertFails(batch.commit());
    await validation.cleanup();
  }
  await commitTimeline(owner, {
    timeline: removeProcess(loaded, p.id),
    actor: actor('owner'),
    revision: 1,
    baseline: loaded,
  });
  const after = await loadTimeline(owner, t.id);
  assert.deepEqual(after?.timeline.processes, []);
  assert.equal(after?.timeline.stories.length, 1);
  assert.ok(!('processId' in itemAt(after!.timeline.stories, 0)));
});

test('public processes can be read but guests and unverified users cannot update them', async () => {
  const t = sample(0);
  t.privacy = 'public';
  t.processes = [
    {
      id: 'transition',
      title: 'Рубеж эр',
      description: '',
      categoryId: '',
      startDate: { year: 1, era: 'BC', month: 2, day: 29 },
      endDate: { year: 1, era: 'AD' },
    },
  ];
  await commitTimeline(db('owner'), { timeline: t, actor: actor('owner'), revision: null });
  const guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
  const unverified = env
    .authenticatedContext('owner', { email_verified: false })
    .firestore() as unknown as Firestore;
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
  const saved = await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const target = itemAt(t.categories, 0).id;
  const updated = moveProcess(
    {
      ...t,
      processes: [{ ...itemAt(t.processes, 0), description: 'Документы' }],
      stories: t.stories.map((s) => ({ ...s, title: 'Новое название' })),
    },
    'process',
    target,
  );
  await commitTimeline(owner, {
    timeline: updated,
    actor: actor('owner'),
    revision: 1,
    baseline: saved.timeline,
  });
  const read = await loadTimeline(owner, t.id);
  assert.equal(read?.timeline.processes[0]?.description, 'Документы');
  assert.equal(read?.timeline.processes[0]?.categoryId, target);
  assert.equal(read?.timeline.stories.length, 6);
  assert.ok(read?.timeline.stories.every((s) => s.categoryId === target));
  assert.ok(read?.timeline.stories.every((s) => s.processId === 'process' && s.title === 'Новое название'));
});

test('linking, reparenting and detaching one story persists without changing either process', async () => {
  const owner = db('owner');
  const t = sample(1);
  const startDate = { year: 1709, era: 'AD' as const };
  t.stories[0] = { ...itemAt(t.stories, 0), startDate, endDate: null };
  t.processes = ['first', 'second'].map((id, i) => ({
    id,
    title: id,
    description: '',
    categoryId: i ? itemAt(t.categories, 0).id : '',
    startDate,
    endDate: startDate,
  }));
  let saved = await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  for (const target of [...t.processes, undefined]) {
    const current = saved.timeline;
    const { story } = storyDrop(itemAt(current.stories, 0), target?.categoryId ?? '', target, 15, 50);
    saved = await commitTimeline(owner, {
      timeline: { ...current, stories: [story] },
      actor: actor('owner'),
      revision: saved.revision,
      baseline: current,
    });
    const read = (await loadTimeline(owner, t.id))!.timeline;
    assert.deepEqual(read.processes, t.processes);
    assert.equal(read.stories.length, 1);
    assert.equal(itemAt(read.stories, 0).id, story.id);
    assert.equal(itemAt(read.stories, 0).processId, target?.id);
    assert.equal(itemAt(read.stories, 0).categoryId, story.categoryId);
    assert.deepEqual(itemAt(read.stories, 0).startDate, startDate);
  }
});

test('multiple overlapping processes retain independent story links in a single save', async () => {
  const owner = db('owner'),
    t = sample(25);
  t.processes = t.stories.map((_, i) => ({
    id: 'p' + i,
    title: 'История ' + i,
    categoryId: '',
    description: '',
    startDate: { era: 'AD', year: 1900 },
    endDate: { era: 'AD', year: 2000 },
  }));
  t.stories = t.stories.map((s, i) => ({ ...s, processId: itemAt(t.processes, i).id }));
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.timeline.processes.length, 25);
  for (const story of loaded!.timeline.stories) assert.equal(story.processId, story.id.replace('e_', 'p'));
});

test('two writers with the same revision cannot both commit', async () => {
  const owner = db('owner'),
    t = sample(1);
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const results = await Promise.allSettled(
    ['first', 'second'].map((title) =>
      commitTimeline(db('owner'), {
        timeline: { ...t, title, stories: t.stories.map((s) => ({ ...s, title })) },
        actor: actor('owner'),
        revision: 1,
        baseline: t,
      }),
    ),
  );
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  assert.ok(results.some((r) => r.status === 'rejected' && r.reason instanceof RevisionConflict));
  const loaded = await loadTimeline(owner, t.id);
  assert.equal(loaded?.revision, 2);
  assert.equal(loaded?.timeline.title, loaded?.timeline.stories[0]?.title);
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
  const next = await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: 0, baseline: t });
  assert.equal(next.revision, 1);
  await assert.rejects(
    commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: 0, baseline: t }),
    RevisionConflict,
  );
});

test(
  'live membership tracks join, group switch and removal for a public project',
  { timeout: 15000 },
  async () => {
    const owner = db('owner'),
      member = db('member'),
      t = sample(1);
    t.privacy = 'public';
    await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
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
      await updateDoc(doc(owner, path), {
        groupEditEnabled: false,
        revision: 2,
        updatedAt: serverTimestamp(),
      });
      assert.equal(await pending.promise, null);
      await assertFails(
        commitTimeline(member, { timeline: t, actor: actor('member'), revision: 2, baseline: t }),
      );
      pending = nextRole();
      expected = 'editor';
      await updateDoc(doc(owner, path), {
        groupEditEnabled: true,
        revision: 3,
        updatedAt: serverTimestamp(),
      });
      assert.equal(await pending.promise, 'editor');
      pending = nextRole();
      expected = null;
      await deleteDoc(doc(owner, path + '/editors/member'));
      assert.equal(await pending.promise, null);
      await assertFails(
        commitTimeline(member, { timeline: t, actor: actor('member'), revision: 3, baseline: t }),
      );
    } finally {
      stop();
    }
  },
);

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
    const initial = await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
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
          const story = { ...itemAt(base.stories, 0), id: 'card' + i, title: uid, authorId: uid };
          return commitTimeline(client, {
            timeline: { ...base, stories: [...base.stories, story] },
            actor: actor(uid),
            revision: 1,
            baseline: base,
          });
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
  const base = (await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null })).timeline;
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
  const story = { ...itemAt(base.stories, 0), id: 'new', authorId: 'pupil' };
  const add = (year: number) =>
    commitTimeline(member, {
      timeline: {
        ...base,
        stories: [...base.stories, { ...story, startDate: { year, era: 'AD' }, endDate: null }],
      },
      actor: actor('pupil'),
      revision: 1,
      baseline: base,
    });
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
  await commitTimeline(member, { timeline: edit, actor: actor('pupil'), revision: 2, baseline: updated });
  const saved = await getDoc(doc(root, 'stories/new'));
  assert.equal(saved.data()?.version, 2);
  assert.equal(saved.data()?.body, 'Описание');
  assert.ok(saved.data()?.textState);
  await assert.rejects(
    commitTimeline(member, { timeline: edit, actor: actor('pupil'), revision: 2, baseline: updated }),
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
  itemAt(t.stories, 0).body = 'Полтавская битва';
  const base = (await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null })).timeline;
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
        document: storyDoc(itemAt(base.stories, 0)),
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
    assert.ok(a && b);
    a.insert(0, 'FIRST ');
    b.insert(b.length, ' LAST');
    await waitFor(() => a.toString() === b.toString());
    assert.equal(a.toString(), 'FIRST ' + itemAt(base.stories, 0).body + ' LAST');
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

test('owner resumes partial cleanup, writes stop and private membership ends at deletion', async () => {
  const owner = db('owner'),
    t = sample(3);
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const root = doc(owner, 'timelines', t.id);
  await setDoc(doc(root, 'config/groupEdit'), { code: 'access', updatedAt: serverTimestamp() });
  const pupil = await joinClass(t.id, 'reader');
  const peer = doc(pupil, 'timelines', t.id);
  await updateDoc(root, { groupEditEnabled: false, revision: 2, updatedAt: serverTimestamp() });
  assert.ok((await getDoc(peer)).exists());
  await updateDoc(root, { groupEditEnabled: true, revision: 3, updatedAt: serverTimestamp() });
  await assertFails(markDeleting(pupil, t.id));
  await assertFails(deleteDoc(root));
  await env.withSecurityRulesDisabled(async (context) => {
    const admin = context.firestore() as unknown as Firestore;
    const batch = writeBatch(admin);
    for (let i = 3; i < 405; i++) {
      const id = 'e_' + i;
      batch.set(doc(admin, 'timelines', t.id, 'stories', id), { ...itemAt(t.stories, 0), id });
    }
    await batch.commit();
  });
  await markDeleting(owner, t.id);
  await assertFails(getDoc(peer));
  await assertFails(updateDoc(root, { title: 'Changed', revision: 5, updatedAt: serverTimestamp() }));
  // Simulate a lost connection after the first committed page.
  const firstPage = writeBatch(owner);
  for (let i = 0; i < 200; i++) firstPage.delete(doc(root, 'stories', 'e_' + i));
  await firstPage.commit();
  assert.equal((await getDocs(collection(root, 'stories'))).size, 205);
  assert.equal(await loadTimeline(owner, t.id), null);
  assert.ok((await listProjects(owner, 'owner')).projects.find((row) => row.id === t.id)?.deleting);
  await deleteProject(owner, t.id);
  assert.equal((await getDoc(root)).exists(), false);
  await env.withSecurityRulesDisabled(async (context) => {
    const admin = context.firestore() as unknown as Firestore;
    assert.equal((await getDocs(collection(admin, 'timelines', t.id, 'stories'))).size, 0);
    assert.equal((await getDocs(collection(admin, 'timelines', t.id, 'editors'))).size, 0);
  });
});

test('all pages of the project list survive an incompatible row', async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    const admin = context.firestore() as unknown as Firestore;
    const batch = writeBatch(admin);
    for (let i = 0; i < 32; i++) {
      const row = createBlankTimeline('catalog', 'Owner');
      batch.set(doc(admin, 'timelines', row.id), i === 9 ? { ownerId: 'catalog' } : row);
    }
    await batch.commit();
  });
  const result = await listProjects(db('catalog'), 'catalog');
  assert.equal(result.projects.length, 31);
  assert.equal(result.skipped, 1);
});

test('two teacher sessions preserve independent assignments and flags', async () => {
  const teacher = db('owner'),
    second = db('owner'),
    t = sample(0);
  await commitTimeline(teacher, { timeline: t, actor: actor('owner'), revision: null });
  await changeLesson(teacher, t.id, {
    ...emptyLesson,
    active: true,
    groups: { one: { name: 'A', from: 1, to: 2020, category: '' } },
  });
  await Promise.all([
    changeLesson(teacher, t.id, (l) => ({ assignments: { ...l.assignments, x: 'one' } })),
    changeLesson(second, t.id, (l) => ({ assignments: { ...l.assignments, y: 'one' } })),
    changeLesson(second, t.id, { review: true }),
  ]);
  const result = await getDoc(doc(teacher, 'timelines', t.id, 'lesson/current'));
  assert.deepEqual(result.get('assignments'), { x: 'one', y: 'one' });
  assert.equal(result.get('review'), true);
});

test('full lists are accepted and malformed settings or later media entries are rejected', async () => {
  const owner = db('owner'),
    t = sample(1);
  t.categories = Array.from({ length: 20 }, (_, i) => ({ ...itemAt(t.categories, 0), id: 'c' + i }));
  t.periods = Array.from({ length: 30 }, (_, i) => ({
    ...itemAt(createDemoTimeline().periods, 0),
    id: 'p' + i,
  }));
  const card = itemAt(t.stories, 0);
  card.tags = Array.from({ length: 15 }, (_, i) => String(i));
  card.media = Array.from({ length: 12 }, (_, index) => ({
    id: 'item' + index,
    type: 'image',
    url: 'https://example.org/a',
    index,
    caption: '',
    credit: '',
  }));
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const root = doc(owner, 'timelines', t.id);
  const stamp = { revision: 2, updatedAt: serverTimestamp() };
  await assertFails(updateDoc(root, { ...stamp, 'look.zoom': -1 }));
  await assertFails(updateDoc(root, { ...stamp, 'settings.showSearch': 'false' }));
  const batch = writeBatch(owner);
  batch.update(root, stamp);
  batch.update(doc(root, 'stories', card.id), {
    media: [...card.media.slice(0, 11), 'oops'],
    version: 2,
    updatedAt: serverTimestamp(),
  });
  await assertFails(batch.commit());
  assert.equal((await getDoc(root)).get('revision'), 1);
  await updateDoc(root, { ...stamp, title: 'All fields' });
  const baseline = (await loadTimeline(owner, t.id))?.timeline;
  assert.ok(baseline);
  await commitTimeline(owner, {
    actor: actor('owner'),
    revision: 2,
    baseline,
    timeline: {
      ...baseline,
      periods: t.periods.slice(1),
      categories: t.categories.slice(1),
      look: { ...baseline.look, zoom: 5 },
      settings: { ...baseline.settings, showSearch: false },
    },
  });
});

function maximumStory() {
  const t = sample(1);
  const card = itemAt(t.stories, 0);
  card.tags = Array.from({ length: 15 }, (_, i) => String(i).padStart(40, 'a'));
  card.media = Array.from({ length: 12 }, (_, index) => ({
    id: 'm' + index,
    type: 'image',
    url: 'https://example.org',
    index,
    caption: '',
    credit: '',
  }));
  card.startDate = { year: 2000, era: 'AD', month: 2, day: 29, hour: 0, minute: 0 };
  card.endDate = { ...card.startDate, hour: 23, minute: 59 };
  card.processId = 'p';
  t.processes = [
    {
      id: 'p',
      title: 'P',
      description: '',
      categoryId: '',
      startDate: card.startDate,
      endDate: card.endDate,
    },
  ];
  return t;
}

test('dense linked dates and media are editable by a student', async () => {
  const t = maximumStory();
  const owner = db('owner');
  const { timeline: baseline } = await commitTimeline(owner, {
    timeline: t,
    actor: actor('owner'),
    revision: null,
  });
  const root = doc(owner, 'timelines', t.id);
  await setDoc(doc(root, 'config/groupEdit'), { code: 'access', updatedAt: serverTimestamp() });
  const member = await joinClass(t.id, 'pupil');
  await changeLesson(owner, t.id, {
    ...emptyLesson,
    active: true,
    groups: { a: { name: 'a', from: 2000, to: 2000, category: '' } },
    assignments: { pupil: 'a' },
  });
  const changed = {
    ...baseline,
    stories: baseline.stories.map((s) => ({
      ...s,
      title: 'New',
      startDate: { ...s.startDate, minute: 4 },
      media: s.media.map((m) => ({ ...m, caption: 'changed' })),
    })),
  };
  await commitTimeline(member, { timeline: changed, baseline, actor: actor('pupil'), revision: 1 });
  assert.equal((await getDoc(root)).get('revision'), 2);
});

test('dense batch of 30 stories with media retains every entry', async () => {
  const t = maximumStory();
  t.categories = Array.from({ length: 20 }, (_, index) => ({ ...itemAt(t.categories, 0), id: 'c' + index }));
  itemAt(t.processes, 0).categoryId = 'c19';
  t.stories = Array.from({ length: 30 }, (_, i) => ({ ...itemAt(t.stories, 0), id: 'a' + i }));
  const owner = db('owner');
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  assert.equal((await loadTimeline(owner, t.id))?.timeline.stories.length, 30);
});

test('lesson accepts all 30 groups and 200 assignments', async () => {
  const t = sample(0),
    owner = db('owner');
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  await changeLesson(owner, t.id, {
    ...emptyLesson,
    groups: Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => ['g' + i, { name: 'Group', category: '', from: 0, to: 2020 }]),
    ),
    assignments: Object.fromEntries(Array.from({ length: 200 }, (_, i) => ['u' + i, 'g' + (i % 30)])),
  });
});

test('parity for later entries, links, immutable validation pages and rollback', async () => {
  const t = maximumStory(),
    owner = db('owner');
  const card = itemAt(t.stories, 0);
  const root = doc(owner, 'timelines', t.id);
  const ref = doc(root, 'stories', card.id);
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const validation = await validateWrite(owner, 'owner', [card]);
  const fields = validation.fields(card.id);
  assert.ok(fields.validationId);
  const page = doc(owner, 'users', 'owner', 'validation', 'dates_' + fields.validationId);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const admin = ctx.firestore() as unknown as Firestore;
    assert.ok((await getDoc(doc(admin, page.path))).exists());
  });
  await assertFails(getDoc(page));
  await assertFails(deleteDoc(doc(db('other'), page.path)));
  const apply = (changes: object, checked = true) => {
    const batch = writeBatch(owner);
    batch.update(root, { revision: 2, updatedAt: serverTimestamp() });
    batch.update(ref, { ...(checked ? fields : {}), ...changes, version: 2, updatedAt: serverTimestamp() });
    validation.consume(batch);
    return batch.commit();
  };
  await assertFails(apply({ title: 'Missing page' }, false));
  for (const changes of [
    { tags: [...card.tags.slice(0, 14), 'x'.repeat(41)] },
    { media: [...card.media.slice(0, 11), itemAt(card.media, 0)] },
    { media: [...card.media.slice(0, 11), { ...itemAt(card.media, 11), url: '//example.org' }] },
    { endDate: { ...card.startDate, day: 30 } },
    { link: 'javascript:alert(1)' },
    { title: '   ' },
    { textState: '?' },
  ]) {
    assert.equal(stored.safeParse({ ...t, stories: [{ ...card, ...changes }] }).success, false);
    await assertFails(apply(changes));
  }
  await assertFails(apply({ startDate: { ...card.startDate, minute: 1 } }));
  await assertFails(
    updateDoc(page, {
      key: 'periods',
      at: serverTimestamp(),
      'entries.periods': [itemAt(createDemoTimeline().periods, 0)],
      ['entries.d_' + card.id]: { start: 0 },
    }),
  );
  assert.equal((await getDoc(root)).get('revision'), 1);
  await apply({ title: 'Confirmed' });
  assert.equal((await getDoc(ref)).get('version'), 2);
  await env.withSecurityRulesDisabled(async (ctx) => {
    assert.equal((await getDoc(doc(ctx.firestore() as unknown as Firestore, page.path))).exists(), false);
  });
});

test('parity for date validation, malformed media, categories and periods at upload', async () => {
  const owner = db('owner'),
    t = maximumStory(),
    card = itemAt(t.stories, 0);
  const badMedia = (changes: object) => [
    ...card.media.slice(0, 11),
    { ...itemAt(card.media, 11), ...changes },
  ];
  for (const changes of [
    { media: badMedia({ caption: 'x'.repeat(301) }) },
    { media: badMedia({ url: '//example.com' }) },
    { media: badMedia({ id: itemAt(card.media, 0).id }) },
    { tags: [...card.tags.slice(0, 14), 'a'.repeat(41)] },
    { endDate: { ...card.startDate, day: 30 } },
    { startDate: { ...card.startDate, hour: 10 }, endDate: { ...card.startDate, hour: 9 } },
  ]) {
    const invalid = { ...card, ...changes };
    assert.equal(stored.safeParse({ ...t, stories: [invalid] }).success, false);
    await assertFails(validateWrite(owner, 'owner', [invalid]));
  }
  const categories = Array.from({ length: 20 }, (_, i) => ({
    ...itemAt(t.categories, 0),
    id: 'cat' + i,
    color: i === 19 ? 'black' : '#112233',
  }));
  const period = itemAt(createDemoTimeline().periods, 0);
  const periods = [
    period,
    { ...period, id: 'later', endDate: { year: 1900, era: 'AD' as const, month: 2, day: 29 } },
  ];
  for (const lists of [{ categories }, { periods }]) {
    assert.equal(stored.safeParse({ ...t, ...lists }).success, false);
    await assertFails(validateWrite(owner, 'owner', [], lists));
  }
});

test('parity for the last group, invalid keys, assignments and a missing lesson check', async () => {
  const owner = db('owner'),
    t = sample(0);
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const root = doc(owner, 'timelines', t.id);
  const room = doc(root, 'lesson/current');
  const group = { name: 'A', category: '', from: 1, to: 10 };
  const groups = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['g' + i, group]));
  const valid = { ...emptyLesson, groups };
  assert.ok(lessonSchema.safeParse(valid).success);
  await assertFails(setDoc(room, valid));
  for (const patch of [
    { groups: { ...groups, g29: { ...group, from: 11 } } },
    { groups: { ...groups, g29: { ...group, name: 'x'.repeat(71) } } },
    { assignments: { student: 'unknown' } },
    { assignments: { ['x'.repeat(129)]: 'g0' } },
    { assignments: { 'bad/id': 'g0' } },
  ]) {
    const invalid = { ...valid, ...patch };
    assert.equal(lessonSchema.safeParse(invalid).success, false);
    const batch = writeBatch(owner);
    batch.set(room, invalid);
    batch.set(doc(root, 'checks/lesson'), { at: serverTimestamp() });
    await assertFails(batch.commit());
  }
  await changeLesson(owner, t.id, valid);
});

test('parity for legacy invitations and new codes', async () => {
  const owner = db('owner'),
    t = sample(0);
  await commitTimeline(owner, { timeline: t, actor: actor('owner'), revision: null });
  const config = doc(owner, 'timelines', t.id, 'config/groupEdit');
  assert.ok(invitationCode.safeParse('1234').success);
  for (const code of ['1234', '      ', 'x'.repeat(33)]) {
    assert.equal(newInvitationCode.safeParse(code).success, false);
    await assertFails(setDoc(config, { code, updatedAt: serverTimestamp() }));
  }
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore() as unknown as Firestore, config.path), {
      code: '1234',
      updatedAt: serverTimestamp(),
    }),
  );
  const member = db('legacy');
  const ref = doc(member, 'timelines', t.id, 'editors/legacy');
  const data = {
    uid: 'legacy',
    displayName: 'Legacy',
    role: 'editor',
    joinedWithCode: '1234',
    joinedAt: serverTimestamp(),
  };
  assert.ok(memberSchema.safeParse(data).success);
  await setDoc(ref, data);
  await setDoc(config, { code: 'access', updatedAt: serverTimestamp() });
});

test('parity for student proposals and edits with two media items', async () => {
  const owner = db('owner'),
    t = maximumStory();
  const root = doc(owner, 'timelines', t.id);
  const { timeline: baseline } = await commitTimeline(owner, {
    timeline: t,
    actor: actor('owner'),
    revision: null,
  });
  await setDoc(doc(root, 'config/groupEdit'), { code: 'access', updatedAt: serverTimestamp() });
  const member = await joinClass(t.id, 'pupil');
  await changeLesson(owner, t.id, {
    ...emptyLesson,
    active: true,
    review: true,
    groups: { g: { name: 'Group', from: 1999, to: 2001, category: '' } },
    assignments: { pupil: 'g' },
  });
  const card = itemAt(t.stories, 0);
  const pair = { ...card, media: card.media.slice(0, 2) };
  const proposal = { ...card, id: 'proposed', authorId: 'pupil' };
  const point = { ...pair, id: 'point', authorId: 'pupil', endDate: null };
  delete point.processId;
  const ref = doc(member, 'timelines', t.id, 'proposals', proposal.id);
  await assertFails(setDoc(ref, { uid: 'pupil', name: 'Pupil', at: serverTimestamp(), story: proposal }));
  await submitProposals(member, t.id, actor('pupil'), [
    proposal,
    { ...pair, id: 'second' },
    point,
    { ...point, id: 'single', media: pair.media.slice(0, 1) },
    { ...point, id: 'inline', media: pair.media.slice(0, 1), tags: point.tags.slice(0, 4) },
  ]);
  assert.equal((await getDocs(collection(root, 'proposals'))).size, 5);
  await assertFails(getDoc(ref));
  const { timeline: changed } = await commitTimeline(member, {
    timeline: { ...baseline, stories: [pair] },
    actor: actor('pupil'),
    baseline,
    revision: 1,
  });
  await commitTimeline(member, {
    timeline: { ...changed, stories: [{ ...point, id: pair.id, authorId: pair.authorId }] },
    actor: actor('pupil'),
    baseline: changed,
    revision: 2,
  });
});
