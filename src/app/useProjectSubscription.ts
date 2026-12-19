import { useMemo, useEffect, useLayoutEffect, useState } from 'react';
import { loadCloud, subscribeWhenReady } from '../services/timelineService';
import type { WorkspaceContext } from './workspaceTypes';
import { saveSession } from '../application/timeline/saveSession';

export function useProjectSubscription({
  user,
  draft: { session, savedTimeline, serverRevision, receive },
}: WorkspaceContext) {
  const uid = user?.uid;
  const id = savedTimeline.id;
  const cloud = serverRevision !== null;
  const [isSaving, setIsSaving] = useState(false);
  const writes = useMemo(
    () => saveSession((remote) => receive(remote.timeline, remote.revision), setIsSaving),
    [receive],
  );
  useLayoutEffect(() => {
    setIsSaving(false);
    return writes.invalidate;
  }, [uid, session, writes]);
  const [online, setOnline] = useState(false);
  const [connectionError, setConnectionError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setConnectionError('');
    setOnline(false);
    if (!cloud) return;
    function failed() {
      setOnline(false);
      setConnectionError('Синхронизация прервана. Проверьте доступ к ленте.');
    }
    return subscribeWhenReady(
      loadCloud(),
      ({ db, watchTimeline }) =>
        watchTimeline(
          db,
          id,
          (remote) => {
            setConnectionError('');
            writes.enqueue(remote);
          },
          failed,
          setOnline,
        ),
      failed,
    );
  }, [id, session, cloud, uid, retry, writes]);
  return {
    beginSave: writes.beginSave,
    isSaving,
    online,
    connectionError,
    reconnect: () => setRetry((n) => n + 1),
    cloud,
  };
}
