import { doc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { emptyLesson, lessonSchema, type Lesson } from '../../domain/timeline/lesson';

export type LessonChange = Partial<Lesson> | ((current: Lesson) => Partial<Lesson>);

export async function changeLesson(db: Firestore, id: string, change: LessonChange) {
  const ref = doc(db, 'timelines', id, 'lesson', 'current');
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.exists() ? lessonSchema.parse(snap.data()) : emptyLesson;
    const fields = typeof change === 'function' ? change(current) : change;
    if (!Object.keys(fields).length) return;
    const next = lessonSchema.parse({ ...current, ...fields });
    if (Object.keys(next.groups).length > 15) {
      tx.set(doc(db, 'timelines', id, 'checks/lesson'), { at: serverTimestamp() });
    }
    tx.set(ref, next);
  });
}
