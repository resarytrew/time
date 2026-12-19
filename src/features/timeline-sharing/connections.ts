import { getDatabase, onDisconnect, onValue, ref, remove, set } from 'firebase/database';
import { app } from '../../firebaseApp';

// Opaque per-tab liveness only. Names, timeline IDs and edit coordinates
// remain behind the Firestore ACL even when this optional service is used.
export function connections(
  url: string,
  uid: string,
  session: string,
  notify: (key: string, online: boolean) => void,
) {
  const database = getDatabase(app, url);
  const here = ref(database, 'connections/' + uid + '/' + session);
  let closed = false;
  const stop = onValue(ref(database, '.info/connected'), (snap) => {
    if (snap.val() === true)
      void onDisconnect(here)
        .remove()
        .then(() => {
          if (!closed) return set(here, true);
        })
        .catch(() => {});
  });
  const watches = new Map<string, () => void>();
  function track(key: string, user?: string) {
    if (!user) {
      watches.get(key)?.();
      watches.delete(key);
      return;
    }
    if (watches.has(key) || user === uid || !/^[\w-]{20}$/.test(key)) return;
    const path = ref(database, 'connections/' + user + '/' + key);
    let seen = false;
    watches.set(
      key,
      onValue(
        path,
        (snap) => {
          const active = snap.val() === true;
          if (active || seen) notify(key, active);
          seen = active;
        },
        () => notify(key, true),
      ),
    );
  }
  return {
    track,
    close() {
      closed = true;
      stop();
      for (const off of watches.values()) off();
      void remove(here).catch(() => {});
    },
  };
}
