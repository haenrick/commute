const test = require('node:test');
const assert = require('node:assert/strict');
const { pick, detourMinutes, MAX_ROUTE_KM } = require('./fuel');

// Stationen wie in der Tankerkönig-Liste (Koordinaten real gemessen:
// Lehrte 1,8 km neben der Strecke, Salzgitter-Thiede 9,6 km).
const st = (id, over) => ({
  id, brand: 'Marke', name: 'Station', place: 'Ort', lat: 52.372474, lng: 9.97253,
  isOpen: true, diesel: 1.799, e10: 1.759, ...over,
});
const LEHRTE = { lat: 52.372474, lng: 9.97253, place: 'Lehrte' };
const SALZGITTER = { lat: 52.17, lng: 10.46, place: 'Salzgitter' };
const BS_WEST = { lat: 52.245, lng: 10.49, place: 'Braunschweig' };

test('Station abseits der Strecke wird nie empfohlen, auch wenn sie am billigsten ist (L2)', () => {
  const r = pick([
    st('sz', { ...SALZGITTER, brand: 'Supermarkt-Tankstelle', diesel: 1.599, e10: 1.559 }),
    st('bs', { ...BS_WEST, brand: 'Aral', diesel: 1.759, e10: 1.709 }),
  ]);
  assert.equal(r.diesel.name, 'Aral Braunschweig');
  assert.equal(r.e10.name, 'Aral Braunschweig');
});

test('Geschlossene Stationen zählen nicht (L3)', () => {
  const r = pick([
    st('zu', { ...LEHRTE, brand: 'Zu', diesel: 1.5, e10: 1.5, isOpen: false }),
    st('auf', { ...LEHRTE, brand: 'Auf', diesel: 1.8, e10: 1.8 }),
  ]);
  assert.equal(r.diesel.name, 'Auf Lehrte');
  assert.equal(r.e10.name, 'Auf Lehrte');
});

test('E10 kommt von der Station mit dem günstigsten E10, nicht vom günstigsten Diesel (L4)', () => {
  const r = pick([
    st('d', { ...LEHRTE, brand: 'DieselBillig', diesel: 1.699, e10: 1.899 }),
    st('e', { ...BS_WEST, brand: 'E10Billig', diesel: 1.799, e10: 1.739 }),
  ]);
  assert.equal(r.diesel.name, 'DieselBillig Lehrte');
  assert.equal(r.diesel.price, 1.699);
  assert.equal(r.e10.name, 'E10Billig Braunschweig');
  assert.equal(r.e10.price, 1.739);
});

test('Station ohne E10-Preis: E10 kommt von einer anderen', () => {
  const r = pick([
    st('a', { ...LEHRTE, brand: 'NurDiesel', diesel: 1.6, e10: null }),
    st('b', { ...LEHRTE, brand: 'Beides', diesel: 1.8, e10: 1.9 }),
  ]);
  assert.equal(r.diesel.name, 'NurDiesel Lehrte');
  assert.equal(r.e10.name, 'Beides Lehrte');
});

test('Preise als Text oder false wie bei Tankerkönig', () => {
  const r = pick([st('a', { ...LEHRTE, diesel: '1.659', e10: false })]);
  assert.equal(r.diesel.price, 1.659);
  assert.equal(r.e10, null);
});

test('Doppelte IDs zählen einmal; gleicher Preis: die Station näher an der Strecke', () => {
  const r = pick([
    st('weit', { ...LEHRTE, brand: 'Weiter', diesel: 1.7 }),
    st('nah', { ...BS_WEST, brand: 'Naeher', diesel: 1.7 }),
    st('nah', { ...BS_WEST, brand: 'Naeher', diesel: 1.7 }),
  ]);
  assert.equal(r.diesel.name, 'Naeher Braunschweig');
});

test('Umweg in Minuten aus dem Abstand zur Strecke', () => {
  assert.equal(detourMinutes(0), 0);
  assert.equal(detourMinutes(1), 3);
  assert.equal(detourMinutes(MAX_ROUTE_KM), 8);
  const r = pick([st('a', LEHRTE)]);
  assert.equal(r.diesel.detourMin, 6); // 1,78 km neben der Strecke
});

test('Hinweis, wenn nichts passt', () => {
  assert.deepEqual(pick([]), { diesel: null, e10: null, note: 'Gerade keine offene Tankstelle an der Strecke.' });
  assert.equal(pick([st('sz', SALZGITTER)]).note, 'Gerade keine offene Tankstelle an der Strecke.');
  assert.equal(pick([st('a', { ...LEHRTE, diesel: 0, e10: null })]).note, 'Gerade keine Preise an der Strecke gemeldet.');
  assert.equal(pick([st('a', LEHRTE)]).note, '');
});

// Die Function mit gefälschter Tankerkönig-Antwort
test('get-fuel: Antwortformat und Fehler werden nicht gecacht', async () => {
  const savedFetch = global.fetch;
  process.env.TK_API_KEY = 'test';
  const { handler } = require('../netlify/functions/get-fuel');
  try {
    global.fetch = async () => ({ ok: true, json: async () => ({ ok: true, stations: [
      st('sz', { ...SALZGITTER, brand: 'Billig', diesel: 1.5 }),
      st('bs', { ...BS_WEST, brand: 'Aral', diesel: 1.759, e10: 1.709 }),
    ] }) });
    let r = await handler({ queryStringParameters: { dir: 'BS-H' } });
    let body = JSON.parse(r.body);
    assert.equal(body.status, 'ok');
    assert.equal(body.diesel.name, 'Aral Braunschweig');
    assert.equal(body.e10.price, 1.709);
    assert.equal(r.headers['Netlify-Vary'], 'query=dir');

    global.fetch = async () => ({ ok: false, status: 503 });
    r = await handler({ queryStringParameters: { dir: 'H-BS' } });
    body = JSON.parse(r.body);
    assert.equal(body.status, 'error');
    assert.equal(body.message, 'Tankerkönig antwortet mit 503');
    assert.equal(r.headers['Cache-Control'], 'no-store');
  } finally {
    global.fetch = savedFetch;
  }
});
