import { useEffect, useState } from 'react';
import { doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { emptyLesson, type Lesson, allowedStory } from './lesson';
import type { Story } from '../../types/timeline';
import type { User } from 'firebase/auth';

export function useLesson(id: string, user: User | null, enabled: boolean, owner: boolean) {
  const [sending, setSending] = useState(false);
  const [state, setState] = useState<{ id: string; lesson: Lesson } | null>(null);
  useEffect(() => {
    setState(null);
    if (!enabled) return;
    return onSnapshot(
      doc(db, 'timelines', id, 'lesson', 'current'),
      { includeMetadataChanges: true },
      (snap) => {
        if (!snap.metadata.fromCache) setState({ id, lesson: (snap.data() as Lesson) ?? emptyLesson });
      },
      () => setState(null),
    );
  }, [enabled, id, user?.uid]);
  const lesson = enabled && state?.id === id ? state.lesson : emptyLesson;
  const student = enabled && !owner;
  const waiting = student && state?.id !== id;
  const group = user && lesson.groups[lesson.assignments[user.uid]];
  const unassigned = student && lesson.active && !!Object.keys(lesson.groups).length && !group;
  const locked = waiting || unassigned || (student && lesson.active && lesson.locked);
  async function propose(stories: Story[]) {
    if (!user || !student || !lesson.active || !lesson.review) throw new Error('Проверка отключена');
    if (sending) throw new Error('Предложение отправляется');
    const batch = writeBatch(db);
    for (const story of stories) {
      if (!allowedStory(lesson, user.uid, story)) throw new Error('Событие за пределами задания группы');
      const ref = doc(db, 'timelines', id, 'proposals', story.id);
      batch.set(ref, {
        story: JSON.parse(JSON.stringify({ ...story, textState: undefined, authorId: user.uid })),
        uid: user.uid,
        name: (user.displayName || 'Участник').slice(0, 80),
        at: serverTimestamp(),
      });
    }
    setSending(true);
    try {
      await batch.commit();
    } finally {
      setSending(false);
    }
  }
  return { lesson, student, locked, waiting, unassigned, group, propose, sending };
}
