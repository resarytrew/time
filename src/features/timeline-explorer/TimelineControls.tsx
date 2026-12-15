import {
  Box,
  FileText,
  Filter,
  Settings,
  SlidersHorizontal,
  Scan,
  Minus,
  ChartNoAxesGantt,
  Image as ImageIcon,
  Info,
  Layers,
  GraduationCap,
  List,
  Maximize,
  Minimize,
  Palette,
  Pencil,
  Plus,
  Play,
  Search,
  Keyboard,
  X,
} from 'lucide-react';
import { ProcessIcon } from '../../components/ProcessIcon';
import type { EditorTab } from '../../types/timeline';
import { processDates, formatTimelineDate } from '../../utils/dateUtils';
import type { useTimelineFilters } from './useTimelineFilters';
import type {Navigation} from './timelineGeometry';
import type { useActivities } from './useActivities';
import type { useCanvasTools } from './useCanvasTools';
import type { TimelineCanvasProps } from './types';

export function TimelineControls({
  canvas,
  filters,
  viewport,
  activities,
  tools,
}: {
  canvas: TimelineCanvasProps;
  filters: ReturnType<typeof useTimelineFilters>;
  viewport: Navigation;
  activities: ReturnType<typeof useActivities>;
  tools: ReturnType<typeof useCanvasTools>;
}) {
  const { previewButton, timeline, onCenterYearChange, onZoomChange, onToggleViewMode, onPanel } = canvas;
  const {
    searchQuery,
    hiddenCategoryIds,
    filteredStories,
    toggleCategoryFilter,
    sortedAllStories,
    setSearchQuery,
    setHiddenCategoryIds,
  } = filters;
  const { fitRange, zoom, zoomLabel } = viewport;
  const { listOpen, goToTourStep, startQuiz, setListOpen, setTour } = activities;
  const {
    fullscreen,
    expanded,
    backgroundVisible,
    shortcutsVisible,
    popup,
    editable,
    toggle,
    toggleFullscreen,
    onOpenAbout,
    onOpenStoryModal,
    setBackgroundVisible,
    setShortcutsVisible,
    setPopup,
  } = tools;
  const openPanel = (tab: EditorTab) => {
    setPopup(null);
    onPanel?.(tab);
  };
  // Both header widths join the same curve around the gear and zoom controls.
  const shellHeight = timeline.settings.showZoomControls ? 354 : 174;
  const shellEdge = `C174 54 161 86 189 94 Q201 98 201 110 V${shellHeight - 64} q0 34 33 34 q34 0 36 30 V-2Z`;
  return (
    <>
      <nav className="canvas-tools" aria-label="Инструменты ленты">
        <svg className="panel-shell" viewBox={`0 0 268 ${shellHeight}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="wide-edge" d={`M0 -2 C44 -2 17 54 66 54 H147 ${shellEdge}`} />
          <path className="compact-edge" d={`M110 -2 C140 -2 118 54 147 54 ${shellEdge}`} />
        </svg>
        <div className="top-controls">
          {!fullscreen && !expanded && previewButton}
          <button
            className="surface gear"
            aria-label="Инструменты и управление"
            title="Инструменты и управление"
            aria-expanded={popup === 'tools'}
            onClick={() => toggle('tools')}
          >
            <Settings />
          </button>
        </div>
        <div className="zoom-stack">
          {timeline.settings.showZoomControls && (
            <div className="surface zoom-controls">
              <button
                aria-label="Увеличить масштаб"
                title="Увеличить масштаб (+)"
                disabled={zoom >= 100}
                onClick={() => onZoomChange(Math.min(100, zoom + 5))}
              >
                <Plus />
              </button>
              <input
                aria-label="Масштаб"
                aria-valuetext={zoomLabel}
                type="range"
                min={1}
                max={100}
                step="any"
                value={zoom}
                onChange={(e) => onZoomChange(Number(e.target.value))}
              />
              <output>{zoomLabel}</output>
              <button
                aria-label="Уменьшить масштаб"
                title="Уменьшить масштаб (−)"
                disabled={zoom <= 1}
                onClick={() => onZoomChange(Math.max(1, zoom - 5))}
              >
                <Minus />
              </button>
            </div>
          )}
          <button
            className="surface fit-all"
            aria-label="Вся шкала"
            title="Вместить всю ленту (0)"
            onClick={() => fitRange(timeline.startYear, timeline.endYear)}
          >
            <Scan />
          </button>
        </div>
        {popup && (
          <div className={'pop-menu tool-pop lenta-scroll popup-' + popup}>
            {popup === 'view' && (
              <>
                <button
                  data-active={!listOpen && timeline.look.viewMode === '2d'}
                  onClick={() => {
                    if (timeline.look.viewMode === '3d') onToggleViewMode();
                    setPopup(null);
                  }}
                >
                  <ChartNoAxesGantt />
                  Шкала
                </button>
                <button
                  onClick={() => {
                    setListOpen(true);
                    setTour(null);
                    setPopup(null);
                  }}
                >
                  <List />
                  Список событий
                </button>
                {timeline.settings.show3dButton && (
                  <button
                    data-active={timeline.look.viewMode === '3d'}
                    onClick={() => {
                      if (timeline.look.viewMode === '2d') onToggleViewMode();
                      setPopup(null);
                    }}
                  >
                    <Box />
                    3D
                  </button>
                )}
              </>
            )}
            {popup === 'tools' && (
              <>
                {editable && canvas.canEditTimelineMeta && (
                  <>
                    <button onClick={() => openPanel('details')}>
                      <FileText />
                      Название и даты
                    </button>
                    <button onClick={() => openPanel('look')}>
                      <Palette />
                      Оформление
                    </button>
                    <button onClick={() => openPanel('settings')}>
                      <SlidersHorizontal />
                      Настройки ленты
                    </button>
                  </>
                )}
                <button onClick={onOpenAbout}>
                  <Info />
                  О ленте
                </button>
                <hr />
                <button
                  onClick={() => {
                    setPopup(null);
                    void toggleFullscreen();
                  }}
                >
                  {fullscreen || expanded ? (
                    <>
                      <Minimize />
                      Свернуть
                    </>
                  ) : (
                    <>
                      <Maximize />
                      Во весь экран
                    </>
                  )}
                </button>
                {editable && (
                  <button onClick={() => openPanel('processes')}>
                    <ProcessIcon />
                    Процессы и события
                  </button>
                )}
                {editable && (
                  <button onClick={() => openPanel('stories')}>
                    <Pencil />
                    Массовое редактирование
                  </button>
                )}
                {editable && !!sortedAllStories.length && (
                  <button
                    onClick={() => {
                      goToTourStep(0, true);
                      setPopup(null);
                    }}
                  >
                    <Play />
                    Автопоказ
                  </button>
                )}
                {new Set(sortedAllStories.map((s) => s.sortKey)).size >= 3 && (
                  <button
                    onClick={() => {
                      startQuiz();
                      setPopup(null);
                    }}
                  >
                    <GraduationCap />
                    Хроноквиз
                  </button>
                )}
                {timeline.look.backgroundImage && (
                  <button
                    onClick={() => {
                      setPopup(null);
                      setBackgroundVisible(!backgroundVisible);
                    }}
                  >
                    <ImageIcon />
                    {backgroundVisible ? 'Скрыть фон' : 'Показать фон'}
                  </button>
                )}
                <button onClick={() => setShortcutsVisible(!shortcutsVisible)}>
                  <Keyboard />
                  Управление
                </button>
                {shortcutsVisible && (
                  <p className="p-3 text-xs leading-6 text-slate-300">
                    Ctrl + K &nbsp; Круговое меню
                    <br />
                    ← → &nbsp; Соседнее событие
                    <br />+ − &nbsp; Масштаб · 0 &nbsp; Вся лента
                    <br />
                    Ctrl + колесо &nbsp; Масштаб
                    <br />
                    {editable && (
                      <>
                        N &nbsp; Новое событие
                        <br />
                        Двойной щелчок по дорожке создаёт событие на выбранную дату. Перетащите карточку, чтобы сменить
                        дату или категорию. Правая кнопка мыши или удержание карточки открывает круговое меню.
                      </>
                    )}
                  </p>
                )}
              </>
            )}
            {popup === 'search' && (
              <>
                {timeline.settings.showSearch && (
                  <div className="mt-1">
                    <label className="sr-only" htmlFor="canvas-story-search">
                      Поиск событий на шкале
                    </label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-white/50" />
                      <input
                        id="canvas-story-search"
                        autoFocus
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Событие, процесс, год или тег"
                        className="w-full rounded-lg border border-white/15 bg-white/10 py-1.5 pr-3 pl-8 text-xs text-white placeholder:text-white/45 focus:border-white/40 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                {timeline.settings.showSearch && searchQuery.trim() && (
                  <div className="mt-2" aria-label="Результаты поиска">
                    <p className="mb-1 text-xs text-slate-300" role="status">
                      Найдено: {sortedAllStories.length + filters.matchingProcesses.length}
                    </p>
                    <ul className="max-h-32 space-y-1 overflow-auto">
                      {filters.matchingProcesses.map(p => (
                        <li key={'process-' + p.id}>
                          <button
                            onClick={() => {
                              tools.openProcess(p);
                              setSearchQuery('');
                            }}
                          >
                            <ProcessIcon /> {p.title} · {processDates(p)}
                          </button>
                        </li>
                      ))}
                      {sortedAllStories.slice(0, 30).map((story) => (
                        <li key={story.id}>
                          <button
                            type="button"
                            className="w-full rounded bg-white/10 px-2 py-1 text-left text-xs hover:bg-white/20"
                            onClick={() => {
                              onCenterYearChange(story.sortKey);
                              setPopup(null);
                              setSearchQuery('');
                              onOpenStoryModal(story);
                            }}
                          >
                            <span className="mr-2 text-sky-300">
                              {formatTimelineDate({ ...story.startDate, hour: null }, 'yyyy')}
                            </span>
                            {story.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {sortedAllStories.length > 30 && (
                      <p className="mt-1 text-xs text-slate-300">Первые 30 результатов. Уточните запрос.</p>
                    )}
                    <button type="button" className="mt-1 text-xs text-sky-300" onClick={() => setSearchQuery('')}>
                      Сбросить поиск
                    </button>
                  </div>
                )}
              </>
            )}
            {popup === 'filters' && (
              <>
                {timeline.categories.length > 0 && (
                  <div className="mt-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white/80">
                      <Layers className="h-3.5 w-3.5" />
                      Фильтр категорий
                    </div>
                    <div className="mt-2 space-y-1.5 max-h-36 overflow-y-auto lenta-scroll">
                      {timeline.categories.map((cat) => {
                        const active = !hiddenCategoryIds.includes(cat.id);
                        return (
                          <label key={cat.id} className="flex cursor-pointer items-center gap-2 text-xs text-white/85">
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleCategoryFilter(cat.id)}
                              className="h-3.5 w-3.5 rounded accent-indigo-400"
                            />
                            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: cat.color }} />
                            <span className="truncate">{cat.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                {!!hiddenCategoryIds.length && (
                  <button className="mt-2" onClick={() => setHiddenCategoryIds([])}>
                    Показать все
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </nav>
      <div className="active-actions">
        {!!hiddenCategoryIds.length && popup !== 'filters' && (
          <button className="active-filters" title="Изменить фильтры" onClick={() => toggle('filters')}>
            <Filter size={14} />
            Скрыто категорий · {hiddenCategoryIds.length}
          </button>
        )}
        {searchQuery && popup !== 'search' && (
          <button className="active-query" onClick={() => setSearchQuery('')}>
            «{searchQuery}» · {filteredStories.length + filters.matchingProcesses.length} <X size={14} />
          </button>
        )}
      </div>
    </>
  );
}
