import { TeamButton } from '../../features/timeline-sharing/Live';
import type { StoryTextField } from '../../utils/storyText';
import React from 'react';
import type { User } from 'firebase/auth';
import { AlignJustify, BarChart3, Contrast, FileText, LayoutGrid, Share2, SlidersHorizontal } from 'lucide-react';
import { ProcessIcon } from '../ProcessIcon';
import type {
  Category,
  EditorTab,
  StoryRequest,
  Period,
  PrivacyMode,
  Story,
  TimelineData,
  TimelineEditorMember,
  TimelineLook,
  TimelineSettings,
} from '../../types/timeline';
import { CategoriesTab, PeriodsTab } from './CategoriesPeriodsTabs';
import { DetailsTab, LookTab } from './DetailsLookTabs';
import { ShareTab, SettingsTab } from './ShareSettingsTabs';
import { ProcessesTab, type ProcessActions } from './ProcessesTab';
import { StoriesTab } from './StoriesTab';

interface EditorPanelProps extends ProcessActions {
  onOpenProcesses: () => void;
  timeline: TimelineData;
  isOpen: boolean;
  onToggleOpen: () => void;
  activeTab: EditorTab;
  selectedStoryId: string | null;
  onSelectStory: (id: string | null) => void;
  isDirty: boolean;
  isSaving: boolean;
  saveStatusText: string;
  user: User | null;
  isOwner: boolean;
  canEditMeta: boolean;
  groupCode: string;
  editors: TimelineEditorMember[];
  onSignIn: () => void;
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
  onUpdateTimeline: (patch: Partial<TimelineData>) => void;
  onUpdateLook: (patch: Partial<TimelineLook>) => void;
  onUpdateSettings: (patch: Partial<TimelineSettings>) => void;
  onUpdatePrivacy: (privacy: PrivacyMode) => void;
  onChangeCategories: (categories: Category[]) => void;
  onChangePeriods: (periods: Period[]) => void;
  onToggleGroupEdit: (enabled: boolean) => void;
  onSaveGroupCode: (code: string) => Promise<void>;
  onRemoveEditor: (uid: string) => Promise<void>;
  onImportJson: (imported: unknown) => void;
  onRefreshFromCloud: () => Promise<void>;
}

const NAV_ITEMS: { id: EditorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'stories', label: 'События', icon: AlignJustify },
  { id: 'details', label: 'Подробности', icon: FileText },
  { id: 'look', label: 'Оформление', icon: Contrast },
  { id: 'categories', label: 'Категории', icon: LayoutGrid },
  { id: 'processes', label: 'Исторические процессы', icon: ProcessIcon },
  { id: 'periods', label: 'Периоды', icon: BarChart3 },
  { id: 'share', label: 'Экспорт и доступ', icon: Share2 },
  { id: 'settings', label: 'Настройки', icon: SlidersHorizontal },
];

export const EditorPanel: React.FC<EditorPanelProps> = ({
  timeline,
  isOpen,
  onToggleOpen,
  activeTab,
  selectedStoryId,
  onSelectStory,
  isDirty,
  isSaving,
  saveStatusText,
  user,
  isOwner,
  canEditMeta,
  groupCode,
  editors,
  onSignIn,
  createRequest,
  onCreateRequestHandled,
  onAddStory,
  onReplaceStoryText,
  onBulkTags,
  onBulkStories,
  onGroupStories,
  onUpdateStory,
  onDeleteStory,
  onFocusStoryDate,
  onUpdateTimeline,
  onUpdateLook,
  onUpdateSettings,
  onUpdatePrivacy,
  onChangeCategories,
  onChangePeriods,
  onToggleGroupEdit,
  onSaveGroupCode,
  onRemoveEditor,
  onImportJson,
  onRefreshFromCloud,
  onOpenProcesses,
  ...processActions
}) => {
  if (!isOpen) return null;
  const current = NAV_ITEMS.find((item) => item.id === activeTab);
  return (
    <aside aria-label="Редактор временной шкалы" className="no-print lenta-context-editor">
      <header className="lenta-context-header" data-tab={activeTab}>
        <strong>
          {current && <current.icon className="size-5" />}
          {current?.label || 'Редактор'}
        </strong>
        <TeamButton inline/>
        <button type="button" onClick={onToggleOpen} aria-label="Закрыть редактор">
          ×
        </button>
      </header>
      <div className="lenta-context-body">
        <div key={activeTab} className="flex-1 overflow-y-auto lenta-scroll p-5">
          {activeTab === 'processes' && (
            <ProcessesTab
              timeline={timeline}
              onUpdateStory={onUpdateStory}
              canEditMeta={canEditMeta}
              {...processActions}
            />
          )}
          {activeTab === 'stories' && (
            <StoriesTab
              timeline={timeline}
              onOpenProcesses={onOpenProcesses}
              selectedStoryId={selectedStoryId}
              onSelectStory={onSelectStory}
              createRequest={createRequest}
              onCreateRequestHandled={onCreateRequestHandled}
              onAddStory={onAddStory}
              onReplaceStoryText={onReplaceStoryText}
              onBulkTags={onBulkTags}
              onBulkStories={onBulkStories}
              onGroupStories={onGroupStories}
              onUpdateStory={onUpdateStory}
              onDeleteStory={onDeleteStory}
              onFocusStoryDate={onFocusStoryDate}
              currentUserId={user?.uid || 'guest'}
            />
          )}

          {activeTab === 'details' && (
            <DetailsTab timeline={timeline} canEditMeta={canEditMeta} onUpdateTimeline={onUpdateTimeline} />
          )}

          {activeTab === 'look' && (
            <LookTab timeline={timeline} canEditMeta={canEditMeta} onUpdateLook={onUpdateLook} />
          )}

          {activeTab === 'categories' && <CategoriesTab timeline={timeline} onChangeCategories={onChangeCategories} />}

          {activeTab === 'periods' && <PeriodsTab timeline={timeline} onChangePeriods={onChangePeriods} />}

          {activeTab === 'share' && (
            <ShareTab
              timeline={timeline}
              isSignedIn={Boolean(user)}
              isOwner={isOwner}
              canEditMeta={canEditMeta}
              groupCode={groupCode}
              editors={editors}
              onToggleGroupEdit={onToggleGroupEdit}
              onSaveGroupCode={onSaveGroupCode}
              onRemoveEditor={onRemoveEditor}
              onSignIn={onSignIn}
              onImportJson={onImportJson}
              onRefreshFromCloud={onRefreshFromCloud}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              timeline={timeline}
              canEditMeta={canEditMeta}
              onUpdateSettings={onUpdateSettings}
              onUpdatePrivacy={onUpdatePrivacy}
            />
          )}
        </div>

        <div className="lenta-context-status" role="status">
          {isSaving ? 'Сохранение…' : isDirty ? 'Есть несохранённые изменения' : saveStatusText || 'Сохранено'}
        </div>
      </div>
    </aside>
  );
};
