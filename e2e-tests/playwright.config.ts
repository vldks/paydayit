import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:3001';
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(?::\d+)?$/.test(baseURL) && process.env.ALLOW_PRODUCTION_E2E !== 'true') {
    throw new Error('Remote E2E targets are disabled. Set ALLOW_PRODUCTION_E2E=true only for an explicitly read-only smoke suite.');
}

export default defineConfig({
    testDir: './tests',
    fullyParallel: false,
    workers: 1,
    retries: 0,
    reporter: [['html'], ['list']],
    use: {
        baseURL,
        trace: 'on-first-retry',
        viewport: { width: 390, height: 844 }, // Mobile dimension
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0 Mobile/15E148 Safari/604.1',
    },
    projects: [
        {
            name: 'Mobile Chrome',
            use: { ...devices['Pixel 5'] },
        },
    ],
});
