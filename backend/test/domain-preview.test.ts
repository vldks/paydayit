import test from 'node:test';
import assert from 'node:assert/strict';

import { buildDomainPreview, formatDomainPreviewLine } from '../src/utils/domain-preview';

test('buildDomainPreview marks bot preview rows as created, updated, unchanged, and not found', () => {
    const preview = buildDomainPreview(
        [
            { id: 'svc-1', name: 'renewed.ru', end_date: '2027-05-04' },
            { id: 'svc-2', name: 'same.ru', end_date: '2027-06-01' },
        ],
        [
            { domain: 'renewed.ru', expirationDate: '2028-05-04', registrar: 'TIMEWEB-RU', success: true },
            { domain: 'same.ru', expirationDate: '2027-06-01', registrar: 'TIMEWEB-RU', success: true },
            { domain: 'new.ru', expirationDate: '2027-04-01', registrar: 'TIMEWEB-RU', success: true },
            { domain: 'missing.ru', expirationDate: null, registrar: null, success: false },
        ],
    );

    assert.deepEqual(
        preview.map(({ domain, action }) => ({ domain, action })),
        [
            { domain: 'renewed.ru', action: 'updated' },
            { domain: 'same.ru', action: 'unchanged' },
            { domain: 'new.ru', action: 'created' },
            { domain: 'missing.ru', action: 'not_found' },
        ],
    );
    assert.equal(preview.find((item) => item.domain === 'renewed.ru')?.currentEndDate, '2027-05-04');
});

test('formatDomainPreviewLine renders a short action label', () => {
    const line = formatDomainPreviewLine(
        {
            domain: 'renewed.ru',
            expirationDate: '2028-05-04',
            registrar: 'TIMEWEB-RU',
            success: true,
            action: 'updated',
            currentEndDate: '2027-05-04',
        },
        'ru',
    );

    assert.match(line, /Обновится/);
    assert.match(line, /renewed\.ru/);
});
