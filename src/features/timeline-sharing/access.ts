import { useEffect, useState } from 'react';
import { loadCloud, subscribeWhenReady } from '../../services/timelineService';
import { getAccess, isLocalOnlyTimeline } from '../../domain/permissions/accessPolicy';
import type { TimelineData } from '../../types/timeline';
export { getAccess, isLocalOnlyTimeline };
export function useAccess(
  t: TimelineData,
  user: { uid: string; emailVerified: boolean } | null,
  embed: boolean,
) {
  const uid =
    !embed && user?.emailVerified && !isLocalOnlyTimeline(t) && t.ownerId !== user.uid ? user.uid : null;
  const [membership, setMembership] = useState<{ id: string; uid: string } | null>(null);
  useEffect(() => {
    setMembership(null);
    if (!uid) return;
    return subscribeWhenReady(
      loadCloud(),
      ({ watchEditor }) => watchEditor(t.id, uid, (role) => setMembership(role ? { id: t.id, uid } : null)),
      () => setMembership(null),
    );
  }, [t.id, uid]);
  const editor = membership?.id === t.id && membership.uid === uid;
  // The live role already includes the current parent setting, even if the draft predates it.
  return getAccess(editor ? { ...t, groupEditEnabled: true } : t, user, embed, editor ? 'editor' : null);
}
