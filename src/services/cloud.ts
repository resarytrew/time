import { deleteProject } from '../infrastructure/firebase/deleteProject';
import { loadTimeline, commitTimeline, watchEditorRole } from '../infrastructure/firebase/timelineRepository';
import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { ProjectWrite } from '../application/timeline/projects';

import { listProjects } from '../infrastructure/firebase/projectList';
import { invitationCode, newInvitationCode } from '../domain/timeline/schemas';
export { submitProposals } from '../infrastructure/firebase/proposals';
export { watchTimeline } from '../infrastructure/firebase/liveTimeline';
export { db };
export { doc, collection, onSnapshot } from 'firebase/firestore';
export const listUserProjects = (uid: string) => listProjects(db, uid);

function clampStr(val: string | null | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

// --- User Profile Sync ---
export async function syncUserProfile(user: User): Promise<void> {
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
    handleFirestoreError(error, OperationType.WRITE);
  }
}

export const fetchTimelineWithStories = (id: string) => loadTimeline(db, id);
export const saveTimelineToFirestore = (command: ProjectWrite) => commitTimeline(db, command);
export const watchEditor = (id: string, uid: string, notify: (role: 'editor' | null) => void) =>
  watchEditorRole(db, id, uid, notify);

export async function deleteTimelineFromFirestore(id: string) {
  try {
    await deleteProject(db, id);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE);
  }
}

// --- Group Editing Config & Collaborators ---
export async function saveGroupEditCode(timelineId: string, code: string): Promise<void> {
  const parsed = newInvitationCode.safeParse(code);
  if (!parsed.success) throw Error('Код должен содержать от 6 до 32 символов.');
  code = parsed.data;
  try {
    await setDoc(doc(db, 'timelines', timelineId, 'config', 'groupEdit'), {
      code,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE);
  }
}

export async function joinTimelineAsEditor(timelineId: string, code: string, user: User): Promise<void> {
  try {
    const member = doc(db, 'timelines', timelineId, 'editors', user.uid);
    if ((await getDoc(member)).exists()) return;
    await setDoc(member, {
      uid: user.uid,
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'Участник', 100),
      role: 'editor',
      joinedWithCode: invitationCode.parse(code.trim()),
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE);
  }
}

export async function removeTimelineEditor(timelineId: string, editorUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    const code = crypto.randomUUID().slice(0, 12);
    batch.delete(doc(db, 'timelines', timelineId, 'editors', editorUid));
    batch.set(doc(db, 'timelines', timelineId, 'config', 'groupEdit'), {
      code,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE);
  }
}
