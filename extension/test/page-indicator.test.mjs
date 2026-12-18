import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  beginTabIndicator,
  clearAllPageIndicators,
  clearTabIndicatorIfIdle,
  endTabIndicator,
  setupPageIndicator,
  withPageIndicatorHidden,
  withTabIndicator,
} from '../bg/page-indicator.js';

describe('page-indicator state machine', () => {
  const originalChrome = globalThis.chrome;
  let calls;
  let onUpdatedListeners;
  let onRemovedListeners;

  beforeEach(() => {
    calls = [];
    onUpdatedListeners = [];
    onRemovedListeners = [];
    globalThis.chrome = {
      scripting: {
        async executeScript({ target, args }) {
          calls.push({ tabId: target.tabId, action: args[0] });
          return [{ result: undefined }];
        },
      },
      tabs: {
        onUpdated: {
          addListener(fn) {
            onUpdatedListeners.push(fn);
          },
        },
        onRemoved: {
          addListener(fn) {
            onRemovedListeners.push(fn);
          },
        },
      },
    };
  });

  afterEach(() => {
    clearAllPageIndicators();
    if (originalChrome === undefined) {
      delete globalThis.chrome;
    } else {
      globalThis.chrome = originalChrome;
    }
  });

  it('tracks concurrent operations and enters cooldown only after the last ends', () => {
    beginTabIndicator(1);
    beginTabIndicator(1);
    endTabIndicator(1);
    assert.deepEqual(
      calls.map((c) => c.action.mode),
      ['active', 'active'],
    );

    endTabIndicator(1);
    assert.equal(calls.length, 3);
    assert.equal(calls[2].action.mode, 'cooldown');
    assert.equal(calls[2].action.cooldownMs, 8_000);
    assert.equal(calls[2].action.gen, calls[1].action.gen);
  });

  it('clears idle indicator on clearTabIndicatorIfIdle, but keeps active one', () => {
    beginTabIndicator(2);
    clearTabIndicatorIfIdle(2);
    assert.deepEqual(
      calls.map((c) => c.action.mode),
      ['active'],
    );

    endTabIndicator(2);
    clearTabIndicatorIfIdle(2);
    assert.deepEqual(
      calls.map((c) => c.action.mode),
      ['active', 'cooldown', 'clear'],
    );
  });

  it('hides indicator around screenshot only when active or in cooldown', async () => {
    const res1 = await withPageIndicatorHidden(3, async () => 'ok');
    assert.equal(res1, 'ok');
    assert.equal(calls.length, 0);

    beginTabIndicator(3);
    calls.length = 0;
    const res2 = await withPageIndicatorHidden(3, async () => 'shot');
    assert.equal(res2, 'shot');
    assert.deepEqual(calls, [
      { tabId: 3, action: { mode: 'visibility', hidden: true } },
      { tabId: 3, action: { mode: 'visibility', hidden: false } },
    ]);
  });

  it('re-injects on navigation complete and cleans up on tab close', () => {
    setupPageIndicator();

    beginTabIndicator(4);
    endTabIndicator(4);
    calls.length = 0;

    for (const fn of onUpdatedListeners) fn(4, { status: 'complete' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action.mode, 'cooldown');
    assert.ok(calls[0].action.cooldownMs > 0 && calls[0].action.cooldownMs <= 8_000);

    for (const fn of onRemovedListeners) fn(4);
    calls.length = 0;
    for (const fn of onUpdatedListeners) fn(4, { status: 'complete' });
    assert.equal(calls.length, 0);
  });

  it('keeps gen strictly monotonic across clear and restart on the same tab', () => {
    beginTabIndicator(5);
    beginTabIndicator(5);
    endTabIndicator(5);
    endTabIndicator(5);
    const genBeforeClear = calls.at(-1).action.gen;
    clearTabIndicatorIfIdle(5);

    calls.length = 0;
    beginTabIndicator(5);
    assert.ok(calls[0].action.gen > genBeforeClear);
  });

  it('wraps async work with withTabIndicator on both resolve and reject', async () => {
    const val = await withTabIndicator(6, async () => 'done');
    assert.equal(val, 'done');
    assert.deepEqual(
      calls.map((c) => c.action.mode),
      ['active', 'cooldown'],
    );

    calls.length = 0;
    await assert.rejects(() =>
      withTabIndicator(6, async () => {
        throw new Error('boom');
      }),
    );
    assert.deepEqual(
      calls.map((c) => c.action.mode),
      ['active', 'cooldown'],
    );
  });
});
