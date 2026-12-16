import {
  doc,
  deleteField,
  increment,
  onSnapshot,
  collection,
  query,
  orderBy,
  documentId,
  limit,
  startAfter,
  getDocsFromServer,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  type Firestore,
  type DocumentData,
} from 'firebase/firestore';
import type { Story, TimelineData } from '../../types/timeline';
import { watchTimeline } from './liveTimeline';
import { equal } from '../../application/timeline/merge';
import { editedDoc, encodeText, textFields } from '../../application/timeline/sharedText';
import { metadata, versionDelta } from '../../application/timeline/versions';
import { normalizeStoryGroup } from '../../utils/storyGroups';
import { toPortableAssetUrl } from '../../utils/assetPaths';
import { decodeTimeline } from '../validation/timelineSchema';
import { RevisionConflict, type TimelineSnapshot, type Actor } from '../../application/timeline/projects';

function clampStr(value: string | undefined, max: number) {
  return (value ?? '').trim().slice(0, max);
}
function sanitizeStoryPayload(story: Story, timelineId: string, authorId: string) {
  return {
    id: story.id,
    timelineId,
    authorId,
    title: story.title,
    intro: story.intro,
    body: story.body,
    startDate: story.startDate,
    endDate: story.endDate ?? null,
    sortKey: Number.isFinite(story.sortKey) ? story.sortKey : 0,
    ...(story.processId ? { processId: story.processId } : {}),
    categoryId: clampStr(story.categoryId, 128),
    ...(story.groupName !== undefined ? { groupName: normalizeStoryGroup(story.groupName) } : {}),
    tags: (story.tags || [])
      .slice(0, 15)
      .map((t) => clampStr(t, 40))
      .filter(Boolean),
    link: clampStr(story.link, 1000),
    media: (story.media || []).slice(0, 12).map((m) => ({
      id: m.id,
      type: m.type,
      url: toPortableAssetUrl(clampStr(m.url, 1000)),
      caption: clampStr(m.caption, 300),
      credit: clampStr(m.credit, 160),
      index: Number.isFinite(m.index) ? m.index : 1,
    })),
  };
}

function sanitizeTimelineDoc(tl: TimelineData, ownerId: string, ownerName: string) {
  return {
    id: tl.id,
    timeSystem: 'astronomical-v1',
    ownerId,
    ownerName: clampStr(ownerName, 100) || 'Автор',
    title: clampStr(tl.title, 160) || 'Временная шкала',
    intro: clampStr(tl.intro, 1000),
    about: clampStr(tl.about, 5000),
    introImage: toPortableAssetUrl(clampStr(tl.introImage, 1000)),
    opensAt: tl.opensAt,
    startYear: Number.isFinite(tl.startYear) ? tl.startYear : 1950,
    endYear: Number.isFinite(tl.endYear) ? tl.endYear : 2030,
    privacy: tl.privacy,
    groupEditEnabled: Boolean(tl.groupEditEnabled),
    look: { ...tl.look, backgroundImage: toPortableAssetUrl(tl.look.backgroundImage) },
    settings: tl.settings,
    categories: (tl.categories || []).slice(0, 20),
    periods: (tl.periods || []).slice(0, 30),
  };
}

function revision(data: DocumentData) {
  const n = data.revision ?? 0;
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Некорректная ревизия проекта');
  return Number(n);
}

