import type { DraftState } from './draft';

// Coalesce keystrokes, but remove a saved or discarded draft immediately.
// Keep the pending state after a storage failure so pagehide can retry.
export function draftBackup(save: (state: DraftState) => void, failed: () => void) {
  let pending: DraftState | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let warned = false;
  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (!pending) return true;
    try {
      save(pending);
      pending = undefined;
      warned = false;
      return true;
    } catch {
      if (!warned) failed();
      warned = true;
      return false;
    }
  }

  function schedule(state: DraftState) {
    pending = state;
    if (!state.isDirty) flush();
    else timer ??= setTimeout(flush, 300);
  }
  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    pending = undefined;
  }
  return { schedule, flush, cancel };
}
