import type { StoryTextField } from '../../utils/storyText';
import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlignJustify,
  ArrowLeftRight,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Contrast,
  FileText,
  FolderOpen,
  HelpCircle,
  LayoutGrid,
  LogIn,
  LogOut,
  Share2,
  SlidersHorizontal,
  User as UserIcon,
} from 'lucide-react';
import type {
  Category,
  EditorTab,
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
import { StoriesTab } from './StoriesTab';

interface EditorPanelProps {
  timeline: TimelineData;
  isOpen: boolean;
  onToggleOpen: () => void;
  activeTab: EditorTab;
  onChangeTab: (tab: EditorTab) => void;
  selectedStoryId: string | null;
  onSelectStory: (id: string | null) => void;
  isDirty: boolean;
  isSaving: boolean;
  saveStatusText: string;
  onSave: () => void;
  onUndo: () => void;
  user: User | null;
  isOwner: boolean;
  canEditMeta: boolean;
  groupCode: string;
  editors: TimelineEditorMember[];
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenMyTimelines: () => void;
  onOpenAccount: () => void;
  onOpenHelp: () => void;
  createRequest: { year: number } | null;
  onCreateRequestHandled: () => void;
  onAddStory: (story: Story) => void;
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
  onImportJson: (imported: TimelineData) => void;
  onRefreshFromCloud: () => Promise<void>;
}

const NAV_ITEMS: { id: EditorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'stories', label: 'Истории', icon: AlignJustify },
  { id: 'details', label: 'Подробности', icon: FileText },
  { id: 'look', label: 'Оформление', icon: Contrast },
  { id: 'categories', label: 'Категории', icon: LayoutGrid },
  { id: 'periods', label: 'Периоды', icon: BarChart3 },
  { id: 'share', label: 'Доступ', icon: Share2 },
  { id: 'settings', label: 'Настройки', icon: SlidersHorizontal },
];

