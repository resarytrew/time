import { id as timelineIdSchema, invitationCode } from '../domain/timeline/schemas';
import { useMemo, useState, useEffectEvent, useEffect } from 'react';
import { loadLocalTimelines } from '../services/timelineService';
import { createDemoTimeline } from '../data/demoTimeline';
import type { WorkspaceContext } from './workspaceTypes';

export function syncTimelineUrl(timelineId: string | null) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (timelineId && timelineId !== 'demo_space_history') {
    url.searchParams.set('timeline', timelineId);
  } else {
    url.searchParams.delete('timeline');
  }
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.replaceState({}, '', next);
  }
}
export function useInitialProject() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const isEmbedMode = params.get('embed') === '1';
  const requestedTimelineId = params.get('timeline');

  const initialDemo = useMemo(() => {
    const locals = loadLocalTimelines();
    if (requestedTimelineId) {
      const match = locals.find((t) => t.id === requestedTimelineId);
      if (match) return match;
    }
    const savedDemo = locals.find((t) => t.id === 'demo_space_history');
    return savedDemo || createDemoTimeline();
  }, [requestedTimelineId]);
  return { initialDemo, requestedTimelineId, isEmbedMode };
}

export function useProjectLink(
  authReady: boolean,
  requestedTimelineId: string | null,
  snapshot: WorkspaceContext['draft']['snapshot'],
  openCloud: (id: string) => Promise<string | null>,
  showToast: WorkspaceContext['showToast'],
) {
  const [invite, setInvite] = useState(() => {
    const code = new URLSearchParams(location.hash.slice(1)).get('join');
    return code &&
      requestedTimelineId &&
      timelineIdSchema.safeParse(requestedTimelineId).success &&
      invitationCode.safeParse(code.trim()).success
      ? { id: requestedTimelineId, code }
      : null;
  });
  const [invited] = useState(!!invite);
  function closeInvite() {
    setInvite(null);
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState({}, '', url);
    syncTimelineUrl(snapshot().history.current.id);
  }
  const openLinked = useEffectEvent(async (id: string) => {
    if (snapshot().isDirty) return;
    const message = await openCloud(id);
    if (message && message !== 'Переход отменён.') showToast(message);
  });
  useEffect(() => {
    if (invited || !authReady || !requestedTimelineId || requestedTimelineId === 'demo_space_history') return;
    if (loadLocalTimelines().some((t) => t.id === requestedTimelineId)) return;
    void openLinked(requestedTimelineId);
  }, [authReady, invited, requestedTimelineId]);

  return { invite: authReady ? invite : null, closeInvite };
}
