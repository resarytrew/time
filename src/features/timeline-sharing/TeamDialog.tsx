import { proposedStory } from '../../domain/timeline/schemas';
import { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  limit,
  getDoc,
  deleteDoc,
  type Timestamp,
} from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import { X, ArrowUpRight, History, GraduationCap, UsersRound } from 'lucide-react';
import { db } from '../../firebase';
import type { Story, TimelineDate } from '../../types/timeline';
import { formatTimelineDate } from '../../utils/dateUtils';
import { revertVersion } from '../../application/timeline/versions';
import { decodeTimeline } from '../../infrastructure/validation/timelineSchema';
import { addTimelineStories } from '../../domain/timeline/timelineOperations';
import {
  dateToDecimalYear,
  yearLabel,
  fromHistoricalYear,
  toHistoricalYear,
} from '../../domain/time/calendar';
import { changeLesson, type LessonChange } from '../../infrastructure/firebase/lesson';
import { emptyLesson } from './lesson';
import type { useLive } from './Live';
import { color, fields } from './peers';

type Live = NonNullable<ReturnType<typeof useLive>>;
type Entry = {
  id: string;
  uid: string;
  name: string;
  at: Timestamp;
  summary: string;
  storyIds: string[];
  count: number;
  content: string;
};
function display(value: unknown) {
  if (value == null) return 'Удалено';
  if (typeof value === 'object' && 'year' in value) return formatTimelineDate(value as TimelineDate);
  if (typeof value === 'object' && 'title' in value) return String(value.title);
  return typeof value === 'string' ? value : JSON.stringify(value).slice(0, 200);
}
const names: Record<string, string> = {
  startDate: 'Начало',
  endDate: 'Окончание',
  categoryId: 'Категория',
  processId: 'Процесс',
  title: 'Название',
  link: 'Ссылка',
  tags: 'Теги',
  media: 'Медиа',
};

export default function TeamDialog({ live, close }: { live: Live; close: () => void }) {
  const w = live.workspace;
  const [tab, go] = useState(w.shared ? 'people' : 'history');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const { draft, room, sync } = w;
  return (
    <dialog
      className="team-dialog"
      role="dialog"
      aria-label="Совместная работа"
      ref={dialog}
      onCancel={close}
    >
      <header className="team-row">
        <h2>Совместная работа</h2>
        <button aria-label="Закрыть" onClick={close}>
          <X size={16} />
        </button>
      </header>
      {sync.error && (
        <div role="alert">
          {sync.error}{' '}
          <button
            onClick={() => {
              sync.reconnect();
              close();
            }}
          >
            Повторить
          </button>
        </div>
      )}
      {!sync.online && !sync.error && <p>Ожидание сети. Черновик останется в этом браузере.</p>}
      {draft.conflicts.map((c) => (
        <article key={c.path.join('/')} role="alert">
          <strong>
            {c.title} · {names[c.path.at(-1)!] || 'Одновременная правка'}
          </strong>
          <p>Автосохранение остановлено. Выберите вариант для этого изменения.</p>
          <div className="team-row">
            <button onClick={() => draft.resolve(c, false)}>Мой вариант · {display(c.local)}</button>
            <button onClick={() => draft.resolve(c, true)}>В облаке · {display(c.remote)}</button>
          </div>
        </article>
      ))}
      {room.student && room.lesson.active && (
        <article>
          <strong>
            {room.unassigned
              ? 'Учитель ещё не назначил группу'
              : room.lesson.locked
                ? 'Учитель приостановил редактирование'
                : 'Идёт урок'}
          </strong>
          {room.group && (
            <p>
              {room.group.name} ·{' '}
              {draft.draftTimeline.categories.find((c) => c.id === room.group?.category)?.title ||
                'Все категории'}{' '}
              · {yearLabel(room.group.from)} — {yearLabel(room.group.to)}
            </p>
          )}
          {room.lesson.review && <p>Новые события отправляются учителю на проверку.</p>}
        </article>
      )}
      <nav>
        <button aria-pressed={tab === 'people'} onClick={() => go('people')}>
          <UsersRound size={15} />
          Участники
        </button>
        <button aria-pressed={tab === 'history'} onClick={() => go('history')}>
          <History size={15} />
          История
        </button>
        {w.access.isOwner && (
          <button aria-pressed={tab === 'lesson'} onClick={() => go('lesson')}>
            <GraduationCap size={16} />
            Класс
          </button>
        )}
      </nav>
      {tab === 'history' ? (
        <Versions live={live} close={close} />
      ) : !w.shared ? (
        <section>
          <p>Для приглашения участников включите групповое редактирование и задайте код доступа.</p>
          <button
            onClick={() => {
              w.ui.openPanel('share');
              close();
            }}
          >
            Настроить доступ
          </button>
        </section>
      ) : tab === 'lesson' ? (
        <ClassPanel live={live} />
      ) : (
        <section>
          <strong>Сейчас на ленте · {live.peers.length + 1}</strong>
          <p>{w.user?.displayName || 'Вы'} · вы</p>
          {live.peers.map((p) => {
            const story = draft.draftTimeline.stories.find((s) => s.id === p.storyId);
            return (
              <div key={p.uid} className="team-row">
                <div>
                  <strong style={{ color: color(p.uid) }}>{p.name}</strong>
                  <p>
                    {story
                      ? (p.field ? 'Редактирует ' + fields[p.field] : 'Открыто') + ' · ' + story.title
                      : 'На шкале'}
                  </p>
                </div>
                <button
                  onClick={() => {
                    w.ui.setCenterYear(story?.sortKey ?? (p.cursor ? p.year : p.center));
                    w.ui.setViewZoom(p.zoom);
                    if (story) w.ui.setModalStoryId(story.id);
                    close();
                  }}
                >
                  Перейти <ArrowUpRight size={14} />
                </button>
              </div>
            );
          })}
          {w.access.isOwner && <InvitationCode live={live} />}
        </section>
      )}
    </dialog>
  );
}

