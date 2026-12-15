import React from 'react';
import type { EditorTab, HistoricalProcess, Story, TimelineData } from '../../types/timeline';

export interface ImageFailures {
  failedImages: Record<string, boolean>;
  setFailedImages: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
}
export interface TimelineCanvasProps {
  renderHeader: (create: () => void) => React.ReactNode;
  previewButton: React.ReactNode;
  onDuplicate?: (story: Story) => void;
  timeline: TimelineData;
  centerYear: number;
  onCenterYearChange: (year: number) => void;
  onZoomChange: (zoom: number) => void;
  onToggleViewMode: () => void;
  selectedStoryId: string | null;
  onOpenStoryModal: (story: Story) => void;
  onEditStory: (story: Story) => void;
  onCreateAt?: (year: number, categoryId?: string, span?: number) => void;
  modalProcessId: string | null;
  setModalProcessId: (id: string | null) => void;
  onEditProcess?: (process: HistoricalProcess) => void;
  onCreateInProcess?: (process: HistoricalProcess) => void;
  onPanel?: (tab: EditorTab) => void;
  onMoveProcess?: (id: string, categoryId: string) => void;
  onMoveStory?: (story: Story) => void;
  canEdit: boolean;
  canEditTimelineMeta: boolean;
  onOpenAbout: () => void;
}
