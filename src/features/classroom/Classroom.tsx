import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  Columns3,
  Eye,
  FilePenLine,
  ListOrdered,
  RefreshCw,
  SearchCheck,
  X,
} from 'lucide-react';
import type { Story } from '../../types/timeline';
import { getPrimaryImage } from '../../utils/mediaUtils';
import {
  ambiguous,
  chronological,
  dateLabel,
  distinctPool,
  isPaper,
  maximum,
  minimum,
  sample,
  shuffle,
  tasks,
  type Task,
} from './exercises';
import { Board } from './Board';
import { Worksheet } from './Worksheet';
import './classroom.css';

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  stories: Story[];
  immersive: boolean;
  enterFullscreen: () => Promise<void>;
  exitFullscreen: () => void;
};
const icons = {
  order: ListOrdered,
  mistake: SearchCheck,
  earlier: Columns3,
  dates: CalendarDays,
  events: FilePenLine,
};
const defaults = { order: 5, mistake: 5, earlier: 2, dates: 8, events: 8 };
const descriptions = {
  order: 'Расставьте карточки от самого раннего события к самому позднему.',
  mistake: 'Одно событие стоит не на своём месте. Верните его в правильную позицию.',
  earlier: 'Выберите более раннее из двух событий. Для серии вопросов выберите больше двух событий.',
  dates: 'На листе останутся названия событий и места для записи дат.',
  events: 'На листе останутся даты и строки для записи названий событий.',
};
export type SheetSettings = { landscape: boolean; color: boolean; images: boolean };
type Settings = SheetSettings & { task: Task; manual: boolean; count: number; ids: string[]; blanks: string[] };
function selectEvents(settings: Settings, events: Story[], blankCount = events.length) {
  const ids = events.map((s) => s.id);
  return { ...settings, ids, blanks: shuffle(ids).slice(0, blankCount) };
}
function available(settings: Settings, stories: Story[]) {
  const selected = new Set(settings.ids);
  return chronological(stories.filter((s) => selected.has(s.id)));
}

export default function Classroom(props: Props) {
  const [settings, setSettings] = useState<Settings>({
    task: 'order',
    manual: false,
    count: 5,
    ids: [],
    blanks: [],
    images: false,
    color: false,
    landscape: true,
  });
  if (!props.open) return null;
  return <Session {...props} saved={settings} save={setSettings} />;
}

