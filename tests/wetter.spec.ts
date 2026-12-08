import { test, expect } from '@playwright/test';

// Wetterzeichen je WMO-Code (Tabelle aus der Open-Meteo-Doku, open-meteo.com/en/docs).
const APP_URL = 'http://localhost:8081';
const ERWARTET: [number, string, string][] = [
    [0, '☀️', 'Klar'], [1, '🌤️', 'Überwiegend klar'], [2, '⛅', 'Teilweise bewölkt'], [3, '☁️', 'Bedeckt'],
    [45, '🌫️', 'Nebel'], [48, '🌫️', 'Nebel mit Reif – Glättegefahr'],
    [51, '🌦️', 'Nieselregen'], [53, '🌦️', 'Nieselregen'], [55, '🌦️', 'Nieselregen'],
    [56, '🧊', 'Gefrierender Regen – Glatteis'], [57, '🧊', 'Gefrierender Regen – Glatteis'],
    [61, '🌧️', 'Regen'], [63, '🌧️', 'Regen'], [65, '🌧️', 'Regen'],
    [66, '🧊', 'Gefrierender Regen – Glatteis'], [67, '🧊', 'Gefrierender Regen – Glatteis'],
    [71, '🌨️', 'Schnee'], [73, '🌨️', 'Schnee'], [75, '🌨️', 'Schnee'], [77, '🌨️', 'Schnee'],
    [80, '🌧️', 'Regenschauer'], [81, '🌧️', 'Regenschauer'], [82, '🌧️', 'Regenschauer'],
    [85, '🌨️', 'Schneeschauer'], [86, '🌨️', 'Schneeschauer'],
    [95, '⛈️', 'Gewitter'], [96, '⛈️', 'Gewitter mit Hagel'], [97, '⛈️', 'Gewitter'], [99, '⛈️', 'Gewitter mit Hagel'],
];

test.beforeEach(async ({ page }) => {
    await page.route('**/maps.googleapis.com/**', route => route.abort());
    await page.route('**/.netlify/functions/**', route => route.fulfill({ json: { status: 'ok', sources: {}, notices: [], note: '', e10: null, diesel: null } }));
});

test('jeder Wettercode hat sein Zeichen und seine Beschreibung', async ({ page }) => {
    await page.route('**/api.open-meteo.com/**', route =>
        route.fulfill({ json: { current: { temperature_2m: 4, weather_code: 0 }, hourly: { precipitation_probability: Array(24).fill(0) } } }));
    await page.goto(APP_URL);
    const ist = await page.evaluate(codes => codes.map(c => {
        const app = (window as any).commuteApp(); app.weatherCode = c;
        return [c, app.weather.icon, app.weather.text];
    }), ERWARTET.map(e => e[0]));
    expect(ist).toEqual(ERWARTET);
});

test('Schnee: Zeichen und Beschreibung in der App', async ({ page }) => {
    await page.route('**/api.open-meteo.com/**', route =>
        route.fulfill({ json: { current: { temperature_2m: -2, weather_code: 73 }, hourly: { precipitation_probability: Array(24).fill(80) } } }));
    await page.goto(APP_URL);
    const icon = page.locator('[x-text="weatherIcon"]');
    await expect(icon).toHaveText('🌨️');
    await expect(icon).toHaveAttribute('title', 'Schnee');
    await expect(icon).toHaveAttribute('aria-label', 'Schnee');
});
