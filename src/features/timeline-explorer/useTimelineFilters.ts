import { useMemo, useState } from 'react';
import type { HistoricalProcess, Story } from '../../types/timeline';
import { filterStories } from './filterStories';

export function useTimelineFilters(stories: Story[], processes: HistoricalProcess[]) {
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenCategoryIds, setHiddenCategoryIds] = useState<string[]>([]);
  const { filteredStories, filteredProcesses, matchingProcesses } = useMemo(() => {
    const visible = processes.filter((p) => !hiddenCategoryIds.includes(p.categoryId));
    const q = searchQuery.trim().toLowerCase();
    const matchingProcesses = visible.filter(
      (p) =>
        !q ||
        [p.title, p.description, String(p.startDate.year), String(p.endDate.year)].some((value) =>
          value.toLowerCase().includes(q),
        ),
    );
    const matches = new Set(matchingProcesses.map((p) => p.id));
    const visibleIds = new Set(visible.map((p) => p.id));
    const filteredStories = filterStories(stories, hiddenCategoryIds, searchQuery, matches).filter(
      (s) => !s.processId || visibleIds.has(s.processId),
    );
    const parents = new Set(filteredStories.map((s) => s.processId));
    const filteredProcesses = visible.filter((p) => matches.has(p.id) || parents.has(p.id));
    return { filteredStories, filteredProcesses, matchingProcesses };
  }, [stories, processes, hiddenCategoryIds, searchQuery]);
  const toggleCategoryFilter = (catId: string) => {
    setHiddenCategoryIds((prev) => (prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]));
  };
  const sortedAllStories = useMemo(() => [...filteredStories].sort((a, b) => a.sortKey - b.sortKey), [filteredStories]);
  return {
    searchQuery,
    hiddenCategoryIds,
    filteredStories,
    filteredProcesses,
    matchingProcesses,
    toggleCategoryFilter,
    sortedAllStories,
    setSearchQuery,
    setHiddenCategoryIds,
  };
}
