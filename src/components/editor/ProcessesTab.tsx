import { equal } from '../../application/timeline/merge';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Scan,
  Trash2,
} from 'lucide-react';
import { ProcessIcon } from '../ProcessIcon';
import type { HistoricalProcess, Story, TimelineData } from '../../types/timeline';
import { dateToDecimalYear, yearDate } from '../../domain/time/calendar';
import { processIssue, containsStory } from '../../domain/timeline/processes';
import { formatDateRange, processDates } from '../../utils/dateUtils';
import { DateFieldGroup } from './DateFieldGroup';

export interface ProcessActions {
  editProcessId: string | null;
  onSaveProcess: (process: HistoricalProcess) => void;
  onDeleteProcess: (id: string) => void;
  onFocusProcess: (process: HistoricalProcess) => void;
  onCreateInProcess: (process: HistoricalProcess) => void;
  onCreateStandalone: () => void;
  onEditStory: (story: Story) => void;
}

type Props = ProcessActions & { timeline: TimelineData; canEditMeta: boolean; onUpdateStory: (s: Story) => void };

function blankProcess(t: TimelineData): HistoricalProcess {
  return {
    id: 'pr_' + crypto.randomUUID(),
    title: '',
    description: '',
    categoryId: t.categories[0]?.id ?? '',
    startDate: yearDate(t.startYear),
    endDate: yearDate(Math.min(t.endYear, 100000)),
  };
}

