import { lazy, Suspense } from 'react';
import { Pencil, Play } from 'lucide-react';
import { AboutModal } from './components/AboutModal';
import { HelpFaqModal, MyTimelinesModal, PrintView, UnsavedConfirmModal } from './components/HelpAccountModals';
import { StoryModal } from './components/StoryModal';
import { TimelineCanvas } from './components/TimelineCanvas';
import { useWorkspace } from './app/useWorkspace';
import { AuthDialog } from './features/auth/AuthDialog';
import { LiveProvider } from './features/timeline-sharing/Live';
import { StudioHeader } from './app/StudioHeader';

const EditorPanel = lazy(() =>
  import('./components/editor/EditorPanel').then((module) => ({ default: module.EditorPanel })),
);
export default function App() {
  const workspace = useWorkspace();
  const {
    user,
    handleSignIn,
    handleSignOut,
    authDialogOpen,
    closeAuthDialog,
    handleGoogleSignIn,
    handleEmailSignIn,
    handleEmailRegister,
    handlePasswordReset,
    handleResendVerification,
    handleCheckVerification,
    handleLinkPassword,
    toastMessage,
    pendingAction,
    runWithUnsavedGuard,
    saveAndContinue,
    discardAndContinue,
    cancelPending,
    isSaving,
  } = workspace;

  const { draftTimeline, isDirty } = workspace.draft;

  const { canEdit, isOwner, canEditTimelineMeta } = workspace.access;

  const { ui, projects, edits, sharing } = workspace;
  const { editing, modalStory, previewMode } = ui;
  return (
    <LiveProvider workspace={workspace}>
    <div className="lenta-app flex h-dvh w-full flex-col overflow-hidden">
      <main className="no-print relative flex min-h-0 flex-1 overflow-hidden lenta-workspace">
        <TimelineCanvas
          key={draftTimeline.id}
          renderHeader={(create) => <StudioHeader workspace={workspace} create={create} />}
          previewButton={
            canEdit && (
              <button
                className="surface preview-action"
                aria-label={previewMode ? 'Редактор' : 'Просмотр'}
                title={previewMode ? 'Вернуться в редактор' : 'Просмотр'}
                onClick={ui.togglePreview}
              >
                {previewMode ? <Pencil /> : <Play />}
                <span>{previewMode ? 'Редактор' : 'Просмотр'}</span>
              </button>
            )
          }
          onDuplicate={editing ? edits.duplicateStory : undefined}
          timeline={ui.visibleTimeline}
          centerYear={ui.centerYear}
          onCenterYearChange={ui.setCenterYear}
          onZoomChange={ui.setViewZoom}
          onCreateAt={editing ? ui.createAt : undefined}
          modalProcessId={ui.modalProcessId}
          setModalProcessId={ui.setModalProcessId}
          onEditProcess={editing ? ui.openProcesses : undefined}
          onCreateInProcess={editing ? ui.createInProcess : undefined}
          onPanel={editing ? ui.openPanel : undefined}
          onMoveProcess={editing ? edits.moveProcess : undefined}
          onMoveStory={editing ? edits.editorActions.onUpdateStory : undefined}
          onToggleViewMode={edits.toggleViewMode}
          selectedStoryId={ui.selectedStoryId}
          onOpenStoryModal={(story) => ui.setModalStoryId(story.id)}
          onEditStory={(story) => ui.openPanel('stories', story)}
          canEdit={editing}
          canEditTimelineMeta={canEditTimelineMeta}
          onOpenAbout={() => ui.setShowAbout(true)}
        />

        {editing && ui.editorOpen && (
          <Suspense
            fallback={
              <aside className="lenta-context-editor p-5" aria-busy="true">
                Загружаем редактор…
              </aside>
            }
          >
            <EditorPanel
              key={ui.panelSession}
              timeline={draftTimeline}
              isOpen={ui.editorOpen}
              onToggleOpen={ui.closeEditor}
              activeTab={ui.activeTab}
              selectedStoryId={ui.selectedStoryId}
              onSelectStory={ui.setSelectedStoryId}
              isDirty={isDirty}
              isSaving={isSaving}
              saveStatusText={projects.saveStatusText}
              user={user}
              isOwner={isOwner}
              canEditMeta={canEditTimelineMeta}
              {...sharing}
              onSignIn={handleSignIn}
              editProcessId={ui.editProcessId}
              onOpenProcesses={() => ui.openProcesses()}
              onCreateInProcess={ui.createInProcess}
              onCreateStandalone={() => ui.createAt(ui.centerYear)}
              onEditStory={story => ui.openPanel('stories', story)}
              createRequest={ui.createRequest}
              onCreateRequestHandled={() => ui.setCreateRequest(null)}
              {...edits.editorActions}
              onFocusStoryDate={ui.focusStoryDate}
              onRefreshFromCloud={projects.handleRefreshFromCloud}
            />
          </Suspense>
        )}
      </main>

      {/* PRINTABLE CHRONOLOGY VIEW */}
      <PrintView timeline={draftTimeline} />

      {/* MODALS */}
      {modalStory && (
        <StoryModal
          key={modalStory.id}
          story={modalStory}
          process={draftTimeline.processes.find(p => p.id === modalStory.processId)}
          onOpenProcess={ui.setModalProcessId}
          category={draftTimeline.categories.find((c) => c.id === modalStory.categoryId)}
          settings={draftTimeline.settings}
          canEdit={editing}
          hasPrev={ui.modalStoryIdx > 0}
          hasNext={ui.modalStoryIdx < ui.sortedStories.length - 1}
          onPrev={() => ui.navigateModal(-1)}
          onNext={() => ui.navigateModal(1)}
          onEdit={ui.editModalStory}
          onClose={() => ui.setModalStoryId(null)}
        />
      )}

      {ui.showAbout && <AboutModal timeline={draftTimeline} onClose={() => ui.setShowAbout(false)} />}

      {ui.showHelp && <HelpFaqModal onClose={() => ui.setShowHelp(false)} />}

      {ui.timelinesModalMode && (
        <MyTimelinesModal
          mode={ui.timelinesModalMode}
          user={user}
          timelines={projects.userTimelines}
          warning={projects.warning}
          refreshProjects={projects.refreshProjects}
          activeTimelineId={draftTimeline.id}
          onSelectTimeline={projects.handleSelectTimeline}
          onCreateTimeline={projects.handleCreateTimeline}
          onDeleteTimeline={projects.handleDeleteTimeline}
          onJoinGroupTimeline={projects.handleJoinGroupTimeline}
          onSignIn={handleSignIn}
          onSignOut={() => runWithUnsavedGuard(handleSignOut)}
          onClose={() => ui.setTimelinesModalMode(null)}
        />
      )}

      {pendingAction && (
        <UnsavedConfirmModal busy={isSaving}
          onSaveAndContinue={saveAndContinue}
          onDiscardAndContinue={discardAndContinue}
          onCancel={cancelPending}
        />
      )}

      {authDialogOpen && (
        <AuthDialog
          user={user}
          onClose={closeAuthDialog}
          onGoogle={handleGoogleSignIn}
          onEmailSignIn={handleEmailSignIn}
          onEmailRegister={handleEmailRegister}
          onPasswordReset={handlePasswordReset}
          onResendVerification={handleResendVerification}
          onCheckVerification={handleCheckVerification}
          onLinkPassword={handleLinkPassword}
        />
      )}

      {/* Subtle Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          className="no-print fixed bottom-16 left-5 z-50 rounded-lg border border-white/15 bg-[#12101a]/95 px-4 py-2.5 text-xs font-medium text-white shadow-2xl backdrop-blur-md"
        >
          {toastMessage}
        </div>
      )}
    </div>
    </LiveProvider>
  );
}
