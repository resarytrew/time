import {yearLabel,fromHistoricalYear} from '../domain/time/calendar';
import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FolderOpen,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { FAQ_ITEMS } from '../data/demoTimeline';
import type { TimelineData } from '../types/timeline';
import { formatDateRange } from '../utils/dateUtils';

export const HelpFaqModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0]?.id ?? '');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Справка и часто задаваемые вопросы"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-bold text-neutral-950">Справка — Руководство по Ленте</h2>
            <p className="text-xs text-neutral-500">
              Ответы на частые вопросы о создании историй, датах, медиа и совместной работе
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть справку"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 px-6 py-2 lenta-scroll">
          {FAQ_ITEMS.map((item) => {
            const expanded = openId === item.id;
            return (
              <div key={item.id} className="py-3.5">
                <button
                  type="button"
                  onClick={() => setOpenId(expanded ? '' : item.id)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <span className="text-sm font-bold text-neutral-900">{item.question}</span>
                  {expanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-neutral-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-neutral-500" />
                  )}
                </button>
                {expanded && (
                  <div className="mt-2.5 space-y-2 text-xs leading-relaxed text-neutral-600 whitespace-pre-line">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface MyTimelinesModalProps {
  mode: 'timelines' | 'account';
  user: User | null;
  timelines: import('../application/timeline/navigation').ProjectEntry[];
  warning: string;
  refreshProjects(): Promise<void>;
  activeTimelineId: string;
  onSelectTimeline: (tl: TimelineData) => void;
  onCreateTimeline: (title: string, startYear: number, endYear: number) => void;
  onDeleteTimeline: (id: string) => void;
  onJoinGroupTimeline: (timelineId: string, code: string) => Promise<string | null>;
  onSignIn: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

export const MyTimelinesModal: React.FC<MyTimelinesModalProps> = ({
  mode,
  user,
  timelines, warning, refreshProjects,
  activeTimelineId,
  onSelectTimeline,
  onCreateTimeline,
  onDeleteTimeline,
  onJoinGroupTimeline,
  onSignIn,
  onSignOut,
  onClose,
}) => {
  const [from, setFrom] = useState(String(new Date().getFullYear()-10));
  const [to, setTo] = useState(String(new Date().getFullYear()+2));
  const validRange = Number.isInteger(Number(from)) && Number.isInteger(Number(to)) && !!Number(from) && !!Number(to) && Number(from)<Number(to);
  const [newTitle, setNewTitle] = useState('');
  const [joinTlId, setJoinTlId] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinMsg, setJoinMsg] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim() || 'Моя новая шкала';
    if (!validRange) return;
    onCreateTimeline(trimmed, fromHistoricalYear(Number(from)), fromHistoricalYear(Number(to)));
    setNewTitle('');
    onClose();
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinTlId.trim() || !joinCode.trim()) return;
    setJoining(true);
    setJoinMsg(null);
    try {
      const err = await onJoinGroupTimeline(joinTlId.trim(), joinCode.trim());
      if (err) {
        setJoinMsg(err);
      } else {
        onClose();
      }
    } finally {
      setJoining(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'account' ? 'Мой аккаунт' : 'Мои ленты'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white text-neutral-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-blue-600" />
            <h2 className="text-lg font-bold text-neutral-950">
              {mode === 'account' ? 'Мой аккаунт' : 'Мои ленты'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 lenta-scroll">
          {/* Account Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <div>
              <p className="text-sm font-bold text-neutral-900">
                {user ? user.displayName || user.email : 'Гостевой режим'}
              </p>
              <p className="text-xs text-neutral-500 mt-0.5">
                {user
                  ? user.emailVerified
                    ? `${user.email} · Ваши ленты синхронизируются в облаке Firebase`
                    : `${user.email} · Подтвердите адрес почты для сохранения лент`
                  : 'Войдите через Google или почту, чтобы сохранять шкалы в облаке и редактировать их с командой.'}
              </p>
            </div>
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  {user.emailVerified ? 'Способы входа' : 'Подтвердить почту'}
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Выйти
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <LogIn className="h-3.5 w-3.5" />
                Войти или зарегистрироваться
              </button>
            )}
          </div>

          {/* Create New Timeline */}
          <form onSubmit={handleCreate} className="space-y-2">
            <label htmlFor="create-tl-title" className="block text-xs font-bold text-neutral-800">
              Новая лента
            </label>
            <div className="flex gap-2">
              <input
                id="create-tl-title" maxLength={160}
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Например: История архитектуры XX века"
                className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit" disabled={!validRange}
                className="disabled:opacity-50 inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Создать
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs text-neutral-600">
              <label>Год начала
                <input className="mt-1 rounded-lg px-3 py-2 border border-neutral-300 w-full bg-white text-neutral-900" type="number" min={-1000000} max={99999} required value={from} onChange={e=>setFrom(e.target.value)}/>
              </label>
              <label>Год окончания
                <input className="mt-1 rounded-lg px-3 py-2 border border-neutral-300 w-full bg-white text-neutral-900" type="number" min={-999999} max={100000} required value={to} onChange={e=>setTo(e.target.value)}/>
              </label>
            </div>
            {!validRange && <p role="alert" className="text-xs text-rose-600">Год окончания должен быть позже начала.</p>}
          </form>

          {warning && <p role="alert">{warning} <button type="button" onClick={() => void refreshProjects()}>Повторить</button></p>}
          {/* List of Timelines */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-neutral-800">
              Доступные шкалы ({timelines.length})
            </h3>
            <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 overflow-hidden">
              {timelines.map((tl) => {
                const isCurrent = tl.id === activeTimelineId;
                return (
                  <div
                    key={tl.id}
                    className={`flex items-center justify-between gap-3 px-4 py-3 ${
                      isCurrent ? 'bg-blue-50/60' : 'bg-white hover:bg-neutral-50'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={tl.deleting}
                      onClick={() => {
                        onSelectTimeline(tl);
                        onClose();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-sm font-bold text-neutral-900 truncate">{tl.title}</p>
                      <p className="text-xs text-neutral-500 font-timeline-mono mt-0.5">
                        {yearLabel(tl.startYear)} — {yearLabel(tl.endYear)} · {tl.isDemo ? 'Демо-шкала' : (tl.ownerId === 'guest' ? 'Локальная шкала' : 'Ваша шкала')}
                      </p>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {isCurrent && (
                        <span className="text-xs font-semibold text-blue-700">Открыта</span>
                      )}
                      {!tl.isDemo && (
                        tl.deleting ? <button type="button" className="text-rose-700" onClick={() => onDeleteTimeline(tl.id)}>Продолжить удаление</button> :
                        confirmDeleteId === tl.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteTimeline(tl.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700"
                            >
                              Удалить
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50"
                            >
                              Отмена
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tl.id)}
                            aria-label={`Удалить шкалу ${tl.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Join Classroom / Team Group Editing */}
          {user && (
            <form
              onSubmit={handleJoin}
              className="space-y-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-4"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                <KeyRound className="h-4 w-4 text-blue-600" />
                Присоединиться к групповому редактированию
              </div>
              <p className="text-[11px] text-neutral-500">
                Введите ID шкалы и секретный код, полученный от преподавателя или коллеги.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={joinTlId}
                  onChange={(e) => setJoinTlId(e.target.value)}
                  placeholder="ID шкалы"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-timeline-mono"
                />
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="Код доступа"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-timeline-mono"
                />
                <button
                  type="submit"
                  disabled={joining}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                >
                  {joining ? 'Подключение...' : 'Присоединиться'}
                </button>
              </div>
              {joinMsg && <p className="text-xs font-medium text-rose-600">{joinMsg}</p>}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

interface UnsavedConfirmModalProps {
  busy: boolean;
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
  onCancel: () => void;
}

export const UnsavedConfirmModal: React.FC<UnsavedConfirmModalProps> = ({
  busy, onSaveAndContinue,
  onDiscardAndContinue,
  onCancel,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
  <div
    role="dialog"
    aria-modal="true"
    aria-label="Несохранённые изменения"
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
  >
    <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div>
          <h3 className="text-base font-bold text-neutral-950">Есть несохранённые изменения</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
            В ленте есть несохранённые изменения. Сохранить их перед переходом или отменить?
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
        >
          Остаться
        </button>
        <button
          type="button"
          disabled={busy} onClick={onDiscardAndContinue}
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
        >
          Отменить изменения
        </button>
        <button
          type="button"
          disabled={busy} onClick={onSaveAndContinue}
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Сохранить
        </button>
      </div>
    </div>
  </div>
  );
};

export const PrintView: React.FC<{ timeline: TimelineData }> = ({ timeline }) => {
  const sorted = [...timeline.stories].sort((a, b) => a.sortKey - b.sortKey);
  const catMap = new Map(timeline.categories.map((c) => [c.id, c.title]));
  return (
    <div className="hidden print-only p-8 text-neutral-900 bg-white">
      <h1 className="text-3xl font-bold">{timeline.title}</h1>
      <p className="mt-2 text-sm text-neutral-600">{timeline.intro}</p>
      <hr className="my-5 border-neutral-300" />
      <div className="space-y-5">
        {sorted.map((s) => (
          <article key={s.id} className="border-b border-neutral-200 pb-4">
            <p className="text-xs font-mono text-neutral-500">
              {formatDateRange(s.startDate, s.endDate, timeline.settings.dateFormat)}
              {catMap.get(s.categoryId) ? ` · ${catMap.get(s.categoryId)}` : ''}
            </p>
            <h2 className="mt-1 text-lg font-bold">{s.title}</h2>
            {s.intro && <p className="mt-1 text-sm font-medium">{s.intro}</p>}
            {s.body && <p className="mt-2 text-xs leading-relaxed whitespace-pre-line">{s.body}</p>}
          </article>
        ))}
      </div>
    </div>
  );
};
