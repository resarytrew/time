import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { ref, set, get, onDisconnect, goOffline, type Database } from 'firebase/database';
import assert from 'node:assert/strict';

test('liveness is an opaque boolean with owner writes and disconnect cleanup', { timeout: 15000 }, async () => {
  if (!process.env.FIREBASE_DATABASE_EMULATOR_HOST) throw new Error('Emulator required');
  const env = await initializeTestEnvironment({
    projectId: 'demo-lenta',
    database: { rules: readFileSync('database.rules.json', 'utf8') },
  });
  try {
    const db = (uid: string) =>
      env.authenticatedContext(uid, { email_verified: true }).database() as unknown as Database;
    const user = db('writer'),
      peer = db('reader');
    const path = 'connections/writer/12345678901234567890';
    const own = ref(user, path);
    await assertFails(set(ref(peer, path), true));
    await assertFails(set(own, { name: 'private' }));
    await assertFails(get(ref(peer, 'connections/writer')));
    await onDisconnect(own).remove();
    await set(own, true);
    assert.equal((await get(ref(peer, path))).val(), true);
    goOffline(user);
    for (let i = 0; i < 40; i++) {
      if (!(await get(ref(peer, path))).exists()) return;
      await new Promise((resolve) => setTimeout(resolve, 80));
    }
    assert.fail('disconnect did not remove the flag');
  } finally {
    await env.cleanup();
  }
});
