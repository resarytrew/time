import { replaceStoryText, type StoryTextField } from '../../../utils/storyText';
import React, { useMemo, useState } from 'react';
import type { Story, StoryRequest, TimelineData } from '../../../types/timeline';
import { useStoryCreation } from './useStoryCreation';

const reviewChecks = [
  { id: 'intro', label: 'Без краткого описания', missing: (story: Story) => !story.intro.trim() },
  {
    id: 'image',
    label: 'Без изображения',
    missing: (story: Story) => !story.media.some((item) => item.type === 'image' && item.url.trim()),
  },
  { id: 'source', label: 'Без ссылки на источник', missing: (story: Story) => !story.link.trim() },
] as const;

export interface StoriesTabProps {
  timeline: TimelineData;
  selectedStoryId: string | null;
  onSelectStory: (storyId: string | null) => void;
  onOpenProcesses: () => void;
  createRequest: StoryRequest | null;
  onCreateRequestHandled: () => void;
  onAddStory: (story: Story | Story[]) => boolean;
  onReplaceStoryText: (ids: string[], field: StoryTextField, find: string, replacement: string) => void;
  onBulkTags: (ids: string[], tags: string[], remove: boolean) => void;
  onBulkStories: (ids: string[], categoryId: string | null) => void;
  onGroupStories: (categoryId: string, ids: string[], name: string, removed?: string[]) => void;
  onUpdateStory: (story: Story) => void;
  onDeleteStory: (storyId: string) => void;
  onFocusStoryDate: (decimalYear: number) => void;
  currentUserId: string;
}
export function useStoryEditor(props: StoriesTabProps) {
  const { timeline, selectedStoryId, onSelectStory, createRequest, onFocusStoryDate } = props;
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<string | null>(null);
  const [newestFirst, setNewestFirst] = useState(false);
  const [bulk, setBulk] = useState(!selectedStoryId && !createRequest);
  const [picked, setPicked] = useState<string[]>([]);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [textField, setTextField] = useState<StoryTextField>('title');
  const [findText, setFindText] = useState('');
  const [replacement, setReplacement] = useState('');
  const [replaceStatus, setReplaceStatus] = useState('');
  const [bulkTags, setBulkTags] = useState('');
  const [bulkCategory, setBulkCategory] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const sortedStories = useMemo(() => [...timeline.stories].sort((a, b) => a.sortKey - b.sortKey), [timeline.stories]);

  const baseStories = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matching = sortedStories.filter(
      (story) =>
        (categoryFilter === null ||
          (categoryFilter === ''
            ? !timeline.categories.some((category) => category.id === story.categoryId)
            : story.categoryId === categoryFilter)) &&
        (!q ||
          [story.title, String(story.startDate.year), story.intro, story.groupName || '', ...story.tags].some((value) =>
            value.toLowerCase().includes(q),
          )),
    );
    return newestFirst ? matching.reverse() : matching;
  }, [sortedStories, search, newestFirst, categoryFilter, timeline.categories]);

  const activeCheck = reviewChecks.find((check) => check.id === reviewFilter);
  const filteredStories = activeCheck ? baseStories.filter(activeCheck.missing) : baseStories;

  const selectedVisible = filteredStories.filter((story) => picked.includes(story.id)).map((story) => story.id);
  const clearSelection = () => {
    setPicked([]);
    setConfirmBulkDelete(false);
  };

  const replacementPreview = useMemo(() => {
    if (!bulk || !replaceOpen || !findText.trim() || findText === replacement) return [];
    const selected = new Set(picked);
    return filteredStories.flatMap((story) => {
      if (!selected.has(story.id) || !story[textField].includes(findText)) return [];
      const updated = replaceStoryText(story, textField, findText, replacement);
      return [{ story, updated, blocked: updated === story }];
    });
  }, [bulk, replaceOpen, findText, replacement, picked, filteredStories, textField]);
  const replaceCount = replacementPreview.filter(({ blocked }) => !blocked).length;

  const activeStory = useMemo(
    () => sortedStories.find((s) => s.id === selectedStoryId) ?? null,
    [sortedStories, selectedStoryId],
  );

  const activeIndex = activeStory ? sortedStories.findIndex((s) => s.id === activeStory.id) : -1;
  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (bulk || filteredStories.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocusedIndex((prev) => Math.min(filteredStories.length - 1, prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocusedIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredStories[focusedIndex];
      if (target) {
        onSelectStory(target.id);
        onFocusStoryDate(target.sortKey);
      }
    }
  };
  const creation = useStoryCreation(props, setBulk);
  return {
    search,
    categoryFilter,
    reviewOpen,
    reviewFilter,
    newestFirst,
    bulk,
    picked,
    replaceOpen,
    textField,
    findText,
    replacement,
    replaceStatus,
    bulkTags,
    bulkCategory,
    confirmBulkDelete,
    focusedIndex,
    sortedStories,
    baseStories,
    activeCheck,
    filteredStories,
    selectedVisible,
    clearSelection,
    replacementPreview,
    replaceCount,
    activeStory,
    activeIndex,
    handleListKeyDown,
    setSearch,
    setCategoryFilter,
    setReviewOpen,
    setReviewFilter,
    setNewestFirst,
    setBulk,
    setPicked,
    setReplaceOpen,
    setTextField,
    setFindText,
    setReplacement,
    setReplaceStatus,
    setBulkTags,
    setBulkCategory,
    setConfirmBulkDelete,
    setFocusedIndex,
    reviewChecks,
    creation,
  };
}
export type StoryEditor = ReturnType<typeof useStoryEditor>;