function InvitationCode({ live }: { live: Live }) {
  const w = live.workspace;
  const { groupCode, onSaveGroupCode } = w.sharing;
  const id = w.draft.savedTimeline.id;
  const url =
    location.origin +
    location.pathname +
    '?timeline=' +
    encodeURIComponent(id) +
    '#join=' +
    encodeURIComponent(groupCode);
  return (
    <details>
      <summary>Пригласить по QR-коду</summary>
      {groupCode ? (
        <div className="team-qr">
          <QRCodeSVG value={url} size={240} marginSize={3} />
          <p>
            Код входа <strong>{groupCode}</strong>
          </p>
          <button
            onClick={() =>
              void navigator.clipboard
                .writeText(url)
                .then(() => w.showToast('Ссылка скопирована'))
                .catch(() => w.showToast('Нет доступа к буферу обмена'))
            }
          >
            Копировать приглашение
          </button>
        </div>
      ) : (
        <button onClick={() => void onSaveGroupCode(crypto.randomUUID().slice(0, 12))}>
          Создать код доступа
        </button>
      )}
    </details>
  );
}

function Versions({ live, close }: { live: Live; close: () => void }) {
  const { draft, access } = live.workspace;
  const id = draft.savedTimeline.id;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [uid, filter] = useState('');
  const [size, expand] = useState(40);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState('');
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'timelines', id, 'history'), orderBy('at', 'desc'), limit(size)),
        (s) => setEntries(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Entry)),
        () => setError('Не удалось получить историю'),
      ),
    [id, size],
  );
  const shown = entries.filter((item) => !uid || item.uid === uid);
  async function restore(entry: Entry) {
    try {
      const initial = draft.snapshot();
      const parts = await Promise.all(
        Array.from({ length: entry.count - 1 }, (_, i) =>
          getDoc(doc(db, 'timelines', id, 'historyParts', entry.id + '_' + (i + 1))),
        ),
      );
      if (parts.some((s) => s.data()?.uid !== entry.uid)) throw new Error();
      const delta = JSON.parse(entry.content + parts.map((s) => s.data()?.content).join(''));
      if (initial !== draft.snapshot() || initial.isDirty || initial.savedTimeline.id !== id) {
        setError('Лента изменилась. Проверьте новые правки и повторите восстановление.');
        return;
      }
      draft.setDraftTimeline((t) => revertVersion(t, delta));
      close();
    } catch {
      setError('Не удалось восстановить запись. Проверьте связанные процессы и даты.');
    }
  }
  return (
    <section>
      <div className="team-row">
        <select value={uid} aria-label="Автор изменений" onChange={(e) => filter(e.target.value)}>
          <option value="">Все авторы</option>
          {[...new Map(entries.map((v) => [v.uid, v.name]))].map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
        {uid && (
          <button
            onClick={() => {
              live.setHighlight([
                ...new Set(shown.flatMap((v) => v.storyIds).filter((k) => typeof k === 'string')),
              ]);
              close();
            }}
          >
            Подсветить на ленте
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!shown.length && <p>Пока нет записей об изменениях.</p>}
      {shown.map((entry) => (
        <article key={entry.id}>
          <strong>
            {entry.summary}
            {entry.storyIds.length > 1 ? ' и ещё ' + (entry.storyIds.length - 1) : ''}
          </strong>
          <div className="team-row">
            <p>
              {entry.name} · {entry.at?.toDate().toLocaleString('ru-RU')}
            </p>
            {access.isOwner && (
              <button disabled={draft.isDirty} onClick={() => setConfirm(entry.id)}>
                Восстановить
              </button>
            )}
          </div>
          {entry.id === confirm && (
            <>
              <p>
                Вернуть затронутые объекты к состоянию перед этой правкой? Более поздние изменения этих
                объектов будут заменены.
              </p>
              <button disabled={draft.isDirty} onClick={() => void restore(entry)}>
                Вернуть прежнюю версию
              </button>
            </>
          )}
        </article>
      ))}
      {entries.length === size && <button onClick={() => expand(size + 40)}>Показать ещё</button>}
    </section>
  );
}

function ClassPanel({ live }: { live: Live }) {
  const w = live.workspace;
  const { lesson } = w.room;
  const t = w.draft.draftTimeline;
  const [error, setError] = useState('');
  const [pending, setPending] = useState<{ story?: Story; name: string; id: string }[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPending([]);
    return onSnapshot(
      collection(db, 'timelines', t.id, 'proposals'),
      (s) =>
        setPending(
          s.docs.map((d) => {
            const row = proposedStory.safeParse(d.get('story'));
            const name: unknown = d.get('name');
            const story =
              row.success &&
              row.data.id === d.id &&
              row.data.timelineId === t.id &&
              row.data.authorId === d.get('uid')
                ? { ...row.data, sortKey: dateToDecimalYear(row.data.startDate) }
                : undefined;
            return { id: d.id, story, name: typeof name === 'string' ? name : 'Участник' };
          }),
        ),
      () => setError('Предложения недоступны'),
    );
  }, [t.id]);
  async function patch(change: LessonChange) {
    setError('');
    try {
      await changeLesson(db, t.id, change);
    } catch {
      setError('Не удалось изменить настройки урока');
    }
  }
  async function moderate(id: string, story?: Story) {
    setBusy(true);
    try {
      if (story && !w.draft.savedTimeline.stories.some((s) => s.id === id)) {
        const valid = decodeTimeline({ ...t, stories: [story] }).stories[0];
        if (!valid || valid.id !== id) throw new Error('Некорректное предложение');
        w.draft.setDraftTimeline((prev) => addTimelineStories(prev, [valid]));
        const saved = await w.handleSave();
        if (saved.status !== 'saved' || !saved.timeline.stories.some((s) => s.id === id)) throw new Error();
      }
      await deleteDoc(doc(db, 'timelines', t.id, 'proposals', id));
    } catch {
      setError('Не удалось обработать предложение. Проверьте даты и состояние сохранения.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      {error && <p role="alert">{error}</p>}
      <div className="team-row">
        <h3>Управление классом</h3>
        <button
          className="primary"
          onClick={() =>
            void patch((current) =>
              current.active === lesson.active ? { ...emptyLesson, active: !current.active } : {},
            )
          }
        >
          {lesson.active ? 'Завершить урок' : 'Начать урок'}
        </button>
      </div>
      <InvitationCode live={live} />
      {lesson.active && (
        <>
          <label>
            <input
              type="checkbox"
              checked={lesson.locked}
              onChange={(e) => void patch({ locked: e.target.checked })}
            />
            Приостановить редактирование
          </label>
          <label>
            <input
              type="checkbox"
              checked={lesson.review}
              onChange={(e) => void patch({ review: e.target.checked })}
            />
            Проверять новые события перед добавлением
          </label>
          <button
            onClick={() =>
              void patch({
                signal: crypto.randomUUID(),
                focus: w.ui.centerYear,
                zoom: w.ui.visibleTimeline.look.zoom,
              })
            }
          >
            Показать всем мой фрагмент времени
          </button>
          <h3>Группы и задания</h3>
          <p>
            После создания групп ученики смогут менять события только в пределах своего задания. Годы до нашей
            эры вводите со знаком минус.
          </p>
          {Object.entries(lesson.groups).map(([id, g]) => (
            <div key={id} className="team-row">
              <span>
                {g.name} · {t.categories.find((c) => c.id === g.category)?.title || 'Все категории'} ·{' '}
                {yearLabel(g.from)} — {yearLabel(g.to)}
              </span>
              <button
                aria-label={'Убрать группу ' + g.name}
                onClick={() => {
                  void patch((current) => {
                    const groups = { ...current.groups };
                    delete groups[id];
                    const assignments = Object.fromEntries(
                      Object.entries(current.assignments).filter(([, group]) => group !== id),
                    );
                    return { groups, assignments };
                  });
                }}
              >
                <X size={14} />
              </button>
            </div>
          ))}
          <form
            className="team-group"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                values = new FormData(form);
              const group = {
                name: String(values.get('name')).trim(),
                category: String(values.get('category')),
                from: Number(values.get('from')),
                to: Number(values.get('to')),
              };
              if (!group.name || !group.from || !group.to || group.from > group.to) {
                setError('Проверьте название и границы группы');
                return;
              }
              const id = crypto.randomUUID();
              void patch((current) => ({
                groups: {
                  ...current.groups,
                  [id]: {
                    ...group,
                    from: fromHistoricalYear(group.from),
                    to: fromHistoricalYear(group.to),
                  },
                },
              }));
              form.reset();
            }}
          >
            <input aria-label="Группа" placeholder="Название группы" name="name" required maxLength={70} />
            <select name="category" aria-label="Категория">
              <option value="">Все категории</option>
              {t.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <input
              type="number"
              aria-label="С года"
              name="from"
              required
              min={-1000000}
              max={100000}
              defaultValue={toHistoricalYear(t.startYear)}
            />
            <input
              type="number"
              aria-label="По год"
              name="to"
              required
              min={-1000000}
              max={100001}
              defaultValue={toHistoricalYear(t.endYear)}
            />
            <button disabled={Object.keys(lesson.groups).length >= 30}>Добавить группу</button>
          </form>
          {w.sharing.editors.map((member) => (
            <div key={member.uid} className="team-row">
              {member.displayName}
              <select
                aria-label={'Группа · ' + member.displayName}
                value={lesson.assignments[member.uid] || ''}
                onChange={(e) => {
                  const group = e.target.value;
                  void patch((current) => {
                    if (group && !current.groups[group]) throw Error('Группа удалена');
                    return { assignments: { ...current.assignments, [member.uid]: group } };
                  });
                }}
              >
                <option value="">Без группы</option>
                {Object.entries(lesson.groups).map(([id, g]) => (
                  <option key={id} value={id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </>
      )}
      <h3>Предложенные события · {pending.length}</h3>
      {pending.map(({ story, name, id }) => (
        <article key={id}>
          <strong>
            {name} · {story?.title ?? 'Некорректное предложение'}
          </strong>
          <p>
            {story && (
              <>
                {formatTimelineDate(story.startDate)} · {story.intro} {story.body}
              </>
            )}
          </p>
          <div className="team-row">
            <button
              disabled={!story || busy || w.draft.isDirty || w.isSaving}
              onClick={() => void moderate(id, story)}
            >
              Принять
            </button>
            <button disabled={busy} onClick={() => void moderate(id)}>
              Отклонить
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
