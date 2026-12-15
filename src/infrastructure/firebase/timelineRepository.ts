import {
  doc,
  deleteField,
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
    title: clampStr(story.title, 200) || 'Без названия',
    intro: clampStr(story.intro, 1200),
    body: clampStr(story.body, 12000),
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
  throw new RevisionConflict();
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
): Promise<TimelineSnapshot> {
  const parent = doc(db, 'timelines', timeline.id);
  const beforeProcesses = new Map((expected === null ? [] : previousProcesses).map((p) => [p.id, p]));
  const processIds = new Set(timeline.processes.map((p) => p.id));
  const before = new Map((expected === null ? [] : previous).map((s) => [s.id, s]));
  const ids = new Set(timeline.stories.map((s) => s.id));
  const changes = timeline.stories.filter((s) => JSON.stringify(s) !== JSON.stringify(before.get(s.id)));
  const removed = [...before.keys()].filter((id) => !ids.has(id));
  const stories = timeline.stories.map((s) =>
    sanitizeStoryPayload(s, timeline.id, before.get(s.id)?.authorId || actor.uid),
  );
  const payloads = new Map(stories.map((s) => [s.id, s]));
  try {
    return await runTransaction(db, async (tx) => {
      const current = await tx.get(parent);
      const data = current.data();
      const version = data ? revision(data) : null;
      if (version !== expected) throw new RevisionConflict();
      const next = (version ?? 0) + 1;
      const stamp = { revision: next, updatedAt: serverTimestamp() };
      const meta = sanitizeTimelineDoc(
        timeline,
        data?.ownerId ?? actor.uid,
        timeline.ownerName || actor.displayName || 'Автор',
      );
      if (groupOnly && !data) throw new RevisionConflict();
      const patch = groupOnly ? { categories: meta.categories, periods: meta.periods } : meta;
      const saved = decodeTimeline({ ...data, ...patch, stories, processes: timeline.processes, isDemo: false });
      if (data) tx.update(parent, { ...patch, ...stamp });
      else tx.set(parent, { ...meta, ...stamp, createdAt: serverTimestamp() });
      for (const process of saved.processes) {
        if (JSON.stringify(process) !== JSON.stringify(beforeProcesses.get(process.id))) {
          tx.set(doc(parent, 'processes', process.id), process);
        }
      }
      for (const id of beforeProcesses.keys()) {
        if (!processIds.has(id)) tx.delete(doc(parent, 'processes', id));
      }
      for (const story of changes) {
        const ref = doc(collection(parent, 'stories'), story.id);
        const payload = { ...payloads.get(story.id)!, updatedAt: serverTimestamp() };
        if (before.has(story.id))
          tx.update(ref, {
            ...payload,
            ...(before.get(story.id)?.processId && !story.processId ? { processId: deleteField() } : {}),
          });
        else tx.set(ref, { ...payload, createdAt: serverTimestamp() });
      }
      for (const id of removed) tx.delete(doc(collection(parent, 'stories'), id));
      return { timeline: saved, revision: next };
    });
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
      enabled = !snap.metadata.fromCache && snap.data()?.groupEditEnabled === true;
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
      member = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites && snap.data()?.role === 'editor';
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
