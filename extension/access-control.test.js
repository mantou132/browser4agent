import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  clearRecentToolCalls,
  getRecentToolCalls,
  isUrlBlocked,
  normalizeDomainRules,
  recordToolCall,
} from './shared/access-control.js';

describe('access-control domain rules', () => {
  it('normalizes multiline rules and ignores blanks and comments', () => {
    assert.deepEqual(normalizeDomainRules('  paypal.com \n\n# comment\n *.bank.example \n'), [
      'paypal.com',
      '*.bank.example',
    ]);
  });

  it('matches exact domains, subdomains, wildcard domains, and URLPatterns', () => {
    const rules = ['paypal.com', '*.bank.example', 'https://admin.internal.test/secrets/*'];

    assert.equal(isUrlBlocked('https://paypal.com/myaccount', rules), true);
    assert.equal(isUrlBlocked('https://www.paypal.com/signin', rules), true);
    assert.equal(isUrlBlocked('https://notpaypal.com/', rules), false);

    assert.equal(isUrlBlocked('https://bank.example/', rules), true);
    assert.equal(isUrlBlocked('https://app.bank.example/transfer', rules), true);

    assert.equal(isUrlBlocked('https://admin.internal.test/secrets/keys', rules), true);
    assert.equal(isUrlBlocked('https://admin.internal.test/docs', rules), false);
  });
});

describe('access-control audit log', () => {
  const originalChrome = globalThis.chrome;

  afterEach(async () => {
    await clearRecentToolCalls();
    if (originalChrome === undefined) {
      delete globalThis.chrome;
    } else {
      globalThis.chrome = originalChrome;
    }
  });

  it('preserves all entries when recordToolCall runs concurrently', async () => {
    const store = new Map();
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    globalThis.chrome = {
      storage: {
        session: {
          async get(key) {
            await delay(10);
            return store.has(key) ? { [key]: structuredClone(store.get(key)) } : {};
          },
          async set(obj) {
            await delay(10);
            for (const [k, v] of Object.entries(obj)) {
              store.set(k, structuredClone(v));
            }
          },
          async remove(key) {
            await delay(5);
            store.delete(key);
          },
        },
      },
    };

    await Promise.all([
      recordToolCall({ tool: 'tool_a', target: 'a.test', ok: true }),
      recordToolCall({ tool: 'tool_b', target: 'b.test', ok: false, error: 'boom' }),
      recordToolCall({ tool: 'tool_c', target: 'c.test', ok: true }),
    ]);

    const entries = await getRecentToolCalls();
    assert.deepEqual(
      entries.map((e) => e.tool),
      ['tool_c', 'tool_b', 'tool_a'],
    );
    assert.equal(entries[1].ok, false);
    assert.equal(entries[1].error, 'boom');
  });

  it('serializes clearRecentToolCalls after in-flight recordToolCall', async () => {
    const store = new Map();
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    globalThis.chrome = {
      storage: {
        session: {
          async get(key) {
            await delay(10);
            return store.has(key) ? { [key]: structuredClone(store.get(key)) } : {};
          },
          async set(obj) {
            await delay(15);
            for (const [k, v] of Object.entries(obj)) {
              store.set(k, structuredClone(v));
            }
          },
          async remove(key) {
            await delay(1);
            store.delete(key);
          },
        },
      },
    };

    const write = recordToolCall({ tool: 'tool_a', target: 'a.test', ok: true });
    const clear = clearRecentToolCalls();
    await Promise.all([write, clear]);

    assert.deepEqual(await getRecentToolCalls(), []);
  });
});
