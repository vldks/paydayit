import { test, expect } from '@playwright/test';
import { injectTelegramMock } from './telegram-mock';

test.describe('PayDayIT Complete Flow', () => {

    const testServiceName = `E2E Test ${Date.now()}`;

    test.beforeEach(async ({ page }) => {
        // Block the real Telegram SDK from loading and overwriting our mock
        await page.route('https://telegram.org/js/telegram-web-app.js', route => {
            route.fulfill({ status: 200, contentType: 'application/javascript', body: 'console.log("Telegram SDK Mocked");' });
        });

        // Add debugging (redact signed initData header from stdout/CI logs)
        page.on('console', msg => {
            if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text());
        });
        page.on('pageerror', err => console.log('PAGE ERROR:', err.message));
        page.on('request', request =>
            console.log('>>', request.method(), request.url(), request.headers()['x-telegram-init-data'] ? '[REDACTED]' : '-'),
        );
        page.on('response', async response => {
            if (response.status() >= 400 && response.url().includes('/api/')) {
                console.log('<<', response.status(), response.url());
                console.log('<< BODY:', await response.text());
            }
        });

        // Inject mock before rendering
        await injectTelegramMock(page);
        await page.goto('/');
        // Wait for the app to render the loading state
        await page.waitForLoadState('networkidle');
    });

    test('Settings & Localization', async ({ page }) => {
        // Go to Settings via Navigation
        await page.click('a[href="/settings"]');
        await expect(page).toHaveURL('/settings');

        // Should default to Russian and display the telegram user's name
        await expect(page.locator('text=Настройки').first()).toBeVisible();
        await expect(page.locator('text=E2E Tester')).toBeVisible();

        // Change language to English
        await page.click('button:has-text("ENG")');

        // Verify translated elements
        await expect(page.locator('text=Settings').first()).toBeVisible();

        // Change it back to Russian
        await page.click('button:has-text("РУС")');
        await expect(page.locator('text=Настройки').first()).toBeVisible();
    });

    test('CRUD Lifecycle: Add, View, Edit, Delete', async ({ page }) => {
        // === 1. CREATE ===
        await page.goto('/add');
        await expect(page).toHaveURL('/add');

        // Name
        await page.locator('#name').fill(testServiceName);

        // Category
        await page.locator('#category').click();
        await page.locator('div[role="option"]').filter({ hasText: 'SaaS' }).click();

        // Date
        await page.locator('#end_date').fill('2028-12-31');

        // Details
        await page.locator('#url').fill('https://playwright.dev');
        await page.locator('#login').fill('test_user');

        // Submit
        await page.click('button:has-text("Готово")');

        // Verify redirect to Dashboard
        await expect(page).toHaveURL('/');


        // === 2. VERIFY / LIST ===
        // Navigate to List View
        await page.click('a[href="/list"]');
        await expect(page).toHaveURL('/list');

        // Look for our newly created service
        const serviceCard = page.locator(`text=${testServiceName}`).first();
        await expect(serviceCard).toBeVisible();


        // === 3. UPDATE ===
        // Click on the service to open Dialog
        await serviceCard.click();
        const updateButton = page.locator('button:has-text("Изменить")');
        await expect(updateButton).toBeVisible();
        await updateButton.click();

        // Change Name
        const newName = `${testServiceName} - UPDATED`;
        await page.fill(`input[value="${testServiceName}"]`, newName);
        await page.click('button:has-text("Готово")');

        // Wait for the dialog to close and updated item to appear in list
        await expect(page.locator('[data-slot="dialog-content"]')).toBeHidden();
        await expect(page.locator(`text=${newName}`).first()).toBeVisible();


        // === 4. DELETE ===
        // Open Dialog again
        await page.locator(`text=${newName}`).first().click();
        await expect(page.locator('.lucide-trash-2').first()).toBeVisible();

        // Prepare to hit OK on window.confirm
        page.once('dialog', async dialog => {
            await dialog.accept();
        });

        // Hit delete
        await page.click('.lucide-trash-2');

        // Verify the service is gone
        await page.waitForTimeout(500); // wait for fade
        await expect(page.locator(`text=${newName}`).first()).not.toBeVisible();
    });

    test('Bulk domain preview explains create, update, and unchanged actions', async ({ page }) => {
        const suffix = Date.now();
        const unchangedDomain = `preview-unchanged-${suffix}.ru`;
        const updatedDomain = `preview-updated-${suffix}.ru`;
        const newDomain = `preview-new-${suffix}.ru`;
        const missingDomain = `preview-missing-${suffix}.ru`;
        const apiOrigin = process.env.API_URL || '';

        async function seedDomainService(name: string, endDate: string) {
            const result = await page.evaluate(async ({ name, endDate, apiOrigin }) => {
                const targetUrl = apiOrigin
                    ? `${apiOrigin.replace(/\/+$/, '')}/api/services`
                    : new URL('/api/services', window.location.origin).toString().replace(':3001/', ':4000/');
                const response = await fetch(targetUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-telegram-init-data': window.Telegram?.WebApp.initData || '',
                    },
                    body: JSON.stringify({
                        name,
                        category: 'domain',
                        end_date: endDate,
                        price: 0,
                        currency: 'RUB',
                        url: 'TIMEWEB-RU',
                        login: '',
                    }),
                });

                return {
                    ok: response.ok,
                    status: response.status,
                    text: await response.text(),
                };
            }, { name, endDate, apiOrigin });

            expect(result.ok, result.text).toBeTruthy();
        }

        await seedDomainService(unchangedDomain, '2027-05-04');
        await seedDomainService(updatedDomain, '2027-05-04');

        await page.route('**/api/domains/lookup', async route => {
            await route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify([
                    {
                        domain: unchangedDomain,
                        expirationDate: '2027-05-04',
                        registrar: 'TIMEWEB-RU',
                        success: true,
                    },
                    {
                        domain: updatedDomain,
                        expirationDate: '2028-05-04',
                        registrar: 'TIMEWEB-RU',
                        success: true,
                    },
                    {
                        domain: newDomain,
                        expirationDate: '2027-05-04',
                        registrar: 'TIMEWEB-RU',
                        success: true,
                    },
                    {
                        domain: missingDomain,
                        expirationDate: null,
                        registrar: null,
                        success: false,
                    },
                ]),
            });
        });

        await page.goto('/add');
        await expect(page).toHaveURL('/add');

        await page.locator('#category').click();
        await page.locator('div[role="option"]').filter({ hasText: 'Домен' }).click();
        await page.locator('button:has-text("Автопоиск")').click();

        await page.locator('textarea').fill(`Проверка доменов:\n${unchangedDomain}\n${updatedDomain}\n${newDomain}\n${missingDomain}\nлишний текст`);
        await page.click('button:has-text("Проверить домены")');

        const rows = page.getByTestId('domain-preview-row');
        await expect(rows.filter({ hasText: unchangedDomain }).getByTestId('domain-preview-action')).toHaveText('Без изменений');
        await expect(rows.filter({ hasText: updatedDomain }).getByTestId('domain-preview-action')).toHaveText('Обновится');
        await expect(rows.filter({ hasText: newDomain }).getByTestId('domain-preview-action')).toHaveText('Добавится');
        await expect(rows.filter({ hasText: missingDomain }).getByTestId('domain-preview-action')).toHaveText('Не найден');
    });

    test('Archive Lifecycle & Calendar smoke check', async ({ page }) => {
        const archivedName = `Archive E2E ${Date.now()}`;

        await page.goto('/add');
        await page.locator('#name').fill(archivedName);
        await page.locator('#end_date').fill('2028-11-15');
        await page.click('button:has-text("Готово")');
        await expect(page).toHaveURL('/');

        await page.click('a[href="/list"]');
        await expect(page).toHaveURL('/list');
        await expect(page.locator(`text=${archivedName}`).first()).toBeVisible();

        // Move service to Archive
        await page.locator(`text=${archivedName}`).first().click();
        await page.click('button:has-text("В архив")');

        // Active tab hides it, Archive tab displays it
        await expect(page.locator(`text=${archivedName}`)).toHaveCount(0);
        await page.click('button:has-text("Архив")');
        const archivedCard = page.locator(`text=${archivedName}`).first();
        await expect(archivedCard).toBeVisible();

        // Restore back to Active
        await archivedCard.click();
        await page.click('button:has-text("Восстановить")');
        await page.click('button:has-text("Активные")');
        await expect(page.locator(`text=${archivedName}`).first()).toBeVisible();

        // Clean up archived/restored record
        await page.locator(`text=${archivedName}`).first().click();
        page.once('dialog', async (dialog) => dialog.accept());
        await page.click('.lucide-trash-2');
        await page.waitForTimeout(300);

        // Calendar page smoke check
        await page.click('a[href="/calendar"]');
        await expect(page).toHaveURL('/calendar');
        await expect(page.getByRole('button', { name: /Следующий месяц|Next month/i })).toBeVisible();
    });
});
