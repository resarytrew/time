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
    return Array.isArray(parsed) ? parsed : [];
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
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(existing.slice(0, 20)));
  } catch {
    // Ignore storage quota errors in guest mode
  }
}

export function deleteLocalTimeline(timelineId: string): void {
  try {
    const filtered = loadLocalTimelines().filter((t) => t.id !== timelineId);
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore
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

// --- Load Single Timeline + Stories Subcollection ---
export async function fetchTimelineWithStories(timelineId: string): Promise<TimelineData | null> {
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
        tags: s.tags || [],
        link: s.link || '',
        media: s.media || [],
      };
    });

    stories.sort((a, b) => a.sortKey - b.sortKey);

    return {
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
  isGroupEditorOnly = false
): Promise<TimelineData> {
  const tlRef = doc(db, 'timelines', timeline.id);
  const path = `timelines/${timeline.id}`;
  try {
    const existingSnap = await getDoc(tlRef);
    const ownerName = user.displayName || user.email?.split('@')[0] || 'Автор';

    if (!existingSnap.exists()) {
      const baseDoc = sanitizeTimelineDoc(timeline, user.uid, ownerName);
      await setDoc(tlRef, {
        ...baseDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (isGroupEditorOnly) {
      await updateDoc(tlRef, {
        categories: (timeline.categories || []).slice(0, 20),
        periods: (timeline.periods || []).slice(0, 30),
        updatedAt: serverTimestamp(),
      });
    } else {
      const baseDoc = sanitizeTimelineDoc(timeline, existingSnap.data().ownerId, timeline.ownerName || ownerName);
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

    // Sync stories subcollection in a batch (create new, update modified, delete removed)
    const prevMap = new Map(previousStories.map((s) => [s.id, s]));
    const nextIds = new Set(timeline.stories.map((s) => s.id));
    const batch = writeBatch(db);
    let ops = 0;

    for (const story of timeline.stories) {
      const prev = prevMap.get(story.id);
      const storyRef = doc(db, 'timelines', timeline.id, 'stories', story.id);
      if (!prev || !existingSnap.exists()) {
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
          tags: payload.tags,
          link: payload.link,
          media: payload.media,
          updatedAt: serverTimestamp(),
        });
        ops++;
      }
    }

    if (existingSnap.exists()) {
      for (const prev of previousStories) {
        if (!nextIds.has(prev.id)) {
          batch.delete(doc(db, 'timelines', timeline.id, 'stories', prev.id));
          ops++;
        }
      }
    }

    if (ops > 0) {
      await batch.commit();
    }

    return {
      ...timeline,
      ownerId: existingSnap.exists() ? existingSnap.data().ownerId : user.uid,
      isDemo: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTimelineFromFirestore(timelineId: string): Promise<void> {
  const path = `timelines/${timelineId}`;
  try {
    const storiesSnap = await getDocs(query(collection(db, 'timelines', timelineId, 'stories'), limit(250)));
    const batch = writeBatch(db);
    storiesSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'timelines', timelineId));
    await batch.commit();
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
