import test from 'node:test';
import assert from 'node:assert/strict';

import { escapeHtml, truncateCodePoints } from '../src/utils/html';
import { isValidCalendarDate, shiftCalendarDate } from '../src/utils/validation';
import { normalizeLookupDomain } from '../src/utils/rdap';

test('escapeHtml neutralizes HTML injection vectors in Telegram HTML parse_mode', () => {
    assert.equal(
        escapeHtml(`<script>alert("xss")</script> & 'quoted'`),
        '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;quoted&#39;',
    );
});

test('truncateCodePoints safely truncates without splitting UTF-16 surrogate pairs', () => {
    const text = 'Server 🚀🔥 Alert';
    const short = truncateCodePoints(text, 9, '…');
    assert.ok(short.length <= 9);
    assert.ok(short.endsWith('…'));
    // Must not leave an unpaired high surrogate before the ellipsis
    const beforeEllipsis = short.slice(0, -1);
    for (let i = 0; i < beforeEllipsis.length; i++) {
        const code = beforeEllipsis.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff) {
            const next = beforeEllipsis.charCodeAt(i + 1);
            assert.ok(next >= 0xdc00 && next <= 0xdfff, 'Broken surrogate pair detected');
        }
    }
});

test('isValidCalendarDate rejects impossible calendar dates and accepts leap Feb 29', () => {
    assert.equal(isValidCalendarDate('2026-02-28'), true);
    assert.equal(isValidCalendarDate('2024-02-29'), true);
    assert.equal(isValidCalendarDate('2026-02-29'), false);
    assert.equal(isValidCalendarDate('2026-04-31'), false);
    assert.equal(isValidCalendarDate('2026-13-01'), false);
    assert.equal(isValidCalendarDate('2026-01-00'), false);
});

test('shiftCalendarDate shifts days and clamps month/year renewals cleanly in UTC', () => {
    assert.equal(shiftCalendarDate('2026-01-31', { months: 1 }), '2026-02-28');
    assert.equal(shiftCalendarDate('2024-01-31', { months: 1 }), '2024-02-29');
    assert.equal(shiftCalendarDate('2024-02-29', { years: 1 }), '2025-02-28');
    assert.equal(shiftCalendarDate('2026-12-30', { days: 7 }), '2027-01-06');
});

test('normalizeLookupDomain accepts ASCII/IDN domains and rejects invalid hosts', () => {
    assert.equal(normalizeLookupDomain('Example.COM.'), 'example.com');
    assert.equal(normalizeLookupDomain('президент.рф'), 'xn--d1abbgf6aiiy.xn--p1ai');
    assert.equal(normalizeLookupDomain('localhost'), null);
    assert.equal(normalizeLookupDomain('bad domain.com'), null);
    assert.equal(normalizeLookupDomain('-invalid-.com'), null);
});
