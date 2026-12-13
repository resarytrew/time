import { copyStory } from '../../utils/copyStory';
import { replaceStoryText } from '../../utils/storyText';
import { applyStoryTags } from '../../utils/storyTags';
import { groupCategoryStories } from '../../utils/storyGroups';
import type {
  Category,
  Period,
  PrivacyMode,
  Story,
  TimelineData,
  TimelineLook,
  TimelineSettings,
} from '../../types/timeline';
import { dateToDecimalYear } from '../../utils/dateUtils';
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
    setDraftTimeline((prev) => ({
      ...prev,
      startYear: Math.min(prev.startYear, ...batch.map((story) => Math.floor(story.sortKey))),
      endYear: Math.max(prev.endYear, ...batch.map((story) => Math.ceil(story.sortKey))),
      stories: [...prev.stories, ...batch],
    }));
    if (Array.isArray(input)) {
      setViewZoom(1);
      closeEditor();
      showToast('Добавлено событий — ' + batch.length);
    }
  };

  const handleUpdateStory = (updated: Story) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => ({
      ...prev,
      startYear: Math.min(prev.startYear, Math.floor(updated.sortKey)),
      endYear: Math.max(
        prev.endYear,
        Math.ceil(updated.endDate ? Math.max(updated.sortKey, dateToDecimalYear(updated.endDate)) : updated.sortKey),
      ),
      stories: prev.stories.map((s) => (s.id === updated.id ? updated : s)),
    }));
  };

  const handleDeleteStory = (storyId: string) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => ({
      ...prev,
      stories: prev.stories.filter((s) => s.id !== storyId),
    }));
  };

  const handleUpdateTimeline = (patch: Partial<TimelineData>) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateLook = (patch: Partial<TimelineLook>) => {
    if (patch.zoom !== undefined) setViewZoom(null);
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({
      ...prev,
      look: { ...prev.look, ...patch },
    }));
  };

  const handleUpdateSettings = (patch: Partial<TimelineSettings>) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleUpdatePrivacy = (privacy: PrivacyMode) => {
    if (!canEditTimelineMeta) return;
    setDraftTimeline((prev) => ({ ...prev, privacy }));
  };

  const handleChangeCategories = (categories: Category[]) => {
    if (!canEdit) return;
    const ids = new Set(categories.map((c) => c.id));
    setDraftTimeline((prev) => ({
      ...prev,
      categories,
      stories: prev.stories.map((s) =>
        s.categoryId && !ids.has(s.categoryId) ? { ...s, categoryId: '', groupName: '' } : s,
      ),
    }));
  };

  const handleChangePeriods = (periods: Period[]) => {
    if (!canEdit) return;
    setDraftTimeline((prev) => ({ ...prev, periods }));
  };

  const handleImportJson = (imported: TimelineData) => {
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
    if (!canEdit || !ids.length || !find.trim()) return;
    const selected = new Set(ids);
    setDraftTimeline((prev) => ({
      ...prev,
      stories: prev.stories.map((story) =>
        selected.has(story.id) ? replaceStoryText(story, field, find, replacement) : story,
      ),
    }));
  }
  function onBulkTags(ids: string[], tags: string[], remove: boolean) {
    if (!canEdit || !ids.length || !tags.length) return;
    const selected = new Set(ids);
    setDraftTimeline((prev) => {
      let changed = false;
      const stories = prev.stories.map((story) => {
        if (!selected.has(story.id)) return story;
        const next = applyStoryTags(story.tags, tags, remove);
        if (next.length === story.tags.length && next.every((tag, i) => tag === story.tags[i])) return story;
        changed = true;
        return { ...story, tags: next };
      });
      return changed ? { ...prev, stories } : prev;
    });
  }
  function onBulkStories(ids: string[], categoryId: string | null) {
    if (
      !canEdit ||
      !ids.length ||
      (categoryId && !draftTimeline.categories.some((category) => category.id === categoryId))
    )
      return;
    const selected = new Set(ids);
    setDraftTimeline((prev) => ({
      ...prev,
      stories:
        categoryId === null
          ? prev.stories.filter((story) => !selected.has(story.id))
          : prev.stories.map((story) =>
              selected.has(story.id) && story.categoryId !== categoryId
                ? { ...story, categoryId, ...(story.groupName ? { groupName: '' } : {}) }
                : story,
            ),
    }));
  }
  function onGroupStories(categoryId: string, ids: string[], name: string, removed: string[] = []) {
    if (!canEdit || !draftTimeline.categories.some((category) => category.id === categoryId)) return;
    setDraftTimeline((prev) => ({
      ...prev,
      stories: groupCategoryStories(
        groupCategoryStories(prev.stories, categoryId, new Set(removed), ''),
        categoryId,
        new Set(ids),
        name,
      ),
    }));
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
