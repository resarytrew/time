import assert from 'node:assert/strict';
import { test } from 'node:test';
import { subscribeWhenReady } from './timelineService';

test('a closed project never subscribes to a late module or reports a stale failure', async () => {
  let calls = 0;
  for (const module of [Promise.resolve(), Promise.reject(new Error('offline'))]) {
    const stop = subscribeWhenReady(module, () => {
      calls++;
      return () => calls++;
    }, () => calls++);
    stop();
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 0);
});

test('cloud subscriptions dispose listeners and report module failures', async () => {
  const events: string[] = [];
  const stop = subscribeWhenReady(Promise.resolve('ready'), (value) => {
    events.push(value);
    return () => events.push('closed');
  }, () => events.push('unexpected'));
  await new Promise(resolve => setImmediate(resolve));
  stop();
  subscribeWhenReady(Promise.reject(new Error('offline')), () => assert.fail(), () => events.push('offline'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ['ready', 'closed', 'offline']);
});
