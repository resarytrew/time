import { normalizeStoryGroup } from '../utils/storyGroups';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { Story, TimelineData, TimelineEditorMember } from '../types/timeline';

const LOCAL_STORAGE_KEY = 'lenta_local_timelines_v1';

// --- Local fallback helpers (for unauthenticated guest exploration) ---
export function loadLocalTimelines(): TimelineData[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: TimelineData[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const tl = item as Partial<TimelineData>;
      if (typeof tl.id !== 'string' || !tl.id) continue;
      if (seen.has(tl.id)) continue;
      if (!Array.isArray(tl.stories) || !Array.isArray(tl.categories) || !Array.isArray(tl.periods)) continue;
      seen.add(tl.id);
      result.push(tl as TimelineData);
    }
    return result;
  } catch {
    return [];
  }
}

export function saveLocalTimeline(tl: TimelineData): void {
  try {
    const existing = loadLocalTimelines();
    const idx = existing.findIndex((item) => item.id === tl.id);
    if (idx >= 0) {
      existing[idx] = tl;
    } else {
      existing.unshift(tl);
    }
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    throw new Error('Браузеру не хватает места для сохранения. Скачайте копию проекта в JSON.');
  }
}

export function deleteLocalTimeline(timelineId: string): void {
  try {
    const filtered = loadLocalTimelines().filter((t) => t.id !== timelineId);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    throw new Error('Не удалось удалить локальную ленту.');
  }
}

// --- Firestore sanitization matching firebase-blueprint.json limits ---
function clampStr(val: string | null | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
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
    categoryId: clampStr(story.categoryId, 128),
    ...(story.groupName !== undefined ? { groupName: normalizeStoryGroup(story.groupName) } : {}),
    tags: (story.tags || []).slice(0, 15).map((t) => clampStr(t, 40)).filter(Boolean),
    link: clampStr(story.link, 1000),
    media: (story.media || []).slice(0, 12).map((m) => ({
      id: m.id,
      type: m.type,
      url: clampStr(m.url, 1000),
      caption: clampStr(m.caption, 300),
      credit: clampStr(m.credit, 160),
      index: Number.isFinite(m.index) ? m.index : 1,
    })),
  };
}

function sanitizeTimelineDoc(tl: TimelineData, ownerId: string, ownerName: string) {
  return {
    id: tl.id,
    ownerId,
    ownerName: clampStr(ownerName, 100) || 'Автор',
    title: clampStr(tl.title, 160) || 'Временная шкала',
    intro: clampStr(tl.intro, 1000),
    about: clampStr(tl.about, 5000),
    introImage: clampStr(tl.introImage, 1000),
    opensAt: tl.opensAt,
    startYear: Number.isFinite(tl.startYear) ? tl.startYear : 1950,
    endYear: Number.isFinite(tl.endYear) ? tl.endYear : 2030,
    privacy: tl.privacy,
    groupEditEnabled: Boolean(tl.groupEditEnabled),
    look: tl.look,
    settings: tl.settings,
    categories: (tl.categories || []).slice(0, 20),
    periods: (tl.periods || []).slice(0, 30),
  };
}

// --- User Profile Sync ---
export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Пользователь', 100);
    const email = clampStr(user.email || 'unknown@example.com', 180);
    const photoURL = clampStr(user.photoURL || '', 500);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- List User's Timelines ---
