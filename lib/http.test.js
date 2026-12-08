const test = require('node:test');
const assert = require('node:assert/strict');
const { json } = require('./http');

test('Erfolg: CDN-Cache mit Vary auf die Fahrtrichtung', () => {
  const r = json({ status: 'ok' }, { cacheSeconds: 300, vary: ['dir'] });
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['Netlify-CDN-Cache-Control'], 'public, durable, s-maxage=300, stale-while-revalidate=60');
  assert.equal(r.headers['Netlify-Vary'], 'query=dir');
  assert.equal(r.headers['Cache-Control'], 'public, max-age=60');
  assert.deepEqual(JSON.parse(r.body), { status: 'ok' });
});

test('Ohne cacheSeconds (Fehler): nicht speichern', () => {
  const r = json({ status: 'error' });
  assert.equal(r.headers['Cache-Control'], 'no-store');
  assert.equal(r.headers['Netlify-CDN-Cache-Control'], undefined);
});

test('directionOf: nur H-BS und BS-H, sonst null', () => {
  const { directionOf } = require('./http');
  assert.equal(directionOf({ queryStringParameters: { dir: 'H-BS' } }), 'H-BS');
  assert.equal(directionOf({ queryStringParameters: { dir: 'BS-H' } }), 'BS-H');
  for (const dir of [undefined, '', 'zzz123', '<script>', 'h-bs']) {
    assert.equal(directionOf({ queryStringParameters: { dir } }), null, String(dir));
  }
  assert.equal(directionOf({}), null);
  assert.equal(directionOf({ queryStringParameters: null }), null);
});

// Ungültige Richtung: 400, nicht gecacht, und keine externe API wird gefragt
// (sonst ließe sich der CDN-Cache mit Zufallswerten umgehen).
test('Functions lehnen ungültige Richtung ab, ohne externe API', async () => {
  const savedFetch = global.fetch;
  let calls = 0;
  global.fetch = async () => { calls++; throw new Error('darf nicht aufgerufen werden'); };
  process.env.TK_API_KEY = process.env.TK_API_KEY || 'test';
  try {
    for (const fn of ['get-fuel', 'get-meldungen']) {
      const { handler } = require(`../netlify/functions/${fn}`);
      for (const dir of ['zzz123', '<script>', undefined]) {
        const res = await handler({ queryStringParameters: dir === undefined ? {} : { dir } });
        assert.equal(res.statusCode, 400, `${fn} ${dir}`);
        assert.equal(res.headers['Cache-Control'], 'no-store');
        assert.equal(res.headers['Netlify-CDN-Cache-Control'], undefined);
      }
    }
    assert.equal(calls, 0);
  } finally {
    global.fetch = savedFetch;
  }
});
