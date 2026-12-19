import { doc, serverTimestamp, writeBatch, type Firestore } from 'firebase/firestore';
import { proposedStory } from '../../domain/timeline/schemas';
import { dateToDecimalYear } from '../../domain/time/calendar';
import type { Story } from '../../types/timeline';
import { validateWrite } from './validateWrite';

export async function submitProposals(
  db: Firestore,
  timelineId: string,
  author: { uid: string; displayName: string | null },
  stories: Story[],
) {
  const cards = stories.map((input) => {
    const story = proposedStory.parse({ ...input, authorId: author.uid });
    if (story.timelineId !== timelineId) throw new Error('Событие принадлежит другой ленте.');
    return { ...story, sortKey: dateToDecimalYear(story.startDate) };
  });
  const validation = await validateWrite(db, author.uid, cards);
  try {
    const batch = writeBatch(db);
    validation.consume(batch);
    for (const story of cards) {
      batch.set(doc(db, 'timelines', timelineId, 'proposals', story.id), {
        story: { ...story, ...validation.fields(story.id) },
        uid: author.uid,
        name: (author.displayName?.trim() || 'Участник').slice(0, 80),
        at: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    await validation.cleanup();
    throw error;
  }
}
