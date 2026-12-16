import { decodeTimeline, memberSchema } from '../infrastructure/validation/timelineSchema';
import { loadTimeline, commitTimeline, watchEditorRole } from '../infrastructure/firebase/timelineRepository';
import type { User } from 'firebase/auth';
import {
  collection,
  runTransaction,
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

export { loadLocalTimelines, saveLocalTimeline, deleteLocalTimeline } from '../infrastructure/storage/localProjects';

// --- Firestore sanitization matching firebase-blueprint.json limits ---
function clampStr(val: string | null | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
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
      timelines.push(decodeTimeline({ ...d.data(), id: d.id, stories: [] }));
    }
    return timelines;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export const fetchTimelineWithStories = (id: string) => loadTimeline(db, id);
export const saveTimelineToFirestore = (
  timeline: TimelineData,
  previous: Story[],
  user: Pick<User, 'uid' | 'displayName' | 'email'>,
  groupOnly: boolean,
  revision: number | null,
  previousProcesses: TimelineData['processes'] = [],
  baseline?: TimelineData,
) => commitTimeline(db, timeline, previous, user, groupOnly, revision, previousProcesses, baseline);
export const watchEditor = (id: string, uid: string, notify: (role: 'editor' | null) => void) =>
  watchEditorRole(db, id, uid, notify);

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
    const parent = doc(db, path);
    for (const kind of ['stories', 'processes']) {
      while (true) {
        const page = await getDocs(query(collection(parent, kind), limit(200)));
        if (page.empty) break;
        await runTransaction(db, async (tx) => {
          const current = await tx.get(parent);
          tx.update(parent, { revision: (current.data()?.revision ?? 0) + 1, updatedAt: serverTimestamp() });
          for (const item of page.docs) tx.delete(item.ref);
        });
      }
    }
    for(const kind of ['editors','history','historyParts','presence','comments','proposals']) {
      await deleteCollectionDocs(`timelines/${timelineId}/${kind}`);
    }
    await deleteDoc(doc(parent,'lesson','current'));
    await deleteDoc(doc(parent, 'config', 'groupEdit'));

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
    return snap.docs.map((d) => memberSchema.parse(d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinTimelineAsEditor(timelineId: string, code: string, user: User): Promise<void> {
  const path = `timelines/${timelineId}/editors/${user.uid}`;
  try {
    const member = doc(db, 'timelines', timelineId, 'editors', user.uid);
    if ((await getDoc(member)).exists()) return;
    await setDoc(member, {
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

export async function removeTimelineEditor(timelineId: string, editorUid: string): Promise<string> {
  const path = `timelines/${timelineId}/editors/${editorUid}`;
  try {
    const batch=writeBatch(db);
    const code=crypto.randomUUID().slice(0,12);
    batch.delete(doc(db, 'timelines', timelineId, 'editors', editorUid));
    batch.set(doc(db,'timelines',timelineId,'config','groupEdit'),{code,updatedAt:serverTimestamp()});
    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
