import { type WheelCommand } from '../../components/CommandWheel';
import React, { useEffect, useRef, useState } from 'react';
import {
  Filter,
  CalendarPlus,
  CalendarRange,
  Copy,
  TextCursorInput,
  ZoomIn,
  ChartNoAxesGantt,
  Columns2,
  Layers,
  Pencil,
  Plus,
  Play,
  Search,
} from 'lucide-react';
import { ProcessIcon } from '../../components/ProcessIcon';
import type { HistoricalProcess, Story } from '../../types/timeline';
import type { TimelineViewportModel, Navigation } from './timelineGeometry';
import { useActivities } from './useActivities';
import type { TimelineCanvasProps } from './types';

export function useCanvasTools(
  props: TimelineCanvasProps,
  viewport: Pick<TimelineViewportModel, 'visibleSpan'> &
    Pick<Navigation, 'fitRange'> & { setJumpId: (id: string) => void; jumpToAdjacentStory: (dir: -1 | 1) => void },
  activities: ReturnType<typeof useActivities>,
  sortedAllStories: Story[],
) {
  const { onOpenStoryModal: openStoryModal } = props;
  const { onDuplicate, timeline, onZoomChange, onEditStory, onCreateAt, onPanel, canEdit } = props;
  const { visibleSpan, setJumpId, jumpToAdjacentStory, fitRange } = viewport;
  const { round, comparison, listOpen, tour, tourStory, goToTourStep, setQuiz, setCompare, setListOpen, setTour } =
    activities;
  const canvasRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [backgroundVisible, setBackgroundVisible] = useState(true);
  const [shortcutsVisible, setShortcutsVisible] = useState(false);
  const [popup, setPopup] = useState<'tools' | 'filters' | 'search' | 'view' | null>(null);
  const { modalProcessId, setModalProcessId } = props;
  const openProcess = (process: HistoricalProcess) => {
    setPopup(null);
    setModalProcessId(process.id);
  };
  const [wheel, setWheel] = useState<{ id?: string; x?: number; y?: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const wheelOrigin = useRef<HTMLElement | null>(null);
  const dismissWheel = () => {
    setWheel(null);
    wheelOrigin.current?.focus({ preventScroll: true });
  };
  const toolsOpen = popup !== null || !!wheel;

  const editable = canEdit && !fullscreen && !expanded;
  const toggle = (id: typeof popup) => {
    setWheel(null);
    setListOpen(false);
    setQuiz(null);
    if (comparison?.open) setCompare({ ...comparison, open: false });
    setPopup(popup === id ? null : id);
  };
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.canvas-tools,.command-wheel,.wheel-launch')) setPopup(null);
      if (!(e.target as Element).closest('.command-wheel,.wheel-launch')) setWheel(null);
    };
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('[role=dialog]')) return;
      if (renaming) return;
      if (wheel && e.key === 'Escape') {
        e.preventDefault();
        dismissWheel();
        return;
      }
      if (e.code === 'KeyK' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        if (wheel) dismissWheel();
        else launchWheel();
        return;
      }
      if (wheel) {
        if (e.code === 'KeyN') e.preventDefault();
        return;
      }
      if (e.key === 'Escape' && (popup || listOpen || round || comparison?.open || tour || expanded)) {
        e.preventDefault();
        setPopup(null);
        setListOpen(false);
        setQuiz(null);
        setCompare(null);
        setTour(null);
        setExpanded(false);
      }
      if (
        e.code === 'Slash' &&
        timeline.settings.showSearch &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target as Element).closest('input,textarea,select,[contenteditable]')
      ) {
        e.preventDefault();
        toggle('search');
      }
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', key, true);
    };
  });
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === canvasRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const toggleFullscreen = async () => {
    if (expanded) {
      setExpanded(false);
      return;
    }
    if (!document.fullscreenEnabled) {
      setExpanded(true);
      return;
    }
    try {
      if (document.fullscreenElement === canvasRef.current) await document.exitFullscreen();
      else await canvasRef.current?.requestFullscreen();
    } catch {
      setExpanded(true);
    }
  };

  const exitImmersiveMode = () => {
    if (document.fullscreenElement === canvasRef.current) void document.exitFullscreen().catch(() => {});
    setExpanded(false);
  };
  const onOpenAbout = () => {
    setPopup(null);
    exitImmersiveMode();
    props.onOpenAbout();
  };
  const onOpenStoryModal = (story: Story) => {
    exitImmersiveMode();
    openStoryModal(story);
  };
  const handleStageKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.altKey || event.metaKey || event.ctrlKey) return;
    switch (event.key) {
      case 'Escape':
        if (!tourStory && !listOpen && !toolsOpen && !expanded) return;
        setTour(null);
        setListOpen(false);
        setPopup(null);
        setExpanded(false);
        break;
      case 'ArrowLeft':
        jumpToAdjacentStory(-1);
        break;
      case 'ArrowRight':
        jumpToAdjacentStory(1);
        break;
      case '+':
      case '=':
        onZoomChange(Math.min(100, timeline.look.zoom + 10));
        break;
      case '-':
        onZoomChange(Math.max(1, timeline.look.zoom - 10));
        break;
      case '0':
        fitRange(timeline.startYear, timeline.endYear);
        break;
      default:
        return;
    }
    event.preventDefault();
  };

  const launchWheel = (story?: Story, x?: number, y?: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    wheelOrigin.current = story
      ? canvasRef.current!.querySelector<HTMLElement>('[data-id="' + CSS.escape(story.id) + '"] .card-open')
      : canvasRef.current!.querySelector<HTMLElement>('.wheel-launch');
    setPopup(null);
    setWheel({ id: story?.id, x: x == null ? undefined : x - rect.left, y: y == null ? undefined : y - rect.top });
  };
  const target = editable && wheel?.id ? timeline.stories.find((s) => s.id === wheel.id) : null;
  const commands: WheelCommand[] = [];
  if (wheel && target) {
    commands.push(
      { icon: Pencil, title: 'Изменить', run: () => onEditStory(target) },
      { icon: TextCursorInput, title: 'Заголовок', run: () => setRenaming(target.id) },
      { icon: Copy, title: 'Копия', run: () => onDuplicate?.(target) },
      { icon: Plus, title: 'Добавить рядом', run: () => onCreateAt?.(target.sortKey, target.categoryId, visibleSpan) },
      {
        icon: Columns2,
        title: 'Сравнить',
        run: () => {
          setCompare({ timelineId: timeline.id, ids: [target.id], open: false });
          setListOpen(true);
          setTour(null);
          setQuiz(null);
        },
      },
      {
        icon: ZoomIn,
        title: 'Приблизить',
        run: () => {
          setJumpId(target.id);
          fitRange(target.sortKey, target.sortKey);
        },
      },
    );
  } else if (wheel) {
    if (editable) {
      commands.push(
        { icon: Layers, title: 'Категории', run: () => onPanel?.('categories') },
        { icon: ProcessIcon, title: 'Процесс', run: () => onPanel?.('processes') },
        { icon: CalendarPlus, title: 'Событие', run: () => onCreateAt?.(props.centerYear, undefined, visibleSpan) },
        { icon: CalendarRange, title: 'Периоды', run: () => onPanel?.('periods') },
      );
    }
    commands.push({ icon: ChartNoAxesGantt, title: 'Вид ленты', run: () => toggle('view') });
    if (timeline.categories.length) commands.push({ icon: Filter, title: 'Фильтры', run: () => toggle('filters') });
    if (timeline.settings.showSearch) commands.push({ icon: Search, title: 'Поиск', run: () => toggle('search') });
    if (!editable && sortedAllStories.length)
      commands.push({ icon: Play, title: 'Автопоказ', run: () => goToTourStep(0, true) });
  }
  return {
    openProcess,
    activeProcess: timeline.processes.find(p => p.id === modalProcessId),
    closeProcess: () => setModalProcessId(null),
    canvasRef,
    fullscreen,
    expanded,
    backgroundVisible,
    shortcutsVisible,
    popup,
    wheel,
    renaming,
    dismissWheel,
    editable,
    toggle,
    toggleFullscreen,
    onOpenAbout,
    onOpenStoryModal,
    handleStageKeys,
    launchWheel,
    target,
    commands,
    setBackgroundVisible,
    setShortcutsVisible,
    setPopup,
    setRenaming,
  };
}
