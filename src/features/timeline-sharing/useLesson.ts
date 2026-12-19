import { loadCloud, subscribeWhenReady } from '../../services/timelineService';
import { useEffect, useState } from 'react';
import { allowedStory } from './lesson';
import { emptyLesson, type Lesson, lessonSchema } from '../../domain/timeline/lesson';
import type { Story } from '../../types/timeline';
import type { User } from 'firebase/auth';

export function useLesson(id: string, user: User | null, enabled: boolean, owner: boolean) {
  const [sending, setSending] = useState(false);
  const uid = user?.uid;
  const [state, setState] = useState<{ id: string; uid?: string; lesson: Lesson } | null>(null);
  useEffect(() => {
    setState(null);
    if (!enabled) return;
    return subscribeWhenReady(
      loadCloud(),
      ({ db, doc, onSnapshot }) =>
        onSnapshot(
          doc(db, 'timelines', id, 'lesson', 'current'),
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.metadata.fromCache) return;
            const result = lessonSchema.safeParse(snap.exists() ? snap.data() : emptyLesson);
            setState(result.success ? { id, uid, lesson: result.data } : null);
          },
          () => setState(null),
        ),
      () => setState(null),
    );
  }, [enabled, id, uid]);
  const ready = enabled && state?.id === id && state.uid === uid;
  const lesson = ready ? state.lesson : emptyLesson;
  const student = enabled && !owner;
  const waiting = student && !ready;
  const assignment = user && lesson.assignments[user.uid];
  const group = assignment ? lesson.groups[assignment] : undefined;
  const unassigned = student && lesson.active && !!Object.keys(lesson.groups).length && !group;
  const locked = waiting || unassigned || (student && lesson.active && lesson.locked);
  async function propose(stories: Story[]) {
    if (!user || !student || !lesson.active || !lesson.review) throw new Error('Проверка отключена');
    if (sending) throw new Error('Предложение отправляется');
    setSending(true);
    try {
      if (stories.some((story) => !allowedStory(lesson, user.uid, story)))
        throw new Error('Событие за пределами задания группы');
      const { db, submitProposals } = await loadCloud();
      await submitProposals(db, id, user, stories);
    } finally {
      setSending(false);
    }
  }
  return { lesson, student, locked, waiting, unassigned, group, propose, sending };
}