// Server reads only. A changed parent revision invalidates the entire page set.
export async function loadTimeline(db: Firestore, id: string): Promise<TimelineSnapshot | null> {
  const parent = doc(db, 'timelines', id);
  for (let attempt = 0; attempt < 3; attempt++) {
    const first = await getDocFromServer(parent);
    if (!first.exists()) return null;
    const version = revision(first.data());
    const stories: DocumentData[] = [];
    let cursor: string | undefined;
    while (true) {
      const page = await getDocsFromServer(
        query(
          collection(parent, 'stories'),
          orderBy(documentId()),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(150),
        ),
      );
      for (const item of page.docs) stories.push({ ...item.data(), id: item.id });
      if (page.size < 150) break;
      cursor = page.docs[page.size - 1].id;
    }
    const processes = (await getDocsFromServer(collection(parent, 'processes'))).docs.map((item) => ({
      ...item.data(),
      id: item.id,
    }));
    const last = await getDocFromServer(parent);
    if (!last.exists()) return null;
    if (version !== revision(last.data())) continue;
    const timeline = decodeTimeline({ ...last.data(), id, stories, processes });
    timeline.stories.sort((a, b) => a.sortKey - b.sortKey);
    return { timeline, revision: version };
  }
  // A class can keep writing through all three paginated reads. Bootstrap
  // from a single consistent listener barrier instead of failing to open.
  return new Promise((resolve, reject) => {
    const stop = watchTimeline(
      db,
      id,
      (s) => {
        cleanup();
        resolve(s);
      },
      (e) => {
        cleanup();
        reject(e);
      },
      () => {},
    );
    const timeout = setTimeout(() => {
      cleanup();
      reject(new RevisionConflict());
    }, 15000);
    function cleanup() {
      clearTimeout(timeout);
      stop();
    }
  });
}

