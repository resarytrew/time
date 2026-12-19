import type { User } from 'firebase/auth';
import type { DraftState } from '../application/timeline/draft';
import type { TimelineAccess } from '../domain/permissions/accessPolicy';
import type { TimelineData, Story, EditorTab } from '../types/timeline';

interface DraftModel extends DraftState {
  draftTimeline: TimelineData;
  hasPendingEdits(): boolean;
  snapshot(): DraftState;
  receive(t: TimelineData, version: number): void;
  activateDraft(t: TimelineData, revision: number | null): void;
  acceptSave(sent: DraftState, t: TimelineData, revision: number | null): boolean;
  setDraftTimeline(value: TimelineData | ((current: TimelineData) => TimelineData)): void;
  changeHistory(type: 'undo' | 'redo'): void;
}
interface ProjectUI {
  setCenterYear(year: number): void;
  setSelectedStoryId(id: string | null): void;
  setModalStoryId(id: string | null): void;
  setActiveTab(tab: EditorTab): void;
  openPanel(tab: EditorTab, story?: Story): void;
  previewMode: boolean;
}
export interface WorkspaceContext {
  user: User | null;
  draft: DraftModel;
  ui: ProjectUI;
  access: TimelineAccess;
  showToast(message: string): void;
  reportError(error: unknown, fallback: string): void;
}
export interface ProjectListActions {
  refreshProjects(): Promise<void>;
  updateSummary(saved: TimelineData): void;
  setSaveStatusText(status: string): void;
}
export interface HeaderModel {
  user: User | null;
  handleSignIn(): Promise<void>;
  handleSignOut(): Promise<void>;
  isEmbedMode: boolean;
  runWithUnsavedGuard(action: () => Promise<void>): void;
  isSaving: boolean;
  handleSave(): Promise<import('../application/timeline/projects').SaveResult>;
  handleUndo(): void;
  draft: Pick<DraftModel, 'history' | 'draftTimeline' | 'isDirty' | 'changeHistory'>;
  projects: { saveStatusText: string };
  ui: {
    projectMenuOpen: boolean;
    setProjectMenuOpen(open: boolean): void;
    setShowHelp(open: boolean): void;
    setTimelinesModalMode(mode: 'account' | 'timelines'): void;
    editing: boolean;
    openPanel(tab: EditorTab): void;
  };
}
