import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';
import { astronomicalYear } from '../../domain/time/calendar';
import type { Story, TimelineDate, TimelineData } from '../../types/timeline';

type Lists = Partial<Pick<TimelineData, 'categories' | 'periods'>>;
type Entry = {
  kind: 'periods' | 'categories' | 'dates' | 'media';
  key: string;
  value: object;
  chunk?: object[];
};
const pageBudget = 700_000; // Leave room for field names, indexes and the last chunk.

// Same integer ordering as checkedDate in firestore.rules, including 1 BC.
function dateKey(d: TimelineDate) {
  return (
    astronomicalYear(d) * 100000000 +
    (d.month ?? 1) * 1000000 +
    (d.day ?? 1) * 10000 +
    (d.hour ?? 0) * 100 +
    (d.minute ?? 0)
  );
}

// Append only the new elements. Rules compare the complete resulting list
// against the previous validated prefix plus this exact chunk.
function listEntries({ categories = [], periods = [] }: Lists) {
  const entries: Entry[] = [];
  if (categories.length > 3) {
    for (let i = 0; i < categories.length; i += 10) {
      const chunk = categories.slice(i, i + 10);
      entries.push({ kind: 'categories', key: 'categories', value: arrayUnion(...chunk), chunk });
    }
  }
  for (const period of periods) entries.push({ kind: 'periods', key: 'periods', value: arrayUnion(period) });
  return entries;
}

function cardEntries({ id, startDate, endDate, processId, tags, media }: Story) {
  const entries: Entry[] = [];
  if (endDate || processId || tags.length > 4)
    entries.push({
      kind: 'dates',
      key: 'd_' + id,
      value: { startDate, endDate, tags, start: dateKey(startDate), end: dateKey(endDate ?? startDate) },
    });
  if (media.length > 1) {
    for (let i = 0; i < media.length; i += 6) {
      const chunk = media.slice(i, i + 6);
      entries.push({ kind: 'media', key: 'm_' + id, value: { media: arrayUnion(...chunk) }, chunk });
    }
  }
  return entries;
}

// The page prefix lets Firestore select a bounded validator even before
// resolving the fields of a merge. Separate writes use independent random ids.
function planValidation(db: Firestore, uid: string, stories: Story[], lists: Lists) {
  const pages = collection(db, 'users', uid, 'validation');
  const ids = new Map<string, string>();
  const batches = new Map<string, Entry[]>();
  function append(id: string, entries: Entry[]) {
    for (const entry of entries) {
      const path = entry.kind + '_' + id;
      const batch = batches.get(path) ?? [];
      batch.push(entry);
      batches.set(path, batch);
    }
  }
  const initial = listEntries(lists);
  const metadata = initial.length ? { validationId: doc(pages).id } : {};
  if (metadata.validationId) append(metadata.validationId, initial);
  const encoder = new TextEncoder();
  let page = doc(pages).id;
  let size = 0;
  for (const story of stories) {
    const entries = cardEntries(story);
    if (!entries.length) continue;
    const length =
      encoder.encode(JSON.stringify([story.id, story.startDate, story.endDate, story.tags, story.media]))
        .length + 256;
    if (size + length > pageBudget) {
      page = doc(pages).id;
      size = 0;
    }
    size += length;
    ids.set(story.id, page);
    append(page, entries);
  }
  return { pages, batches, metadata, ids };
}

async function uploadPage(ref: DocumentReference, entries: Entry[]) {
  // The SDK queues writes in order. Bound the queue and wait for every
  // submitted write before deleting a page after a failed validation.
  const windowSize = 10;
  for (let i = 0; i < entries.length; i += windowSize) {
    const results = await Promise.allSettled(
      entries.slice(i, i + windowSize).map(async ({ key, value, chunk }) => {
        const fields = {
          key,
          at: serverTimestamp(),
          ...(chunk ? { chunk } : {}),
        };
        await setDoc(ref, { ...fields, entries: { [key]: value } }, { merge: true });
      }),
    );
    const failure = results.find((result) => result.status === 'rejected');
    if (failure) throw failure.reason;
  }
}

// Pages are write-only and scoped to the author. The final transaction must
// match the validated fields exactly and deletes its pages with the revision.
export async function validateWrite(db: Firestore, uid: string, stories: Story[], lists: Lists = {}) {
  const { pages, batches, metadata, ids } = planValidation(db, uid, stories, lists);
  const refs = [...batches.keys()].map((path) => doc(pages, path));
  const cleanup = () => Promise.allSettled(refs.map((ref) => deleteDoc(ref)));
  try {
    for (const [path, entries] of batches) await uploadPage(doc(pages, path), entries);
  } catch (error) {
    await cleanup();
    throw error;
  }
  return {
    cleanup,
    metadata,
    consume(batch: { delete(ref: DocumentReference): unknown }) {
      for (const ref of refs) batch.delete(ref);
    },
    fields(id: string) {
      const validationId = ids.get(id);
      return validationId ? { validationId } : {};
    },
  };
}
