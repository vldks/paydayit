import test from 'node:test';
import assert from 'node:assert/strict';

import { planDomainBulkSync } from '../src/utils/domain-sync';

test('classifies domain re-imports as create, update, and unchanged', () => {
    const plan = planDomainBulkSync(
        [
            { id: 'svc-1', name: 'example.com', end_date: '2026-04-10' },
            { id: 'svc-2', name: 'old.com', end_date: '2026-05-01' },
        ],
        [
            { name: 'example.com', end_date: '2026-05-10', url: 'Registrar A', login: '' },
            { name: 'old.com', end_date: '2026-05-01', url: 'Registrar B', login: '' },
            { name: 'new.com', end_date: '2026-06-01', url: 'Registrar C', login: '' },
        ],
    );

    assert.deepEqual(plan.counts, {
        created: 1,
        updated: 1,
        unchanged: 1,
    });

    assert.equal(plan.items.find((item) => item.name === 'example.com')?.action, 'updated');
    assert.equal(plan.items.find((item) => item.name === 'old.com')?.action, 'unchanged');
    assert.equal(plan.items.find((item) => item.name === 'new.com')?.action, 'created');
    assert.equal(plan.toUpdate[0]?.end_date, '2026-05-10');
});
