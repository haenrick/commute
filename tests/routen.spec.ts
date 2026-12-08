import { test, expect } from '@playwright/test';

// Routenvergleich (L1): alle Routen mit Verkehrslage, Südumweg über die A39-Fahrbahn der jeweiligen Richtung.
const APP_URL = 'http://localhost:8081';

// Nachgebautes Google-Skript: merkt sich jede Anfrage und antwortet je nach Ziel/Optionen.
const googleStub = (min: Record<string, number>) => `
window.__requests = [];
window.google = { maps: {
  LatLng: function (lat, lng) { this.lat = () => lat; this.lng = () => lng; },
  DistanceMatrixService: function () {
    this.getDistanceMatrix = (req, cb) => {
      const p = x => typeof x === 'string' ? x : x.lat().toFixed(5) + ',' + x.lng().toFixed(5);
      const r = { from: p(req.origins[0]), to: p(req.destinations[0]), avoidHighways: !!req.avoidHighways,
        traffic: !!(req.drivingOptions && req.drivingOptions.departureTime) };
      window.__requests.push(r);
      const pt = /^[0-9.]+,[0-9.]+$/;
      const key = r.avoidHighways ? 'b65' : pt.test(r.to) ? 'leg1' : pt.test(r.from) ? 'leg2' : 'a2';
      const m = ${JSON.stringify(min)}[key];
      const el = { status: 'OK', duration: { value: (m + 10) * 60 } };
      if (r.traffic) el.duration_in_traffic = { value: m * 60 };
      setTimeout(() => cb({ rows: [{ elements: [el] }] }, 'OK'), 10);
    };
  } } };`;

test.beforeEach(async ({ page }) => {
    await page.route('**/.netlify/functions/get-meldungen*', route =>
        route.fulfill({ json: { status: 'ok', sources: { autobahn: { status: 'ok' }, tomtom: { status: 'ok' } }, notices: [] } }));
    await page.route('**/.netlify/functions/get-fuel*', route =>
        route.fulfill({ json: { status: 'ok', note: '', e10: null, diesel: null } }));
    await page.route('**/api.open-meteo.com/**', route =>
        route.fulfill({ json: { current: { temperature_2m: 4, weather_code: 0 }, hourly: { precipitation_probability: Array(24).fill(0) } } }));
});

test('alle vier Abfragen mit Verkehrslage, Südumweg über A39 Ri. Braunschweig', async ({ page }) => {
    await page.route(u => u.hostname === 'maps.googleapis.com' && u.pathname === '/maps/api/js', route =>
        route.fulfill({ contentType: 'text/javascript', body: googleStub({ a2: 53, b65: 66, leg1: 37, leg2: 22 }) }));
    await page.goto(APP_URL);
    await expect(page.locator('[x-text="travelTime"]')).toHaveText('53');
    await expect(page.locator('text=66 min')).toBeVisible();
    await expect(page.locator('text=59 min')).toBeVisible(); // 37 + 22, Werte mit Verkehr
    await expect(page.locator('[x-text="recommendation"]')).toHaveText(/A2 zäh, aber noch am schnellsten/);
    const reqs = await page.evaluate(() => (window as any).__requests);
    expect(reqs).toHaveLength(4);
    expect(reqs.every((r: any) => r.traffic)).toBe(true);
    expect(reqs.some((r: any) => /Hildesheim/.test(r.from + r.to))).toBe(false);
    expect(reqs.filter((r: any) => r.to === '52.09567,10.18245' || r.from === '52.09567,10.18245')).toHaveLength(2);
});

test('Stau auf der A2: Empfehlung A7/A39, Gegenrichtung über die westliche Fahrbahn', async ({ page }) => {
    await page.route(u => u.hostname === 'maps.googleapis.com' && u.pathname === '/maps/api/js', route =>
        route.fulfill({ contentType: 'text/javascript', body: googleStub({ a2: 90, b65: 75, leg1: 24, leg2: 36 }) }));
    await page.goto(APP_URL);
    await page.click('text=BS ➔ H');
    await expect(page.locator('[x-text="recommendation"]')).toHaveText('🚨 Nimm die A7/A39! Ersparnis: 30 Min.');
    const reqs = await page.evaluate(() => (window as any).__requests);
    const bsh = reqs.filter((r: any) => r.from.startsWith('Virchow') || r.to.startsWith('Walter'));
    expect(bsh.filter((r: any) => r.to === '52.09566,10.18200' || r.from === '52.09566,10.18200')).toHaveLength(2);
});

// Die schnellere Alternative steht oben (Position auf dem Bildschirm).
const yOf = async (page: any, label: string) => (await page.locator(`text=${label}`).boundingBox())!.y;

test('schnellere Alternative oben: A7/A39 vor B65, wenn schneller', async ({ page }) => {
    await page.route(u => u.hostname === 'maps.googleapis.com' && u.pathname === '/maps/api/js', route =>
        route.fulfill({ contentType: 'text/javascript', body: googleStub({ a2: 53, b65: 66, leg1: 37, leg2: 22 }) }));
    await page.goto(APP_URL);
    await expect(page.locator('text=59 min')).toBeVisible();
    expect(await yOf(page, 'Südumweg A7/A39:')).toBeLessThan(await yOf(page, 'Alternative B65:'));
    expect(await yOf(page, 'Alternative B65:')).toBeLessThan((await page.locator('[x-text="recommendation"]').boundingBox())!.y);
});

test('schnellere Alternative oben: B65 vor A7/A39, wenn schneller', async ({ page }) => {
    await page.route(u => u.hostname === 'maps.googleapis.com' && u.pathname === '/maps/api/js', route =>
        route.fulfill({ contentType: 'text/javascript', body: googleStub({ a2: 90, b65: 70, leg1: 45, leg2: 35 }) }));
    await page.goto(APP_URL);
    await expect(page.locator('text=80 min')).toBeVisible();
    expect(await yOf(page, 'Alternative B65:')).toBeLessThan(await yOf(page, 'Südumweg A7/A39:'));
    await expect(page.locator('[x-text="recommendation"]')).toHaveText('🚨 Nimm die B65! Ersparnis: 20 Min.');
});
