import { test, expect } from '@playwright/test';

const APP_URL = 'http://localhost:8081';
const OK_SOURCES = { autobahn: { status: 'ok' }, tomtom: { status: 'ok' } };

test.describe('Fuel Prices Feature', () => {

    test.beforeEach(async ({ page }) => {
        // Default mocks to prevent real network calls
        await page.route('**/.netlify/functions/get-meldungen*', async route => {
            await route.fulfill({ json: { status: 'ok', sources: OK_SOURCES, notices: [] } });
        });

        await page.route('**/.netlify/functions/get-fuel*', async route => {
            // Fallback for requests not handled by specific tests
            await route.fulfill({ json: { status: 'ok', note: '', diesel: { name: 'Fallback Station', price: 1.99, lat: 52.37, lng: 9.97, detourMin: 6 }, e10: null } });
        });
    });

    test('Spritpreise: je Sorte eigene Station, Preis wie an der Zapfsäule', async ({ page }) => {
        await page.route('**/.netlify/functions/get-fuel*', async route => {
            await route.fulfill({ json: { status: 'ok', note: '',
                diesel: { name: 'Jet Lehrte', price: 1.659, lat: 52.123, lng: 10.456, detourMin: 6 },
                e10: { name: 'Aral Braunschweig', price: 1.999, lat: 52.245, lng: 10.49, detourMin: 2 } } });
        });
        await page.goto(APP_URL);

        const diesel = page.locator('a', { hasText: 'Jet Lehrte' });
        await expect(diesel).toBeVisible({ timeout: 10000 });
        await expect(diesel).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=52.123,10.456');
        await expect(diesel).toHaveAttribute('target', '_blank');
        await expect(page.locator('a', { hasText: 'Aral Braunschweig' })).toBeVisible();

        // Deutsch und nicht gerundet: 1,999 bleibt 1,99⁹ (nicht 2,00)
        await expect(page.locator('[x-text="priceMain(fuel.e10)"]')).toHaveText('1,99');
        await expect(page.locator('[x-text="priceSup(fuel.e10)"]')).toHaveText('9');
        await expect(page.locator('[x-text="priceMain(fuel.diesel)"]')).toHaveText('1,65');
        await expect(page.locator('[x-text="priceSup(fuel.diesel)"]')).toHaveText('9');
        await expect(page.locator('text=ca. 6 Min. Umweg')).toBeVisible();
        await expect(page.locator('text=direkt an der Strecke')).toBeVisible();

        // Karte mit beiden Stationen
        const src = await page.locator('img[\\:src="mapUrl"]').getAttribute('src');
        expect(src).toContain('label:D%7C52.123,10.456');
        expect(src).toContain('label:E%7C52.245,10.49');
    });

    test('Keine passende Station: Hinweis statt Preis', async ({ page }) => {
        await page.route('**/.netlify/functions/get-fuel*', async route => {
            await route.fulfill({ json: { status: 'ok', diesel: null, e10: null,
                note: 'Gerade keine offene Tankstelle an der Strecke.' } });
        });
        await page.goto(APP_URL);
        await expect(page.locator('text=Gerade keine offene Tankstelle an der Strecke.')).toBeVisible();
        await expect(page.locator('[x-text="priceMain(fuel.e10)"]')).toHaveText('--');
    });

    test('Fehler der Function: Hinweis statt Preis', async ({ page }) => {
        await page.route('**/.netlify/functions/get-fuel*', async route => {
            await route.fulfill({ status: 500, body: JSON.stringify({ error: 'Internal Server Error' }) });
        });
        await page.goto(APP_URL);
        await expect(page.locator('text=Spritpreise gerade nicht verfügbar.')).toBeVisible();
    });

    test('Wetter wird beim Richtungswechsel nicht neu geladen, 🔄 lädt neu', async ({ page }) => {
        let weatherCalls = 0;
        await page.route('**/api.open-meteo.com/**', async route => {
            weatherCalls++;
            await route.fulfill({ json: { current: { temperature_2m: 4.2, weather_code: 0 },
                hourly: { precipitation_probability: Array(24).fill(10) } } });
        });

        await page.goto(APP_URL);
        await expect(page.locator('[x-text="temp"]')).toHaveText('4');
        expect(weatherCalls).toBe(1);

        await page.click('text=BS ➔ H');
        await page.click('text=H ➔ BS');
        await page.waitForTimeout(500);
        expect(weatherCalls).toBe(1);

        // Der Knopf dreht sich während des Ladens (nie "stabil"), daher force
        await page.locator('button:has-text("🔄")').click({ force: true });
        await expect.poll(() => weatherCalls).toBe(2);
    });

    test('Ausfall von TomTom: Hinweis statt Entwarnung', async ({ page }) => {
        await page.route('**/.netlify/functions/get-meldungen*', async route => {
            await route.fulfill({ json: { status: 'partial', notices: [],
                sources: { autobahn: { status: 'ok' }, tomtom: { status: 'error', error: 'TomTom antwortet mit 403' } } } });
        });
        await page.goto(APP_URL);
        await expect(page.locator('text=⚠️ TomTom-Meldungen gerade nicht verfügbar')).toBeVisible();
        await expect(page.locator('text=Keine Baustellen oder Sperrungen von der Autobahn GmbH gemeldet.')).toBeVisible();
        await expect(page.locator('text=Gerade nichts los')).toBeHidden();
    });

    test('Beide Quellen weg: keine Entwarnung', async ({ page }) => {
        await page.route('**/.netlify/functions/get-meldungen*', route => route.abort());
        await page.goto(APP_URL);
        await expect(page.locator('text=⚠️ TomTom-Meldungen gerade nicht verfügbar')).toBeVisible();
        await expect(page.locator('text=⚠️ Baustellen-Daten der Autobahn GmbH gerade nicht verfügbar')).toBeVisible();
        await expect(page.locator('text=Gerade nichts los')).toBeHidden();
        await expect(page.locator('[x-text="standText"]')).toHaveText(/^Stand \d\d:\d\d$/, { timeout: 30000 });
    });

    test('Meldung aus beiden Quellen: eine Karte mit TomTom-Ergänzung', async ({ page }) => {
        await page.route('**/.netlify/functions/get-meldungen*', async route => {
            await route.fulfill({ json: { status: 'ok', sources: OK_SOURCES, notices: [
                { level: 'now', icon: '🐌', title: 'Stau Röhrse Nord – Zweidorfer Holz Süd', badge: 'jetzt',
                  text: 'Jetzt: Stau zwischen Röhrse Nord und Zweidorfer Holz Süd (+51 Min.).',
                  sources: ['Autobahn GmbH', 'TomTom'],
                  extra: [{ icon: '🐌', title: 'Stau A2/E30', text: 'Hämelerwald (A2) → Braunschweig-Watenbüttel (A2): Stau (+60 Min.)' }] },
                { level: 'now', icon: '💥', title: 'Unfall A2/E30', badge: '', text: 'Peine-Ost → Watenbüttel: Unfallaufnahme',
                  sources: ['TomTom'], extra: [] },
            ] } });
        });
        await page.goto(APP_URL);
        const karte = page.locator('div.flex.gap-3', { hasText: 'Stau Röhrse Nord' });
        await expect(karte).toHaveCount(1);
        await expect(karte.locator('text=Autobahn GmbH')).toBeVisible();
        await expect(karte.locator('text=TomTom').first()).toBeVisible();
        await expect(karte.locator('text=Braunschweig-Watenbüttel (A2): Stau (+60 Min.)')).toBeVisible();
        await expect(page.locator('text=Unfall A2/E30')).toBeVisible();
        await expect(page.locator('text=Gerade nichts los')).toBeHidden();
    });

    test('Leichter Stau gelb ohne roten Punkt; Autobahn-Daten unvollständig', async ({ page }) => {
        await page.route('**/.netlify/functions/get-meldungen*', async route => {
            await route.fulfill({ json: { status: 'partial',
                sources: { autobahn: { status: 'partial', missing: ['A39/closure'] }, tomtom: { status: 'ok' } },
                notices: [{ level: 'now', icon: '🐌', title: 'Stau A2/E30', badge: 'Jetzt', minor: true,
                    text: 'Lehrte-Ost (A2) → Hämelerwald (A2): Stau (+2 Min.)', sources: ['TomTom'], extra: [] }] } });
        });
        await page.goto(APP_URL);
        await expect(page.locator('text=Stau A2/E30')).toHaveClass(/text-yellow-300/);
        await expect(page.locator('span.animate-pulse.text-red-500')).toBeHidden();
        await expect(page.locator('text=⚠️ Baustellen-Daten der Autobahn GmbH gerade unvollständig')).toBeVisible();
        await expect(page.locator('text=Gerade nichts los')).toBeHidden();
    });

    test('Visual Regression - Dashboard Layout', async ({ page }) => {
        // Consistent mock for screenshot
        await page.route('**/.netlify/functions/get-fuel*', async route => {
            await route.fulfill({
                json: { status: 'ok', note: '',
                    diesel: { name: 'Visual Test Station', price: 1.509, lat: 52.37, lng: 9.97, detourMin: 6 },
                    e10: { name: 'Visual Test Station', price: 1.609, lat: 52.37, lng: 9.97, detourMin: 6 } }
            });
        });

        // Festes Wetter: echte Werte (z. B. 5 % vs. 45 % Regen) verschieben das Layout
        await page.route('**/api.open-meteo.com/**', async route => {
            await route.fulfill({ json: { current: { temperature_2m: 4.2, weather_code: 3 },
                hourly: { precipitation_probability: Array(24).fill(40) } } });
        });

        // Mock time-dependent elements or random things if necessary
        // Injecting script to freeze time or similar could be needed for strict visual tests,
        // but for now we look at the structure.

        await page.goto(APP_URL);
        await expect(page.locator('text=Visual Test Station').first()).toBeVisible();

        // Mask dynamic elements (weather, traffic time) to avoid flakiness
        await expect(page).toHaveScreenshot('dashboard.png', {
            mask: [
                page.locator('[x-text="standText"]'),
                page.locator('[x-text="travelTime"]'),
                page.locator('[x-text="temp"]'),
                page.locator('[x-text="weatherIcon"]'),
                page.locator('[x-text="rainProb"]'),
                page.locator('[x-text="altTime + \' min\'"]'),
                page.locator('[x-text="southTime + \' min\'"]'),
                page.locator('[x-text="recommendation"]'),
                page.locator('img[\\:src="mapUrl"]')
            ],
            maxDiffPixels: 100 // Allow tiny rendering diffs
        });
    });

});