function Session({
  title,
  stories,
  onClose,
  immersive,
  enterFullscreen,
  exitFullscreen,
  saved,
  save,
}: Props & { saved: Settings; save: (value: Settings) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const startedHere = useRef(false);
  const poolSize = useMemo(() => distinctPool(stories).length, [stories]);
  const [config, update] = useState(() => {
    const current = available(saved, stories);
    if (saved.manual)
      return {
        ...saved,
        ids: current.map((s) => s.id),
        blanks: saved.blanks.filter((id) => current.some((s) => s.id === id)),
      };
    if (
      current.length === saved.ids.length &&
      current.length >= minimum[saved.task] &&
      (isPaper(saved.task) || !ambiguous(current))
    )
      return saved;
    return selectEvents(saved, sample(stories, Math.min(saved.count, maximum(saved.task)), saved.task));
  });
  const [round, setRound] = useState<Story[] | null>(null);
  const [preview, setPreview] = useState(false);
  const [generation, setGeneration] = useState(0);
  const { task, manual, ids, blanks } = config;
  const paper = isPaper(task);
  const capacity = Math.min(maximum(task), paper ? stories.length : poolSize);
  const selected = available(config, stories);
  const list = manual
    ? stories
    : paper
      ? selected
      : [...selected].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  const missing = minimum[task];
  const issue =
    selected.length < missing
      ? capacity < missing
        ? 'Недостаточно событий после фильтрации. Требуется минимум ' +
          missing +
          (paper ? '.' : ' с различимыми датами начала.')
        : 'Выберите события. Минимум — ' + missing + '.'
      : !paper && ambiguous(selected)
        ? 'Даты начала совпадают или пересекаются. Измените выбор.'
        : paper && !selected.some((s) => blanks.includes(s.id))
          ? 'Отметьте хотя бы один пропуск.'
          : '';

  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    // Fullscreen puts the canvas on the top layer. Keep its modal above it.
    const raise = () => {
      el.close();
      el.showModal();
    };
    document.addEventListener('fullscreenchange', raise);
    return () => {
      document.removeEventListener('fullscreenchange', raise);
      el.close();
    };
  }, []);
  const back = () => {
    if (round) {
      setRound(null);
      if (startedHere.current) exitFullscreen();
      startedHere.current = false;
    } else if (preview) setPreview(false);
    else {
      save(config);
      onClose();
    }
  };
  const automatic = (next: Settings, count = next.count) => {
    count = Math.max(minimum[next.task], count);
    const choice = sample(stories, count, next.task, selected);
    update(
      selectEvents(
        { ...next, count, manual: false },
        choice,
        next.task === task && blanks.length < ids.length ? blanks.length : choice.length,
      ),
    );
  };
  const choose = (next: Task) => {
    if (next === task) return;
    if (manual || (paper && isPaper(next))) {
      const nextStories = selected.slice(0, maximum(next));
      update({
        ...config,
        task: next,
        ids: nextStories.map((s) => s.id),
        blanks: paper ? blanks : nextStories.map((s) => s.id),
      });
    } else automatic({ ...config, task: next }, defaults[next]);
  };
  const start = () => {
    if (paper) {
      setPreview(true);
      return;
    }
    if (!immersive) {
      startedHere.current = true;
      void enterFullscreen();
    }
    setRound(selected);
  };
  const nextRound = () => {
    if (!round) return;
    if (!manual) {
      const choice = sample(stories, selected.length, task, round);
      setRound(choice);
      update(selectEvents(config, choice));
    }
    setGeneration((n) => n + 1);
  };
  const toggleEvent = (id: string) => {
    const add = !ids.includes(id);
    update({
      ...config,
      ids: add ? [...ids, id] : ids.filter((k) => k !== id),
      blanks: add ? [...blanks, id] : blanks.filter((k) => k !== id),
    });
  };
  const menu = (key: Task) => {
    const Icon = icons[key];
    return (
      <button key={key} aria-pressed={key === task} onClick={() => choose(key)}>
        <Icon />
        {tasks[key]}
      </button>
    );
  };
  return (
    <dialog
      ref={dialog}
      role="dialog"
      className="classroom"
      aria-label="Задания"
      onCancel={(e) => {
        e.preventDefault();
        back();
      }}
    >
      {round && !paper ? (
        <Board key={generation} task={task} events={round} onNext={nextRound} onExit={back} />
      ) : preview && paper ? (
        <Worksheet settings={config} title={title} task={task} events={selected} blanks={blanks} onBack={back} />
      ) : (
        <div className="lesson-setup">
          <header className="lesson-header">
            <div>
              <h1>Задания</h1>
              <p>{title}</p>
            </div>
            <button className="lesson-button" onClick={back}>
              <X /> Закрыть
            </button>
          </header>
          <div className="lesson-columns">
            <nav aria-label="Виды заданий">
              <h3>На доске</h3>
              {menu('order')}
              {menu('mistake')}
              {menu('earlier')}
              <h3>Рабочие листы</h3>
              {menu('dates')}
              {menu('events')}
            </nav>
            <section className="lesson-settings lenta-scroll">
              <h2>{tasks[task]}</h2>
              <p>{descriptions[task]}</p>
              <h3>Выбор событий</h3>
              <div className="lesson-switch">
                <button
                  aria-pressed={!manual}
                  onClick={() => {
                    if (manual) automatic(config, selected.length || defaults[task]);
                  }}
                >
                  Автоматически
                </button>
                <button aria-pressed={manual} onClick={() => update({ ...config, manual: true })}>
                  Вручную
                </button>
              </div>
              {!manual && (
                <div className="lesson-line">
                  <label>
                    Количество
                    <select
                      aria-label="Количество событий"
                      value={selected.length}
                      disabled={capacity < missing}
                      onChange={(e) => automatic(config, +e.target.value)}
                    >
                      {capacity < missing && <option>{selected.length}</option>}
                      {Array.from({ length: capacity - missing + 1 }, (_, i) => (
                        <option key={i}>{i + missing}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="lesson-button"
                    onClick={() => automatic(config, selected.length)}
                    disabled={!selected.length}
                  >
                    <RefreshCw />
                    Обновить
                  </button>
                </div>
              )}
              {manual && (
                <button
                  className="lesson-button clear-selection"
                  onClick={() => update({ ...config, ids: [], blanks: [] })}
                  disabled={!selected.length}
                >
                  Снять выделение
                </button>
              )}
              {paper && (
                <>
                  <h3>Печать на А4</h3>
                  <label className="lesson-line">
                    Пропуски
                    <select
                      aria-label="Количество пропусков"
                      disabled={!selected.length}
                      value={blanks.filter((id) => selected.some((s) => s.id === id)).length}
                      onChange={(e) =>
                        update({ ...config, blanks: shuffle(selected.map((s) => s.id)).slice(0, +e.target.value) })
                      }
                    >
                      <option value="0" disabled>
                        Нет
                      </option>
                      {selected.map((_, i) => (
                        <option key={i} value={i + 1}>
                          {i === selected.length - 1 ? 'Все' : i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="lesson-switch">
                    {[false, true].map((value) => (
                      <button
                        key={String(value)}
                        aria-pressed={config.landscape === value}
                        onClick={() => update({ ...config, landscape: value })}
                      >
                        {value ? 'Альбомная' : 'Книжная'}
                      </button>
                    ))}
                  </div>
                  <label className="lesson-option">
                    <input
                      type="checkbox"
                      checked={config.images}
                      onChange={() => update({ ...config, images: !config.images })}
                    />
                    Иллюстрации
                  </label>
                  <label className="lesson-option">
                    <input
                      type="checkbox"
                      checked={config.color}
                      onChange={() => update({ ...config, color: !config.color })}
                    />
                    Цветная печать
                  </label>
                </>
              )}
            </section>
            <section className="lesson-material">
              <div className="lesson-line">
                <h3>
                  {manual ? 'События ленты' : 'Выбранные события'} · {selected.length} из {stories.length}
                </h3>
                {paper && <h3>Пропуск</h3>}
              </div>
              <div className="lesson-list lenta-scroll">
                {list.map((s) => {
                  const checked = ids.includes(s.id);
                  const img = getPrimaryImage(s.media);
                  return (
                    <div key={s.id} className="lesson-item">
                      <label>
                        {manual && (
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!checked && selected.length >= maximum(task)}
                            onChange={() => toggleEvent(s.id)}
                          />
                        )}
                        {img && <img src={img.url} alt="" onError={(e) => (e.currentTarget.hidden = true)} />}
                        <span>
                          {(manual || paper) && <small>{dateLabel(s)}</small>}
                          {s.title}
                        </span>
                      </label>
                      {paper && (
                        <label className="lesson-blank">
                          <input
                            type="checkbox"
                            aria-label={'Пропуск — ' + s.title}
                            disabled={!checked}
                            checked={checked && blanks.includes(s.id)}
                            onChange={() =>
                              update({
                                ...config,
                                blanks: blanks.includes(s.id)
                                  ? blanks.filter((id) => id !== s.id)
                                  : [...blanks, s.id],
                              })
                            }
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
                {!list.length && <p>Нет доступных событий</p>}
              </div>
            </section>
          </div>
          <footer className="lesson-footer">
            <button className="lesson-button" onClick={back}>
              <ChevronLeft />К ленте
            </button>
            <p role="status" className={issue ? 'lesson-warning' : ''}>
              {issue || (paper ? 'Ученик заполняет пропуски по памяти.' : 'Сравниваем даты начала событий.')}
            </p>
            <button className="lesson-button primary" disabled={!!issue} onClick={start}>
              {paper ? (
                <>
                  <Eye />
                  Предпросмотр
                </>
              ) : (
                <>
                  Начать <ArrowRight />
                </>
              )}
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
