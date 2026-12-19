import { useEffect, useMemo, useState } from 'react';
import type { EditorTab, Story, StoryRequest, HistoricalProcess, TimelineData, TimelineLook } from '../types/timeline';

import { dateToDecimalYear } from '../domain/time/calendar';
import { computeInitialCenterYear } from '../features/timeline-explorer/timelineGeometry';
export function useWorkspaceUI(draftTimeline: TimelineData, canEdit: boolean, hasPendingAction: boolean) {
  const [centerYear, setCenterYear] = useState<number>(() => computeInitialCenterYear(draftTimeline));
  const [panelSession, setPanelSession] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  const [viewerMode, setViewerMode] = useState<TimelineLook['viewMode'] | null>(null);
  const [viewZoom, setViewZoom] = useState<number | null>(null);
  const [previewMode, setPreviewMode] = useState(false);
  const [createRequest, setCreateRequest] = useState<StoryRequest | null>(null);
  const [editProcessId, setEditProcessId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<EditorTab>('stories');
  const [selectedStoryId, setSelectedStoryId] = useState<string | null>(null);
  const [modalProcessId, setModalProcessId] = useState<string | null>(null);
  const [modalStoryId, setModalStoryId] = useState<string | null>(null);

  const [showAbout, setShowAbout] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [timelinesModalMode, setTimelinesModalMode] = useState<'timelines' | 'account' | null>(null);
  // Story modal navigation
  const sortedStories = useMemo(
    () => [...draftTimeline.stories].sort((a, b) => a.sortKey - b.sortKey),
    [draftTimeline.stories],
  );
  const modalStoryIdx = modalStoryId ? sortedStories.findIndex((s) => s.id === modalStoryId) : -1;
  const modalStory = modalStoryIdx >= 0 ? sortedStories[modalStoryIdx] : null;

  const editing = canEdit && !previewMode;
  const closeEditor = () => {
    setEditorOpen(false);
    setSelectedStoryId(null);
    setCreateRequest(null);
  };
  const openPanel = (tab: EditorTab, story?: Story) => {
    setProjectMenuOpen(false);
    setEditProcessId(null);
    setCreateRequest(null);
    setPanelSession((n) => n + 1);
    setSelectedStoryId(story?.id ?? null);
    setActiveTab(tab);
    setEditorOpen(true);
  };
  const createAt = (year: number, categoryId?: string, span?: number) => {
    openPanel('stories');
    setCreateRequest({ year, categoryId, span });
  };
  function openProcesses(process?: HistoricalProcess) {
    openPanel('processes');
    setEditProcessId(process?.id ?? null);
  }
  function createInProcess(process: HistoricalProcess) {
    openPanel('stories');
    setCreateRequest({ year: dateToDecimalYear(process.startDate), categoryId: process.categoryId, processId: process.id });
  }
  useEffect(() => {
    closeEditor();
    setModalProcessId(null);
    setViewerMode(null);
    setViewZoom(null);
  }, [draftTimeline.id]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.account-menu-wrap')) setProjectMenuOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        document.querySelector('[role="dialog"]') ||
        modalStory ||
        showAbout ||
        timelinesModalMode ||
        showHelp ||
        hasPendingAction
      )
        return;
      if (event.key === 'Escape') {
        if (projectMenuOpen) setProjectMenuOpen(false);
        else if (editorOpen) closeEditor();
        else if (previewMode) {
          setViewerMode(null);
          setPreviewMode(false);
        }
      }
      if (
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.code === 'KeyN' &&
        editing &&
        !editorOpen &&
        !(event.target as Element).closest('input,select,textarea,[contenteditable]')
      ) {
        event.preventDefault();
        createAt(centerYear);
      }
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', key);
    };
  });
  const visibleTimeline = useMemo(() => ({
    ...draftTimeline,
    look: {
      ...draftTimeline.look,
      zoom: viewZoom ?? draftTimeline.look.zoom,
      viewMode: viewerMode ?? draftTimeline.look.viewMode,
    },
  }), [draftTimeline, viewZoom, viewerMode]);
  function focusStoryDate(year: number) {
    if (visibleTimeline.look.zoom !== 1) setCenterYear(year);
  }
  function editModalStory(story: Story) {
    if (!canEdit) return;
    setSelectedStoryId(story.id);
    setActiveTab('stories');
    setEditorOpen(true);
  }
  function navigateModal(step: number) {
    const story = sortedStories[modalStoryIdx + step];
    if (story) {
      setModalStoryId(story.id);
      setCenterYear(story.sortKey);
    }
  }
  function togglePreview() {
    setViewerMode(null);
    setPreviewMode(!previewMode);
    closeEditor();
  }
  return {
    visibleTimeline,
    focusStoryDate,
    editModalStory,
    centerYear,
    setCenterYear,
    panelSession,
    editorOpen,
    projectMenuOpen,
    setProjectMenuOpen,
    viewerMode,
    setViewerMode,
    setViewZoom,
    previewMode,
    createRequest,
    setCreateRequest,
    activeTab,
    setActiveTab,
    selectedStoryId,
    setSelectedStoryId,
    setModalProcessId,
    modalProcessId,
    setModalStoryId,
    showAbout,
    setShowAbout,
    showHelp,
    setShowHelp,
    timelinesModalMode,
    setTimelinesModalMode,
    sortedStories,
    modalStoryIdx,
    modalStory,
    editing,
    closeEditor,
    openPanel,
    createAt,
    editProcessId,
    openProcesses,
    createInProcess,
    navigateModal,
    togglePreview,
  };
}
