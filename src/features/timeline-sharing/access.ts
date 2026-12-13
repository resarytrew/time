import type { TimelineData } from '../../types/timeline';
export function isLocalOnlyTimeline(tl: TimelineData): boolean {
  return Boolean(tl.isDemo || tl.ownerId === 'guest' || tl.ownerId === 'demo');
}
export function getAccess(draftTimeline: TimelineData, user: { uid: string } | null, isEmbedMode: boolean) {
  const isOwner = Boolean(isLocalOnlyTimeline(draftTimeline) || (user && draftTimeline.ownerId === user.uid));

  const isGroupEditableByCurrentUser = Boolean(
    !isOwner && user && draftTimeline.groupEditEnabled && !draftTimeline.isDemo,
  );

  const canEdit = Boolean(!isEmbedMode && (isOwner || isGroupEditableByCurrentUser));
  const canEditTimelineMeta = Boolean(!isEmbedMode && isOwner);
  return { isOwner, canEdit, canEditTimelineMeta };
}
