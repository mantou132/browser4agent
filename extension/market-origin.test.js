import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MARKET_API, toMarketFetchUrl, toMarketIdUrl } from './shared/market-origin.js';

const OLD = 'https://browser4agent-market.709922234.workers.dev';
const NEW = 'https://browser4agent-market.xianqiao.wang';
const PATH = '/api/toolsets/Gmail%20Tools';

describe('market origin normalization', () => {
  it('uses the custom domain as the production Market API', () => {
    assert.equal(MARKET_API, NEW);
  });

  it('maps every known Market origin to the same ID URL', () => {
    assert.equal(toMarketIdUrl(`${OLD}${PATH}`), `${OLD}${PATH}`);
    assert.equal(toMarketIdUrl(`${NEW}${PATH}`), `${OLD}${PATH}`);
  });

  it('fetches every known Market origin from the current API', () => {
    assert.equal(toMarketFetchUrl(`${OLD}${PATH}`), `${NEW}${PATH}`);
    assert.equal(toMarketFetchUrl(`${NEW}${PATH}`), `${NEW}${PATH}`);
  });

  it('leaves non-Market and look-alike URLs untouched', () => {
    for (const url of ['https://example.com/toolset.json', `${NEW}.evil.com${PATH}`, 'chrome-extension://x/a.json']) {
      assert.equal(toMarketIdUrl(url), url);
      assert.equal(toMarketFetchUrl(url), url);
    }
  });
});
