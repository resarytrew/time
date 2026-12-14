import { copyStory } from '../../utils/copyStory';
import * as operations from '../../domain/timeline/timelineOperations';
import type {
  Category,
  Period,
  PrivacyMode,
  Story,
  TimelineData,
  TimelineLook,
  TimelineSettings,
} from '../../types/timeline';

import type { StoryTextField } from '../../utils/storyText';
import { sanitizeImportedTimeline } from '../timeline-import-export/importTimeline';
import { computeInitialCenterYear } from '../timeline-explorer/timelineGeometry';

export function useTimelineEdits({
  user,
  draft: { draftTimeline, setDraftTimeline },
  ui: {
    setViewZoom,
    closeEditor,
    setCenterYear,
    setSelectedStoryId,
    setModalStoryId,
    openPanel,
    viewerMode,
    editing,
    setViewerMode,
  },
  access: { canEdit, canEditTimelineMeta },
  showToast,
}: {
  user: { uid: string } | null;
  draft: { draftTimeline: TimelineData; setDraftTimeline: (update: (prev: TimelineData) => TimelineData) => void };
  ui: {
    setViewZoom: (zoom: number | null) => void;
    closeEditor: () => void;
    setCenterYear: (year: number) => void;
    setSelectedStoryId: (id: string | null) => void;
    setModalStoryId: (id: string | null) => void;
    openPanel: (tab: 'stories', story: Story) => void;
    viewerMode: TimelineLook['viewMode'] | null;
    editing: boolean;
    setViewerMode: (mode: TimelineLook['viewMode']) => void;
  };
  access: { canEdit: boolean; canEditTimelineMeta: boolean };
  showToast: (message: string) => void;
}) {
  // --- Draft mutations (all update live immediately!) ---
  const handleAddStory = (input: Story | Story[]) => {
    if (!canEdit) return;
    const batch = Array.isArray(input) ? input : [input];
    setDraftTimeline((prev) => operations.addTimelineStories(prev, batch));
    if (Array.isArray(input)) {
      setViewZoom(1);
      closeEditor();
      showToast('Добавлено событий — ' + batch.length);
    }
  };

  const handleUpdateStory = (updated: Story) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => operations.updateTimelineStory(prev, updated));
  };

  const handleDeleteStory = (storyId: string) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => operations.bulkStories(prev, [storyId], null));
  };

  const handleUpdateTimeline = (patch: Partial<TimelineData>) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => operations.updateMetadata(prev, patch));
  };

  const handleUpdateLook = (patch: Partial<TimelineLook>) => {
    if (patch.zoom !== undefined) setViewZoom(null);
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => operations.updateMetadata(prev, { look: patch }));
  };

  const handleUpdateSettings = (patch: Partial<TimelineSettings>) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => operations.updateMetadata(prev, { settings: patch }));
  };

  const handleUpdatePrivacy = (privacy: PrivacyMode) => {
    if (!canEditTimelineMeta) return;
    handleUpdateTimeline({ privacy });
  };

  const handleChangeCategories = (categories: Category[]) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => operations.changeCategories(prev, categories));
  };

  const handleChangePeriods = (periods: Period[]) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => ({ ...prev, periods }));
  };

  const handleImportJson = (imported: unknown) => {
    if (!canEditTimelineMeta) {
      showToast('Импортировать JSON может только владелец шкалы.');
      return;
    }
    const sanitized = sanitizeImportedTimeline(imported, draftTimeline, user?.uid || draftTimeline.ownerId || 'guest');
    if (!sanitized) {
      showToast('Файл не соответствует формату Ленты JSON.');
      return;
    }
    setViewZoom(null);
    setDraftTimeline(() => sanitized);
    setCenterYear(computeInitialCenterYear(sanitized));
    setSelectedStoryId(null);
    setModalStoryId(null);
    showToast('Лента импортирована. Для отмены нажмите Ctrl + Z.');
  };
  function onReplaceStoryText(ids: string[], field: StoryTextField, find: string, replacement: string) {
    if (canEdit) setDraftTimeline((prev) => operations.replaceTimelineText(prev, ids, field, find, replacement));
  }
  function onBulkTags(ids: string[], tags: string[], remove: boolean) {
    if (canEdit) setDraftTimeline((prev) => operations.bulkTags(prev, ids, tags, remove));
  }
  function onBulkStories(ids: string[], categoryId: string | null) {
    if (canEdit) setDraftTimeline((prev) => operations.bulkStories(prev, ids, categoryId));
  }
  function onGroupStories(categoryId: string, ids: string[], name: string, removed: string[] = []) {
    if (canEdit) setDraftTimeline((prev) => operations.groupStories(prev, categoryId, ids, name, removed));
  }
  function duplicateStory(story: Story) {
    const copy = copyStory(story, user?.uid || 'guest');
    handleAddStory(copy);
    openPanel('stories', copy);
  }
  function toggleViewMode() {
    const nextMode = (viewerMode ?? draftTimeline.look.viewMode) === '2d' ? '3d' : '2d';
    if (canEditTimelineMeta && editing) {
      handleUpdateLook({ viewMode: nextMode });
    } else {
      setViewerMode(nextMode);
    }
  }
  return {
    duplicateStory,
    toggleViewMode,
    editorActions: {
      onAddStory: handleAddStory,
      onUpdateStory: handleUpdateStory,
      onDeleteStory: handleDeleteStory,
      onUpdateTimeline: handleUpdateTimeline,
      onUpdateLook: handleUpdateLook,
      onUpdateSettings: handleUpdateSettings,
      onUpdatePrivacy: handleUpdatePrivacy,
      onChangeCategories: handleChangeCategories,
      onChangePeriods: handleChangePeriods,
      onImportJson: handleImportJson,
      onReplaceStoryText,
      onBulkTags,
      onBulkStories,
      onGroupStories,
      onToggleGroupEdit: (enabled: boolean) => handleUpdateTimeline({ groupEditEnabled: enabled }),
    },
  };
}
