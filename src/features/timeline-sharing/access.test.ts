import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankTimeline } from '../../data/demoTimeline';
import { getAccess } from '../../domain/permissions/accessPolicy';

test('owner, guest, group editing and embed UI permissions remain distinct', () => {
  const t = createBlankTimeline('owner', 'Author');
  const owner = { uid: 'owner', emailVerified: true };
  const other = { uid: 'other', emailVerified: true };
  assert.equal(getAccess(t, owner, false).canEditTimelineMeta, true);
  assert.equal(getAccess(t, other, false).canEdit, false);
  t.groupEditEnabled = true;
  assert.equal(getAccess(t, other, false).canEdit, false);
  assert.equal(getAccess(t, { ...other, emailVerified: false }, false, 'editor').canEdit, false);
  assert.deepEqual(getAccess(t, other, false, 'editor'), { canEdit: true, canEditTimelineMeta: false, isOwner: false });
  assert.equal(getAccess(t, null, false).canEdit, false);
  assert.equal(getAccess(t, owner, true).canEdit, false);
  assert.equal(getAccess(t, owner, true).canEditTimelineMeta, false);
  assert.equal(getAccess({ ...t, ownerId: 'guest' }, null, false).canEdit, true);
});
