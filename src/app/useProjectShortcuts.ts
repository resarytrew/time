import { useEffect, useEffectEvent } from 'react';
import type { WorkspaceContext } from './workspaceTypes';

export function useProjectShortcuts(
  { access: { canEdit }, ui: { previewMode }, draft: { changeHistory, isDirty } }: WorkspaceContext,
  isSaving: boolean,
  handleSave: () => Promise<unknown>,
) {
  const save = useEffectEvent(() => {
    void handleSave();
  });
  useEffect(() => {
    if (!canEdit || isSaving || previewMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest(
          'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"]',
        )
      )
        return;
      const key = event.code.slice(3).toLowerCase();
      const type = key === 'y' || (key === 'z' && event.shiftKey) ? 'redo' : key === 'z' ? 'undo' : null;
      if (!type) return;
      event.preventDefault();
      changeHistory(type);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canEdit, isSaving, changeHistory, previewMode]);

  useEffect(() => {
    if (!canEdit || previewMode) return;
    const onSaveKey = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        event.code !== 'KeyS'
      )
        return;
      event.preventDefault();
      if (!event.repeat && isDirty && !isSaving) save();
    };
    window.addEventListener('keydown', onSaveKey);
    return () => window.removeEventListener('keydown', onSaveKey);
  }, [canEdit, previewMode, isDirty, isSaving]);
}
