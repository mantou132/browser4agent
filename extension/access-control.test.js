import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isUrlBlocked, normalizeDomainRules } from './shared/access-control.js';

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
