import {
  Plus,
  Check,
  ChevronDown,
  Download,
  FileText,
  FolderOpen,
  Info,
  CircleHelp,
  Redo2,
  Undo2,
  Settings,
  UserRound,
  LogOut,
  LogIn,
} from 'lucide-react';
import { isLocalOnlyTimeline } from '../features/timeline-sharing/access';
import { useWorkspace } from './useWorkspace';

export function StudioHeader({
  workspace,
  create,
}: {
  workspace: ReturnType<typeof useWorkspace>;
  create: () => void;
}) {
  const { user, handleSignIn, handleSignOut, isEmbedMode, runWithUnsavedGuard, isSaving, handleSave, handleUndo } =
    workspace;

  const { history, draftTimeline, isDirty, changeHistory } = workspace.draft;

  const { isOwner } = workspace.access;

  const { projectMenuOpen, setProjectMenuOpen, setShowAbout, setShowHelp, setTimelinesModalMode, editing, openPanel } =
    workspace.ui;

  const { saveStatusText } = workspace.projects;

  return (
    <header className="studio-header">
      <section className="studio-left">
        <svg className="panel-shell" viewBox="0 0 460 142" preserveAspectRatio="none" aria-hidden="true">
          <path d="M-2 -2H460 C416 -2 445 54 394 54 H384 C328 54 357 103 295 103 H49 Q0 103 -1 142Z" />
        </svg>
        <div className="studio-top">
          <div className="brand">
            <img src="/lenta.svg" alt="" />
            <b>Лента</b>
          </div>
          {editing && (
            <>
              <button className="create-event" title="Новое событие (N)" onClick={create}>
                <Plus />
                Событие
              </button>
              <button
                title="Отменить (Ctrl+Z)"
                aria-label="Отменить правку"
                disabled={isSaving || !history.past.length}
                onClick={() => changeHistory('undo')}
              >
                <Undo2 />
              </button>
              <button
                title="Повторить (Ctrl+Shift+Z)"
                aria-label="Повторить правку"
                disabled={isSaving || !history.future.length}
                onClick={() => changeHistory('redo')}
              >
                <Redo2 />
              </button>
            </>
          )}
        </div>
        {editing && (
          <div className="studio-bottom">
            <button className="surface" title="Экспорт и доступ" onClick={() => openPanel('share')}>
              <Download />
              Экспорт
              <ChevronDown size={14} />
            </button>
            <button
              aria-label={isDirty ? 'Сохранить' : user && isLocalOnlyTimeline(draftTimeline) ? 'В облако' : 'Сохранено'}
              className={isDirty ? 'save-action' : 'save-state'}
              title={isDirty ? 'Сохранить (Ctrl+S)' : saveStatusText}
              disabled={(!isDirty && !(user && isLocalOnlyTimeline(draftTimeline))) || isSaving}
              onClick={() => void handleSave()}
            >
              <Check />
              <span>
                {isSaving
                  ? 'Сохраняем…'
                  : isDirty
                    ? 'Сохранить'
                    : user && isLocalOnlyTimeline(draftTimeline)
                      ? 'В облако'
                      : 'Сохранено'}
              </span>
            </button>
          </div>
        )}
      </section>
      <div className="project-switch">
        <button
          className="project-trigger"
          aria-label="Меню проекта"
          aria-expanded={projectMenuOpen}
          onClick={() => setProjectMenuOpen(!projectMenuOpen)}
        >
          <span title={draftTimeline.title}>{draftTimeline.title}</span>
          <ChevronDown size={16} />
        </button>
        {projectMenuOpen && (
          <div
            className="pop-menu project-menu"
            role="group"
            aria-label="Меню проекта"
            onClick={() => setProjectMenuOpen(false)}
          >
            {!isEmbedMode && (
              <button onClick={() => setTimelinesModalMode('timelines')}>
                <FolderOpen />
                Мои ленты
              </button>
            )}
            {editing && isOwner && (
              <button onClick={() => openPanel('details')}>
                <FileText />
                Название и даты
              </button>
            )}
            {editing && isOwner && (
              <button onClick={() => openPanel('settings')}>
                <Settings />
                Настройки ленты
              </button>
            )}
            {editing && isDirty && (
              <button onClick={handleUndo}>
                <Undo2 />
                Сбросить все правки
              </button>
            )}
            <hr />
            <button onClick={() => setShowAbout(true)}>
              <Info />О ленте
            </button>
            <button onClick={() => setShowHelp(true)}>
              <CircleHelp />
              Справка
            </button>
            {!isEmbedMode && (
              <>
                <hr />
                <button onClick={() => (user ? setTimelinesModalMode('account') : void handleSignIn())}>
                  {user ? <UserRound /> : <LogIn />}
                  {user ? 'Мой аккаунт' : 'Войти через Google'}
                </button>
                {user && (
                  <button onClick={() => runWithUnsavedGuard(handleSignOut)}>
                    <LogOut />
                    Выйти
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
