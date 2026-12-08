import { test, expect } from '@playwright/test';

// Robustheit: App ohne Google, Richtungswechsel während des Ladens, Wetter-Stunde.
const APP_URL = 'http://localhost:8081';
const OK_SOURCES = { autobahn: { status: 'ok' }, tomtom: { status: 'ok' } };
const notice = (title: string) => ({ level: 'now', icon: '🐌', title, badge: 'Jetzt', text: 'Details zur Meldung', sources: ['Autobahn GmbH'], extra: [] });

test.beforeEach(async ({ page }) => {
    await page.route('**/.netlify/functions/get-meldungen*', route =>
        route.fulfill({ json: { status: 'ok', sources: OK_SOURCES, notices: [] } }));
    await page.route('**/.netlify/functions/get-fuel*', route =>
        route.fulfill({ json: { status: 'ok', note: '', e10: null, diesel: { name: 'Test Station', price: 1.5, lat: 52.37, lng: 9.97, detourMin: 6 } } }));
    await page.route('**/api.open-meteo.com/**', route =>
        route.fulfill({ json: { current: { temperature_2m: 4, weather_code: 0 }, hourly: { precipitation_probability: Array(24).fill(0) } } }));
});

test('Google lädt nicht: Rest der App funktioniert trotzdem', async ({ page }) => {
    await page.route('**/maps.googleapis.com/**', route => route.abort());
    await page.route('**/.netlify/functions/get-meldungen*', route =>
        route.fulfill({ json: { status: 'ok', sources: OK_SOURCES, notices: [notice('Stau Testabschnitt')] } }));
    await page.goto(APP_URL);
    await expect(page.locator('text=Test Station')).toBeVisible();
    await expect(page.locator('text=Stau Testabschnitt')).toBeVisible();
    await expect(page.locator('[x-text="temp"]')).toHaveText('4');
    await expect(page.locator('[x-text="recommendation"]')).toHaveText(/nicht verfügbar/, { timeout: 15000 });
    await expect(page.locator('[x-text="standText"]')).toHaveText(/^Stand \d\d:\d\d$/, { timeout: 15000 });
});

test('Richtungswechsel: späte Antwort der alten Richtung wird verworfen', async ({ page }) => {
    await page.route('**/.netlify/functions/get-meldungen*', async route => {
        const dir = new URL(route.request().url()).searchParams.get('dir');
        if (dir === 'H-BS') await new Promise(r => setTimeout(r, 1500)); // alte Richtung kommt zuletzt an
        await route.fulfill({ json: { status: 'ok', sources: OK_SOURCES, notices: [notice(`Meldung ${dir}`)] } });
    });
    await page.route('**/.netlify/functions/get-fuel*', async route => {
        const dir = new URL(route.request().url()).searchParams.get('dir');
        if (dir === 'H-BS') await new Promise(r => setTimeout(r, 1500));
        await route.fulfill({ json: { status: 'ok', note: '', e10: null, diesel: { name: `Station ${dir}`, price: 1.5, lat: 52.37, lng: 9.97, detourMin: 6 } } });
    });
    await page.goto(APP_URL);
    await page.click('text=BS ➔ H');
    await expect(page.locator('text=Meldung BS-H')).toBeVisible();
    await expect(page.locator('text=Station BS-H')).toBeVisible();
    await page.waitForTimeout(2500); // die H-BS-Antworten sind jetzt angekommen
    await expect(page.locator('text=Meldung H-BS')).toBeHidden();
    await expect(page.locator('text=Station H-BS')).toBeHidden();
    await expect(page.locator('text=Meldung BS-H')).toBeVisible();
});

test('Wetter: Zeitzone Berlin, Regen-% der aktuellen Stunde laut Open-Meteo', async ({ page }) => {
    let url = '';
    await page.route('**/api.open-meteo.com/**', route => {
        url = route.request().url();
        const time = Array.from({ length: 24 }, (_, h) => `2026-12-08T${String(h).padStart(2, '0')}:00`);
        const rain = Array.from({ length: 24 }, (_, h) => h); // Regen-% = Stunde
        return route.fulfill({ json: { current: { time: '2026-12-08T17:45', temperature_2m: 4, weather_code: 61 },
            hourly: { time, precipitation_probability: rain } } });
    });
    await page.goto(APP_URL);
    await expect(page.locator('[x-text="rainProb"]')).toHaveText('17');
    expect(new URL(url).searchParams.get('timezone')).toBe('Europe/Berlin');
});
