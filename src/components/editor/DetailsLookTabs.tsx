import {fromHistoricalYear,toHistoricalYear} from '../../domain/time/calendar';
import React, { useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { THEME_PRESETS } from '../../data/demoTimeline';
import type {
  OpensAtMode,
  TimelineData,
  TimelineLayoutMode,
  TimelineLook,
} from '../../types/timeline';
import { ImagePickerPopover } from './ImagePickerPopover';

interface DetailsTabProps {
  timeline: TimelineData;
  canEditMeta: boolean;
  onUpdateTimeline: (patch: Partial<TimelineData>) => void;
}

export const DetailsTab: React.FC<DetailsTabProps> = ({ timeline, canEditMeta, onUpdateTimeline }) => {
  const [showPicker, setShowPicker] = useState(false);
  const [editingYear, setEditingYear] = useState<{ field: 'startYear' | 'endYear'; value: string } | null>(null);
  function editYear(field: 'startYear' | 'endYear', value: string) {
    setEditingYear({ field, value });
    const year = Number(value);
    if (Number.isInteger(year) && year !== 0 && year >= -1000000 && year <= 100000) {
      onUpdateTimeline({ [field]: fromHistoricalYear(year) });
    }
  }

  return (
    <div className="space-y-4">
      {!canEditMeta && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          Только владелец шкалы может менять название, описание, диапазон и другие настройки шкалы. Вы можете редактировать истории, категории и периоды (если доступ разрешён).
        </div>
      )}
      <fieldset disabled={!canEditMeta} className="space-y-4 disabled:opacity-75">
      <div>
        <p className="text-[11px] font-medium text-neutral-500 truncate">{timeline.title}</p>
        <h3 className="text-lg font-bold text-neutral-950">Подробности</h3>
      </div>

      <div>
        <label htmlFor="tl-title" className="block text-xs font-semibold text-neutral-700 mb-1">
          Название хронологии
        </label>
        <input
          id="tl-title"
          type="text"
          value={timeline.title}
          onChange={(e) => onUpdateTimeline({ title: e.target.value })}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-semibold text-neutral-900 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="tl-start-year" className="block text-xs font-semibold text-neutral-700 mb-1">
            Год начала
          </label>
          <input
            id="tl-start-year"
            type="number"
            value={editingYear?.field==='startYear'?editingYear.value:toHistoricalYear(timeline.startYear)}
            onChange={e=>editYear('startYear',e.target.value)}
            onBlur={()=>setEditingYear(null)}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-timeline-mono text-neutral-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="tl-end-year" className="block text-xs font-semibold text-neutral-700 mb-1">
            Год окончания
          </label>
          <input
            id="tl-end-year"
            type="number"
            value={editingYear?.field==='endYear'?editingYear.value:toHistoricalYear(timeline.endYear)}
            onChange={e=>editYear('endYear',e.target.value)}
            onBlur={()=>setEditingYear(null)}
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-timeline-mono text-neutral-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="tl-opens-at" className="block text-xs font-semibold text-neutral-700 mb-1">
          Открывается на
        </label>
        <select
          id="tl-opens-at"
          value={timeline.opensAt}
          onChange={(e) => onUpdateTimeline({ opensAt: e.target.value as OpensAtMode })}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
        >
          <option value="first">Первая история</option>
          <option value="last">Последняя история</option>
          <option value="start">Начало временной шкалы</option>
          <option value="today">Сегодняшняя дата</option>
        </select>
        <p className="mt-1 text-[11px] text-neutral-500">
          Место, на котором открывается шкала при первом посещении.
        </p>
      </div>

      <div>
        <label htmlFor="tl-intro" className="block text-xs font-semibold text-neutral-700 mb-1">
          Введение
        </label>
        <textarea
          id="tl-intro"
          rows={3}
          value={timeline.intro}
          onChange={(e) => onUpdateTimeline({ intro: e.target.value })}
          placeholder="Около 25 слов. Посетители увидят этот текст в окне «О шкале»."
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs leading-relaxed text-neutral-900 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="tl-about" className="block text-xs font-semibold text-neutral-700 mb-1">
          Об этой временной шкале
        </label>
        <textarea
          id="tl-about"
          rows={4}
          value={timeline.about}
          onChange={(e) => onUpdateTimeline({ about: e.target.value })}
          placeholder="Необязательно. Используйте пустую строку между абзацами. Для ссылки напишите [текст](https://example.com)."
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs leading-relaxed text-neutral-900 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="tl-intro-img" className="block text-xs font-semibold text-neutral-700 mb-1">
          Вводное изображение
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPicker(true)}
            title="Выбрать изображение из галереи"
            aria-label="Выбрать вводное изображение из галереи"
            className="flex h-9 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-100"
          >
            <ImageIcon className="h-4 w-4" />
          </button>
          <input
            id="tl-intro-img"
            type="text"
            value={timeline.introImage}
            onChange={(e) => onUpdateTimeline({ introImage: e.target.value })}
            placeholder="https://... или выберите из галереи"
            className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <p className="mt-1 text-[11px] text-neutral-500">
          Необязательно. Показывается рядом с введением в окне «О шкале».
        </p>
      </div>

      </fieldset>

      {showPicker && (
        <ImagePickerPopover
          onSelect={(url) => onUpdateTimeline({ introImage: url })}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
};

interface LookTabProps {
  timeline: TimelineData;
  canEditMeta: boolean;
  onUpdateLook: (patch: Partial<TimelineLook>) => void;
}

export const LookTab: React.FC<LookTabProps> = ({ timeline, canEditMeta, onUpdateLook }) => {
  const [showBgPicker, setShowBgPicker] = useState(false);

  return (
    <div className="space-y-5">
      {!canEditMeta && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          Только владелец шкалы может менять оформление. Изменения темы/масштаба в режиме просмотра не сохраняются в настройках шкалы.
        </div>
      )}
      <fieldset disabled={!canEditMeta} className="space-y-5 disabled:opacity-75">
      <div>
        <p className="text-[11px] font-medium text-neutral-500 truncate">{timeline.title}</p>
        <h3 className="text-lg font-bold text-neutral-950">Оформление</h3>
      </div>

      {timeline.look.viewMode === '3d' && (
        <div className="space-y-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3">
          <div>
            <div className="flex justify-between text-xs text-neutral-700">
              <span>Угол наклона 3D-плоскости</span>
              <span className="font-timeline-mono">{timeline.look.panel3dAngle}°</span>
            </div>
            <input
              type="range"
              min={35}
              max={72}
              value={timeline.look.panel3dAngle}
              onChange={(e) => onUpdateLook({ panel3dAngle: Number(e.target.value) })}
              className="mt-1 w-full accent-blue-600"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs text-neutral-700">
              <span>Глубина перспективы</span>
              <span className="font-timeline-mono">{timeline.look.panel3dDepth.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.1}
              value={timeline.look.panel3dDepth}
              onChange={(e) => onUpdateLook({ panel3dDepth: Number(e.target.value) })}
              className="mt-1 w-full accent-blue-600"
            />
          </div>
        </div>
      )}

      {/* Story Layout */}
      <div>
        <label htmlFor="look-layout" className="block text-xs font-semibold text-neutral-700 mb-1">
          Расположение элементов
        </label>
        <select
          id="look-layout"
          value={timeline.look.layout}
          onChange={(e) => onUpdateLook({ layout: e.target.value as TimelineLayoutMode })}
          className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
        >
          <option value="standard">Стандартное (тёмные карточки с акцентом)</option>
          <option value="colored">Цветные карточки (в стиле категорий)</option>
          <option value="categories">Полосы категорий (горизонтальные дорожки)</option>
          <option value="duration">С акцентом на длительность событий</option>
        </select>
      </div>

      {/* Curated Color Presets */}
      <div>
        <span className="block text-xs font-semibold text-neutral-700 mb-1.5">Цветовые темы</span>
        <div className="grid grid-cols-1 gap-1.5">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onUpdateLook({
                  backgroundColor: preset.backgroundColor,
                  primaryColor: preset.primaryColor,
                })
              }
              className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                timeline.look.backgroundColor.toLowerCase() === preset.backgroundColor.toLowerCase()
                  ? 'border-blue-600 bg-blue-50/50 text-neutral-950'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              <span>{preset.name}</span>
              <span className="flex items-center gap-1.5">
                <span
                  className="h-4 w-4 rounded-sm border border-black/15"
                  style={{ backgroundColor: preset.backgroundColor }}
                />
                <span
                  className="h-4 w-4 rounded-sm border border-black/15"
                  style={{ backgroundColor: preset.primaryColor }}
                />
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Custom Color Pickers */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="look-bg-color" className="block text-xs font-semibold text-neutral-700 mb-1">
            Цвет фона
          </label>
          <div className="flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-2 py-1.5">
            <input
              id="look-bg-color"
              type="color"
              value={timeline.look.backgroundColor}
              onChange={(e) => onUpdateLook({ backgroundColor: e.target.value })}
              className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
            />
            <span className="text-xs font-timeline-mono text-neutral-600">
              {timeline.look.backgroundColor}
            </span>
          </div>
        </div>

        <div>
          <label htmlFor="look-primary-color" className="block text-xs font-semibold text-neutral-700 mb-1">
            Основной цвет
          </label>
          <div className="flex items-center gap-2 rounded-lg border border-neutral-300 bg-white px-2 py-1.5">
            <input
              id="look-primary-color"
              type="color"
              value={timeline.look.primaryColor}
              onChange={(e) => onUpdateLook({ primaryColor: e.target.value })}
              className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
            />
            <span className="text-xs font-timeline-mono text-neutral-600">
              {timeline.look.primaryColor}
            </span>
          </div>
        </div>
      </div>

      {/* Background Image */}
      <div>
        <label htmlFor="look-bg-img" className="block text-xs font-semibold text-neutral-700 mb-1">
          Фоновое изображение
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBgPicker(true)}
            aria-label="Выбрать фоновое изображение из галереи"
            className="flex h-9 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-100"
          >
            <ImageIcon className="h-4 w-4" />
          </button>
          <input
            id="look-bg-img"
            type="text"
            value={timeline.look.backgroundImage}
            onChange={(e) => onUpdateLook({ backgroundImage: e.target.value })}
            placeholder="Необязательно (URL изображения)"
            className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Spacing & Zoom */}
      <div className="space-y-3 border-t border-neutral-200 pt-4">
        <div>
          <label htmlFor="look-spacing" className="block text-xs font-semibold text-neutral-700 mb-1">
            Интервалы между карточками
          </label>
          <select
            id="look-spacing"
            value={timeline.look.spacing}
            onChange={(e) =>
              onUpdateLook({ spacing: e.target.value as 'compact' | 'normal' | 'wide' })
            }
            className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-900"
          >
            <option value="compact">Компактные</option>
            <option value="normal">Стандартные</option>
            <option value="wide">Свободные</option>
          </select>
        </div>

        <div>
          <div className="flex justify-between text-xs font-semibold text-neutral-700 mb-1">
            <label htmlFor="look-zoom">Приближение при открытии</label>
            <span className="font-timeline-mono text-neutral-500">{timeline.look.zoom} / 100</span>
          </div>
          <input
            id="look-zoom"
            type="range"
            min={1}
            max={100}
            value={timeline.look.zoom}
            onChange={(e) => onUpdateLook({ zoom: Number(e.target.value) })}
            className="w-full accent-blue-600"
          />
        </div>
      </div>

      </fieldset>

      {showBgPicker && (
        <ImagePickerPopover
          onSelect={(url) => onUpdateLook({ backgroundImage: url })}
          onClose={() => setShowBgPicker(false)}
        />
      )}
    </div>
  );
};
