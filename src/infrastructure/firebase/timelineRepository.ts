import { validateWrite } from './validateWrite';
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
import { watchTimeline } from './liveTimeline';
import { equal } from '../../application/timeline/merge';
import { decodeTimeline } from '../validation/timelineSchema';
import {
  RevisionConflict,
  type TimelineSnapshot,
  type ProjectWrite,
} from '../../application/timeline/projects';
import { prepareWrite } from './prepareWrite';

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
    if (!first.exists() || first.get('deleting') === true) return null;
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
      const last = page.docs.at(-1);
      if (!last) break;
      cursor = last.id;
    }
    const processes = (await getDocsFromServer(collection(parent, 'processes'))).docs.map((item) => ({
      ...item.data(),
      id: item.id,
    }));
    const last = await getDocFromServer(parent);
    if (!last.exists() || last.get('deleting') === true) return null;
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
export async function commitTimeline(db: Firestore, command: ProjectWrite): Promise<TimelineSnapshot> {
  const { timeline, actor, revision: expected, baseline } = command;
  const parent = doc(db, 'timelines', timeline.id);
  const { cards, processChanges, cardsOnly, meta, patch, saved, history: entry } = prepareWrite(command);
  const history = doc(collection(parent, 'history'));
  // Omit unchanged lists. Older documents may lack optional fields filled
  // by Zod, and a title edit must not silently rewrite those lists.
  const { categories, periods, ...details } = patch;
  const lists = {
    ...(!equal(categories, baseline?.categories) ? { categories } : {}),
    ...(!equal(periods, baseline?.periods) ? { periods } : {}),
  };
  const validation = await validateWrite(
    db,
    actor.uid,
    cards.flatMap(({ story }) => (story ? [story] : [])),
    lists,
  );
  try {
    const result = await runTransaction(db, async (tx) => {
      if (cardsOnly) {
        await Promise.all(
          cards.map(async ({ id, before: prior }) => {
            const snap = await tx.get(doc(parent, 'stories', id));
            if (snap.exists() !== !!prior) throw new RevisionConflict();
            if (prior) {
              const actual = decodeTimeline({ ...baseline, stories: [snap.data()] }).stories[0];
              if (!equal(actual, prior)) throw new RevisionConflict();
            }
          }),
        );
      }
      const current = cardsOnly ? null : await tx.get(parent);
      const data = cardsOnly ? baseline : current?.data();
      const version = cardsOnly ? expected : data ? revision(data) : null;
      if (version !== expected) throw new RevisionConflict();
      const next = (version ?? 0) + 1;
      const stamp = {
        ...validation.metadata,
        revision: cardsOnly ? increment(1) : next,
        updatedAt: serverTimestamp(),
      };
      validation.consume(tx);
      if (cardsOnly) tx.update(parent, stamp);
      else if (data) tx.update(parent, { ...details, ...lists, ...stamp });
      else tx.set(parent, { ...meta, ...stamp, createdAt: serverTimestamp() });
      for (const { id, before, after } of processChanges) {
        const ref = doc(parent, 'processes', id);
        if (!after) tx.delete(ref);
        else if (before) tx.update(ref, { ...after, version: increment(1) });
        else tx.set(ref, { ...after, version: 1 });
      }
      for (const { id, before, story } of cards) {
        const ref = doc(parent, 'stories', id);
        if (!story) {
          tx.delete(ref);
          continue;
        }
        const payload = {
          ...story,
          ...validation.fields(id),
          version: increment(1),
          updatedAt: serverTimestamp(),
        };
        if (before)
          tx.update(ref, {
            ...payload,
            ...(before.groupName !== undefined && story.groupName === undefined
              ? { groupName: deleteField() }
              : {}),
            ...(before.processId && !story.processId ? { processId: deleteField() } : {}),
          });
        else tx.set(ref, { ...payload, createdAt: serverTimestamp() });
      }
      if (entry) {
        const { parts, summary, storyIds } = entry;
        const author = {
          uid: actor.uid,
          name: actor.displayName?.trim().slice(0, 80) || 'Участник ' + actor.uid.slice(0, 4),
          at: serverTimestamp(),
        };
        tx.set(history, {
          ...author,
          summary,
          count: parts.length,
          storyIds,
          content: parts[0],
        });
        for (let i = 1; i < parts.length; i++)
          tx.set(doc(parent, 'historyParts', history.id + '_' + i), { ...author, content: parts[i] });
      }
      return { timeline: saved, revision: cardsOnly && expected !== null ? expected : next };
    });
    if (cardsOnly && expected !== null) {
      // This is a lower bound for the next consistent listener snapshot, NOT
      // the acknowledged revision. Other cards may have changed concurrently.
      const fence = await getDocFromServer(parent).catch(() => null);
      return { ...result, minimumRevision: fence?.exists() ? revision(fence.data()) : expected + 1 };
    }
    return result;
  } catch (error) {
    await validation.cleanup();
    // Rules can reject the stale revision before the SDK retries a transaction.
    if (error instanceof Error && 'code' in error && error.code === 'permission-denied') {
      const latest = await getDocFromServer(parent).catch(() => null);
      if (latest?.exists() && revision(latest.data()) !== expected) throw new RevisionConflict();
    }
    throw error;
  }
}
export function watchEditorRole(
  db: Firestore,
  id: string,
  uid: string,
  notify: (role: 'editor' | null) => void,
) {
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