// A null revision is create-only. Legacy documents without revision start at zero.
// Never fetch the revision after committing: that could acknowledge someone else's write.
export async function commitTimeline(
  db: Firestore,
  timeline: TimelineData,
  previous: Story[],
  actor: Actor,
  groupOnly: boolean,
  expected: number | null,
  previousProcesses: TimelineData['processes'] = [],
  baseline?: TimelineData,
): Promise<TimelineSnapshot> {
  const parent = doc(db, 'timelines', timeline.id);
  const beforeProcesses = new Map((expected === null ? [] : previousProcesses).map((p) => [p.id, p]));
  const processIds = new Set(timeline.processes.map((p) => p.id));
  const before = new Map((expected === null ? [] : previous).map((s) => [s.id, s]));
  const ids = new Set(timeline.stories.map((s) => s.id));
  const changes = timeline.stories.filter((s) => !equal(s, before.get(s.id)));
  const removed = [...before.keys()].filter((id) => !ids.has(id));
  const stories = timeline.stories.map((s) => {
    const prior = before.get(s.id);
    const payload = sanitizeStoryPayload(s, timeline.id, prior?.authorId || actor.uid);
    let textState = prior?.textState;
    if (s.textState !== textState || (prior && textFields.some((k) => s[k] !== prior[k]))) {
      const shared = editedDoc(prior ?? s, s);
      textState = encodeText(shared);
      shared.destroy();
    }
    return textState ? { ...payload, textState } : payload;
  });
  const payloads = new Map(stories.map((s) => [s.id, s]));
  const touched = [...changes.map((s) => s.id), ...removed];
  // Independent cards use document preconditions. Increment the parent as an
  // invalidation signal without reading (and thus locking) it in this transaction.
  const cardsOnly =
    baseline &&
    expected !== null &&
    touched.length > 0 &&
    touched.length <= 50 &&
    equal(metadata(timeline), metadata(baseline)) &&
    equal(timeline.processes, baseline.processes);
  const history = doc(collection(parent, 'history'));
  try {
    const result = await runTransaction(db, async (tx) => {
      if (cardsOnly) {
        const docs = await Promise.all(touched.map((id) => tx.get(doc(parent, 'stories', id))));
        for (const snap of docs) {
          const prior = before.get(snap.id);
          if (snap.exists() !== !!prior) throw new RevisionConflict();
          if (prior) {
            const actual = decodeTimeline({ ...baseline, stories: [snap.data()] }).stories[0];
            if (!equal(actual, prior)) throw new RevisionConflict();
          }
        }
      }
      const current = cardsOnly ? null : await tx.get(parent);
      const data = cardsOnly ? baseline : current?.data();
      const version = cardsOnly ? expected : data ? revision(data) : null;
      if (version !== expected) throw new RevisionConflict();
      const next = (version ?? 0) + 1;
      const stamp = { revision: cardsOnly ? increment(1) : next, updatedAt: serverTimestamp() };
      const meta = sanitizeTimelineDoc(
        timeline,
        data?.ownerId ?? actor.uid,
        timeline.ownerName || actor.displayName || 'Автор',
      );
      if (groupOnly && !data) throw new RevisionConflict();
      const patch = groupOnly ? { categories: meta.categories, periods: meta.periods } : meta;
      const saved = decodeTimeline({ ...data, ...patch, stories, processes: timeline.processes, isDemo: false });
      if (cardsOnly) tx.update(parent, stamp);
      else if (data) tx.update(parent, { ...patch, ...stamp });
      else tx.set(parent, { ...meta, ...stamp, createdAt: serverTimestamp() });
      for (const process of saved.processes) {
        if (!equal(process, beforeProcesses.get(process.id))) {
          const processRef = doc(parent, 'processes', process.id);
          if (beforeProcesses.has(process.id)) tx.update(processRef, { ...process, version: increment(1) });
          else tx.set(processRef, { ...process, version: 1 });
        }
      }
      for (const id of beforeProcesses.keys()) {
        if (!processIds.has(id)) tx.delete(doc(parent, 'processes', id));
      }
      for (const story of changes) {
        const ref = doc(collection(parent, 'stories'), story.id);
        const payload = { ...payloads.get(story.id)!, version: increment(1), updatedAt: serverTimestamp() };
        if (before.has(story.id))
          tx.update(ref, {
            ...payload,
            ...(before.get(story.id)?.groupName !== undefined && story.groupName === undefined
              ? { groupName: deleteField() }
              : {}),
            ...(before.get(story.id)?.processId && !story.processId ? { processId: deleteField() } : {}),
          });
        else tx.set(ref, { ...payload, createdAt: serverTimestamp() });
      }
      for (const id of removed) tx.delete(doc(collection(parent, 'stories'), id));
      if (baseline) {
        const delta = versionDelta(baseline, saved);
        const content = JSON.stringify(delta, (k, v) => (k === 'textState' || k === 'after' ? undefined : v));
        const parts = content.match(/[\s\S]{1,180000}/gu) ?? [];
        const first = delta.stories[0] ?? delta.processes[0];
        const summary = first ? first.after?.title || first.before?.title || 'Событие' : 'Настройки ленты';
        const author = {
          uid: actor.uid,
          name: clampStr(actor.displayName || 'Участник ' + actor.uid.slice(0, 4), 80) || 'Участник',
          at: serverTimestamp(),
        };
        tx.set(history, {
          ...author,
          summary: summary.slice(0, 200),
          count: parts.length,
          storyIds: delta.stories.map((c) => c.id).slice(0, 500),
          content: parts[0],
        });
        for (let i = 1; i < parts.length; i++)
          tx.set(doc(parent, 'historyParts', history.id + '_' + i), { ...author, content: parts[i] });
      }
      return { timeline: saved, revision: cardsOnly ? expected : next };
    });
    if (cardsOnly) {
      // This is a lower bound for the next consistent listener snapshot, NOT
      // the acknowledged revision. Other cards may have changed concurrently.
      const fence = await getDocFromServer(parent).catch(() => null);
      return { ...result, minimumRevision: fence?.exists() ? revision(fence.data()) : expected + 1 };
    }
    return result;
  } catch (error) {
    // Rules can reject the stale revision before the SDK retries a transaction.
    if (error instanceof Error && 'code' in error && error.code === 'permission-denied') {
      const latest = await getDocFromServer(parent).catch(() => null);
      if (latest?.exists() && revision(latest.data()) !== expected) throw new RevisionConflict();
    }
    throw error;
  }
}
export function watchEditorRole(db: Firestore, id: string, uid: string, notify: (role: 'editor' | null) => void) {
  let member = false,
    enabled = false;
  const emit = () => notify(enabled && member ? 'editor' : null);
  const parent = doc(db, 'timelines', id);
  const stopTimeline = onSnapshot(
    parent,
    { includeMetadataChanges: true },
    (snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      enabled = snap.data()?.groupEditEnabled === true;
      emit();
    },
    () => {
      enabled = false;
      emit();
    },
  );
  const stopMember = onSnapshot(
    doc(parent, 'editors', uid),
    { includeMetadataChanges: true },
    (snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      member = snap.data()?.role === 'editor';
      emit();
    },
    () => {
      member = false;
      emit();
    },
  );
  return () => {
    stopTimeline();
    stopMember();
  };
}
