import test from 'node:test';
import assert from 'node:assert/strict';

import { getNotificationServiceId } from '../src/notifications';

test('notification rows use the service_id returned by worker_due_services', () => {
    assert.equal(
        getNotificationServiceId({ service_id: '019d86c9-477d-75f7-97f8-bfd83cfb7b81' }),
        '019d86c9-477d-75f7-97f8-bfd83cfb7b81',
    );
});

test('notification rows without a service_id are rejected before reservation', () => {
    assert.equal(getNotificationServiceId({}), null);
    assert.equal(getNotificationServiceId({ service_id: null }), null);
});
