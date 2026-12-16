import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import type { User } from 'firebase/auth';
import { z } from 'zod';

const schema = z.object({
  uid: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  name: z.string().max(80),
  storyId: z.string().regex(/^[A-Za-z0-9_-]{0,128}$/),
  field: z.enum(['', 'title', 'intro', 'body', 'date', 'category', 'other']),
  year: z.number(),
  center: z.number(),
  zoom: z.number().min(1).max(100),
  cursor: z.boolean(),
  lane: z.string().max(128),
});
export type Peer = z.infer<typeof schema>;
export const fields = {
  title: 'заголовок',
  intro: 'введение',
  body: 'описание',
  date: 'дату',
  category: 'категорию',
  other: 'событие',
  '': 'событие',
};
export function color(uid: string) {
  let hash = 0;
  for (const char of uid) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return 'hsl(' + Math.abs((hash * 137) % 360) + ' 73% 44%)';
}

export function presence(user: User, id: string, update: (peers: Peer[]) => void, fail: () => void) {
  const ref = doc(collection(db, 'timelines', id, 'presence'));
  const self: Peer = {
    uid: user.uid,
    name: (user.displayName || 'Участник ' + user.uid.slice(0, 4)).slice(0, 80),
    storyId: '',
    field: '',
    center: 0,
    zoom: 1,
    cursor: false,
    year: 0,
    lane: '',
  };
  let timer = 0,
    stopped = false,
    sendSocket: ((peer: Peer) => void) | undefined;
  const bySession = new Map<string, { peer: Peer; time: number }>();
  const offline = new Set<string>();
  let connections: ReturnType<typeof import('./connections').connections> | undefined;
  function emit() {
    const users = new Map<string, Peer>();
    for (const [key, { peer, time }] of bySession) {
      if (offline.has(key)) continue;
      if (peer.uid !== user.uid && Date.now() - time < 55000) users.set(peer.uid, peer);
    }
    update([...users.values()]);
  }
  const databaseURL = import.meta.env.VITE_DATABASE_URL;
  if (databaseURL)
    void import('./connections')
      .then((module) => {
        if (stopped) return;
        connections = module.connections(databaseURL, user.uid, ref.id, (key, online) => {
          if (online) offline.delete(key);
          else offline.add(key);
          emit();
        });
        for (const [key, { peer }] of bySession) connections.track(key, peer.uid);
      })
      .catch(fail);
  const stop = onSnapshot(
    ref.parent,
    (snap) => {
      for (const change of snap.docChanges()) {
        const d = change.doc,
          parsed = schema.safeParse(d.data());
        const time = d.get('at')?.toMillis() ?? 0;
        if (change.type === 'removed' || !parsed.success || Date.now() - time >= 55000) {
          bySession.delete(d.id);
          offline.delete(d.id);
          connections?.track(d.id);
        } else {
          bySession.set(d.id, { peer: parsed.data, time });
          connections?.track(d.id, parsed.data.uid);
        }
      }
      emit();
    },
    fail,
  );
  let live = false;
  const push = () => {
    timer = 0;
    if (stopped) return;
    if (live) sendSocket?.({ ...self });
    else
      void setDoc(ref, { ...self, at: serverTimestamp() }).catch(() => {
        if (!stopped) fail();
      });
  };
  const publish = (patch: Partial<Peer>) => {
    Object.assign(self, patch);
    if (!timer) timer = window.setTimeout(push, live ? 65 : 950);
  };
  const heartbeat = window.setInterval(() => {
    if (!live) publish({});
    emit();
  }, 20000);
  const leave = () => {
    void deleteDoc(ref).catch(() => {});
  };
  window.addEventListener('pagehide', leave);
  let close: (() => void) | undefined;
  const url = import.meta.env.VITE_SYNC_URL;
  if (url)
    void import('@hocuspocus/provider')
      .then(({ HocuspocusProvider }) => {
        if (stopped) return;
        const provider = new HocuspocusProvider({
          url,
          name: id + ':presence',
          token: () => user.getIdToken(),
          onSynced: () => {
            live = true;
            leave();
            publish({});
          },
          onClose: () => {
            live = false;
            for (const key of bySession.keys()) if (key.startsWith('ws:')) bySession.delete(key);
            if (!stopped) publish({});
          },
          onAwarenessChange: ({ states }) => {
            for (const key of bySession.keys()) if (key.startsWith('ws:')) bySession.delete(key);
            for (const state of states) {
              const peer = schema.safeParse(state.peer);
              if (peer.success) bySession.set('ws:' + state.clientId, { peer: peer.data, time: Infinity });
            }
            if (!stopped) emit();
          },
        });
        sendSocket = (p) => provider.setAwarenessField('peer', p);
        close = () => provider.destroy();
      })
      .catch(fail);
  return {
    publish,
    stop() {
      stopped = true;
      stop();
      close?.();
      connections?.close();
      clearInterval(heartbeat);
      clearTimeout(timer);
      window.removeEventListener('pagehide', leave);
      leave();
    },
  };
}
