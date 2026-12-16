import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { MessageCircle, Trash2 } from 'lucide-react';
import { db } from '../../firebase';
import { useLive } from './Live';

interface Comment {
  id: string;
  name: string;
  uid: string;
  text: string;
  at: Timestamp;
}
export function Comments({ storyId }: { storyId: string }) {
  const live = useLive();
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const user = live?.workspace.user;
  const id = live?.workspace.draft.savedTimeline.id;
  const saved = live?.workspace.draft.savedTimeline.stories.some((s) => s.id === storyId);
  useEffect(() => {
    if (!id || !saved) return;
    return onSnapshot(
      query(collection(db, 'timelines', id, 'comments'), where('storyId', '==', storyId)),
      (snap) => {
        const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Comment);
        setComments(rows.sort((a, b) => (a.at?.toMillis() ?? Infinity) - (b.at?.toMillis() ?? Infinity)));
      },
      () => setError('Не удалось загрузить комментарии'),
    );
  }, [storyId, id, saved]);
  if (!id || !user || !saved) return null;
  const ref = collection(db, 'timelines', id, 'comments');
  return (
    <details className="rounded-lg border border-neutral-200 p-3 text-xs text-neutral-800">
      <summary className="cursor-pointer font-semibold">
        <MessageCircle size={14} className="mr-2 inline" />
        Комментарии · {comments.length}
      </summary>
      {comments.map((c) => (
        <article key={c.id} className="mt-3 border-t border-neutral-200 pt-2">
          {(live.workspace.access.isOwner || c.uid === user.uid) && (
            <button
              type="button"
              className="float-right"
              aria-label="Удалить комментарий"
              onClick={() =>
                void deleteDoc(doc(ref, c.id)).catch(() => setError('Не удалось удалить комментарий'))
              }
            >
              <Trash2 size={14} />
            </button>
          )}
          <strong>{c.name}</strong> · {c.at?.toDate().toLocaleString('ru-RU')}
          <p className="mt-1 whitespace-pre-wrap break-words">{c.text}</p>
        </article>
      ))}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || busy) return;
          setBusy(true);
          setError('');
          try {
            await addDoc(ref, {
              storyId,
              uid: user.uid,
              name: (user.displayName || 'Участник').slice(0, 80),
              text: text.trim(),
              at: serverTimestamp(),
            });
            setText('');
          } catch {
            setError('Не удалось отправить комментарий');
          } finally {
            setBusy(false);
          }
        }}
      >
        <textarea
          id="edit-comment"
          aria-label="Комментарий"
          placeholder="Написать комментарий"
          className="mt-3 w-full rounded border border-neutral-300 p-2"
          disabled={busy}
          value={text}
          maxLength={1500}
          onChange={(e) => setText(e.target.value)}
        />
        <button
          className="mt-1 rounded bg-blue-600 px-3 py-2 text-white disabled:opacity-50"
          disabled={busy || !text.trim()}
        >
          Отправить
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}
