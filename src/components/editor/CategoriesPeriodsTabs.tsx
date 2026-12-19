import {yearDate} from '../../domain/time/calendar';
import React, { useState } from 'react';
import { Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import type { Category, Period, TimelineData } from '../../types/timeline';
import { formatTimelineDate } from '../../utils/dateUtils';
import { DateFieldGroup } from './DateFieldGroup';

const DEFAULT_COLORS = ['#a478db', '#4f9cf9', '#e59a45', '#3bc2a3', '#e05a7a', '#6366f1'] as const;
const defaultColor = (index: number): string => DEFAULT_COLORS[index % DEFAULT_COLORS.length] ?? DEFAULT_COLORS[0];

interface CategoriesTabProps {
  timeline: TimelineData;
  onChangeCategories: (categories: Category[]) => void;
}

export const CategoriesTab: React.FC<CategoriesTabProps> = ({
  timeline,
  onChangeCategories,
}) => {
  const [title, setTitle] = useState('');
  const [color, setColor] = useState(
    defaultColor(timeline.categories.length)
  );

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const next: Category = {
      id: `cat_${Date.now().toString(36)}`,
      title: title.trim(),
      color,
      description: '',
    };
    onChangeCategories([...timeline.categories, next]);
    setTitle('');
    setColor(defaultColor((timeline.categories.length + 1)));
  };

  const updateCategory = (id: string, patch: Partial<Category>) => {
    onChangeCategories(
      timeline.categories.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const removeCategory = (id: string) => {
    onChangeCategories(timeline.categories.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-medium text-neutral-500 truncate">{timeline.title}</p>
        <h3 className="text-lg font-bold text-neutral-950">Категории</h3>
        <p className="mt-1 text-xs text-neutral-500 leading-relaxed">
          Цвет категории задаёт цвет дорожки. Стрелками можно менять порядок дорожек.
        </p>
      </div>

      <form onSubmit={handleAdd} className="space-y-2.5 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
        <div className="flex items-center gap-2">
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            aria-label="Цвет новой категории"
            className="h-9 w-10 shrink-0 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
          />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Название новой категории"
            aria-label="Название новой категории"
            className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить категорию
        </button>
      </form>

      <div className="space-y-2">
        {timeline.categories.map((cat, index) => {
          const count = timeline.stories.filter((s) => s.categoryId === cat.id).length;
          return (
            <div
              key={cat.id}
              className="flex items-center gap-2 rounded-lg border border-neutral-200 bg-white p-2.5"
            >
              <input
                type="color"
                value={cat.color}
                onChange={(e) => updateCategory(cat.id, { color: e.target.value })}
                aria-label={`Цвет категории ${cat.title}`}
                className="h-7 w-7 shrink-0 cursor-pointer rounded border border-neutral-200 bg-transparent"
              />
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={cat.title}
                  onChange={(e) => updateCategory(cat.id, { title: e.target.value })}
                  aria-label={`Название категории ${cat.title}`}
                  className="w-full rounded border border-transparent px-1.5 py-0.5 text-xs font-semibold text-neutral-900 hover:border-neutral-200 focus:border-blue-500 focus:outline-none"
                />
                <p className="px-1.5 text-[11px] text-neutral-400">
                  Событий — {count}
                </p>
              </div>
              {[-1,1].map(dir => <button key={dir} className="p-1.5 text-neutral-500 hover:bg-neutral-100 rounded disabled:opacity-25"
                title={dir<0?'Поднять дорожку':'Опустить дорожку'}
                aria-label={(dir<0?'Поднять дорожку ':'Опустить дорожку ')+cat.title}
                disabled={!timeline.categories[index+dir]} onClick={()=>{
                  const next = [...timeline.categories];
                  const current = next[index], adjacent = next[index + dir];
                  if (!current || !adjacent) return;
                  next[index] = adjacent;
                  next[index + dir] = current;
                  onChangeCategories(next);
                }}>{dir<0?<ArrowUp size={15}/>:<ArrowDown size={15}/>}</button>)}
              <button
                type="button"
                onClick={() => removeCategory(cat.id)}
                aria-label={`Удалить категорию ${cat.title}`}
                className="flex h-7 w-7 items-center justify-center rounded text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface PeriodsTabProps {
  timeline: TimelineData;
  onChangePeriods: (periods: Period[]) => void;
}

export const PeriodsTab: React.FC<PeriodsTabProps> = ({ timeline, onChangePeriods }) => {
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleAddPeriod = () => {
    const mid = Math.round((timeline.startYear + timeline.endYear) / 2);
    const next: Period = {
      id: `per_${Date.now().toString(36)}`,
      title: 'Новый период',
      startDate: { ...yearDate(mid-3),month:1,day:1 },
      endDate: { ...yearDate(mid+3),month:12,day:31 },
      color: defaultColor(timeline.periods.length),
      description: '',
    };
    onChangePeriods([...timeline.periods, next]);
    setEditingId(next.id);
  };

  const updatePeriod = (id: string, patch: Partial<Period>) => {
    onChangePeriods(timeline.periods.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePeriod = (id: string) => {
    onChangePeriods(timeline.periods.filter((p) => p.id !== id));
    if (editingId === id) setEditingId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium text-neutral-500 truncate">{timeline.title}</p>
          <h3 className="text-lg font-bold text-neutral-950">Периоды</h3>
        </div>
        <button
          type="button"
          onClick={handleAddPeriod}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          Добавить период
        </button>
      </div>

      <p className="text-xs text-neutral-500 leading-relaxed">
        Нажмите на период над шкалой, чтобы приблизить его.
      </p>

      <div className="space-y-2.5">
        {timeline.periods.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-300 p-5 text-center text-xs text-neutral-500">
            Периоды ещё не добавлены. Нажмите «Добавить период», чтобы выделить временной отрезок.
          </div>
        ) : (
          timeline.periods.map((period) => {
            const isOpen = editingId === period.id;
            return (
              <div
                key={period.id}
                className="overflow-hidden rounded-lg border border-neutral-200 bg-white"
              >
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingId(isOpen ? null : period.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: period.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-neutral-900 truncate">
                        {period.title}
                      </p>
                      <p className="text-[11px] font-timeline-mono text-neutral-500">
                        {formatTimelineDate(period.startDate, 'MMMM yyyy')} —{' '}
                        {formatTimelineDate(period.endDate, 'MMMM yyyy')}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removePeriod(period.id)}
                    aria-label={`Удалить период ${period.title}`}
                    className="flex h-7 w-7 items-center justify-center rounded text-neutral-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {isOpen && (
                  <div className="space-y-3 border-t border-neutral-100 bg-neutral-50/70 p-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={period.color}
                        onChange={(e) => updatePeriod(period.id, { color: e.target.value })}
                        aria-label="Цвет периода"
                        className="h-8 w-9 shrink-0 cursor-pointer rounded border border-neutral-300 bg-white p-0.5"
                      />
                      <input
                        type="text"
                        value={period.title}
                        onChange={(e) => updatePeriod(period.id, { title: e.target.value })}
                        placeholder="Название периода"
                        className="min-w-0 flex-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-900"
                      />
                    </div>

                    <DateFieldGroup
                      key={`${period.id}:start`}
                      label="Начало периода"
                      value={period.startDate}
                      onChange={(d) => updatePeriod(period.id, { startDate: d })}
                      compact
                    />

                    <DateFieldGroup
                      key={`${period.id}:end`}
                      label="Окончание периода"
                      value={period.endDate}
                      onChange={(d) => updatePeriod(period.id, { endDate: d })}
                      compact
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
