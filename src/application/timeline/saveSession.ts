import type { TimelineSnapshot } from './projects';

// One writer per account and open draft. Keep only the newest confirmed
// snapshot until the submitted baseline and its revision have been accepted.
export function saveSession(receive: (remote: TimelineSnapshot) => void, busy: (saving: boolean) => void) {
  let active: symbol | null = null;
  let pending: TimelineSnapshot | null = null;
  let minimum = 0;
  function flush() {
    if (!pending || active || pending.revision < minimum) return;
    const remote = pending;
    pending = null;
    receive(remote);
  }
  return {
    enqueue(remote: TimelineSnapshot) {
      if (!pending || pending.revision < remote.revision) pending = remote;
      flush();
    },
    invalidate() {
      active = null;
      pending = null;
      minimum = 0;
    },
    beginSave() {
      if (active) return null;
      const token = Symbol();
      active = token;
      busy(true);
      const current = () => active === token;
      return {
        current,
        acknowledge(revision: number) {
          if (current()) minimum = Math.max(minimum, revision);
        },
        finish() {
          if (!current()) return;
          active = null;
          busy(false);
          flush();
        },
      };
    },
  };
}
