import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Die App läuft mit genau der CSP aus public/_headers (der Testserver kennt _headers nicht).
const APP_URL = 'http://localhost:8081';
const csp = readFileSync('public/_headers', 'utf8').match(/Content-Security-Policy: (.+)/)![1];

const googleStub = `window.google = { maps: { LatLng: function (a, b) { this.lat = () => a; this.lng = () => b; },
  DistanceMatrixService: function () { this.getDistanceMatrix = (req, cb) => setTimeout(() => cb({ rows: [{ elements: [
    { status: 'OK', duration: { value: 3000 }, duration_in_traffic: { value: 2880 } }] }] }, 'OK'), 10); } } };`;

test('App läuft unter der CSP ohne Verstöße', async ({ page }) => {
    const verstoesse: string[] = [];
    page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) verstoesse.push(m.text()); });
    page.on('pageerror', e => verstoesse.push('pageerror: ' + e.message));
    await page.route(u => u.origin === APP_URL && u.pathname === '/', async route => {
        const res = await route.fetch();
        await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
    });
    await page.route(u => u.hostname === 'maps.googleapis.com' && u.pathname === '/maps/api/js', route =>
        route.fulfill({ contentType: 'text/javascript', body: googleStub }));
    await page.route('**/.netlify/functions/get-meldungen*', route =>
        route.fulfill({ json: { status: 'ok', sources: { autobahn: { status: 'ok' }, tomtom: { status: 'ok' } }, notices: [] } }));
    await page.route('**/.netlify/functions/get-fuel*', route =>
        route.fulfill({ json: { status: 'ok', note: '', e10: null, diesel: { name: 'CSP Station', price: 1.5, lat: 52.37, lng: 9.97, detourMin: 6 } } }));
    await page.route('**/api.open-meteo.com/**', route =>
        route.fulfill({ json: { current: { temperature_2m: 4, weather_code: 0 }, hourly: { precipitation_probability: Array(24).fill(0) } } }));
    const res = await page.goto(APP_URL);
    expect(res!.headers()['content-security-policy']).toBe(csp);
    await expect(page.locator('[x-text="travelTime"]')).toHaveText('48');
    await expect(page.locator('text=CSP Station')).toBeVisible();
    await expect(page.locator('[x-text="temp"]')).toHaveText('4');
    await page.click('text=BS ➔ H');
    await expect(page.locator('text=CSP Station')).toBeVisible();
    expect(verstoesse).toEqual([]);
});
