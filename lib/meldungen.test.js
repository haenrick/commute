// Netlify Function get-meldungen mit nachgebauten Antworten beider Quellen.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const fixture = f => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8'));
const A = fixture('lage-autobahn.json');
const T = fixture('lage-tomtom.json');
const FAKE_KEY = 'test-key-123';

// fetch-Ersatz: Autobahn-API aus der Fixture, TomTom je nach Modus.
function fakeFetch(tomtom) {
  return async (url) => {
    const u = String(url);
    if (u.startsWith('https://verkehr.autobahn.de/')) {
      const [, road, type] = u.match(/autobahn\/(\w+)\/services\/(\w+)/);
      const items = (A.raw[type] || []).filter(i => i._road === road);
      return { ok: true, status: 200, json: async () => ({ [type]: items }) };
    }
    if (u.startsWith('https://api.tomtom.com/')) {
      if (tomtom === 'down') throw new Error(`connect ECONNREFUSED ${u}`);
      if (tomtom === '403') return { ok: false, status: 403, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => T };
    }
    throw new Error('unerwartete URL ' + u);
  };
}

// Function frisch laden (ihr Autobahn-Cache lebt im Modul).
async function call(dir, { tomtom = 'ok', key = FAKE_KEY } = {}) {
  const file = require.resolve('../netlify/functions/get-meldungen');
  delete require.cache[file];
  const savedFetch = global.fetch;
  const savedKey = process.env.TOMTOM_API_KEY;
  global.fetch = fakeFetch(tomtom);
  if (key) process.env.TOMTOM_API_KEY = key; else delete process.env.TOMTOM_API_KEY;
  try {
    const res = await require(file).handler({ queryStringParameters: { dir } });
    return { res, body: JSON.parse(res.body) };
  } finally {
    global.fetch = savedFetch;
    if (savedKey === undefined) delete process.env.TOMTOM_API_KEY; else process.env.TOMTOM_API_KEY = savedKey;
  }
}

test('beide Quellen da: zusammengeführt und am CDN gecacht', async () => {
  const { res, body } = await call('H-BS');
  assert.equal(body.status, 'ok');
  assert.deepEqual(body.sources, { autobahn: { status: 'ok' }, tomtom: { status: 'ok' } });
  assert.ok(body.notices.some(n => n.sources.length === 2), 'mindestens eine Karte aus beiden Quellen');
  assert.match(res.headers['Netlify-CDN-Cache-Control'], /s-maxage=180/);
  assert.equal(res.headers['Netlify-Vary'], 'query=dir');
});

test('TomTom antwortet nicht: Autobahn-Meldungen trotzdem, nicht gecacht, Key nie im Text', async () => {
  for (const mode of ['down', '403']) {
    const { res, body } = await call('H-BS', { tomtom: mode });
    assert.equal(body.status, 'partial');
    assert.equal(body.sources.tomtom.status, 'error');
    assert.ok(body.notices.length > 0 && body.notices.every(n => n.sources.includes('Autobahn GmbH')));
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.ok(!res.body.includes(FAKE_KEY), `${mode}: Key darf nicht in der Antwort stehen`);
  }
});

test('ohne TomTom-Key: Hinweis statt Absturz', async () => {
  const { body } = await call('BS-H', { key: null });
  assert.equal(body.status, 'partial');
  assert.equal(body.sources.tomtom.error, 'TOMTOM_API_KEY fehlt');
});