export async function fetchUserTimelines(uid: string): Promise<TimelineData[]> {
  const path = 'timelines';
  try {
    const q = query(collection(db, 'timelines'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    const timelines: TimelineData[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      timelines.push({
        id: data.id,
        ownerId: data.ownerId,
        ownerName: data.ownerName,
        title: data.title,
        intro: data.intro,
        about: data.about,
        introImage: data.introImage,
        opensAt: data.opensAt,
        startYear: data.startYear,
        endYear: data.endYear,
        privacy: data.privacy,
        groupEditEnabled: data.groupEditEnabled,
        look: data.look,
        settings: data.settings,
        categories: data.categories || [],
        periods: data.periods || [],
        stories: [],
      });
    }
    return timelines;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface TimelineLoadResult {
  timeline: TimelineData;
  updatedAtMs: number | null;
}

function toMillis(value: unknown): number | null {
  if (!value || typeof value !== 'object') return null;
  const maybe = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
  if (typeof maybe.toMillis === 'function') {
    try {
      return maybe.toMillis();
    } catch {
      return null;
    }
  }
  if (typeof maybe.seconds === 'number') {
    return maybe.seconds * 1000 + Math.floor((maybe.nanoseconds ?? 0) / 1_000_000);
  }
  return null;
}

// --- Load Single Timeline + Stories Subcollection ---
export async function fetchTimelineWithStories(timelineId: string): Promise<TimelineLoadResult | null> {
  const path = `timelines/${timelineId}`;
  try {
    const tlSnap = await getDoc(doc(db, 'timelines', timelineId));
    if (!tlSnap.exists()) return null;
    const data = tlSnap.data();

    const storiesPath = `timelines/${timelineId}/stories`;
    const storiesSnap = await getDocs(query(collection(db, storiesPath), limit(250)));
    const stories: Story[] = storiesSnap.docs.map((sd) => {
      const s = sd.data();
      return {
        id: s.id,
        timelineId: s.timelineId,
        authorId: s.authorId,
        title: s.title,
        intro: s.intro,
        body: s.body,
        startDate: s.startDate,
        endDate: s.endDate ?? null,
        sortKey: s.sortKey,
        categoryId: s.categoryId,
        ...(typeof s.groupName === 'string' ? { groupName: normalizeStoryGroup(s.groupName) } : {}),
        tags: s.tags || [],
        link: s.link || '',
        media: s.media || [],
      };
    });

    stories.sort((a, b) => a.sortKey - b.sortKey);

    return {
      timeline: {
        id: data.id,
        ownerId: data.ownerId,
        ownerName: data.ownerName,
        title: data.title,
        intro: data.intro,
        about: data.about,
        introImage: data.introImage,
        opensAt: data.opensAt,
        startYear: data.startYear,
        endYear: data.endYear,
        privacy: data.privacy,
        groupEditEnabled: data.groupEditEnabled,
        look: data.look,
        settings: data.settings,
        categories: data.categories || [],
        periods: data.periods || [],
        stories,
      },
      updatedAtMs: toMillis(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// --- Save Full Timeline (Create or Update + Diff Stories Subcollection) ---
export async function saveTimelineToFirestore(
  timeline: TimelineData,
  previousStories: Story[],
  user: User,
  isGroupEditorOnly = false,
  expectedUpdatedAtMs: number | null = null
): Promise<TimelineLoadResult> {
  const tlRef = doc(db, 'timelines', timeline.id);
  const path = `timelines/${timeline.id}`;
  try {
    const existingSnap = await getDoc(tlRef);
    const ownerName = user.displayName || user.email?.split('@')[0] || 'Автор';
    const existingData = existingSnap.exists() ? existingSnap.data() : null;
    const remoteUpdatedAtMs = toMillis(existingData?.updatedAt);
    if (expectedUpdatedAtMs !== null && remoteUpdatedAtMs !== null && remoteUpdatedAtMs !== expectedUpdatedAtMs) {
      throw new Error(
        'Шкала была изменена в облаке (возможно, другим участником). Обновите данные из облака (вкладка «Доступ») или откройте шкалу заново перед сохранением.'
      );
    }

    if (!existingData) {
      // Group editors cannot create a timeline document.
      if (isGroupEditorOnly) {
        throw new Error('Недостаточно прав для создания этой шкалы.');
      }
      const baseDoc = sanitizeTimelineDoc(timeline, user.uid, ownerName);
      await setDoc(tlRef, {
        ...baseDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (isGroupEditorOnly) {
      // Group editors may only persist categories/periods on the timeline doc.
      await updateDoc(tlRef, {
        categories: (timeline.categories || []).slice(0, 20),
        periods: (timeline.periods || []).slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } else {
      const baseDoc = sanitizeTimelineDoc(
        timeline,
        String(existingData.ownerId),
        timeline.ownerName || ownerName
      );
      await updateDoc(tlRef, {
        ownerName: baseDoc.ownerName,
        title: baseDoc.title,
        intro: baseDoc.intro,
        about: baseDoc.about,
        introImage: baseDoc.introImage,
        opensAt: baseDoc.opensAt,
        startYear: baseDoc.startYear,
        endYear: baseDoc.endYear,
        privacy: baseDoc.privacy,
        groupEditEnabled: baseDoc.groupEditEnabled,
        look: baseDoc.look,
        settings: baseDoc.settings,
        categories: baseDoc.categories,
        periods: baseDoc.periods,
        updatedAt: serverTimestamp(),
      });
    }

    // Sync stories subcollection in chunks (Firestore batch limit is 500 ops).
    const prevMap = new Map(previousStories.map((s) => [s.id, s]));
    const nextIds = new Set(timeline.stories.map((s) => s.id));
    let batch = writeBatch(db);
    let ops = 0;

    const flushBatch = async () => {
      if (ops === 0) return;
      await batch.commit();
      batch = writeBatch(db);
      ops = 0;
    };

    for (const story of timeline.stories) {
      const prev = prevMap.get(story.id);
      const storyRef = doc(db, 'timelines', timeline.id, 'stories', story.id);
      if (!prev || !existingData) {
        const payload = sanitizeStoryPayload(story, timeline.id, user.uid);
        batch.set(storyRef, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        ops++;
      } else if (JSON.stringify(prev) !== JSON.stringify(story)) {
        const payload = sanitizeStoryPayload(story, timeline.id, prev.authorId || user.uid);
        batch.update(storyRef, {
          title: payload.title,
          intro: payload.intro,
          body: payload.body,
          startDate: payload.startDate,
          endDate: payload.endDate,
          sortKey: payload.sortKey,
          categoryId: payload.categoryId,
          ...(payload.groupName !== undefined || prev.groupName ? { groupName: payload.groupName ?? '' } : {}),
          tags: payload.tags,
          link: payload.link,
          media: payload.media,
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
      if (ops >= 450) await flushBatch();
    }

    if (existingData) {
      for (const prev of previousStories) {
        if (!nextIds.has(prev.id)) {
          batch.delete(doc(db, 'timelines', timeline.id, 'stories', prev.id));
          ops++;
          if (ops >= 450) await flushBatch();
        }
      }
    }

    await flushBatch();

    // Read back updatedAt for lightweight conflict detection on next save.
    let savedUpdatedAtMs: number | null = null;
    try {
      const savedSnap = await getDoc(tlRef);
      savedUpdatedAtMs = savedSnap.exists() ? toMillis(savedSnap.data().updatedAt) : null;
    } catch {
      // Non-fatal: save already succeeded.
    }

    // For group editors, only categories/periods/stories were actually persisted.
    // Preserve server-authoritative timeline metadata to avoid "fake saved" state.
    if (existingData && isGroupEditorOnly) {
      return {
        timeline: {
          ...timeline,
          id: String(existingData.id ?? timeline.id),
          ownerId: String(existingData.ownerId),
          ownerName: String(existingData.ownerName ?? timeline.ownerName),
          title: String(existingData.title ?? timeline.title),
          intro: String(existingData.intro ?? ''),
          about: String(existingData.about ?? ''),
          introImage: String(existingData.introImage ?? ''),
          opensAt: (existingData.opensAt ?? timeline.opensAt) as TimelineData['opensAt'],
          startYear: Number(existingData.startYear ?? timeline.startYear),
          endYear: Number(existingData.endYear ?? timeline.endYear),
          privacy: (existingData.privacy ?? timeline.privacy) as TimelineData['privacy'],
          groupEditEnabled: Boolean(existingData.groupEditEnabled),
          look: (existingData.look ?? timeline.look) as TimelineData['look'],
          settings: (existingData.settings ?? timeline.settings) as TimelineData['settings'],
          categories: (timeline.categories || []).slice(0, 20),
          periods: (timeline.periods || []).slice(0, 30),
          isDemo: false,
        },
        updatedAtMs: savedUpdatedAtMs,
      };
    }

    return {
      timeline: {
        ...timeline,
        ownerId: existingData ? String(existingData.ownerId) : user.uid,
        isDemo: false,
      },
      updatedAtMs: savedUpdatedAtMs,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('Шкала была изменена в облаке')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function commitDeleteRefs(refs: Array<ReturnType<typeof doc>>): Promise<void> {
  // Firestore batch limit is 500 operations.
  const chunkSize = 450;
  for (let i = 0; i < refs.length; i += chunkSize) {
    const chunk = refs.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    chunk.forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

async function deleteCollectionDocs(collectionPath: string, pageSize = 200): Promise<void> {
  // Delete in pages to avoid unbounded memory / batch limits.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const snap = await getDocs(query(collection(db, collectionPath), limit(pageSize)));
    if (snap.empty) return;
    await commitDeleteRefs(snap.docs.map((d) => d.ref));
    if (snap.docs.length < pageSize) return;
  }
}

export async function deleteTimelineFromFirestore(timelineId: string): Promise<void> {
  const path = `timelines/${timelineId}`;
  try {
    // Delete nested subcollections first (stories, editors, config docs).
    await deleteCollectionDocs(`timelines/${timelineId}/stories`);
    await deleteCollectionDocs(`timelines/${timelineId}/editors`);
    await deleteCollectionDocs(`timelines/${timelineId}/config`);

    // Finally delete the timeline document itself.
    await commitDeleteRefs([doc(db, 'timelines', timelineId)]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Group Editing Config & Collaborators ---
export async function fetchGroupEditCode(timelineId: string): Promise<string> {
  const path = `timelines/${timelineId}/config/groupEdit`;
  try {
    const snap = await getDoc(doc(db, 'timelines', timelineId, 'config', 'groupEdit'));
    return snap.exists() ? String(snap.data().code || '') : '';
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveGroupEditCode(timelineId: string, code: string): Promise<void> {
  const path = `timelines/${timelineId}/config/groupEdit`;
  try {
    await setDoc(doc(db, 'timelines', timelineId, 'config', 'groupEdit'), {
      code: clampStr(code, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchTimelineEditors(timelineId: string): Promise<TimelineEditorMember[]> {
  const path = `timelines/${timelineId}/editors`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as TimelineEditorMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinTimelineAsEditor(
  timelineId: string,
  code: string,
  user: User
): Promise<void> {
  const path = `timelines/${timelineId}/editors/${user.uid}`;
  try {
    await setDoc(doc(db, 'timelines', timelineId, 'editors', user.uid), {
      uid: user.uid,
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Участник', 100),
      role: 'editor',
      joinedWithCode: clampStr(code, 32),
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeTimelineEditor(timelineId: string, editorUid: string): Promise<void> {
  const path = `timelines/${timelineId}/editors/${editorUid}`;
  try {
    await deleteDoc(doc(db, 'timelines', timelineId, 'editors', editorUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
