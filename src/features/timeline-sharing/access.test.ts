import assert from 'node:assert/strict';
import test from 'node:test';
import { createBlankTimeline } from '../../data/demoTimeline';
import { getAccess } from './access';

test('owner, guest, group editing and embed UI permissions remain distinct', () => {
  const t = createBlankTimeline('owner', 'Author');
  const owner = { uid: 'owner' };
  const other = { uid: 'other' };
  assert.equal(getAccess(t, owner, false).canEditTimelineMeta, true);
  assert.equal(getAccess(t, other, false).canEdit, false);
  t.groupEditEnabled = true;
  assert.deepEqual(getAccess(t, other, false), { canEdit: true, canEditTimelineMeta: false, isOwner: false });
  assert.equal(getAccess(t, null, false).canEdit, false);
  assert.equal(getAccess(t, owner, true).canEdit, false);
  assert.equal(getAccess(t, owner, true).canEditTimelineMeta, false);
  assert.equal(getAccess({ ...t, ownerId: 'guest' }, null, false).canEdit, true);
});