export const EditorPanel: React.FC<EditorPanelProps> = ({
  timeline,
  isOpen,
  onToggleOpen,
  activeTab,
  onChangeTab,
  selectedStoryId,
  onSelectStory,
  isDirty,
  isSaving,
  saveStatusText,
  onSave,
  onUndo,
  user,
  isOwner,
  canEditMeta,
  groupCode,
  editors,
  onSignIn,
  onSignOut,
  onOpenMyTimelines,
  onOpenAccount,
  onOpenHelp,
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
}) => {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const userName = user?.displayName || user?.email?.split('@')[0] || 'Гость';
  const userInitial = userName.slice(0, 1).toUpperCase();
  const isClassic = timeline.settings.classicEditor;

  // Collapsed state: floating "Показать" tab along right edge (matches prompt!)
  if (!isOpen) {
    return (
      <div className="no-print z-40 flex h-full shrink-0 flex-col items-center border-l border-white/10 bg-[#121216] py-2 px-1 text-white">
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Показать редактор"
          className="flex flex-col items-center gap-1 rounded-lg px-2 py-2.5 text-[11px] font-medium text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Показать</span>
        </button>

        <div className="mt-4 flex flex-col gap-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onChangeTab(item.id);
                  onToggleOpen();
                }}
                title={item.label}
                aria-label={`Открыть раздел ${item.label}`}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
                  activeTab === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-neutral-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
        </div>

        <div className="mt-auto flex flex-col items-center gap-2 pb-1">
          <button
            type="button"
            onClick={onOpenHelp}
            title="Справка"
            aria-label="Открыть справку"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-white/10 hover:text-white"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <aside
      aria-label="Редактор временной шкалы"
      className="no-print relative z-40 flex h-full shrink-0 shadow-2xl"
    >
      {/* LEFT DARK VERTICAL SIDEBAR RAIL (exact architectural match to reference screenshot!) */}
      <div className="flex w-[74px] shrink-0 flex-col items-center bg-[#111115] py-2 text-neutral-300 border-l border-white/10">
        {/* Top "Скрыть" button */}
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Скрыть редактор"
          className="flex w-full flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-neutral-300 hover:text-white transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
          <span>Скрыть</span>
        </button>

        {/* 7 Main Editor Section Buttons */}
        <nav aria-label="Разделы редактора" className="mt-2 flex w-full flex-col items-center gap-1 px-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className="group flex w-full flex-col items-center gap-1 rounded-lg py-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <span
                  className={`flex h-8 w-11 items-center justify-center rounded-full transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-neutral-300 group-hover:bg-white/10 group-hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span
                  className={`text-[10px] leading-tight text-center ${
                    active ? 'font-semibold text-white' : 'text-neutral-400 group-hover:text-neutral-200'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Buttons: Старый редактор, Справка, Профиль пользователя */}
        <div className="mt-auto flex w-full flex-col items-center gap-2 px-1.5 pt-2">
          <button
            type="button"
            onClick={() => onUpdateSettings({ classicEditor: !isClassic })}
            title="Переключить компактный классический вид редактора"
            className={`flex w-full flex-col items-center gap-0.5 rounded-lg py-1.5 text-[10px] transition-colors ${
              isClassic
                ? 'bg-white/10 text-amber-300'
                : 'text-neutral-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span className="leading-tight text-center">
              {isClassic ? 'Новый вид' : 'Старый'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenHelp}
            className="flex w-full flex-col items-center gap-0.5 rounded-lg py-1 text-[10px] text-neutral-400 hover:bg-white/5 hover:text-white transition-colors"
          >
            <HelpCircle className="h-4 w-4" />
            <span>Справка</span>
          </button>

          {/* User Name / Avatar Menu Trigger (matches prompt & screenshot!) */}
          <div className="relative w-full">
            <button
              type="button"
              onClick={() => setAccountMenuOpen((o) => !o)}
              aria-expanded={accountMenuOpen}
              aria-label={`Меню аккаунта: ${userName}`}
              className="flex w-full flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] text-neutral-300 hover:bg-white/10 hover:text-white transition-colors"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-xs font-bold text-neutral-950">
                {userInitial}
              </span>
              <span className="max-w-[64px] truncate text-[10px]">{userName}</span>
            </button>

            {accountMenuOpen && (
              <div
                className="absolute right-[78px] bottom-1 z-50 w-56 rounded-xl border border-neutral-200 bg-white p-1.5 text-neutral-900 shadow-2xl"
                onMouseLeave={() => setAccountMenuOpen(false)}
              >
                <div className="border-b border-neutral-100 px-3 py-2">
                  <p className="text-xs font-bold text-neutral-900 truncate">{userName}</p>
                  <p className="text-[11px] text-neutral-500 truncate">
                    {user?.email || 'Локальный режим (без входа)'}
                  </p>
                </div>
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenAccount();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                  >
                    <UserIcon className="h-3.5 w-3.5 text-neutral-500" />
                    Мой аккаунт
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenMyTimelines();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-neutral-500" />
                    Мои ленты
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onUpdateSettings({ classicEditor: !isClassic });
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-neutral-700 hover:bg-neutral-100"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5 text-neutral-500" />
                    {isClassic ? 'Новый редактор' : 'Использовать старый редактор'}
                  </button>
                </div>
                <div className="border-t border-neutral-100 pt-1">
                  {user ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignOut();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Выйти
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignIn();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-blue-600 hover:bg-blue-50"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      Войти через Google
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT WHITE EDITOR DRAWER CONTENT */}
      <div
        className={`flex h-full flex-col bg-white text-neutral-900 ${
          isClassic ? 'w-[280px] sm:w-[300px]' : 'w-[300px] sm:w-[344px]'
        }`}
      >
        {/* Scrollable Tab Body */}
        <div className={`flex-1 overflow-y-auto lenta-scroll ${isClassic ? 'p-3.5' : 'p-5'}`}>
          {activeTab === 'stories' && (
            <StoriesTab
              timeline={timeline}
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

          {activeTab === 'categories' && (
            <CategoriesTab timeline={timeline} onChangeCategories={onChangeCategories} />
          )}

          {activeTab === 'periods' && (
            <PeriodsTab timeline={timeline} onChangePeriods={onChangePeriods} />
          )}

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

        {/* STICKY FOOTER: Saved Status + Undo + Save (exact match to screenshot & prompt!) */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-neutral-200 bg-white px-4 py-3">
          <div className="flex items-center gap-1.5 text-xs font-medium min-w-0">
            {isDirty ? (
              <span className="truncate text-amber-700 font-semibold">Не сохранено</span>
            ) : (
              <span className="inline-flex items-center gap-1 truncate text-emerald-700">
                <Check className="h-3.5 w-3.5 shrink-0" />
                {saveStatusText || 'Сохранено'}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={!isDirty || isSaving}
              onClick={onUndo}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-45 transition-colors whitespace-nowrap"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={!isDirty || isSaving}
              onClick={onSave}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                isDirty
                  ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-sm'
                  : 'bg-neutral-200 text-neutral-500 cursor-default'
              }`}
            >
              {isSaving ? 'Сохранение...' : 'Сохранить'}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
