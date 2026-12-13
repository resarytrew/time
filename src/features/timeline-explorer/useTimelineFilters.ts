import { useMemo, useState } from 'react';
import type { Story } from '../../types/timeline';
import { filterStories } from './filterStories';

export function useTimelineFilters(stories: Story[]) {
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenCategoryIds, setHiddenCategoryIds] = useState<string[]>([]);
  const filteredStories = useMemo(
    () => filterStories(stories, hiddenCategoryIds, searchQuery),
    [stories, hiddenCategoryIds, searchQuery],
  );
  const toggleCategoryFilter = (catId: string) => {
    setHiddenCategoryIds((prev) => (prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]));
  };
  const sortedAllStories = useMemo(() => [...filteredStories].sort((a, b) => a.sortKey - b.sortKey), [filteredStories]);
  return {
    searchQuery,
    hiddenCategoryIds,
    filteredStories,
    toggleCategoryFilter,
    sortedAllStories,
    setSearchQuery,
    setHiddenCategoryIds,
  };
}