export function ProcessesTab({
  timeline,
  canEditMeta,
  editProcessId,
  onSaveProcess,
  onDeleteProcess,
  onFocusProcess,
  onCreateInProcess,
  onCreateStandalone,
  onEditStory,
  onUpdateStory,
}: Props) {
  const processes = [...timeline.processes].sort(
    (a, b) => dateToDecimalYear(a.startDate) - dateToDecimalYear(b.startDate),
  );
  const stories = [...timeline.stories].sort((a, b) => a.sortKey - b.sortKey);
  const [draft, setDraft] = useState<HistoricalProcess | null>(
    () => processes.find((p) => p.id === editProcessId) ?? (processes.length ? null : blankProcess(timeline)),
  );
  const current = processes.find((p) => p.id === draft?.id);
  const currentCategory = current?.categoryId;
  const [baseline, setBaseline] = useState(current);
  const [disputed, setDisputed] = useState(false);
  useEffect(() => {
    if (!baseline || equal(current, baseline)) return;
    if (!current || !draft) {
      setDisputed(true);
      return;
    }
    const merged = { ...draft };
    for (const field of Object.keys(current) as (keyof HistoricalProcess)[]) {
      if (equal(current[field], baseline[field])) continue;
      if (!equal(draft[field], baseline[field]) && !equal(draft[field], current[field])) setDisputed(true);
      else Object.assign(merged, { [field]: current[field] });
    }
    setDraft(merged);
    setBaseline(current);
  }, [current, baseline, draft]);
  const [open, setOpen] = useState<string[]>(() => processes.slice(0, 1).map((p) => p.id));
  const [highlight, setHighlight] = useState<string | null>(null);
  const tree = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!highlight || draft) return;
    tree.current?.querySelector('[data-highlight="true"]')?.scrollIntoView({ block: 'nearest' });
    setHighlight(null);
  }, [highlight, draft]);
  const [confirm, setConfirm] = useState(false);
  const [attempted, setAttempted] = useState(false);
  function changeForm(p: HistoricalProcess | null) {
    setDraft(p);
    setDisputed(false);
    setBaseline(processes.find((item) => item.id === p?.id));
    setConfirm(false);
    setAttempted(false);
  }

  if (draft) {
    const existing = processes.some((p) => p.id === draft.id);
    const issue =
      processIssue(draft, stories) ??
      (!canEditMeta &&
      (dateToDecimalYear(draft.startDate) < timeline.startYear ||
        dateToDecimalYear(draft.endDate) > timeline.endYear)
        ? 'Расширить границы шкалы может только владелец.'
        : null);
    return (
      <form
        className="process-editor"
        onSubmit={(e) => {
          e.preventDefault();
          if (issue || disputed) {
            setAttempted(true);
            return;
          }
          onSaveProcess({ ...draft, title: draft.title.trim(), description: draft.description.trim() });
          setHighlight(draft.id);
          setOpen([...new Set([...open, draft.id])]);
          changeForm(null);
        }}
      >
        <button type="button" className="proc-back" onClick={() => changeForm(null)}>
          <ArrowLeft size={15} /> Моя временная шкала
        </button>
        {disputed && (
          <div className="proc-error" role="alert">
            <p>{current ? 'Этот процесс изменён другим участником.' : 'Процесс удалён другим участником.'}</p>
            <button type="button" onClick={() => changeForm(current ?? null)}>
              Принять из облака
            </button>
            <button
              type="button"
              onClick={() => {
                setBaseline(current);
                setDisputed(false);
              }}
            >
              Оставить мой черновик
            </button>
          </div>
        )}
        <h3>{existing ? 'Изменить процесс' : 'Новый процесс'}</h3>
        <label className="proc-field">
          Название процесса
          <input
            autoFocus
            maxLength={160}
            placeholder="Например, Северная война"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>
        <div className="proc-dates">
          <DateFieldGroup
            compact
            label="Начало"
            value={draft.startDate}
            onChange={(startDate) => setDraft({ ...draft, startDate })}
          />
          <DateFieldGroup
            compact
            label="Окончание"
            value={draft.endDate}
            onChange={(endDate) => setDraft({ ...draft, endDate })}
          />
        </div>
        <label className="proc-field">
          Категория
          <select value={draft.categoryId} onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}>
            <option value="">Без категории</option>
            {timeline.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          {existing && currentCategory !== draft.categoryId && stories.some((s) => s.processId === draft.id) && (
            <small>Все связанные события перейдут в выбранную категорию.</small>
          )}
        </label>
        <label className="proc-field">
          Описание
          <textarea
            rows={3}
            maxLength={4000}
            placeholder="Что объединяет эти события?"
            value={draft.description}
            onChange={(e) => setDraft({ ...draft, description: e.target.value })}
          />
        </label>
        {issue && (attempted || draft.title.trim()) && (
          <p className="proc-error" role="alert">
            {issue}
          </p>
        )}
        <button className="proc-action primary" type="submit">
          {existing ? <Check size={17} /> : <ProcessIcon size={19} />}
          {existing ? 'Применить изменения' : 'Создать процесс'}
        </button>
        {existing &&
          (confirm ? (
            <div className="proc-delete">
              <p>Удалить процесс? Все его события останутся на шкале.</p>
              <button
                type="button"
                onClick={() => {
                  onDeleteProcess(draft.id);
                  changeForm(null);
                }}
              >
                Да, удалить
              </button>
              <button type="button" onClick={() => setConfirm(false)}>
                Отмена
              </button>
            </div>
          ) : (
            <button type="button" className="proc-back danger" onClick={() => setConfirm(true)}>
              <Trash2 size={15} /> Удалить процесс
            </button>
          ))}
      </form>
    );
  }
  const storyRow = (story: Story) => (
    <li key={story.id}>
      <button onClick={() => onEditStory(story)}>
        <time>{formatDateRange(story.startDate, story.endDate)}</time>
        <span>{story.title}</span>
        <ChevronRight size={14} />
      </button>
    </li>
  );
  const separate = stories.filter((s) => !s.processId);
  return (
    <section className="process-tree" ref={tree}>
      <h3>Моя временная шкала</h3>
      <button className="proc-action primary" onClick={() => changeForm(blankProcess(timeline))}>
        <Plus size={17} /> Создать процесс
      </button>
      {processes.map((p) => {
        const expanded = open.includes(p.id);
        const available = expanded ? separate.filter((s) => containsStory(p, s)) : [];
        const children = expanded ? stories.filter((s) => s.processId === p.id) : [];
        const category = timeline.categories.find((c) => c.id === p.categoryId);
        return (
          <section key={p.id} className="proc-node" data-highlight={highlight === p.id} data-open={expanded}>
            <button
              className="proc-toggle"
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? open.filter((id) => id !== p.id) : [...open, p.id])}
            >
              <ChevronDown size={16} />
              <strong>{p.title}</strong>
              <time>{processDates(p)}</time>
            </button>
            {expanded && (
              <div className="proc-branch">
                <div className="proc-tools">
                  <span>
                    <i style={{ background: category?.color }} />
                    {category?.title || 'Без категории'}
                  </span>
                  <button
                    aria-label={'Приблизить ' + p.title}
                    title="Приблизить"
                    onClick={() => onFocusProcess(p)}
                  >
                    <Scan size={16} />
                  </button>
                  <button
                    aria-label={'Изменить ' + p.title}
                    title="Изменить процесс"
                    onClick={() => changeForm(p)}
                  >
                    <Pencil size={15} />
                  </button>
                </div>
                {p.description && <p>{p.description}</p>}
                <ol className="proc-list">{children.map(storyRow)}</ol>
                <button className="proc-action" onClick={() => onCreateInProcess(p)}>
                  <Plus size={15} /> Добавить событие в процесс
                </button>
                {available.length > 0 && (
                  <select
                    className="proc-attach"
                    aria-label={'Привязать событие к процессу ' + p.title}
                    value=""
                    onChange={(e) => {
                      const story = available.find((s) => s.id === e.target.value);
                      if (story) onUpdateStory({ ...story, processId: p.id });
                    }}
                  >
                    <option value="" disabled>
                      Привязать существующее событие
                    </option>
                    {available.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatDateRange(s.startDate, s.endDate)} · {s.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </section>
        );
      })}
      <button className="proc-action separate" onClick={onCreateStandalone}>
        <CalendarPlus size={16} /> Создать отдельное событие
      </button>
      {separate.length > 0 && (
        <details>
          <summary>Отдельные события · {separate.length}</summary>
          <ol className="proc-list">{separate.map(storyRow)}</ol>
        </details>
      )}
    </section>
  );
}
