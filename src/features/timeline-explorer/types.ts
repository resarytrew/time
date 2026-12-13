import React from 'react';
import type { EditorTab, Story, TimelineData } from '../../types/timeline';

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
  onPanel?: (tab: EditorTab) => void;
  onMoveStory?: (story: Story) => void;
  canEdit: boolean;
  onOpenAppearance?: () => void;
}
